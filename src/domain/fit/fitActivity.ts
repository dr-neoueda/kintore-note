/**
 * FIT ファイルから、このアプリが使う値だけを取り出した形。
 *
 * 公式 SDK の出力は項目が多く型もゆるいので、境界でここに写して検査する。
 * 以降の計算はこの形だけを扱えばよい。
 */

/** 1秒ごとの記録 1点。無い値は null。 */
export interface FitRecordPoint {
  /** UTC のミリ秒。 */
  readonly timeMs: number
  readonly distanceM: number | null
  readonly speedMps: number | null
  readonly heartRate: number | null
  readonly altitudeM: number | null
  readonly latDeg: number | null
  readonly lonDeg: number | null
}

/** タイマーの開始・停止。一時停止も停止として入る。 */
export interface FitTimerEvent {
  readonly timeMs: number
  readonly isRunning: boolean
}

export interface FitLapRecord {
  readonly startTimeMs: number
  readonly timerSec: number
  readonly distanceM: number
  readonly avgHeartRate: number | null
  readonly trigger: string | null
}

export interface FitActivity {
  readonly deviceName: string | null
  /** FIT の sport（'running' など）。 */
  readonly sport: string
  readonly subSport: string | null
  readonly startedAt: Date
  /** 現地時刻と UTC の差（秒）。ファイルに無ければ null。 */
  readonly utcOffsetSec: number | null
  readonly totalDistanceM: number
  /** 停止を除いた時間（秒）。 */
  readonly totalTimerSec: number
  /** 停止も含めた時間（秒）。 */
  readonly totalElapsedSec: number
  readonly kcal: number | null
  readonly avgHeartRate: number | null
  readonly maxHeartRate: number | null
  readonly ascentM: number | null
  readonly trainingEffect: number | null
  readonly hrZoneSec: readonly number[] | null
  readonly recoveryTimeSec: number | null
  readonly vo2max: number | null
  readonly feeling: number | null
  readonly records: readonly FitRecordPoint[]
  readonly timerEvents: readonly FitTimerEvent[]
  readonly laps: readonly FitLapRecord[]
}
