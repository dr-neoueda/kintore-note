import Dexie from 'dexie'
import { describe, test, expect, afterEach } from 'vitest'
import { KintoreDatabase } from './db'
import { PARALLEL_TARGET, PENNATE_TARGET } from '@/domain/muscle'

/**
 * 既存データベースの移行経路を検証する。
 *
 * 通常のテストは毎回まっさらな DB を作るため、Dexie は最新スキーマで作成し
 * upgrade 関数を一度も通らない。実機で壊れるのはまさにこの経路なので、
 * 古いスキーマの DB を作ってから開き直して確認する。
 */

const TEST_DATABASE_NAME = 'kintore-note-migration-test'

/** v1 当時のスキーマ。 */
const V1_STORES = {
  exercises: '++id, &name, muscleGroup',
  workouts: '++id, &date',
  sets: '++id, workoutId, exerciseId, [workoutId+order], [exerciseId+recordedAt]',
  templates: '++id, order',
  settings: 'id',
}

async function createLegacyDatabase(
  exercises: readonly Record<string, unknown>[],
  sets: readonly Record<string, unknown>[] = [],
  workouts: readonly Record<string, unknown>[] = [],
): Promise<void> {
  const legacy = new Dexie(TEST_DATABASE_NAME)
  legacy.version(1).stores(V1_STORES)
  await legacy.open()
  await legacy.table('exercises').bulkAdd([...exercises])
  if (sets.length > 0) await legacy.table('sets').bulkAdd([...sets])
  if (workouts.length > 0) await legacy.table('workouts').bulkAdd([...workouts])
  legacy.close()
}

async function openUpgraded(): Promise<KintoreDatabase> {
  const upgraded = new KintoreDatabase(TEST_DATABASE_NAME)
  await upgraded.open()
  return upgraded
}

afterEach(async () => {
  await Dexie.delete(TEST_DATABASE_NAME)
})

const legacyExercise = (overrides: Record<string, unknown> = {}) => ({
  name: 'ダンベルカール',
  muscleGroup: 'arms',
  equipment: 'dumbbell',
  dumbbellCount: 2,
  isArchived: false,
  createdAt: '2026-07-01T00:00:00.000Z',
  ...overrides,
})

describe('v1 のデータベースを現在のスキーマへ移行する', () => {
  test('種目に筋構造・目標・休憩・参照リンクが埋まる', async () => {
    // Arrange
    await createLegacyDatabase([legacyExercise()])

    // Act
    const db = await openUpgraded()
    const exercise = await db.exercises.get(1)
    db.close()

    // Assert: 上腕二頭筋は平行筋なので 10〜15回、腕の休憩は90秒
    expect(exercise?.muscleArchitecture).toBe('parallel')
    expect(exercise?.target).toEqual(PARALLEL_TARGET)
    expect(exercise?.restSec).toBe(90)
    expect(exercise?.referenceUrl).toBeNull()
  })

  test('同じ部位でも種目名に応じて筋構造を分ける', async () => {
    // Arrange: 腕の中で二頭（平行筋）と三頭（羽状筋）
    await createLegacyDatabase([
      legacyExercise({ name: 'ダンベルカール' }),
      legacyExercise({ name: 'トライセプスキックバック' }),
    ])

    // Act
    const db = await openUpgraded()
    const exercises = await db.exercises.orderBy('id').toArray()
    db.close()

    // Assert
    expect(exercises[0]?.muscleArchitecture).toBe('parallel')
    expect(exercises[1]?.muscleArchitecture).toBe('pennate')
    expect(exercises[1]?.target).toEqual(PENNATE_TARGET)
  })

  test('既知でない種目は部位の既定に従う', async () => {
    // Arrange
    await createLegacyDatabase([
      legacyExercise({ name: '自作の肩種目', muscleGroup: 'shoulders' }),
    ])

    // Act
    const db = await openUpgraded()
    const exercise = await db.exercises.get(1)
    db.close()

    // Assert: 肩（三角筋）は羽状筋、休憩は120秒
    expect(exercise?.muscleArchitecture).toBe('pennate')
    expect(exercise?.restSec).toBe(120)
  })

  test('利用者が変更した目標は上書きしない', async () => {
    // Arrange: v2 の既定（8〜12回×3セット）ではない値を持つレコード
    const customTarget = { repsMin: 5, repsMax: 8, sets: 5 }
    await createLegacyDatabase([legacyExercise({ target: customTarget })])

    // Act
    const db = await openUpgraded()
    const exercise = await db.exercises.get(1)
    db.close()

    // Assert
    expect(exercise?.target).toEqual(customTarget)
  })

  test('v2 の既定のままの目標は筋構造別の値に置き換える', async () => {
    // Arrange: v2 で一律に入れていた 8〜12回×3セット
    await createLegacyDatabase([
      legacyExercise({ target: { repsMin: 8, repsMax: 12, sets: 3 } }),
    ])

    // Act
    const db = await openUpgraded()
    const exercise = await db.exercises.get(1)
    db.close()

    // Assert: 平行筋の既定へ
    expect(exercise?.target).toEqual(PARALLEL_TARGET)
  })

  test('移行後も既存の記録が残っている', async () => {
    // Arrange
    await createLegacyDatabase([legacyExercise(), legacyExercise({ name: 'サイドレイズ' })])

    // Act
    const db = await openUpgraded()
    const count = await db.exercises.count()
    db.close()

    // Assert
    expect(count).toBe(2)
  })

  test('休憩の目安を持たないセットは null のまま残す', async () => {
    // Arrange: v5 より前に記録したセット。種目の設定で補うため、ここでは埋めない
    await createLegacyDatabase(
      [legacyExercise()],
      [
        {
          workoutId: 1,
          exerciseId: 1,
          order: 1,
          weightKg: 11.5,
          reps: 10,
          rpe: null,
          restSec: null,
          isWarmup: false,
          recordedAt: '2026-07-01T10:00:00.000Z',
        },
      ],
    )

    // Act
    const db = await openUpgraded()
    const set = await db.sets.get(1)
    db.close()

    // Assert
    expect(set?.restTargetSec).toBeNull()
    expect(set?.weightKg).toBe(11.5)
  })

  test('ワークアウトに載せていた体重を体組成へ移す', async () => {
    // Arrange: v8 より前は体重をワークアウトに持っていた
    await createLegacyDatabase(
      [legacyExercise()],
      [],
      [
        {
          date: '2026-07-01',
          note: '',
          bodyWeightKg: 68.4,
          startedAt: '2026-07-01T10:00:00.000Z',
          finishedAt: null,
        },
        {
          date: '2026-07-02',
          note: 'メモだけの日',
          bodyWeightKg: null,
          startedAt: '2026-07-02T10:00:00.000Z',
          finishedAt: null,
        },
      ],
    )

    // Act
    const db = await openUpgraded()
    const measurements = await db.measurements.toArray()
    db.close()

    // Assert: 体重があった日だけが移る
    expect(measurements).toHaveLength(1)
    expect(measurements[0]?.date).toBe('2026-07-01')
    expect(measurements[0]?.weightKg).toBe(68.4)
    expect(measurements[0]?.bodyFatPercent).toBeNull()
  })
})

