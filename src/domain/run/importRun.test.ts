import { describe, expect, test } from 'vitest'
import { buildFitFile, buildSteadyRun, type SteadyRunOptions } from '@/test/fit/buildFitFile'
import { decodeFitActivity } from '../fit/decodeFit'
import { ValidationError } from '../validation'
import { buildImportedRun } from './importRun'

const START = new Date('2026-11-29T21:00:00Z')

function importSteady(options: Partial<SteadyRunOptions> = {}, fallbackUtcOffsetSec = 0) {
  const fit = decodeFitActivity(
    buildFitFile(
      buildSteadyRun({ startTime: START, distanceKm: 6, paceSecPerKm: 330, heartRate: 152, ...options }),
    ),
  )
  return buildImportedRun(fit, { fallbackUtcOffsetSec })
}

describe('buildImportedRun: 記録の値', () => {
  test('距離（km）と、停止を除いた時間（秒）', () => {
    // Arrange & Act: 6 km を 5:30/km、途中 2 分止めた
    const run = importSteady({ pauses: [{ fromSec: 600, toSec: 720 }] })

    // Assert
    expect(run.distanceKm).toBe(6)
    expect(run.durationSec).toBe(1980)
    expect(run.device.elapsedSec).toBe(2100)
  })

  test('距離は 10 m 単位（小数2桁）に丸める', () => {
    // Arrange & Act
    const run = importSteady({ distanceKm: 5.2345 })

    // Assert
    expect(run.distanceKm).toBe(5.23)
  })

  test('日付は走った場所の現地時刻で決める', () => {
    // Arrange & Act: 21:00Z は日本時間で翌日の 6:00
    const inJapan = importSteady({ utcOffsetSec: 9 * 3600 })
    const inLondon = importSteady({ utcOffsetSec: 0 })

    // Assert
    expect(inJapan.date).toBe('2026-11-30')
    expect(inLondon.date).toBe('2026-11-29')
  })

  test('ファイルに現地時刻が無ければ、端末の時差を使う', () => {
    // Arrange & Act
    const withJapanDevice = importSteady({ utcOffsetSec: null }, 9 * 3600)

    // Assert
    expect(withJapanDevice.date).toBe('2026-11-30')
  })
})

describe('buildImportedRun: 種目', () => {
  test.each([
    ['running', undefined, 'running'],
    ['running', 'trail', 'running'],
    ['running', 'treadmill', 'running'],
    ['walking', undefined, 'walking'],
    ['hiking', undefined, 'walking'],
    ['cycling', 'road', 'cycling'],
  ] as const)('%s（%s）は %s として記録する', (sport, subSport, expected) => {
    // Arrange & Act
    const run = importSteady({ sport, ...(subSport !== undefined ? { subSport } : {}) })

    // Assert
    expect(run.activity).toBe(expected)
  })

  test('ほかの種目（水泳など）は読み込まない', () => {
    expect(() => importSteady({ sport: 'swimming' })).toThrow(ValidationError)
    expect(() => importSteady({ sport: 'swimming' })).toThrow(/ランニング・ウォーキング・バイク/)
  })
})

describe('buildImportedRun: 時計の値', () => {
  test('kcal・心拍・獲得標高・トレーニング効果・心拍ゾーン・機種名をそのまま持つ', () => {
    // Arrange & Act
    const run = importSteady({ kcal: 512 })

    // Assert
    expect(run.device).toMatchObject({
      startedAt: '2026-11-29T21:00:00.000Z',
      deviceName: 'Suunto Run',
      kcal: 512,
      avgHeartRate: 152,
      maxHeartRate: 167,
      ascentM: 12,
      hrZoneSec: [60, 600, 900, 240, 30],
    })
    expect(run.device.trainingEffect).toBeCloseTo(2.9, 5)
  })

  test('Suunto の回復時間・VO2max・気分', () => {
    // Arrange & Act
    const run = importSteady({ developer: { recoveryTimeSec: 55980, vo2max: 54.8, feeling: 4 } })

    // Assert
    expect(run.device.recoveryTimeSec).toBe(55980)
    expect(run.device.vo2max).toBeCloseTo(54.8, 4)
    expect(run.device.feeling).toBe(4)
  })

  test('ランニングは最速区間と1拍あたりの距離を出す', () => {
    // Arrange & Act: 5:30/km で心拍 152 ⇒ 181.8 m/分 ÷ 152 = 1.196
    const run = importSteady()

    // Assert
    expect(run.device.bestEfforts).toEqual({ '1k': 330, '5k': 1650, '10k': null })
    expect(run.device.metersPerBeat).toBeCloseTo(1.196, 2)
  })

  test('ウォーキングとバイクは最速区間も1拍あたりの距離も出さない', () => {
    // Arrange & Act
    const walk = importSteady({ sport: 'walking' })
    const ride = importSteady({ sport: 'cycling' })

    // Assert
    expect(walk.device.bestEfforts).toEqual({ '1k': null, '5k': null, '10k': null })
    expect(walk.device.metersPerBeat).toBeNull()
    expect(ride.device.metersPerBeat).toBeNull()
  })
})

