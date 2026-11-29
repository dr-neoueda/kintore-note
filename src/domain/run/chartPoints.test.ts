import { describe, expect, test } from 'vitest'
import type { RunSample } from './runTypes'
import { MAX_CHART_POINTS, buildPaceAxis, buildRunChartPoints } from './chartPoints'

function sample(timerSec: number, distanceM: number, speedMps: number | null): RunSample {
  return { timerSec, distanceM, speedMps, heartRate: 150, altitudeM: 12.5 }
}

describe('buildRunChartPoints', () => {
  test('距離を km、速度をペース（秒/km）にする', () => {
    // Arrange
    const samples = [sample(0, 0, null), sample(300, 1000, 1000 / 300)]

    // Act
    const points = buildRunChartPoints(samples)

    // Assert
    expect(points).toEqual([
      { km: 0, paceSecPerKm: null, heartRate: 150, altitudeM: 12.5 },
      { km: 1, paceSecPerKm: 300, heartRate: 150, altitudeM: 12.5 },
    ])
  })

  test('立ち止まっている点（1 m/s より遅い）はペースを出さない（軸が極端に伸びるため）', () => {
    // Arrange
    const samples = [sample(0, 0, null), sample(5, 2, 0.4), sample(10, 20, 3)]

    // Act
    const points = buildRunChartPoints(samples)

    // Assert
    expect(points.map((point) => point.paceSecPerKm)).toEqual([null, null, 333])
  })

  test('点が多ければ上限まで間引き、最後の点は必ず残す', () => {
    // Arrange: 2時間ぶん（5秒ごとに 1441 点）
    const samples = Array.from({ length: 1441 }, (_, index) => sample(index * 5, index * 14, 2.8))

    // Act
    const points = buildRunChartPoints(samples)

    // Assert
    expect(points.length).toBeLessThanOrEqual(MAX_CHART_POINTS)
    expect(points.at(-1)?.km).toBeCloseTo(20.16, 3)
    expect(points[0]?.km).toBe(0)
  })

  test('上限より少なければ間引かない', () => {
    // Arrange
    const samples = Array.from({ length: 100 }, (_, index) => sample(index * 5, index * 14, 2.8))

    // Act & Assert
    expect(buildRunChartPoints(samples)).toHaveLength(100)
  })
})

describe('buildPaceAxis', () => {
  function points(paces: readonly (number | null)[]) {
    return paces.map((paceSecPerKm, index) => ({ km: index / 10, paceSecPerKm, heartRate: null, altitudeM: null }))
  }

  test('歩いた区間などの極端な値（上下5%）に軸を引っぱられない', () => {
    // Arrange: ほとんど 5:00〜5:40/km で、5% 未満だけ 16 分/km（歩き）
    const paces = [
      ...Array.from({ length: 96 }, (_, index) => 300 + (index % 41)),
      960, 960, 960, 960,
    ]

    // Act
    const axis = buildPaceAxis(points(paces))

    // Assert
    expect(axis).not.toBeNull()
    const [min, max] = axis?.domain ?? [0, 0]
    expect(min).toBeLessThanOrEqual(300)
    expect(max).toBeGreaterThanOrEqual(340)
    expect(max).toBeLessThan(420)
  })

  test('速い側は切らない（いちばん速く走った区間が枠の端で切れないように）', () => {
    // Arrange: 4% だけ 4:40/km まで上げた（流し）
    const paces = [...Array.from({ length: 96 }, (_, index) => 300 + (index % 41)), 280, 280, 280, 280]

    // Act
    const axis = buildPaceAxis(points(paces))

    // Assert
    expect(axis?.domain[0] ?? Infinity).toBeLessThanOrEqual(280)
  })

  test('目盛りはきりのよい間隔（30秒・1分・2分）で、範囲の中に収まる', () => {
    // Arrange
    const axis = buildPaceAxis(points(Array.from({ length: 100 }, (_, index) => 290 + index)))

    // Act
    const ticks = axis?.ticks ?? []
    const [min, max] = axis?.domain ?? [0, 0]

    // Assert
    expect(ticks.length).toBeGreaterThanOrEqual(2)
    expect(ticks.every((tick) => tick % 30 === 0)).toBe(true)
    expect(ticks.every((tick) => tick >= min && tick <= max)).toBe(true)
  })

  test('範囲の端は 15 秒単位にそろえる', () => {
    // Arrange
    const axis = buildPaceAxis(points(Array.from({ length: 50 }, (_, index) => 301 + index)))

    // Act & Assert
    expect((axis?.domain[0] ?? 1) % 15).toBe(0)
    expect((axis?.domain[1] ?? 1) % 15).toBe(0)
  })

  test('ペースが1つも無ければ null', () => {
    expect(buildPaceAxis(points([null, null]))).toBeNull()
  })

  test('一定のペースでも幅のある軸になる', () => {
    // Arrange
    const axis = buildPaceAxis(points([330, 330, 330]))

    // Act & Assert
    expect((axis?.domain[1] ?? 0) - (axis?.domain[0] ?? 0)).toBeGreaterThanOrEqual(30)
  })
})
