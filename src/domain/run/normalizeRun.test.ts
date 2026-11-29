import { describe, expect, test } from 'vitest'
import { buildImportedRunFixture } from '@/test/fit/importedRunFixture'
import { normalizeDeviceRunSummary, normalizeRunDetails } from './normalizeRun'

const imported = buildImportedRunFixture()

describe('normalizeDeviceRunSummary', () => {
  test('正しい要約はそのまま通す', () => {
    expect(normalizeDeviceRunSummary(imported.device)).toEqual(imported.device)
  })

  test('オブジェクトでなければ null', () => {
    expect(normalizeDeviceRunSummary(null)).toBeNull()
    expect(normalizeDeviceRunSummary('device')).toBeNull()
    expect(normalizeDeviceRunSummary([imported.device])).toBeNull()
  })

  test('開始時刻が日時として読めなければ null', () => {
    expect(normalizeDeviceRunSummary({ ...imported.device, startedAt: 'きのう' })).toBeNull()
  })

  test('心拍ゾーンが5つでない・負の値を含むなら、その項目だけ null', () => {
    expect(normalizeDeviceRunSummary({ ...imported.device, hrZoneSec: [1, 2, 3] })?.hrZoneSec).toBeNull()
    expect(normalizeDeviceRunSummary({ ...imported.device, hrZoneSec: [1, 2, 3, 4, -5] })?.hrZoneSec).toBeNull()
  })

  test('気分は1〜5の整数だけ。自己ベストの壊れた値は null', () => {
    // Act
    const device = normalizeDeviceRunSummary({
      ...imported.device,
      feeling: 2.5,
      bestEfforts: { '1k': 'はやい', '5k': -1, '10k': 3600 },
    })

    // Assert
    expect(device?.feeling).toBeNull()
    expect(device?.bestEfforts).toEqual({ '1k': null, '5k': null, '10k': 3600 })
  })

  test('自己ベストが無い古い形でも、すべて null で埋める', () => {
    // Arrange
    const { bestEfforts: _dropped, ...withoutBests } = imported.device

    // Act & Assert
    expect(normalizeDeviceRunSummary(withoutBests)?.bestEfforts).toEqual({ '1k': null, '5k': null, '10k': null })
  })

  test('経過時間が読めなければ 0', () => {
    expect(normalizeDeviceRunSummary({ ...imported.device, elapsedSec: 'ながい' })?.elapsedSec).toBe(0)
  })
})

describe('normalizeRunDetails', () => {
  const detail = { sessionId: 3, ...imported.detail }

  test('形の合わない要素だけを外し、ほかは残す', () => {
    // Arrange
    const raw = [
      {
        ...detail,
        splits: [...detail.splits, { distanceM: 'x', timerSec: 1 }],
        laps: [...detail.laps, null],
        samples: [...detail.samples, { timerSec: -1, distanceM: 0 }],
        route: [...detail.route, { latDeg: 95, lonDeg: 0 }],
      },
    ]

    // Act
    const [normalized] = normalizeRunDetails(raw, new Set([3]))

    // Assert
    expect(normalized).toEqual(detail)
  })

  test('配列でない項目がある詳細は丸ごと捨てる', () => {
    expect(normalizeRunDetails([{ ...detail, route: 'こわれた' }], new Set([3]))).toEqual([])
  })

  test('sessionId が数でない・同じ記録の2つ目は捨てる', () => {
    // Arrange
    const raw = [{ ...detail, sessionId: '3' }, detail, { ...detail, splits: [] }]

    // Act
    const result = normalizeRunDetails(raw, new Set([3]))

    // Assert
    expect(result).toEqual([detail])
  })

  test('オブジェクトでない要素は捨てる', () => {
    expect(normalizeRunDetails([null, 'detail', 7], new Set([3]))).toEqual([])
  })
})

describe('normalizeRunDetails: 大きすぎる詳細', () => {
  test('点の数が 24 時間ぶん（5秒ごと）を超える詳細は捨てる', () => {
    // Arrange
    const sample = { timerSec: 0, distanceM: 0, speedMps: null, heartRate: null, altitudeM: null }
    const huge = { sessionId: 3, ...imported.detail, samples: Array.from({ length: 20_000 }, () => sample) }

    // Act & Assert
    expect(normalizeRunDetails([huge], new Set([3]))).toEqual([])
  })

  test('機種名は 100 字で切る', () => {
    expect(normalizeDeviceRunSummary({ ...imported.device, deviceName: 'あ'.repeat(300) })?.deviceName).toHaveLength(100)
  })
})
