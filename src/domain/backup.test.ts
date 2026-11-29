import { describe, test, expect } from 'vitest'
import {
  BACKUP_APP_ID,
  BACKUP_FORMAT_VERSION,
  createBackupFile,
  isBackupOverdue,
  normalizeBackupData,
  parseBackup,
  serializeBackup,
  type BackupData,
} from './backup'
import { ValidationError } from './validation'
import { buildImportedRunFixture } from '@/test/fit/importedRunFixture'

const emptyData: BackupData = {
  exercises: [],
  workouts: [],
  sets: [],
  templates: [],
  meals: [],
  customFoods: [],
  mealTemplates: [],
  measurements: [],
  cardioSessions: [],
  skippedMeals: [],
  runDetails: [],
  settings: null,
}

describe('createBackupFile', () => {
  test('アプリ識別子・形式バージョン・書き出し日時を含める', () => {
    // Act
    const file = createBackupFile(emptyData, '2026-08-02T10:00:00.000Z')

    // Assert
    expect(file.app).toBe(BACKUP_APP_ID)
    expect(file.version).toBe(BACKUP_FORMAT_VERSION)
    expect(file.exportedAt).toBe('2026-08-02T10:00:00.000Z')
  })
})

describe('serializeBackup / parseBackup', () => {
  test('書き出した内容をそのまま読み戻せる', () => {
    // Arrange
    const file = createBackupFile(
      {
        ...emptyData,
        workouts: [
          {
            id: 1,
            date: '2026-08-02',
            note: 'テスト',
            bodyWeightKg: 68.4,
            startedAt: '2026-08-02T10:00:00.000Z',
            finishedAt: null,
          },
        ],
      },
      '2026-08-02T10:00:00.000Z',
    )

    // Act
    const restored = parseBackup(serializeBackup(file))

    // Assert
    expect(restored.data.workouts).toHaveLength(1)
    expect(restored.data.workouts[0]?.date).toBe('2026-08-02')
  })
})

describe('parseBackup', () => {
  test('JSON として壊れていれば弾く', () => {
    expect(() => parseBackup('{壊れた')).toThrow(ValidationError)
  })

  test('別のアプリのファイルは弾く', () => {
    // Arrange
    const json = JSON.stringify({ app: 'other-app', version: 1, exportedAt: '', data: emptyData })

    // Act & Assert
    expect(() => parseBackup(json)).toThrow(ValidationError)
  })

  test('対応していない新しい形式バージョンは弾く', () => {
    const json = JSON.stringify({
      app: BACKUP_APP_ID,
      version: BACKUP_FORMAT_VERSION + 1,
      exportedAt: '',
      data: emptyData,
    })

    expect(() => parseBackup(json)).toThrow(ValidationError)
  })

  test('必要なテーブルが欠けていれば弾く', () => {
    const json = JSON.stringify({
      app: BACKUP_APP_ID,
      version: BACKUP_FORMAT_VERSION,
      exportedAt: '',
      data: { exercises: [], workouts: [] },
    })

    expect(() => parseBackup(json)).toThrow(ValidationError)
  })

  test('data が配列以外を含んでいれば弾く', () => {
    const json = JSON.stringify({
      app: BACKUP_APP_ID,
      version: BACKUP_FORMAT_VERSION,
      exportedAt: '',
      data: { ...emptyData, sets: 'not-an-array' },
    })

    expect(() => parseBackup(json)).toThrow(ValidationError)
  })

  test('空のバックアップも受け付ける', () => {
    const json = serializeBackup(createBackupFile(emptyData, '2026-08-02T10:00:00.000Z'))

    expect(parseBackup(json).data.sets).toEqual([])
  })
})

describe('isBackupOverdue', () => {
  const now = Date.parse('2026-08-02T10:00:00.000Z')

  test('一度もバックアップしていなければ期限切れとみなす', () => {
    expect(isBackupOverdue(null, 14, now)).toBe(true)
  })

  test('指定日数を超えていなければ期限切れではない', () => {
    // Arrange: 3日前
    const lastBackupAt = '2026-07-30T10:00:00.000Z'

    // Act & Assert
    expect(isBackupOverdue(lastBackupAt, 14, now)).toBe(false)
  })

  test('指定日数を超えていれば期限切れとみなす', () => {
    // Arrange: 20日前
    const lastBackupAt = '2026-07-13T10:00:00.000Z'

    expect(isBackupOverdue(lastBackupAt, 14, now)).toBe(true)
  })

  test('日時が壊れていれば期限切れとみなす', () => {
    expect(isBackupOverdue('こわれた', 14, now)).toBe(true)
  })
})

