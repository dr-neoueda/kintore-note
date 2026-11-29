import type { RunPoint } from './runTimeline'

/**
 * 点の間を直線でつないで、ある時刻の距離・ある距離の時刻を求める。
 * 点はタイマー秒の順で、距離は減らない（buildRunPoints の出力）前提。
 */

/** タイマー秒 t のときの距離。範囲外は端の値。 */
export function distanceAtTimer(points: readonly RunPoint[], timerSec: number): number {
  const first = points[0]
  const last = points[points.length - 1]
  if (first === undefined || last === undefined) return 0
  if (timerSec <= first.timerSec) return first.distanceM
  if (timerSec >= last.timerSec) return last.distanceM

  const upper = findFirstIndex(points, (point) => point.timerSec >= timerSec)
  const after = points[upper] as RunPoint
  const before = points[upper - 1] as RunPoint
  const span = after.timerSec - before.timerSec
  if (span <= 0) return after.distanceM
  return before.distanceM + ((after.distanceM - before.distanceM) * (timerSec - before.timerSec)) / span
}

/** 距離 d に初めて達したタイマー秒。範囲外は端の値。 */
export function timerAtDistance(points: readonly RunPoint[], distanceM: number): number {
  const first = points[0]
  const last = points[points.length - 1]
  if (first === undefined || last === undefined) return 0
  if (distanceM <= first.distanceM) return first.timerSec
  if (distanceM >= last.distanceM) {
    return points[findFirstIndex(points, (point) => point.distanceM >= last.distanceM)]?.timerSec ?? last.timerSec
  }

  const upper = findFirstIndex(points, (point) => point.distanceM >= distanceM)
  const after = points[upper] as RunPoint
  const before = points[upper - 1] as RunPoint
  const span = after.distanceM - before.distanceM
  if (span <= 0) return after.timerSec
  return before.timerSec + ((after.timerSec - before.timerSec) * (distanceM - before.distanceM)) / span
}

/** 条件を初めて満たす添字（二分探索）。条件は添字について単調である前提。 */
function findFirstIndex(points: readonly RunPoint[], isAtOrAfter: (point: RunPoint) => boolean): number {
  let low = 0
  let high = points.length - 1
  while (low < high) {
    const middle = Math.floor((low + high) / 2)
    if (isAtOrAfter(points[middle] as RunPoint)) high = middle
    else low = middle + 1
  }
  return low
}
