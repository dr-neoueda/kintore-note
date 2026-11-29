import type { RoutePoint, RunSample } from './runTypes'
import { distanceAtTimer } from './runInterpolation'
import type { RunPoint } from './runTimeline'

/** グラフとコースに残す点の間隔（秒）。1時間で 720 点。 */
export const SAMPLE_INTERVAL_SEC = 5

/** 速度をならす幅（秒）。GPS の速度は1秒ごとだと揺れが大きい。 */
const SPEED_WINDOW_SEC = 30

/** 緯度経度の桁数。小数5桁で約 1 m。 */
const ROUTE_DECIMALS = 5

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** 0, 5, 10, … と最後のタイマー秒。 */
function sampleTimes(lastSec: number): number[] {
  const times: number[] = []
  for (let time = 0; time <= lastSec; time += SAMPLE_INTERVAL_SEC) times.push(time)
  if (times[times.length - 1] !== lastSec) times.push(lastSec)
  return times
}

/** 各時刻について、その時刻までで最後の点の添字。 */
function lastPointIndexes(points: readonly RunPoint[], times: readonly number[]): number[] {
  const indexes: number[] = []
  let index = 0
  for (const time of times) {
    while (index + 1 < points.length && (points[index + 1] as RunPoint).timerSec <= time) index += 1
    indexes.push(index)
  }
  return indexes
}

function averageHeartRateBetween(points: readonly RunPoint[], fromIndex: number, toIndex: number): number | null {
  let total = 0
  let count = 0
  for (let index = fromIndex; index <= toIndex; index += 1) {
    const heartRate = points[index]?.heartRate ?? null
    if (heartRate === null) continue
    total += heartRate
    count += 1
  }
  return count === 0 ? null : Math.round(total / count)
}

function speedAt(points: readonly RunPoint[], timerSec: number): number | null {
  if (timerSec <= 0) return null
  const fromSec = Math.max(0, timerSec - SPEED_WINDOW_SEC)
  const meters = distanceAtTimer(points, timerSec) - distanceAtTimer(points, fromSec)
  return roundTo(meters / (timerSec - fromSec), 3)
}

/**
 * グラフ用に 5 秒ごとへ間引く。距離・速度は点の間を直線でつないで求め、
 * 心拍はその 5 秒間の平均、標高はその時刻までで最後の点の値を使う。
 */
export function downsampleRun(points: readonly RunPoint[]): RunSample[] {
  const last = points[points.length - 1]
  if (last === undefined) return []

  const times = sampleTimes(last.timerSec)
  const indexes = lastPointIndexes(points, times)
  return times.map((timerSec, position) => {
    const index = indexes[position] ?? 0
    const previousIndex = position === 0 ? 0 : (indexes[position - 1] ?? 0) + 1
    return {
      timerSec,
      distanceM: roundTo(distanceAtTimer(points, timerSec), 1),
      speedMps: speedAt(points, timerSec),
      heartRate: averageHeartRateBetween(points, Math.min(previousIndex, index), index),
      altitudeM: points[index]?.altitudeM ?? null,
    }
  })
}

/** コース用に 5 秒ごとの位置を残す。位置の無い点は飛ばす。 */
export function buildRoute(points: readonly RunPoint[]): RoutePoint[] {
  const last = points[points.length - 1]
  if (last === undefined) return []

  const times = sampleTimes(last.timerSec)
  return lastPointIndexes(points, times).flatMap((index) => {
    const point = points[index]
    if (point?.latDeg == null || point.lonDeg == null) return []
    return [{ latDeg: roundTo(point.latDeg, ROUTE_DECIMALS), lonDeg: roundTo(point.lonDeg, ROUTE_DECIMALS) }]
  })
}
