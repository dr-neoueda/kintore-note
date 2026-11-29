import { describe, expect, test } from 'vitest'
import { decodeFitActivity } from '../fit/decodeFit'
import type { FitRecordPoint } from '../fit/fitActivity'
import { buildFitFile, buildSteadyRun } from '@/test/fit/buildFitFile'
import { buildRunPoints } from './runTimeline'

const START = new Date('2026-11-29T21:00:00Z')
const T0 = START.getTime()

function record(elapsedSec: number, distanceM: number | null): FitRecordPoint {
  return { timeMs: T0 + elapsedSec * 1000, distanceM, speedMps: null, heartRate: null, altitudeM: null, latDeg: null, lonDeg: null }
}

describe('buildRunPoints', () => {
  test('止めずに走った記録は、経過秒がそのままタイマー秒になる', () => {
    // Arrange
    const activity = decodeFitActivity(
      buildFitFile(buildSteadyRun({ startTime: START, distanceKm: 1, paceSecPerKm: 300 })),
    )

    // Act
    const points = buildRunPoints(activity)

    // Assert
    expect(points).toHaveLength(301)
    expect(points[0]?.timerSec).toBe(0)
    expect(points.at(-1)?.timerSec).toBe(300)
    expect(points.at(-1)?.distanceM).toBeCloseTo(1000, 1)
  })

  test('止めていた間の点は外し、再開後は止めた時刻から数え直す', () => {
    // Arrange: 100〜160 秒に止めた
    const activity = decodeFitActivity(
      buildFitFile(
        buildSteadyRun({ startTime: START, distanceKm: 1, paceSecPerKm: 300, pauses: [{ fromSec: 100, toSec: 160 }] }),
      ),
    )

    // Act
    const points = buildRunPoints(activity)

    // Assert
    expect(points.at(-1)?.timerSec).toBe(300)
    const timerSeconds = points.map((point) => point.timerSec)
    expect(new Set(timerSeconds).size).toBe(timerSeconds.length)
    expect(points.every((point, index) => index === 0 || point.timerSec > (points[index - 1]?.timerSec ?? -1))).toBe(true)
  })

  test('タイマーの記録が無ければ、最初の点から全部を走っていたとみなす', () => {
    // Arrange
    const records = [record(10, 0), record(11, 3), record(12, 6)]

    // Act
    const points = buildRunPoints({ records, timerEvents: [] })

    // Assert
    expect(points.map((point) => point.timerSec)).toEqual([0, 1, 2])
  })

  test('停止の記録しか無ければ（開始が欠けている）、最初の点から走っていたとみなす', () => {
    // Arrange
    const records = [record(0, 0), record(1, 3), record(2, 6)]
    const timerEvents = [{ timeMs: T0 + 2000, isRunning: false }]

    // Act
    const points = buildRunPoints({ records, timerEvents })

    // Assert
    expect(points.map((point) => point.timerSec)).toEqual([0, 1, 2])
  })

  test('開始より前と終了より後の点は外す', () => {
    // Arrange
    const records = [record(0, 0), record(5, 0), record(6, 3), record(7, 6), record(9, 6)]
    const timerEvents = [
      { timeMs: T0 + 5000, isRunning: true },
      { timeMs: T0 + 7000, isRunning: false },
    ]

    // Act
    const points = buildRunPoints({ records, timerEvents })

    // Assert
    expect(points.map((point) => point.timerSec)).toEqual([0, 1, 2])
  })

  test('距離の抜けは直前の値で埋め、GPS の補正で距離が戻っても減らさない', () => {
    // Arrange
    const records = [record(0, 0), record(1, null), record(2, 10), record(3, 8), record(4, 14)]

    // Act
    const points = buildRunPoints({ records, timerEvents: [] })

    // Assert
    expect(points.map((point) => point.distanceM)).toEqual([0, 0, 10, 10, 14])
  })

  test('最初の点に距離が無ければ 0 から始める', () => {
    // Arrange
    const records = [record(0, null), record(1, 3)]

    // Act
    const points = buildRunPoints({ records, timerEvents: [] })

    // Assert
    expect(points.map((point) => point.distanceM)).toEqual([0, 3])
  })
})
