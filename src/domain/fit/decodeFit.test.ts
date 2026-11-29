import { describe, expect, test } from 'vitest'
import { buildFitFile, buildSteadyRun, type FitFixture } from '@/test/fit/buildFitFile'
import { ValidationError } from '../validation'
import { MAX_FIT_FILE_BYTES, decodeFitActivity } from './decodeFit'

const START = new Date('2026-11-29T21:00:00Z')

function steady(overrides: Partial<FitFixture> = {}): FitFixture {
  return {
    ...buildSteadyRun({ startTime: START, distanceKm: 2, paceSecPerKm: 360, heartRate: 148 }),
    ...overrides,
  }
}

describe('decodeFitActivity: 要約', () => {
  test('距離・時間・心拍・獲得標高・kcal・トレーニング効果・心拍ゾーンを読む', () => {
    // Arrange
    const bytes = buildFitFile(steady())

    // Act
    const activity = decodeFitActivity(bytes)

    // Assert
    expect(activity.sport).toBe('running')
    expect(activity.deviceName).toBe('Suunto Run')
    expect(activity.startedAt.toISOString()).toBe('2026-11-29T21:00:00.000Z')
    expect(activity.totalDistanceM).toBe(2000)
    expect(activity.totalTimerSec).toBe(720)
    expect(activity.totalElapsedSec).toBe(720)
    expect(activity.kcal).toBe(420)
    expect(activity.avgHeartRate).toBe(148)
    expect(activity.maxHeartRate).toBe(163)
    expect(activity.ascentM).toBe(12)
    expect(activity.trainingEffect).toBeCloseTo(2.9, 5)
    expect(activity.hrZoneSec).toEqual([60, 600, 900, 240, 30])
  })

  test('現地時刻との差を読む。無ければ null', () => {
    // Arrange
    const withOffset = buildFitFile(steady({ utcOffsetSec: 9 * 3600 }))
    const withoutOffset = buildFitFile(steady({ utcOffsetSec: null }))

    // Act & Assert
    expect(decodeFitActivity(withOffset).utcOffsetSec).toBe(9 * 3600)
    expect(decodeFitActivity(withoutOffset).utcOffsetSec).toBeNull()
  })

  test('細目（trail など）を読む', () => {
    // Arrange
    const bytes = buildFitFile(steady({ subSport: 'trail' }))

    // Act & Assert
    expect(decodeFitActivity(bytes).subSport).toBe('trail')
  })
})

describe('decodeFitActivity: Suunto の開発者フィールド', () => {
  test('回復時間・VO2max・気分を名前で引く', () => {
    // Arrange
    const bytes = buildFitFile(
      steady({ developer: { recoveryTimeSec: 55980, vo2max: 54.8, peakEpoc: 32.7, feeling: 4 } }),
    )

    // Act
    const activity = decodeFitActivity(bytes)

    // Assert
    expect(activity.recoveryTimeSec).toBe(55980)
    expect(activity.vo2max).toBeCloseTo(54.8, 4)
    expect(activity.feeling).toBe(4)
  })

  test('一部だけ入っていても、番号の並びではなく名前で正しく引く', () => {
    // Arrange: feeling と peak_epoc が無いと、SDK の付ける番号（key）が詰まって変わる
    const bytes = buildFitFile(steady({ developer: { recoveryTimeSec: 38400, vo2max: 51.2 } }))

    // Act
    const activity = decodeFitActivity(bytes)

    // Assert
    expect(activity.recoveryTimeSec).toBe(38400)
    expect(activity.vo2max).toBeCloseTo(51.2, 4)
    expect(activity.feeling).toBeNull()
  })

  test('古い機種（9 Baro など）が 10 倍の整数で書いた値は、倍率を戻して読む', () => {
    // Arrange: 実物の 9 Baro は VO2max 53.0 を 530（scale 10）と書く
    const bytes = buildFitFile(
      steady({ developer: { vo2max: 53, peakEpoc: 71.8, recoveryTimeSec: 38400 }, developerEncoding: 'scaled' }),
    )

    // Act
    const activity = decodeFitActivity(bytes)

    // Assert
    expect(activity.vo2max).toBeCloseTo(53, 5)
    expect(activity.recoveryTimeSec).toBe(38400)
  })

  test('開発者フィールドが無ければすべて null', () => {
    // Arrange
    const bytes = buildFitFile(steady())

    // Act
    const activity = decodeFitActivity(bytes)

    // Assert
    expect(activity.recoveryTimeSec).toBeNull()
    expect(activity.vo2max).toBeNull()
    expect(activity.feeling).toBeNull()
  })

  test('ありえない値は null にする（気分は1〜5、VO2max は 10〜100）', () => {
    // Arrange
    const bytes = buildFitFile(steady({ developer: { feeling: 9, vo2max: 250 } }))

    // Act
    const activity = decodeFitActivity(bytes)

    // Assert
    expect(activity.feeling).toBeNull()
    expect(activity.vo2max).toBeNull()
  })
})