describe('normalizeBackupData', () => {
  const legacyExercise = {
    id: 1,
    name: 'ダンベルカール',
    muscleGroup: 'arms',
    equipment: 'dumbbell',
    dumbbellCount: 2,
    isArchived: false,
    createdAt: '2026-07-01T00:00:00.000Z',
  }

  test('種目に欠けている項目を既定値で補う', () => {
    // Act
    const normalized = normalizeBackupData({
      ...emptyData,
      exercises: [legacyExercise as never],
    })

    // Assert: 上腕二頭筋は平行筋なので 10〜15回、腕の休憩は90秒
    const exercise = normalized.exercises[0]
    expect(exercise?.muscleArchitecture).toBe('parallel')
    expect(exercise?.target).toEqual({ repsMin: 10, repsMax: 15, sets: 3 })
    expect(exercise?.restSec).toBe(90)
    expect(exercise?.referenceUrl).toBeNull()
  })

  test('既に入っている値は上書きしない', () => {
    // Arrange
    const custom = {
      ...legacyExercise,
      muscleArchitecture: 'pennate',
      target: { repsMin: 5, repsMax: 8, sets: 5 },
      restSec: 240,
      referenceUrl: 'https://example.com/form',
    }

    // Act
    const exercise = normalizeBackupData({
      ...emptyData,
      exercises: [custom as never],
    }).exercises[0]

    // Assert
    expect(exercise?.target).toEqual({ repsMin: 5, repsMax: 8, sets: 5 })
    expect(exercise?.restSec).toBe(240)
    expect(exercise?.referenceUrl).toBe('https://example.com/form')
  })

  test('知らない部位はその他として扱う', () => {
    // Arrange: 手で編集されたファイルなどを想定
    const broken = { ...legacyExercise, muscleGroup: 'unknown-group' }

    // Act
    const exercise = normalizeBackupData({
      ...emptyData,
      exercises: [broken as never],
    }).exercises[0]

    // Assert
    expect(exercise?.muscleGroup).toBe('other')
    expect(exercise?.restSec).toBeGreaterThan(0)
  })

  test('セットに欠けている項目を補う', () => {
    // Arrange
    const legacySet = {
      id: 1,
      workoutId: 1,
      exerciseId: 1,
      order: 1,
      weightKg: 10,
      reps: 10,
      recordedAt: '2026-08-02T10:00:00.000Z',
    }

    // Act
    const set = normalizeBackupData({ ...emptyData, sets: [legacySet as never] }).sets[0]

    // Assert
    expect(set?.isWarmup).toBe(false)
    expect(set?.rpe).toBeNull()
    expect(set?.restSec).toBeNull()
  })

  test('ワークアウトとテンプレートに欠けている項目を補う', () => {
    // Act
    const normalized = normalizeBackupData({
      ...emptyData,
      workouts: [{ id: 1, date: '2026-08-02', startedAt: '' } as never],
      templates: [{ id: 1, name: '胸の日', order: 1 } as never],
    })

    // Assert
    expect(normalized.workouts[0]?.note).toBe('')
    expect(normalized.workouts[0]?.bodyWeightKg).toBeNull()
    expect(normalized.workouts[0]?.finishedAt).toBeNull()
    expect(normalized.templates[0]?.items).toEqual([])
    expect(normalized.templates[0]?.note).toBe('')
  })

  test('parseBackup は正規化済みのデータを返す', () => {
    // Arrange
    const json = JSON.stringify({
      app: BACKUP_APP_ID,
      version: BACKUP_FORMAT_VERSION,
      exportedAt: '',
      data: { ...emptyData, exercises: [legacyExercise] },
    })

    // Act & Assert: 取り込み前に整えるので、後段が欠けた値を触らずに済む
    expect(parseBackup(json).data.exercises[0]?.restSec).toBe(90)
  })
})

