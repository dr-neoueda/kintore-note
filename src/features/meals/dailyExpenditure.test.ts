import { describe, test, expect } from 'vitest'
import type {
  BodyMeasurement,
  CardioSession,
  Workout,
  WorkoutId,
  WorkoutSet,
} from '@/domain/types'
import { buildImportedRunFixture } from '@/test/fit/importedRunFixture'
import { buildDailyExpenditure } from './dailyExpenditure'

const workout = (id: number, date: string): Workout => ({
  id,
  date,
  note: '',
  bodyWeightKg: null,
  startedAt: `${date}T10:00:00.000Z`,
  finishedAt: null,
})

const set = (workoutId: number, date: string, minute: number): WorkoutSet => ({
  workoutId,
  exerciseId: 1,
  order: minute,
  weightKg: 10,
  reps: 10,
  rpe: null,
  restSec: null,
  restTargetSec: null,
  isWarmup: false,
  recordedAt: `${date}T10:${String(minute).padStart(2, '0')}:00.000Z`,
})

const cardio = (date: string, distanceKm = 5): CardioSession => ({
  date,
  activity: 'running',
  distanceKm,
  durationSec: 1800,
  intensity: null,
  note: '',
  recordedAt: `${date}T18:00:00.000Z`,
  device: null,
})

const measurement = (
  date: string,
  weightKg: number,
  basalMetabolicRateKcal: number | null = null,
): BodyMeasurement => ({
  date,
  weightKg,
  bodyFatPercent: null,
  muscleMassKg: null,
  visceralFatLevel: null,
  basalMetabolicRateKcal,
  recordedAt: `${date}T07:00:00.000Z`,
})

const build = (params: {
  workouts?: Workout[]
  sets?: [number, WorkoutSet[]][]
  cardioSessions?: CardioSession[]
  measurements?: BodyMeasurement[]
  todayKey?: string
}) =>
  buildDailyExpenditure({
    workouts: params.workouts ?? [],
    setsByWorkoutId: new Map<WorkoutId, WorkoutSet[]>(params.sets ?? []),
    cardioSessions: params.cardioSessions ?? [],
    measurements: params.measurements ?? [],
    todayKey: params.todayKey ?? '2026-08-10',
  })

