import { describe, expect, test } from 'vitest'
import { pointsFromSegments } from '@/test/fit/runPoints'
import { calcMetersPerBeat } from './efficiency'

describe('calcMetersPerBeat', () => {
  test('速度（m/分）÷ 心拍（拍/分）', () => {
    // Arrange: 5:00/km（200 m/分）を心拍 160 で 3 km
    const points = pointsFromSegments([{ distanceM: 3000, paceSecPerKm: 300, heartRate: 160 }])

    // Act & Assert: 200 / 160 = 1.25
    expect(calcMetersPerBeat(points)).toBeCloseTo(1.25, 3)
  })

  test('走り始めの5分は数えない（心拍が上がりきっていないため）', () => {
    // Arrange: 最初の 1 km（5分）は心拍 110、そのあとは 160
    const points = pointsFromSegments([
      { distanceM: 1000, paceSecPerKm: 300, heartRate: 110 },
      { distanceM: 2000, paceSecPerKm: 300, heartRate: 160 },
    ])

    // Act & Assert
    expect(calcMetersPerBeat(points)).toBeCloseTo(1.25, 2)
  })

  test('立ち止まっている点（11分/km より遅い）は数えない', () => {
    // Arrange: 信号待ちの 30 m を 20分/km で歩き、心拍は 150
    const points = pointsFromSegments([
      { distanceM: 1500, paceSecPerKm: 300, heartRate: 160 },
      { distanceM: 30, paceSecPerKm: 1200, heartRate: 150 },
      { distanceM: 1500, paceSecPerKm: 300, heartRate: 160 },
    ])

    // Act & Assert
    expect(calcMetersPerBeat(points)).toBeCloseTo(1.25, 2)
  })

  test('心拍が無ければ null', () => {
    // Arrange
    const points = pointsFromSegments([{ distanceM: 3000, paceSecPerKm: 300 }])

    // Act & Assert
    expect(calcMetersPerBeat(points)).toBeNull()
  })

  test('数える点が1分に満たなければ null', () => {
    // Arrange: 5分30秒だけ走った（走り始めの5分を除くと30秒しか残らない）
    const points = pointsFromSegments([{ distanceM: 1100, paceSecPerKm: 300, heartRate: 160 }])

    // Act & Assert
    expect(calcMetersPerBeat(points)).toBeNull()
  })
})