/** v11 当時のスキーマ。「食べなかった」を足す直前で、いま使われている端末の多くはここにいる。 */
const V11_STORES = {
  ...V1_STORES,
  meals: '++id, date, [date+mealType]',
  customFoods: '++id, &name',
  mealTemplates: '++id, order',
  measurements: '++id, &date',
  cardioSessions: '++id, date',
  backupTargets: 'id',
}

describe('v11 のデータベースを現在のスキーマへ移行する', () => {
  test('食事の記録を残したまま、「食べなかった」を記録できるようになる', async () => {
    // Arrange
    const legacy = new Dexie(TEST_DATABASE_NAME)
    legacy.version(11).stores(V11_STORES)
    await legacy.open()
    await legacy.table('meals').add({
      date: '2026-09-23',
      mealType: 'breakfast',
      foodId: '1',
      foodName: 'バナナ',
      grams: 90,
      nutrition: { kcal: 84, protein: 1, fat: 0, carb: 20, fiber: 1, salt: 0 },
      order: 1,
      recordedAt: '2026-09-23T08:00:00.000Z',
    })
    legacy.close()

    // Act
    const db = await openUpgraded()
    await db.skippedMeals.add({
      date: '2026-09-23',
      mealType: 'lunch',
      recordedAt: '2026-09-23T13:00:00.000Z',
    })
    const meals = await db.meals.toArray()
    const skipped = await db.skippedMeals.where('[date+mealType]').equals(['2026-09-23', 'lunch']).toArray()
    db.close()

    // Assert
    expect(meals).toHaveLength(1)
    expect(meals[0]?.foodName).toBe('バナナ')
    expect(skipped).toHaveLength(1)
  })
})

/** v12 当時のスキーマ。FIT の読み込みを足す直前。 */
const V12_STORES = {
  ...V11_STORES,
  skippedMeals: '++id, date, &[date+mealType]',
}

describe('v12 のデータベースを現在のスキーマへ移行する', () => {
  test('手で入れた有酸素の記録は、時計の要約が null になって残る', async () => {
    // Arrange
    const legacy = new Dexie(TEST_DATABASE_NAME)
    legacy.version(12).stores(V12_STORES)
    await legacy.open()
    await legacy.table('cardioSessions').add({
      date: '2026-11-01',
      activity: 'running',
      distanceKm: 5,
      durationSec: 1800,
      intensity: null,
      note: '',
      recordedAt: '2026-11-01T07:00:00.000Z',
    })
    legacy.close()

    // Act
    const db = await openUpgraded()
    const sessions = await db.cardioSessions.toArray()
    const details = await db.runDetails.count()
    db.close()

    // Assert
    expect(sessions).toHaveLength(1)
    expect(sessions[0]?.distanceKm).toBe(5)
    expect(sessions[0]?.device).toBeNull()
    expect(details).toBe(0)
  })
})
