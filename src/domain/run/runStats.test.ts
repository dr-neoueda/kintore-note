import { describe, expect, test } from 'vitest'
import { buildImportedRunFixture } from '@/test/fit/importedRunFixture'
import type { CardioActivity } from '../cardio'
import type { CardioSession } from '../types'
import type { BestEfforts, DeviceRunSummary } from './runTypes'
import {
  averageRunDays,
  buildFitnessTrend,
  buildMonthlyDistance,
  buildPersonalBests,
  buildWeeklyDistance,
} from './runStats'

/** 本物と同じ経路で作った時計の要約。値だけを試験ごとに差し替える。 */
const BASE_DEVICE = buildImportedRunFixture().device

let nextId = 1

function manual(date: string, distanceKm: number, durationSec: number, activity: CardioActivity = 'running'): CardioSession {
  return {
    id: nextId++,
    date,
    activity,
    distanceKm,
    durationSec,
    intensity: null,
    note: '',
    recordedAt: `${date}T07:00:00.000Z`,
    device: null,
  }
}

function watch(
  date: string,
  distanceKm: number,
  overrides: Partial<Omit<DeviceRunSummary, 'bestEfforts'>> & { bestEfforts?: Partial<BestEfforts> } = {},
): CardioSession {
  const { bestEfforts, ...rest } = overrides
  return {
    ...manual(date, distanceKm, Math.round(distanceKm * 330)),
    device: {
      ...BASE_DEVICE,
      startedAt: `${date}T06:00:00.000Z`,
      ...rest,
      bestEfforts: { '1k': null, '5k': null, '10k': null, ...bestEfforts },
    },
  }
}

describe('buildWeeklyDistance', () => {
  test('月曜はじまりの週ごとに、ランニングの距離と走った日数を数える（古い週から）', () => {
    // Arrange: 2026-11-29 は日曜。今週は 11/23（月）〜 11/29（日）
    const sessions = [
      manual('2026-11-23', 5, 1800),
      manual('2026-11-23', 3, 1000),
      watch('2026-11-28', 10.25),
      manual('2026-11-22', 8, 2800),
      manual('2026-11-25', 4, 2400, 'walking'),
      manual('2026-11-26', 20, 3600, 'cycling'),
    ]

    // Act
    const weeks = buildWeeklyDistance(sessions, '2026-11-29', 3)

    // Assert
    expect(weeks.map((week) => week.key)).toEqual(['2026-11-09', '2026-11-16', '2026-11-23'])
    expect(weeks[2]).toMatchObject({ km: 18.3, runDays: 2, label: '11/23' })
    expect(weeks[1]).toMatchObject({ km: 8, runDays: 1 })
    expect(weeks[0]).toMatchObject({ km: 0, runDays: 0 })
  })

  test('既定は直近12週', () => {
    expect(buildWeeklyDistance([], '2026-11-29')).toHaveLength(12)
  })
})

describe('buildMonthlyDistance', () => {
  test('月ごとの距離と走った日数（年をまたぐ）', () => {
    // Arrange
    const sessions = [
      manual('2026-01-05', 5, 1800),
      manual('2025-12-31', 6, 2000),
      manual('2025-12-01', 4, 1500),
      manual('2025-11-30', 10, 3600),
    ]

    // Act
    const months = buildMonthlyDistance(sessions, '2026-01-20', 3)

    // Assert
    expect(months.map((month) => month.key)).toEqual(['2025-11', '2025-12', '2026-01'])
    expect(months.map((month) => month.label)).toEqual(['11月', '12月', '1月'])
    expect(months.map((month) => month.km)).toEqual([10, 10, 5])
    expect(months.map((month) => month.runDays)).toEqual([1, 2, 1])
  })
})

