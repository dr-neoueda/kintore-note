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
