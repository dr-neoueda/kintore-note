import { describe, expect, test } from 'vitest'
import { pointsFromSegments } from '@/test/fit/runPoints'
import { buildKmSplits } from './splits'

describe('buildKmSplits', () => {
  test('1 km ごとの時間と、最後の端数', () => {
    // Arrange: 2.5 km を 6:00/km
    const points = pointsFromSegments([{ distanceM: 2500, paceSecPerKm: 360, heartRate: 150 }])

    // Act
    const splits = buildKmSplits(points)

    // Assert
    expect(splits.map((split) => split.distanceM)).toEqual([1000, 1000, 500])
    expect(splits.map((split) => Math.round(split.timerSec))).toEqual([360, 360, 180])
  })

  test('区間ごとの平均心拍', () => {
    // Arrange
    const points = pointsFromSegments([
      { distanceM: 1000, paceSecPerKm: 360, heartRate: 140 },
      { distanceM: 1000, paceSecPerKm: 300, heartRate: 160 },
    ])

    // Act
    const splits = buildKmSplits(points)

    // Assert
    expect(splits.map((split) => split.avgHeartRate)).toEqual([140, 160])
    expect(splits.map((split) => Math.round(split.timerSec))).toEqual([360, 300])
  })

  test('10 m に満たない端数は区間にしない', () => {
    // Arrange
    const points = pointsFromSegments([{ distanceM: 1005, paceSecPerKm: 300 }])

    // Act & Assert
    expect(buildKmSplits(points)).toHaveLength(1)
  })

  test('心拍が無ければ null', () => {
    // Arrange
    const points = pointsFromSegments([{ distanceM: 1000, paceSecPerKm: 300 }])

    // Act & Assert
    expect(buildKmSplits(points)[0]?.avgHeartRate).toBeNull()
  })

  test('点が無ければ空', () => {
    expect(buildKmSplits([])).toEqual([])
  })
})