describe('decodeFitActivity: 1秒ごとの記録・タイマー・ラップ', () => {
  test('位置を度に直し、距離・速度・心拍・標高を読む', () => {
    // Arrange
    const bytes = buildFitFile(steady())

    // Act
    const activity = decodeFitActivity(bytes)

    // Assert
    expect(activity.records).toHaveLength(721)
    const point = activity.records[100]
    expect(point?.timeMs).toBe(START.getTime() + 100_000)
    expect(point?.distanceM).toBeCloseTo(277.78, 1)
    expect(point?.speedMps).toBeCloseTo(2.778, 3)
    expect(point?.heartRate).toBe(148)
    expect(point?.latDeg).toBeCloseTo(35.681, 5)
    expect(point?.lonDeg).toBeGreaterThan(139.767)
  })

  test('一時停止はタイマーの停止と再開として読む', () => {
    // Arrange
    const fixture = buildSteadyRun({
      startTime: START,
      distanceKm: 1,
      paceSecPerKm: 300,
      pauses: [{ fromSec: 100, toSec: 160 }],
    })

    // Act
    const activity = decodeFitActivity(buildFitFile(fixture))

    // Assert
    expect(activity.timerEvents.map((event) => event.isRunning)).toEqual([true, false, true, false])
    expect(activity.timerEvents[1]?.timeMs).toBe(START.getTime() + 100_000)
    expect(activity.totalTimerSec).toBe(300)
    expect(activity.totalElapsedSec).toBe(360)
  })

  test('ラップの距離・時間・きっかけを読む', () => {
    // Arrange
    const bytes = buildFitFile(steady())

    // Act
    const activity = decodeFitActivity(bytes)

    // Assert
    expect(activity.laps).toHaveLength(2)
    expect(activity.laps[0]).toMatchObject({ distanceM: 1000, timerSec: 360, trigger: 'distance' })
    expect(activity.laps[0]?.avgHeartRate).toBe(148)
  })
})

describe('decodeFitActivity: 読み込めないファイル', () => {
  function expectRejected(bytes: Uint8Array, message: RegExp): void {
    expect(() => decodeFitActivity(bytes)).toThrow(ValidationError)
    expect(() => decodeFitActivity(bytes)).toThrow(message)
  }

  test('FIT ではないファイル', () => {
    expectRejected(new TextEncoder().encode('<gpx>not a fit file</gpx>'), /FIT ファイルではありません/)
  })

  test('途中が壊れたファイル', () => {
    // Arrange: 中ほどの1バイトを書き換えると CRC が合わなくなる
    const bytes = buildFitFile(steady())
    const broken = Uint8Array.from(bytes)
    const middle = Math.floor(broken.length / 2)
    broken[middle] = (broken[middle] ?? 0) ^ 0xff

    // Act & Assert
    expectRejected(broken, /壊れています/)
  })

  test('アクティビティではないファイル（コースなど）', () => {
    expectRejected(buildFitFile(steady({ fileType: 'course' })), /運動の記録ではありません/)
  })

  test('複数の種目を含むファイル', () => {
    expectRejected(buildFitFile(steady({ extraSessionCount: 1 })), /複数の種目/)
  })

  test('大きすぎるファイル', () => {
    expectRejected(new Uint8Array(MAX_FIT_FILE_BYTES + 1), /大きすぎます/)
  })

  test('空のファイル', () => {
    expectRejected(new Uint8Array(0), /FIT ファイルではありません/)
  })
})
