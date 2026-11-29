import { Decoder, Stream } from '@garmin/fitsdk'
import { describe, expect, test } from 'vitest'
import { buildFitFile, buildSteadyRun } from './buildFitFile'

/** 試験用の FIT が、本物の Suunto のファイルと同じ形で読めることを確かめる。 */
describe('buildFitFile', () => {
  test('公式 SDK で読むと、Suunto と同じ開発者フィールドの名前と値が出る', () => {
    // Arrange
    const fixture = buildSteadyRun({
      startTime: new Date('2026-11-29T21:00:00Z'),
      distanceKm: 2,
      paceSecPerKm: 360,
      developer: { recoveryTimeSec: 55980, peakEpoc: 32.7, vo2max: 54.8, feeling: 4 },
    })

    // Act
    const decoder = new Decoder(Stream.fromByteArray(buildFitFile(fixture)))
    const integrity = decoder.checkIntegrity()
    const { messages, errors } = decoder.read()

    // Assert
    expect(integrity).toBe(true)
    expect(errors).toEqual([])
    const names = (messages.fieldDescriptionMesgs ?? []).map((field) => field.fieldName)
    expect(names).toEqual(['feeling', 'recovery_time', 'peak_epoc', 'estimated_vo2_max'])
    const session = messages.sessionMesgs?.[0]
    expect(session?.developerFields).toEqual({ 0: 4, 1: 55980, 2: expect.closeTo(32.7, 4), 3: expect.closeTo(54.8, 4) })
    expect(session?.sport).toBe('running')
    expect(session?.totalDistance).toBe(2000)
    expect(session?.timeInHrZone).toEqual([60, 600, 900, 240, 30])
    expect(messages.lapMesgs?.[0]?.lapTrigger).toBe('distance')
    expect(messages.recordMesgs?.length).toBe(721)
  })

  test('現地時刻と UTC の差が activity に入る', () => {
    // Arrange
    const fixture = buildSteadyRun({
      startTime: new Date('2026-11-29T21:00:00Z'),
      distanceKm: 1,
      paceSecPerKm: 300,
      utcOffsetSec: 9 * 3600,
    })

    // Act
    const { messages } = new Decoder(Stream.fromByteArray(buildFitFile(fixture))).read()

    // Assert
    const timestamp = messages.activityMesgs?.[0]?.timestamp
    const localTimestamp = messages.activityMesgs?.[0]?.localTimestamp
    if (!(timestamp instanceof Date) || typeof localTimestamp !== 'number') {
      throw new Error('activity に時刻が入っていません')
    }
    expect(localTimestamp + 631065600 - timestamp.getTime() / 1000).toBe(9 * 3600)
  })
})
