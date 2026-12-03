import { roundTo } from '../number'
import type { RunSplit } from './runTypes'

/**
 * 走り終えたときに時計で選ぶ気分。時計の表示と同じ名前にする。
 * Suunto の5段階は Poor・Average・Good・Very good・Excellent（FIT の値 1〜5）。
 */
export const FEELING_LABELS: Readonly<Record<number, string>> = {
  1: '悪い',
  2: '平均',
  3: '良い',
  4: 'とても良い',
  5: '最高',
}

const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = 3600
const METERS_PER_KM = 1000

/** 回復時間。1時間以上は「15.6 時間」、未満は「45 分」。 */
export function formatRecoveryTime(seconds: number): string {
  if (seconds < SECONDS_PER_HOUR) return `${Math.round(seconds / SECONDS_PER_MINUTE)} 分`
  return `${roundTo(seconds / SECONDS_PER_HOUR, 1)} 時間`
}

/** 区間の時間を 1 km あたりに直す（秒/km）。端数の区間とも比べられるようにする。 */
export function splitPaceSecPerKm(split: Pick<RunSplit, 'distanceM' | 'timerSec'>): number | null {
  if (split.distanceM <= 0) return null
  return Math.round(split.timerSec / (split.distanceM / METERS_PER_KM))
}

export function formatMetersPerBeat(value: number): string {
  return `${value.toFixed(2)} m/拍`
}