describe('buildDailyExpenditure', () => {
  test('筋トレと有酸素の消費を、その日の分として合計する', () => {
    // Arrange
    const days = build({
      workouts: [workout(1, '2026-08-10')],
      sets: [[1, [set(1, '2026-08-10', 0), set(1, '2026-08-10', 20)]]],
      cardioSessions: [cardio('2026-08-10')],
      measurements: [measurement('2026-08-10', 70)],
    })

    // Act
    const day = days.get('2026-08-10')

    // Assert
    expect(day?.strengthKcal).toBeGreaterThan(0)
    expect(day?.cardioKcal).toBeGreaterThan(0)
    expect(day?.totalKcal).toBe((day?.strengthKcal ?? 0) + (day?.cardioKcal ?? 0))
  })

  test('基礎代謝があれば合計に含める', () => {
    // Arrange
    const days = build({
      cardioSessions: [cardio('2026-08-10')],
      measurements: [measurement('2026-08-10', 70, 1600)],
    })

    // Act
    const day = days.get('2026-08-10')

    // Assert
    expect(day?.basalKcal).toBe(1600)
    expect(day?.hasBasal).toBe(true)
    expect(day?.totalKcal).toBe(1600 + (day?.cardioKcal ?? 0))
  })

  test('基礎代謝が無ければ運動ぶんだけにする', () => {
    // Arrange & Act
    const day = build({
      cardioSessions: [cardio('2026-08-10')],
      measurements: [measurement('2026-08-10', 70)],
    }).get('2026-08-10')

    // Assert
    expect(day?.hasBasal).toBe(false)
    expect(day?.basalKcal).toBe(0)
  })

  test('その日に測っていなければ、直近の体重を使う', () => {
    // Arrange: 8/1に測って、8/10に走った
    const day = build({
      cardioSessions: [cardio('2026-08-10')],
      measurements: [measurement('2026-08-01', 70, 1600)],
    }).get('2026-08-10')

    // Assert
    expect(day?.cardioKcal).toBeGreaterThan(0)
    expect(day?.basalKcal).toBe(1600)
  })

  test('測定より前の日には、後の測定を使わない', () => {
    // Arrange: 8/10に初めて測った。8/01の消費は出せない
    const day = build({
      cardioSessions: [cardio('2026-08-01')],
      measurements: [measurement('2026-08-10', 70, 1600)],
    }).get('2026-08-01')

    // Assert: 当て推量の数字は出さない
    expect(day?.cardioKcal).toBe(0)
    expect(day?.basalKcal).toBe(0)
  })

  test('時計で記録したランは、体重を測っていなくても時計の kcal を数える', () => {
    // Arrange
    const watchRun: CardioSession = {
      ...cardio('2026-08-10'),
      device: { ...buildImportedRunFixture().device, kcal: 400 },
    }

    // Act
    const day = build({ cardioSessions: [watchRun] }).get('2026-08-10')

    // Assert
    expect(day?.cardioKcal).toBe(400)
    expect(day?.totalKcal).toBe(400)
  })

  test('時計の kcal は体重から推定し直さない', () => {
    // Arrange
    const watchRun: CardioSession = {
      ...cardio('2026-08-10'),
      device: { ...buildImportedRunFixture().device, kcal: 400 },
    }

    // Act
    const day = build({
      cardioSessions: [watchRun],
      measurements: [measurement('2026-08-10', 70)],
    }).get('2026-08-10')

    // Assert
    expect(day?.cardioKcal).toBe(400)
  })

  test('体重を一度も測っていなければ0のままにする', () => {
    const day = build({ cardioSessions: [cardio('2026-08-10')] }).get('2026-08-10')

    expect(day?.totalKcal).toBe(0)
  })

  test('運動していなくても、基礎代謝だけの日を作る', () => {
    // Arrange & Act: 何もしなくても基礎代謝ぶんは消費している
    const day = build({ measurements: [measurement('2026-08-10', 70, 1600)] }).get('2026-08-10')

    // Assert
    expect(day?.totalKcal).toBe(1600)
  })

  test('記録が無ければ空', () => {
    expect(build({}).size).toBe(0)
  })

  test('測っていない日にも、直近の体組成を当てはめる', () => {
    // Arrange: 9日と11日に測り、10日は測っていない
    const days = build({
      measurements: [
        measurement('2026-08-09', 70, 1600),
        measurement('2026-08-11', 69, 1580),
      ],
      todayKey: '2026-08-11',
    })

    // Act
    const skipped = days.get('2026-08-10')

    // Assert: 10日は9日の値を使う
    expect(skipped?.basalKcal).toBe(1600)
    expect(days.get('2026-08-11')?.basalKcal).toBe(1580)
  })

  test('測っていない日も1日も飛ばさずに作る', () => {
    // Arrange: 食べただけの日が抜け落ちると、収支のグラフが飛ぶ
    const days = build({
      measurements: [measurement('2026-08-08', 70, 1600)],
      todayKey: '2026-08-11',
    })

    // Act & Assert: 8〜11日の4日ぶん
    expect([...days.keys()].sort()).toEqual([
      '2026-08-08',
      '2026-08-09',
      '2026-08-10',
      '2026-08-11',
    ])
  })

  test('最初の記録より前の日は作らない', () => {
    // Arrange & Act: 測る前の日は計算できない
    const days = build({
      measurements: [measurement('2026-08-09', 70, 1600)],
      todayKey: '2026-08-11',
    })

    // Assert
    expect(days.has('2026-08-08')).toBe(false)
  })
})