describe('古いバックアップの取り込み', () => {
  const oldWorkout = {
    id: 1,
    date: '2026-07-20',
    note: '',
    bodyWeightKg: 68.4,
    startedAt: '2026-07-20T10:00:00.000Z',
    finishedAt: null,
  }

  const oldData = {
    exercises: [],
    workouts: [oldWorkout],
    sets: [],
    templates: [],
    settings: null,
  } as unknown as Parameters<typeof normalizeBackupData>[0]

  test('ワークアウトに載っていた体重を体組成へ移す', () => {
    // Arrange & Act: v8 より前は体重をワークアウトに持っていた
    const normalized = normalizeBackupData(oldData)

    // Assert: 移さないと、アプリが読む先に何も入らず記録が消えたように見える
    expect(normalized.measurements).toHaveLength(1)
    expect(normalized.measurements[0]?.date).toBe('2026-07-20')
    expect(normalized.measurements[0]?.weightKg).toBe(68.4)
  })

  test('同じ日の体組成が既にあれば、上書きしない', () => {
    // Arrange
    const withMeasurement = {
      ...oldData,
      measurements: [
        {
          date: '2026-07-20',
          weightKg: 70,
          bodyFatPercent: 15,
          muscleMassKg: null,
          visceralFatLevel: null,
          basalMetabolicRateKcal: null,
          recordedAt: '2026-07-20T07:00:00.000Z',
        },
      ],
    } as unknown as Parameters<typeof normalizeBackupData>[0]

    // Act
    const normalized = normalizeBackupData(withMeasurement)

    // Assert: 体脂肪率まで入っている方を残す
    expect(normalized.measurements).toHaveLength(1)
    expect(normalized.measurements[0]?.weightKg).toBe(70)
  })

  test('体重が無いワークアウトからは作らない', () => {
    const withoutWeight = {
      ...oldData,
      workouts: [{ ...oldWorkout, bodyWeightKg: null }],
    } as unknown as Parameters<typeof normalizeBackupData>[0]

    expect(normalizeBackupData(withoutWeight).measurements).toEqual([])
  })

  test('食事の項目を持たないバックアップでも空で埋まる', () => {
    const normalized = normalizeBackupData(oldData)

    expect(normalized.meals).toEqual([])
    expect(normalized.customFoods).toEqual([])
    expect(normalized.mealTemplates).toEqual([])
    expect(normalized.cardioSessions).toEqual([])
    expect(normalized.skippedMeals).toEqual([])
  })

  test('「食べなかった」は3食のものだけを、同じ日・区分で1件に絞って取り込む', () => {
    // Arrange: 手で直したファイルに、壊れた記録や重複が混ざっている
    const withSkips = {
      ...oldData,
      skippedMeals: [
        { id: 1, date: '2026-09-24', mealType: 'breakfast', recordedAt: '2026-09-24T09:00:00.000Z' },
        { id: 2, date: '2026-09-24', mealType: 'breakfast', recordedAt: '2026-09-24T10:00:00.000Z' },
        { id: 3, date: '2026-09-24', mealType: 'snack', recordedAt: '2026-09-24T10:00:00.000Z' },
        { id: 4, date: '9/24', mealType: 'lunch', recordedAt: '' },
      ],
    } as unknown as Parameters<typeof normalizeBackupData>[0]

    // Act
    const { skippedMeals } = normalizeBackupData(withSkips)

    // Assert: 同じ日・区分が2件あると、取り込みが一意制約で失敗する
    expect(skippedMeals).toHaveLength(1)
    expect(skippedMeals[0]?.mealType).toBe('breakfast')
  })

  test('食べた記録がある区分の「食べなかった」は取り込まない', () => {
    // Arrange: 残すと、あとで食べた記録を消したときに「食べなかった」が現れる
    const conflicting = {
      ...oldData,
      meals: [
        {
          id: 1,
          date: '2026-09-24',
          mealType: 'dinner',
          foodId: '1',
          foodName: 'バナナ',
          grams: 90,
          nutrition: { kcal: 84, protein: 1, fat: 0, carb: 20, fiber: 1, salt: 0 },
          order: 1,
          recordedAt: '2026-09-24T19:00:00.000Z',
        },
      ],
      skippedMeals: [
        { id: 1, date: '2026-09-24', mealType: 'dinner', recordedAt: '2026-09-24T20:00:00.000Z' },
        { id: 2, date: '2026-09-24', mealType: 'lunch', recordedAt: '2026-09-24T13:00:00.000Z' },
      ],
    } as unknown as Parameters<typeof normalizeBackupData>[0]

    // Act
    const { skippedMeals } = normalizeBackupData(conflicting)

    // Assert
    expect(skippedMeals.map((skip) => skip.mealType)).toEqual(['lunch'])
  })

  test('献立から、使わなくなった「入れる区分」を落とす', () => {
    // Arrange
    const withMealType = {
      ...oldData,
      mealTemplates: [{ id: 1, name: 'いつもの朝食', mealType: 'breakfast', order: 1, items: [] }],
    } as unknown as Parameters<typeof normalizeBackupData>[0]

    // Act
    const [template] = normalizeBackupData(withMealType).mealTemplates

    // Assert
    expect(template?.name).toBe('いつもの朝食')
    expect('mealType' in (template ?? {})).toBe(false)
  })
})

