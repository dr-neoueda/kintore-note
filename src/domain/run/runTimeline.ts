import type { FitActivity, FitRecordPoint, FitTimerEvent } from '../fit/fitActivity'

/** タイマーが動いていた間の1点。時間は停止を除いた秒で数える。 */
export interface RunPoint {
  readonly timerSec: number
  readonly distanceM: number
  readonly speedMps: number | null
  readonly heartRate: number | null
  readonly altitudeM: number | null
  readonly latDeg: number | null
  readonly lonDeg: number | null
}

/** タイマーが動いていた区間（ミリ秒）。終わりが無ければ Infinity。 */
interface RunningInterval {
  readonly startMs: number
  readonly endMs: number
}

const MILLISECONDS_PER_SECOND = 1000

/**
 * タイマーの開始・停止を区間にまとめる。
 * 開始の記録が無ければ、最初の点から最後まで走っていたとみなす。
 */
function toRunningIntervals(
  events: readonly FitTimerEvent[],
  firstRecordMs: number,
): RunningInterval[] {
  // 開始の記録が無い（停止だけ・何も無い）ファイルは、区間を作れないので全体を走っていたとみなす
  if (!events.some((event) => event.isRunning)) return [{ startMs: firstRecordMs, endMs: Infinity }]

  const intervals: RunningInterval[] = []
  let openedAt: number | null = null
  for (const event of events) {
    if (event.isRunning && openedAt === null) openedAt = event.timeMs
    if (!event.isRunning && openedAt !== null) {
      intervals.push({ startMs: openedAt, endMs: event.timeMs })
      openedAt = null
    }
  }
  if (openedAt !== null) intervals.push({ startMs: openedAt, endMs: Infinity })
  return intervals
}

/**
 * 区間に入る点か。止めた瞬間の点は含め、再開した瞬間の点は外す
 * （止めた瞬間と同じタイマー秒になり、時間軸に同じ秒が2つ並ぶため）。
 * 最初の区間だけは開始の点を含めて、タイマー0秒の点を残す。
 */
function isInside(timeMs: number, interval: RunningInterval, isFirst: boolean): boolean {
  const afterStart = isFirst ? timeMs >= interval.startMs : timeMs > interval.startMs
  return afterStart && timeMs <= interval.endMs
}

function toPoint(record: FitRecordPoint, timerSec: number, distanceM: number): RunPoint {
  return {
    timerSec,
    distanceM,
    speedMps: record.speedMps,
    heartRate: record.heartRate,
    altitudeM: record.altitudeM,
    latDeg: record.latDeg,
    lonDeg: record.lonDeg,
  }
}

/**
 * 1秒ごとの記録から、タイマーが動いていた点だけを、停止を除いた時間軸で並べる。
 *
 * Suunto は一時停止中も記録を続けるため、経過時間のままでは
 * ペースも最速区間も止まっていた時間ぶん遅く出る。
 * 距離は抜けを直前の値で埋め、GPS の補正で戻っても減らさない。
 */
export function buildRunPoints(activity: Pick<FitActivity, 'records' | 'timerEvents'>): RunPoint[] {
  const records = activity.records
  const first = records[0]
  if (first === undefined) return []

  const intervals = toRunningIntervals(activity.timerEvents, first.timeMs)
  const points: RunPoint[] = []
  let intervalIndex = 0
  let completedMs = 0
  let distanceM = 0

  for (const record of records) {
    while (intervalIndex < intervals.length && record.timeMs > (intervals[intervalIndex]?.endMs ?? 0)) {
      const passed = intervals[intervalIndex]
      if (passed !== undefined) completedMs += passed.endMs - passed.startMs
      intervalIndex += 1
    }
    const interval = intervals[intervalIndex]
    if (interval === undefined) break
    if (!isInside(record.timeMs, interval, intervalIndex === 0)) continue

    distanceM = Math.max(distanceM, record.distanceM ?? distanceM)
    const timerMs = completedMs + record.timeMs - interval.startMs
    points.push(toPoint(record, timerMs / MILLISECONDS_PER_SECOND, distanceM))
  }

  return points
}