describe('buildImportedRun: 詳細', () => {
  test('1 km ごとの区間・時計のラップ・グラフの点・コースを持つ', () => {
    // Arrange & Act
    const run = importSteady()

    // Assert
    expect(run.detail.splits).toHaveLength(6)
    expect(run.detail.laps).toHaveLength(6)
    expect(run.detail.laps[0]).toMatchObject({ distanceM: 1000, trigger: 'distance' })
    expect(run.detail.samples.length).toBe(Math.floor(1980 / 5) + 1)
    expect(run.detail.route.length).toBeGreaterThan(300)
  })
})

describe('buildImportedRun: 読み込めない記録', () => {
  test('距離が 0 の記録', () => {
    // Arrange
    const fixture = buildSteadyRun({ startTime: START, distanceKm: 1, paceSecPerKm: 300 })
    const fit = decodeFitActivity(
      buildFitFile({ ...fixture, session: { ...fixture.session, totalDistanceM: 0 } }),
    )

    // Act & Assert
    expect(() => buildImportedRun(fit)).toThrow(/距離が記録されていません/)
  })

  test('時間が 0 の記録', () => {
    // Arrange
    const fixture = buildSteadyRun({ startTime: START, distanceKm: 1, paceSecPerKm: 300 })
    const fit = decodeFitActivity(
      buildFitFile({ ...fixture, session: { ...fixture.session, totalTimerSec: 0 } }),
    )

    // Act & Assert
    expect(() => buildImportedRun(fit)).toThrow(/時間が記録されていません/)
  })
})

describe('buildImportedRun: 壊れた・細工されたファイル（重い計算の前に断る）', () => {
  function steadyFit() {
    return decodeFitActivity(
      buildFitFile(buildSteadyRun({ startTime: START, distanceKm: 1, paceSecPerKm: 300 })),
    )
  }

  test('距離が 500 km を超える記録', () => {
    // Arrange
    const fit = { ...steadyFit(), totalDistanceM: 600_000 }

    // Act & Assert
    expect(() => buildImportedRun(fit)).toThrow(/500 km/)
  })

  test('時間が 24 時間を超える記録', () => {
    // Arrange
    const fit = { ...steadyFit(), totalTimerSec: 25 * 3600 }

    // Act & Assert
    expect(() => buildImportedRun(fit)).toThrow(/24 時間/)
  })

  test('記録の時刻が 24 時間を超えて離れている（要約は短いのに、点が何日分にも広がる）', () => {
    // Arrange: タイマーの記録を外し、最後の点だけ 3 日後に置く（全部の点が「走っている間」に入る）。
    // 何十年も離すと、修正前のコードでは間引きの点が億を超えて試験そのものが固まるため 3 日にする
    const fit = steadyFit()
    const last = fit.records[fit.records.length - 1]
    const far = { ...last, timeMs: START.getTime() + 3 * 24 * 3600 * 1000, distanceM: 1000 }
    const tampered = {
      ...fit,
      timerEvents: [],
      records: [...fit.records.slice(0, -1), far] as typeof fit.records,
    }

    // Act & Assert
    expect(() => buildImportedRun(tampered)).toThrow(/壊れて/)
  })

  test('点の距離だけがありえない大きさ', () => {
    // Arrange
    const fit = steadyFit()
    const last = fit.records[fit.records.length - 1]
    const far = { ...last, distanceM: 40_000_000 }
    const tampered = { ...fit, records: [...fit.records.slice(0, -1), far] as typeof fit.records }

    // Act & Assert
    expect(() => buildImportedRun(tampered)).toThrow(/壊れて/)
  })
})
