import { formatShortDateLabel, getWeekRange, isWithinRange, type DateKey } from '../date'
import { roundTo } from '../number'
import type { CardioSession } from '../types'
import { BEST_EFFORT_DISTANCE_M, BEST_EFFORT_KEYS, type BestEffortKey } from './runTypes'

/**
 * ランニングの積み重ね（グラフのタブ）。
 * ウォーキングとバイクは比べる意味が違うので数えない。
 */

export interface DistanceBucket {
  /** 週は月曜の日付、月は 'YYYY-MM'。 */
  readonly key: string
  readonly label: string
  readonly km: number
  /** 走った日の数（同じ日に2回走っても1日）。 */
  readonly runDays: number
}

export const WEEKS_SHOWN = 12
export const MONTHS_SHOWN = 12

export interface BestRecord {
  readonly sec: number
  readonly date: DateKey
  readonly sessionId: number
  /** 時計の記録か。時計なら詳細へ、手入力ならその日の記録へ飛ぶ。 */
  readonly isFromDevice: boolean
}

export interface LongestRun {
  readonly km: number
  readonly date: DateKey
  readonly sessionId: number
  readonly isFromDevice: boolean
}

export interface PersonalBests {
  readonly efforts: Readonly<Record<BestEffortKey, BestRecord | null>>
  readonly longest: LongestRun | null
}

export interface FitnessPoint {
  readonly date: DateKey
  readonly sessionId: number
  readonly vo2max: number | null
  readonly metersPerBeat: number | null
}

const METERS_PER_KM = 1000
const MONTHS_PER_YEAR = 12

/** 手入力の距離を「ちょうどその距離」とみなす許容差（km）。入力は 0.01 km 単位。 */
const EXACT_DISTANCE_TOLERANCE_KM = 0.005

type IdentifiedRun = CardioSession & { readonly id: number }

function runsOnly(sessions: readonly CardioSession[]): IdentifiedRun[] {
  return sessions.filter(
    (session): session is IdentifiedRun => session.activity === 'running' && session.id !== undefined,
  )
}

function summarize(key: string, label: string, runs: readonly IdentifiedRun[]): DistanceBucket {
  return {
    key,
    label,
    km: roundTo(runs.reduce((sum, run) => sum + run.distanceKm, 0), 1),
    runDays: new Set(runs.map((run) => run.date)).size,
  }
}

/** 直近 count 週（月曜はじまり）の距離と走った日数。古い週から並べる。 */
export function buildWeeklyDistance(
  sessions: readonly CardioSession[],
  todayKey: DateKey,
  count: number = WEEKS_SHOWN,
): DistanceBucket[] {
  const runs = runsOnly(sessions)
  return Array.from({ length: count }, (_, index) => {
    const range = getWeekRange(todayKey, count - 1 - index)
    const inWeek = runs.filter((run) => isWithinRange(run.date, range))
    return summarize(range.fromDate, formatShortDateLabel(range.fromDate), inWeek)
  })
}

/** 'YYYY-MM' から months か月前の月。 */
function shiftMonth(year: number, month: number, monthsAgo: number): { year: number; month: number } {
  const index = year * MONTHS_PER_YEAR + (month - 1) - monthsAgo
  return { year: Math.floor(index / MONTHS_PER_YEAR), month: (index % MONTHS_PER_YEAR) + 1 }
}

/** 直近 count か月の距離と走った日数。古い月から並べる。 */
export function buildMonthlyDistance(
  sessions: readonly CardioSession[],
  todayKey: DateKey,
  count: number = MONTHS_SHOWN,
): DistanceBucket[] {
  const runs = runsOnly(sessions)
  const [year = 1970, month = 1] = todayKey.split('-').map(Number)
  return Array.from({ length: count }, (_, index) => {
    const target = shiftMonth(year, month, count - 1 - index)
    const key = `${target.year}-${String(target.month).padStart(2, '0')}`
    return summarize(key, `${target.month}月`, runs.filter((run) => run.date.startsWith(key)))
  })
}

