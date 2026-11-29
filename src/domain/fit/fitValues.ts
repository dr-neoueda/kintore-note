/**
 * FIT の値を検査して取り出すための小さな関数。
 *
 * 外から来たファイルなので、型も範囲も信用しない。
 * ありえない値は null にして、画面や計算に混ぜない。
 */
import { MAX_TEXT_LENGTH } from './fitRanges'

/** 有限の数で、範囲内のときだけ返す。 */
export function numberInRange(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  if (value < min || value > max) return null
  return value
}

/** 空でない文字列のときだけ返す。長すぎる文字列は上限で切る（画面とバックアップを膨らませないため）。 */
export function nonEmptyString(value: unknown, maxLength: number = MAX_TEXT_LENGTH): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed.slice(0, maxLength)
}

/** 正しい日時のときだけミリ秒を返す。 */
export function timeMsOf(value: unknown): number | null {
  if (!(value instanceof Date)) return null
  const timeMs = value.getTime()
  return Number.isNaN(timeMs) ? null : timeMs
}

/** FIT の緯度経度の単位（semicircle）を度に直す。範囲外は null。 */
export function semicirclesToDegrees(value: unknown, limitDeg: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const degrees = (value * 180) / 2 ** 31
  return Math.abs(degrees) <= limitDeg ? degrees : null
}
