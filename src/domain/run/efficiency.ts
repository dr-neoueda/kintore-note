import { roundTo } from '../number'
import type { RunPoint } from './runTimeline'

/**
 * 走り始めのこの時間は数えない（秒）。
 * 心拍は走り出してから上がりきるまでに数分かかり、その間は速度のわりに心拍が低く、
 * 1拍あたりの距離が実際より大きく出る。
 */
const WARM_UP_SEC = 300

/** これより遅い点は、止まっている・歩いているとみなして数えない（m/s。11:07/km）。 */
const MIN_MOVING_SPEED_MPS = 1.5

/** 数える点がこれより少なければ出さない（1秒ごとの点で1分）。 */
const MIN_COUNTED_POINTS = 60

const SECONDS_PER_MINUTE = 60

/** 1拍あたりの距離の桁数。推移の小さな伸び（0.01 m/拍）を見分けられる細かさ。 */
const METERS_PER_BEAT_DECIMALS = 3

/**
 * 1拍あたりに進んだ距離（m/拍）= 平均速度（m/分）÷ 平均心拍（拍/分）。
 *
 * 同じ心拍でどれだけ速く走れるかを表す。持久力が伸びると大きくなる。
 * 走り始めと、止まっている点は外す。
 */
export function calcMetersPerBeat(points: readonly RunPoint[]): number | null {
  let speedTotal = 0
  let heartRateTotal = 0
  let count = 0

  for (const point of points) {
    if (point.timerSec <= WARM_UP_SEC) continue
    if (point.heartRate === null || point.speedMps === null) continue
    if (point.speedMps < MIN_MOVING_SPEED_MPS) continue
    speedTotal += point.speedMps
    heartRateTotal += point.heartRate
    count += 1
  }

  if (count < MIN_COUNTED_POINTS || heartRateTotal <= 0) return null
  const metersPerMinute = (speedTotal / count) * SECONDS_PER_MINUTE
  return roundTo(metersPerMinute / (heartRateTotal / count), METERS_PER_BEAT_DECIMALS)
}
