import { BEST_EFFORT_DISTANCE_M, BEST_EFFORT_KEYS, type BestEfforts } from './runTypes'
import type { RunPoint } from './runTimeline'

/**
 * 1 km あたりこれより速い区間は、GPS の飛びとみなして数えない（秒/km）。
 * 1 km の世界記録（2:11）より速い。人が走れない速さだけを弾き、遅い記録は捨てない。
 */
const MIN_PLAUSIBLE_SEC_PER_KM = 120

const METERS_PER_KM = 1000

/**
 * その距離を最も速く走った区間の時間（秒）。走っていない距離なら null。
 *
 * 1 km の区切りに揃えず、どこから始まる区間でも探す。
 * 終わりの点ごとに、そこから距離ぶん戻った位置を点の間の直線で求め、その時刻との差を見る。
 */
export function findBestEffortSec(points: readonly RunPoint[], distanceM: number): number | null {
  const first = points[0]
  const last = points[points.length - 1]
  if (first === undefined || last === undefined) return null
  if (last.distanceM - first.distanceM < distanceM) return null

  const minPlausibleSec = (distanceM / METERS_PER_KM) * MIN_PLAUSIBLE_SEC_PER_KM
  let best = Infinity
  let startIndex = 0

  for (let endIndex = 1; endIndex < points.length; endIndex += 1) {
    const end = points[endIndex] as RunPoint
    const startDistance = end.distanceM - distanceM
    if (startDistance < first.distanceM) continue

    while (startIndex + 1 < endIndex && (points[startIndex + 1] as RunPoint).distanceM <= startDistance) {
      startIndex += 1
    }
    const effortSec = end.timerSec - interpolateStartSec(points, startIndex, startDistance)
    if (effortSec >= minPlausibleSec && effortSec < best) best = effortSec
  }

  return best === Infinity ? null : Math.round(best)
}

/** startIndex とその次の点の間で、距離 startDistance を通った時刻。 */
function interpolateStartSec(points: readonly RunPoint[], startIndex: number, startDistance: number): number {
  const before = points[startIndex] as RunPoint
  const after = points[startIndex + 1]
  if (after === undefined || after.distanceM <= before.distanceM) return before.timerSec
  const ratio = (startDistance - before.distanceM) / (after.distanceM - before.distanceM)
  return before.timerSec + (after.timerSec - before.timerSec) * Math.min(1, Math.max(0, ratio))
}

/** 1 km・5 km・10 km の最速区間をまとめて出す。 */
export function findBestEfforts(points: readonly RunPoint[]): BestEfforts {
  const entries = BEST_EFFORT_KEYS.map(
    (key) => [key, findBestEffortSec(points, BEST_EFFORT_DISTANCE_M[key])] as const,
  )
  return Object.fromEntries(entries) as BestEfforts
}