/** その距離を走った時間。時計の記録は最速区間、手入力はちょうどその距離のときだけ。 */
function effortSecOf(run: IdentifiedRun, key: BestEffortKey): number | null {
  if (run.device !== null) return run.device.bestEfforts[key]
  const targetKm = BEST_EFFORT_DISTANCE_M[key] / METERS_PER_KM
  return Math.abs(run.distanceKm - targetKm) < EXACT_DISTANCE_TOLERANCE_KM ? run.durationSec : null
}

/** 速い方を残す。同じタイムなら先に出した日を残す。 */
function isBetter(candidate: BestRecord, current: BestRecord | null): boolean {
  if (current === null) return true
  if (candidate.sec !== current.sec) return candidate.sec < current.sec
  return candidate.date < current.date
}

function findBest(runs: readonly IdentifiedRun[], key: BestEffortKey): BestRecord | null {
  let best: BestRecord | null = null
  for (const run of runs) {
    const sec = effortSecOf(run, key)
    if (sec === null) continue
    const candidate = { sec, date: run.date, sessionId: run.id, isFromDevice: run.device !== null }
    if (isBetter(candidate, best)) best = candidate
  }
  return best
}

function findLongest(runs: readonly IdentifiedRun[]): LongestRun | null {
  let longest: LongestRun | null = null
  for (const run of runs) {
    const isLonger =
      longest === null ||
      run.distanceKm > longest.km ||
      (run.distanceKm === longest.km && run.date < longest.date)
    if (!isLonger) continue
    longest = { km: run.distanceKm, date: run.date, sessionId: run.id, isFromDevice: run.device !== null }
  }
  return longest
}

/**
 * 自己ベスト。
 * 時計の記録はランの途中の最速区間も数える。手入力は途中の区間が分からないので、
 * 距離がちょうど 1・5・10 km の記録の全体の時間だけを数える。
 */
export function buildPersonalBests(sessions: readonly CardioSession[]): PersonalBests {
  const runs = runsOnly(sessions)
  const efforts = Object.fromEntries(BEST_EFFORT_KEYS.map((key) => [key, findBest(runs, key)])) as Record<
    BestEffortKey,
    BestRecord | null
  >
  return { efforts, longest: findLongest(runs) }
}

/** 時計のランの推定 VO2max と1拍あたりの距離。日付（同じ日は開始時刻）の古い順。 */
export function buildFitnessTrend(sessions: readonly CardioSession[]): FitnessPoint[] {
  return runsOnly(sessions)
    .flatMap((run) => {
      if (run.device === null) return []
      const { vo2max, metersPerBeat, startedAt } = run.device
      if (vo2max === null && metersPerBeat === null) return []
      return [{ date: run.date, sessionId: run.id, vo2max, metersPerBeat, startedAt }]
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt.localeCompare(b.startedAt))
    .map(({ startedAt: _startedAt, ...point }) => point)
}

/**
 * 1週（1か月）あたりの走った日数の平均（小数1桁）。
 *
 * 最初に走った週より前の空の週は数えない。走り始めたばかりだと、
 * まだ走っていなかった週まで平均に入って実際より少なく出るため。
 * まだ途中の今週（最後の区切り）も数えない。月曜の朝に 0 日の週が混ざって下がらないように。
 * 今週から走り始めたときだけは、今週の日数をそのまま出す。
 * 走り始めた後に休んだ週は 0 日として数える。
 */
export function averageRunDays(buckets: readonly DistanceBucket[]): number {
  const firstRunIndex = buckets.findIndex((bucket) => bucket.runDays > 0)
  if (firstRunIndex === -1) return 0
  const completed = buckets.slice(firstRunIndex, -1)
  const counted = completed.length > 0 ? completed : buckets.slice(-1)
  return roundTo(counted.reduce((sum, bucket) => sum + bucket.runDays, 0) / counted.length, 1)
}
