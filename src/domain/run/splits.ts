import type { RunSplit } from './runTypes'
import { timerAtDistance } from './runInterpolation'
import type { RunPoint } from './runTimeline'

const METERS_PER_KM = 1000

/** これより短い端数は区間にしない（m）。止まる直前の数歩で 1 区間増えるのを防ぐ。 */
const MIN_PARTIAL_SPLIT_M = 10

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10
}

/** 区間（タイマー秒 from < t ≤ to）の平均心拍。心拍が無ければ null。 */
function averageHeartRate(points: readonly RunPoint[], fromSec: number, toSec: number): number | null {
  let total = 0
  let count = 0
  for (const point of points) {
    if (point.timerSec <= fromSec || point.timerSec > toSec || point.heartRate === null) continue
    total += point.heartRate
    count += 1
  }
  return count === 0 ? null : Math.round(total / count)
}

/** 区切りの距離。0, 1000, 2000, … と最後の端数。 */
function splitBoundaries(startM: number, endM: number): number[] {
  const boundaries = [startM]
  let next = startM + METERS_PER_KM
  while (next <= endM) {
    boundaries.push(next)
    next += METERS_PER_KM
  }
  const lastBoundary = boundaries[boundaries.length - 1] ?? startM
  if (endM - lastBoundary >= MIN_PARTIAL_SPLIT_M) boundaries.push(endM)
  return boundaries
}

/**
 * 1 km ごとの区間。時間は停止を除いたタイマー秒で数える。
 * 時計の自動ラップが無い記録や、手動ラップに切り替えた記録でも出せるよう、点から計算する。
 */
export function buildKmSplits(points: readonly RunPoint[]): RunSplit[] {
  const first = points[0]
  const last = points[points.length - 1]
  if (first === undefined || last === undefined) return []

  const boundaries = splitBoundaries(first.distanceM, last.distanceM)
  const splits: RunSplit[] = []
  for (let index = 1; index < boundaries.length; index += 1) {
    const fromM = boundaries[index - 1] as number
    const toM = boundaries[index] as number
    const fromSec = timerAtDistance(points, fromM)
    const toSec = timerAtDistance(points, toM)
    splits.push({
      distanceM: Math.round(toM - fromM),
      timerSec: roundToTenth(toSec - fromSec),
      avgHeartRate: averageHeartRate(points, fromSec, toSec),
    })
  }
  return splits
}