describe('buildPersonalBests', () => {
  test('時計の記録は、ランの中の最速区間を使う', () => {
    // Arrange
    const sessions = [
      watch('2026-11-01', 6, { bestEfforts: { '1k': 300, '5k': 1600 } }),
      watch('2026-11-15', 12, { bestEfforts: { '1k': 290, '5k': 1650, '10k': 3400 } }),
    ]

    // Act
    const bests = buildPersonalBests(sessions)

    // Assert
    expect(bests.efforts['1k']).toMatchObject({ sec: 290, date: '2026-11-15', isFromDevice: true })
    expect(bests.efforts['5k']).toMatchObject({ sec: 1600, date: '2026-11-01' })
    expect(bests.efforts['10k']).toMatchObject({ sec: 3400, date: '2026-11-15' })
  })

  test('手で入れた記録は、距離がちょうど 5 km のときだけ 5 km のベストに数える', () => {
    // Arrange: 5.0 km を 24:00、6 km を 28:00（途中の 5 km は分からない）
    const sessions = [manual('2026-10-01', 5, 1440), manual('2026-10-08', 6, 1680)]

    // Act
    const bests = buildPersonalBests(sessions)

    // Assert
    expect(bests.efforts['5k']).toMatchObject({ sec: 1440, date: '2026-10-01', isFromDevice: false })
    expect(bests.efforts['1k']).toBeNull()
  })

  test('同じタイムなら先に出した日を残す', () => {
    // Arrange
    const sessions = [
      watch('2026-11-15', 6, { bestEfforts: { '1k': 300 } }),
      watch('2026-11-01', 6, { bestEfforts: { '1k': 300 } }),
    ]

    // Act & Assert
    expect(buildPersonalBests(sessions).efforts['1k']?.date).toBe('2026-11-01')
  })

  test('最長距離は手入力も時計も含めたランニングでいちばん長い1回', () => {
    // Arrange
    const sessions = [watch('2026-11-01', 12.4), manual('2026-11-10', 15, 5400), manual('2026-11-11', 40, 7200, 'cycling')]

    // Act & Assert
    expect(buildPersonalBests(sessions).longest).toMatchObject({ km: 15, date: '2026-11-10', isFromDevice: false })
  })

  test('ウォーキングとバイクは数えない。ランが無ければすべて null', () => {
    // Arrange
    const sessions = [manual('2026-11-01', 5, 3000, 'walking'), manual('2026-11-02', 1, 120, 'cycling')]

    // Act
    const bests = buildPersonalBests(sessions)

    // Assert
    expect(bests).toEqual({ efforts: { '1k': null, '5k': null, '10k': null }, longest: null })
  })
})

describe('buildFitnessTrend', () => {
  test('時計のランの VO2max と1拍あたりの距離を、日付の古い順に並べる', () => {
    // Arrange
    const sessions = [
      watch('2026-11-15', 8, { vo2max: 52.4, metersPerBeat: 1.21 }),
      watch('2026-11-01', 6, { vo2max: 51.8, metersPerBeat: 1.18 }),
      manual('2026-11-08', 5, 1500),
    ]

    // Act
    const trend = buildFitnessTrend(sessions)

    // Assert
    expect(trend.map((point) => [point.date, point.vo2max, point.metersPerBeat])).toEqual([
      ['2026-11-01', 51.8, 1.18],
      ['2026-11-15', 52.4, 1.21],
    ])
  })

  test('どちらの値も無いランは並べない', () => {
    // Arrange
    const sessions = [watch('2026-11-01', 6, { vo2max: null, metersPerBeat: null })]

    // Act & Assert
    expect(buildFitnessTrend(sessions)).toEqual([])
  })
})

describe('averageRunDays', () => {
  function bucket(runDays: number) {
    return { key: '', label: '', km: runDays * 5, runDays }
  }

  test('走り始めた週より前の空の週と、まだ途中の今週は数えない', () => {
    // Arrange: 12週のうち走り始めたのは最後の3週（最後は今週）
    const buckets = [...Array.from({ length: 9 }, () => bucket(0)), bucket(2), bucket(3), bucket(1)]

    // Act & Assert: (2 + 3) / 2
    expect(averageRunDays(buckets)).toBe(2.5)
  })

  test('走り始めた後の休んだ週は数える', () => {
    // Arrange
    const buckets = [bucket(0), bucket(3), bucket(0), bucket(2)]

    // Act & Assert: (3 + 0) / 2
    expect(averageRunDays(buckets)).toBe(1.5)
  })

  test('今週から走り始めたなら、今週の日数', () => {
    expect(averageRunDays([bucket(0), bucket(0), bucket(2)])).toBe(2)
  })

  test('一度も走っていなければ 0', () => {
    expect(averageRunDays([bucket(0), bucket(0)])).toBe(0)
  })
})
