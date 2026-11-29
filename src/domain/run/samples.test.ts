import { describe, expect, test } from 'vitest'
import { pointsFromSegments } from '@/test/fit/runPoints'
import type { RunPoint } from './runTimeline'
import { SAMPLE_INTERVAL_SEC, buildRoute, downsampleRun } from './samples'

describe('downsampleRun', () => {
  test('5秒ごとに間引き、最初と最後の点を必ず含む', () => {
    // Arrange: 10分ちょうど（3 km を 3:20/km）
    const points = pointsFromSegments([{ distanceM: 3000, paceSecPerKm: 200, heartRate: 170 }])

    // Act
    const samples = downsampleRun(points)

    // Assert
    expect(SAMPLE_INTERVAL_SEC).toBe(5)
    expect(samples).toHaveLength(121)
    expect(samples[0]?.timerSec).toBe(0)
    expect(samples.at(-1)?.timerSec).toBe(600)
    expect(samples.at(-1)?.distanceM).toBeCloseTo(3000, 1)
  })

  test('速度は直近30秒の平均（距離の差から出す）', () => {
    // Arrange: 1 km を 6:00/km、続けて 1 km を 4:00/km
    const points = pointsFromSegments([
      { distanceM: 1000, paceSecPerKm: 360 },
      { distanceM: 1000, paceSecPerKm: 240 },
    ])

    // Act
    const samples = downsampleRun(points)

    // Assert
    const atSec = (sec: number) => samples.find((sample) => sample.timerSec === sec)
    expect(atSec(300)?.speedMps).toBeCloseTo(1000 / 360, 3)
    expect(atSec(500)?.speedMps).toBeCloseTo(1000 / 240, 3)
    expect(atSec(0)?.speedMps).toBeNull()
  })

  test('心拍は区間の平均。心拍が無い区間は null', () => {
    // Arrange
    const points = pointsFromSegments([{ distanceM: 300, paceSecPerKm: 300 }])

    // Act
    const samples = downsampleRun(points)

    // Assert
    expect(samples.every((sample) => sample.heartRate === null)).toBe(true)
  })

  test('点が無ければ空', () => {
    expect(downsampleRun([])).toEqual([])
  })
})

describe('buildRoute', () => {
  function withPosition(points: readonly RunPoint[]): RunPoint[] {
    return points.map((point) => ({
      ...point,
      latDeg: 35.6812345678,
      lonDeg: 139.767 + point.distanceM / 90_000,
    }))
  }

  test('5秒ごとの位置を、小数5桁（約1 m）に丸めて持つ', () => {
    // Arrange: 100 秒ぶん
    const points = withPosition(pointsFromSegments([{ distanceM: 500, paceSecPerKm: 200 }]))

    // Act
    const route = buildRoute(points)

    // Assert
    expect(route).toHaveLength(21)
    expect(route[0]).toEqual({ latDeg: 35.68123, lonDeg: 139.767 })
  })

  test('位置の無い点は飛ばす（GPS を使わない記録は空になる）', () => {
    // Arrange
    const points = pointsFromSegments([{ distanceM: 500, paceSecPerKm: 200 }])

    // Act & Assert
    expect(buildRoute(points)).toEqual([])
  })
})
