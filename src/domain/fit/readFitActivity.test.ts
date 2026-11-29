import type { FitMessages } from '@garmin/fitsdk'
import { describe, expect, test } from 'vitest'
import { ValidationError } from '../validation'
import { MAX_FIT_RECORDS, readFitActivity } from './readFitActivity'

/**
 * SDK が読んだ後の形を直接組んで、壊れた・欠けた値の扱いを確かめる。
 * 公式の Encoder では作れない形（時刻の無い記録など）のための試験で、
 * 正しいファイルの読み方は decodeFit.test.ts が本物と同じ経路で確かめている。
 */

const START = new Date('2026-11-29T21:00:00Z')

function at(sec: number): Date {
  return new Date(START.getTime() + sec * 1000)
}

function messages(overrides: Record<string, unknown> = {}): FitMessages {
  return {
    fileIdMesgs: [{ type: 'activity', productName: 'Suunto Run' }],
    sessionMesgs: [
      { startTime: START, sport: 'running', totalDistance: 1000, totalTimerTime: 300, totalElapsedTime: 300 },
    ],
    recordMesgs: [
      { timestamp: at(0), distance: 0 },
      { timestamp: at(300), distance: 1000 },
    ],
    ...overrides,
  } as unknown as FitMessages
}

describe('readFitActivity: 欠けた値', () => {
  test('session に開始時刻が無ければ、最初の記録の時刻を使う', () => {
    // Arrange
    const input = messages({
      sessionMesgs: [{ sport: 'running', totalDistance: 1000, totalTimerTime: 300 }],
      recordMesgs: [{ timestamp: at(5) }, { timestamp: at(300) }],
    })

    // Act & Assert
    expect(readFitActivity(input).startedAt).toEqual(at(5))
  })

  test('開始時刻がどこにも無ければ断る', () => {
    // Arrange
    const input = messages({ sessionMesgs: [{ sport: 'running' }], recordMesgs: [] })

    // Act & Assert
    expect(() => readFitActivity(input)).toThrow(/開始時刻が読み取れません/)
  })

  test('session が無ければ断る', () => {
    expect(() => readFitActivity(messages({ sessionMesgs: [] }))).toThrow(ValidationError)
    expect(() => readFitActivity(messages({ sessionMesgs: [] }))).toThrow(/要約が見つかりません/)
  })

  test('時刻の無い記録・開始時刻の無いラップは外す', () => {
    // Arrange
    const input = messages({
      recordMesgs: [{ timestamp: at(0), distance: 0 }, { distance: 500 }, { timestamp: at(300), distance: 1000 }],
      lapMesgs: [
        { startTime: START, totalTimerTime: 300, totalDistance: 1000, lapTrigger: 'manual' },
        { totalTimerTime: 10, totalDistance: 30 },
      ],
    })

    // Act
    const activity = readFitActivity(input)

    // Assert
    expect(activity.records).toHaveLength(2)
    expect(activity.laps).toEqual([
      { startTimeMs: START.getTime(), timerSec: 300, distanceM: 1000, avgHeartRate: null, trigger: 'manual' },
    ])
  })

  test('sport が無ければ generic（取り込みの側で断られる）', () => {
    // Arrange
    const input = messages({ sessionMesgs: [{ startTime: START, totalDistance: 1000 }] })

    // Act & Assert
    expect(readFitActivity(input).sport).toBe('generic')
  })
})

describe('readFitActivity: タイマーと時差', () => {
  test('stopAll も停止として読み、タイマー以外の出来事は無視する', () => {
    // Arrange
    const input = messages({
      eventMesgs: [
        { timestamp: at(0), event: 'timer', eventType: 'start' },
        { timestamp: at(100), event: 'lap', eventType: 'stop' },
        { timestamp: at(150), event: 'timer', eventType: 'stopAll' },
        { timestamp: at(160), event: 'timer', eventType: 'marker' },
        { event: 'timer', eventType: 'start' },
      ],
    })

    // Act & Assert
    expect(readFitActivity(input).timerEvents).toEqual([
      { timeMs: START.getTime(), isRunning: true },
      { timeMs: at(150).getTime(), isRunning: false },
    ])
  })

  test('ありえない時差（±14時間を超える）は null', () => {
    // Arrange: localTimestamp が UTC から 20時間ずれている
    const end = at(300)
    const fitSeconds = end.getTime() / 1000 - 631065600
    const input = messages({ activityMesgs: [{ timestamp: end, localTimestamp: fitSeconds + 20 * 3600 }] })

    // Act & Assert
    expect(readFitActivity(input).utcOffsetSec).toBeNull()
  })

  test('時差は分単位に丸める', () => {
    // Arrange: 9時間と 2 秒（記録の時刻の端数）
    const end = at(300)
    const fitSeconds = end.getTime() / 1000 - 631065600
    const input = messages({ activityMesgs: [{ timestamp: end, localTimestamp: fitSeconds + 9 * 3600 + 2 }] })

    // Act & Assert
    expect(readFitActivity(input).utcOffsetSec).toBe(9 * 3600)
  })

  test('心拍ゾーンが5つでなければ null', () => {
    // Arrange
    const input = messages({
      sessionMesgs: [{ startTime: START, sport: 'running', totalDistance: 1000, timeInHrZone: [10, 20, 30] }],
    })

    // Act & Assert
    expect(readFitActivity(input).hrZoneSec).toBeNull()
  })

  test('位置は緯度と経度の両方がそろったときだけ持つ', () => {
    // Arrange
    const input = messages({
      recordMesgs: [{ timestamp: at(0), positionLat: 2 ** 29 }, { timestamp: at(1), positionLat: 2 ** 29, positionLong: 2 ** 29 }],
    })

    // Act
    const [onlyLat, both] = readFitActivity(input).records

    // Assert
    expect(onlyLat?.latDeg).toBeNull()
    expect(both?.latDeg).toBeCloseTo(45, 10)
    expect(both?.lonDeg).toBeCloseTo(45, 10)
  })
})

describe('readFitActivity: 大きすぎる・長すぎる値', () => {
  test('記録の点が上限を超えるファイルは断る', () => {
    // Arrange
    const records = Array.from({ length: MAX_FIT_RECORDS + 1 }, (_, index) => ({ timestamp: at(index) }))

    // Act & Assert
    expect(() => readFitActivity(messages({ recordMesgs: records }))).toThrow(/点が多すぎます/)
  })

  test('機種名とラップのきっかけは 100 字で切る', () => {
    // Arrange
    const input = messages({
      fileIdMesgs: [{ type: 'activity', productName: 'あ'.repeat(500) }],
      lapMesgs: [{ startTime: START, totalTimerTime: 300, totalDistance: 1000, lapTrigger: 'x'.repeat(500) }],
    })

    // Act
    const activity = readFitActivity(input)

    // Assert
    expect(activity.deviceName).toHaveLength(100)
    expect(activity.laps[0]?.trigger).toHaveLength(100)
  })
})
