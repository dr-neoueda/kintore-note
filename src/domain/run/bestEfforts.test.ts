import { describe, expect, test } from 'vitest'
import { pointsFromSegments } from '@/test/fit/runPoints'
import { findBestEffortSec, findBestEfforts } from './bestEfforts'
import type { RunPoint } from './runTimeline'

describe('findBestEffortSec', () => {
  test('一定のペースなら、距離 × ペース', () => {
    // Arrange: 12 km を 6:00/km
    const points = pointsFromSegments([{ distanceM: 12000, paceSecPerKm: 360 }])

    // Act & Assert
    expect(findBestEffortSec(points, 1000)).toBe(360)
    expect(findBestEffortSec(points, 5000)).toBe(1800)
    expect(findBestEffortSec(points, 10000)).toBe(3600)
  })

  test('1 km の区切りをまたいだ最速区間も見つける', () => {
    // Arrange: 1.5〜2.5 km だけ 5:00/km、ほかは 6:40/km
    const points = pointsFromSegments([
      { distanceM: 1500, paceSecPerKm: 400 },
      { distanceM: 1000, paceSecPerKm: 300 },
      { distanceM: 1500, paceSecPerKm: 400 },
    ])

    // Act & Assert
    expect(findBestEffortSec(points, 1000)).toBe(300)
  })

  test('その距離を走っていなければ null', () => {
    // Arrange
    const points = pointsFromSegments([{ distanceM: 4999, paceSecPerKm: 300 }])

    // Act & Assert
    expect(findBestEffortSec(points, 5000)).toBeNull()
  })

  test('GPS の飛びでありえない速さになった区間は数えない', () => {
    // Arrange: 2 km を 6:00/km で走る途中、2秒で 900 m 進んだことになっている
    const steady = pointsFromSegments([{ distanceM: 2000, paceSecPerKm: 360 }])
    const jumpIndex = 300
    const points: RunPoint[] = steady.map((point, index) =>
      index >= jumpIndex ? { ...point, distanceM: point.distanceM + 900 } : point,
    )

    // Act
    const best = findBestEffortSec(points, 1000)

    // Assert: 飛びを含む区間（200 秒前後）は捨て、まともな区間だけで見る
    expect(best).not.toBeNull()
    expect(best ?? 0).toBeGreaterThanOrEqual(120)
  })

  test('点が無ければ null', () => {
    expect(findBestEffortSec([], 1000)).toBeNull()
  })
})

describe('findBestEfforts', () => {
  test('1 km・5 km・10 km をまとめて出す。走っていない距離は null', () => {
    // Arrange
    const points = pointsFromSegments([{ distanceM: 6000, paceSecPerKm: 330 }])

    // Act
    const efforts = findBestEfforts(points)

    // Assert
    expect(efforts).toEqual({ '1k': 330, '5k': 1650, '10k': null })
  })
})