describe('書き出したものを読み戻す', () => {
  /** 全テーブルに1件ずつ入ったデータ。 */
  const fullData = {
    exercises: [],
    workouts: [],
    sets: [],
    templates: [],
    meals: [
      {
        id: 1,
        date: '2026-08-09',
        mealType: 'breakfast',
        foodId: '01088',
        foodName: 'ごはん（白米・炊いた）',
        grams: 180,
        nutrition: { kcal: 281, protein: 4.5, fat: 0.5, carb: 66.8, fiber: 2.7, salt: 0 },
        order: 1,
        recordedAt: '2026-08-09T08:00:00.000Z',
      },
    ],
    customFoods: [
      {
        id: 1,
        name: 'ホエイプロテイン',
        basisGrams: 30,
        nutrition: { kcal: 120, protein: 24, fat: 1.5, carb: 2, fiber: 0, salt: 0.1 },
        isArchived: false,
        createdAt: '2026-08-01T00:00:00.000Z',
      },
    ],
    mealTemplates: [
      {
        id: 1,
        name: 'いつもの朝食',
        order: 1,
        items: [
          {
            foodId: 'custom:1',
            foodName: 'ホエイプロテイン',
            grams: 30,
            nutrition: { kcal: 120, protein: 24, fat: 1.5, carb: 2, fiber: 0, salt: 0.1 },
          },
        ],
      },
    ],
    measurements: [
      {
        id: 1,
        date: '2026-08-09',
        weightKg: 70.5,
        bodyFatPercent: 15,
        muscleMassKg: null,
        visceralFatLevel: null,
        basalMetabolicRateKcal: 1600,
        recordedAt: '2026-08-09T07:00:00.000Z',
      },
    ],
    cardioSessions: [
      {
        id: 1,
        date: '2026-08-09',
        activity: 'running',
        distanceKm: 5,
        durationSec: 1800,
        note: '',
        recordedAt: '2026-08-09T18:00:00.000Z',
      },
    ],
    skippedMeals: [
      { id: 1, date: '2026-08-09', mealType: 'lunch', recordedAt: '2026-08-09T13:00:00.000Z' },
    ],
    settings: null,
  } as unknown as Parameters<typeof createBackupFile>[0]

  test('書き出して読み戻すと、すべての項目が残る', () => {
    // Arrange
    const file = createBackupFile(fullData, '2026-08-09T20:00:00.000Z')

    // Act
    const restored = parseBackup(serializeBackup(file)).data

    // Assert: 読み戻しで落ちる項目があると、復元したときに消える
    expect(restored.meals).toHaveLength(1)
    expect(restored.customFoods).toHaveLength(1)
    expect(restored.mealTemplates).toHaveLength(1)
    expect(restored.measurements).toHaveLength(1)
    expect(restored.cardioSessions).toHaveLength(1)
    expect(restored.skippedMeals).toHaveLength(1)
  })

  test('献立の中身も残る', () => {
    // Arrange & Act
    const file = createBackupFile(fullData, '2026-08-09T20:00:00.000Z')
    const [template] = parseBackup(serializeBackup(file)).data.mealTemplates

    // Assert
    expect(template?.name).toBe('いつもの朝食')
    expect(template?.items).toHaveLength(1)
    expect(template?.items[0]?.foodName).toBe('ホエイプロテイン')
    expect(template?.items[0]?.nutrition.kcal).toBe(120)
  })

  test('マイ食品の栄養価と基準量も残る', () => {
    const file = createBackupFile(fullData, '2026-08-09T20:00:00.000Z')
    const [custom] = parseBackup(serializeBackup(file)).data.customFoods

    expect(custom?.name).toBe('ホエイプロテイン')
    expect(custom?.basisGrams).toBe(30)
    expect(custom?.nutrition.protein).toBe(24)
  })

  test('食事の記録は、記録した時点の栄養価のまま残る', () => {
    const file = createBackupFile(fullData, '2026-08-09T20:00:00.000Z')
    const [meal] = parseBackup(serializeBackup(file)).data.meals

    expect(meal?.foodName).toBe('ごはん（白米・炊いた）')
    expect(meal?.grams).toBe(180)
    expect(meal?.nutrition.kcal).toBe(281)
  })
})

