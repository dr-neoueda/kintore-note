import type { RunLap } from './runTypes'

/** 時計の自動ラップの既定の区切り（m）。 */
const AUTO_LAP_DISTANCE_M = 1000

/** 区切りの距離の許容差（m）。 */
const LAP_DISTANCE_TOLERANCE_M = 5


/**
 * 時計のラップを、1 km ごとの表とは別に出す意味があるか。
 *
 * 既定の 1 km の自動ラップだけなら、こちらで計算した 1 km ごとの表と同じ中身になる。
 * 手動・時間・インターバルで区切ったラップや、400 m などに変えた自動ラップのときだけ出す。
 */
export function hasCustomLaps(laps: readonly RunLap[]): boolean {
  // 最後のラップは記録の終わりで閉じた端数なので、区切りの判定から外す。
  // Suunto はこの端数にも 'distance' を付けるため、きっかけの種類では見分けられない
  const boundaries = laps.slice(0, -1)
  if (boundaries.length === 0) return false
  return boundaries.some(
    (lap) =>
      lap.trigger !== 'distance' ||
      Math.abs(lap.distanceM - AUTO_LAP_DISTANCE_M) > LAP_DISTANCE_TOLERANCE_M,
  )
}

/**
 * 最速の区間として比べる区間の長さ。いちばん長い区間のこの割合以上だけを比べる。
 * 最後の短い端数（12 m を 2 秒など）や、インターバルの短い回復のラップが、
 * 1 km あたりに直すと最速に見えてしまうのを防ぐ。
 */
const COMPARABLE_DISTANCE_RATIO = 0.9

/** 1 km あたりで最も速い区間の添字。比べられる区間が無ければ null。 */
export function findFastestRowIndex(
  rows: readonly { readonly distanceM: number; readonly timerSec: number }[],
): number | null {
  const longest = rows.reduce((max, row) => Math.max(max, row.distanceM), 0)
  if (longest <= 0) return null

  let fastestIndex: number | null = null
  let fastestPace = Infinity
  rows.forEach((row, index) => {
    if (row.distanceM < longest * COMPARABLE_DISTANCE_RATIO) return
    const pace = row.timerSec / row.distanceM
    if (pace < fastestPace) {
      fastestPace = pace
      fastestIndex = index
    }
  })
  return fastestIndex
}