describe('時計から読み込んだランのバックアップ', () => {
  const imported = buildImportedRunFixture()
  const baseData = {
    exercises: [],
    workouts: [],
    sets: [],
    templates: [],
    meals: [],
    customFoods: [],
    mealTemplates: [],
    measurements: [],
    skippedMeals: [],
    settings: null,
  }
  const watchSession = {
    id: 7,
    date: imported.date,
    activity: imported.activity,
    distanceKm: imported.distanceKm,
    durationSec: imported.durationSec,
    intensity: null,
    note: '',
    recordedAt: '2026-11-30T07:00:00.000Z',
    device: imported.device,
  }
  const watchDetail = { sessionId: 7, ...imported.detail }

  test('時計の要約と詳細が、書き出しと読み戻しで残る', () => {
    // Arrange
    const file = createBackupFile(
      { ...baseData, cardioSessions: [watchSession], runDetails: [watchDetail] },
      '2026-11-30T20:00:00.000Z',
    )

    // Act
    const restored = parseBackup(serializeBackup(file)).data

    // Assert
    expect(restored.cardioSessions[0]?.device).toEqual(imported.device)
    expect(restored.runDetails).toEqual([watchDetail])
  })

  test('時計の要約を持たない古い記録は null になり、詳細の無い古いバックアップも読める', () => {
    // Arrange: v13 より前に書き出したファイルには device も runDetails も無い
    const legacy = JSON.stringify({
      app: 'kintore-note',
      version: 1,
      exportedAt: '2026-11-01T00:00:00.000Z',
      data: {
        ...baseData,
        cardioSessions: [
          { id: 1, date: '2026-11-01', activity: 'running', distanceKm: 5, durationSec: 1800, intensity: null, note: '', recordedAt: '2026-11-01T07:00:00.000Z' },
        ],
      },
    })

    // Act
    const restored = parseBackup(legacy).data

    // Assert
    expect(restored.cardioSessions[0]?.device).toBeNull()
    expect(restored.runDetails).toEqual([])
  })

  test('壊れた要約は null にし、対応する記録の無い詳細と形の合わない詳細は捨てる', () => {
    // Arrange
    const data = normalizeBackupData({
      ...baseData,
      cardioSessions: [{ ...watchSession, device: { startedAt: 123 } as unknown as typeof imported.device }],
      runDetails: [
        watchDetail,
        { ...watchDetail, sessionId: 99 },
        { sessionId: 7, splits: 'こわれた' } as unknown as typeof watchDetail,
      ],
    })

    // Assert
    expect(data.cardioSessions[0]?.device).toBeNull()
    expect(data.runDetails).toEqual([watchDetail])
  })

  test('要約のありえない値（心拍 400 など）は、その項目だけ null にする', () => {
    // Arrange
    const data = normalizeBackupData({
      ...baseData,
      cardioSessions: [{ ...watchSession, device: { ...imported.device, avgHeartRate: 400, kcal: -5 } }],
      runDetails: [],
    })

    // Assert
    expect(data.cardioSessions[0]?.device?.avgHeartRate).toBeNull()
    expect(data.cardioSessions[0]?.device?.kcal).toBeNull()
    expect(data.cardioSessions[0]?.device?.vo2max).toBe(imported.device.vo2max)
  })
})
