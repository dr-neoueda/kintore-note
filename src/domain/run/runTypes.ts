/**
 * 時計（Suunto など）の FIT から読み込んだランの型。
 *
 * 1秒ごとの生データは保存しない。取り込むときに 1秒の分解能で
 * 自己ベスト・1拍あたりの距離などを計算して要約だけを残し、
 * グラフとコースには間引いた点を持つ。
 */

/** 自己ベストを出す距離。 */
export type BestEffortKey = '1k' | '5k' | '10k'

export const BEST_EFFORT_KEYS: readonly BestEffortKey[] = ['1k', '5k', '10k']

export const BEST_EFFORT_DISTANCE_M: Readonly<Record<BestEffortKey, number>> = {
  '1k': 1000,
  '5k': 5000,
  '10k': 10000,
}

export const BEST_EFFORT_LABELS: Readonly<Record<BestEffortKey, string>> = {
  '1k': '1 km',
  '5k': '5 km',
  '10k': '10 km',
}

/** そのランの中で、各距離を最も速く走った区間のタイマー秒。走っていない距離は null。 */
export type BestEfforts = Readonly<Record<BestEffortKey, number | null>>

/** 心拍ゾーンの数。Suunto は 5 つ。 */
export const HEART_RATE_ZONE_COUNT = 5

/** 時計が記録した要約。手入力の記録には無い。 */
export interface DeviceRunSummary {
  /** 開始時刻（UTC の ISO 文字列）。同じランを二重に読み込まないための目印にもする。 */
  readonly startedAt: string
  /** 停止も含めた経過時間（秒）。 */
  readonly elapsedSec: number
  readonly deviceName: string | null
  /** 時計が出した消費エネルギー（kcal）。 */
  readonly kcal: number | null
  readonly avgHeartRate: number | null
  readonly maxHeartRate: number | null
  /** 獲得標高（m）。 */
  readonly ascentM: number | null
  /** Suunto のトレーニング効果（PTE、1.0〜5.0）。 */
  readonly trainingEffect: number | null
  /** 回復時間（秒）。 */
  readonly recoveryTimeSec: number | null
  /** 推定 VO2max（ml/kg/分）。 */
  readonly vo2max: number | null
  /** 走り終えたときに時計で選んだ気分（1 最悪 〜 5 最高）。 */
  readonly feeling: number | null
  /** 心拍ゾーンごとの時間（秒）。ゾーン1から順に5つ。 */
  readonly hrZoneSec: readonly number[] | null
  /** 1拍あたりに進んだ距離（m/拍）。持久力の推移を見るのに使う。 */
  readonly metersPerBeat: number | null
  readonly bestEfforts: BestEfforts
}

/** 1 km ごとの区間。最後は 1 km に満たないことがある。 */
export interface RunSplit {
  readonly distanceM: number
  /** 停止を除いた時間（秒）。 */
  readonly timerSec: number
  readonly avgHeartRate: number | null
}

/** 時計が記録したラップ。自動ラップ（1 km ごと）も手動・インターバルのラップも入る。 */
export interface RunLap {
  readonly distanceM: number
  readonly timerSec: number
  readonly avgHeartRate: number | null
  /** 'distance'（自動）・'manual'（手動）など、FIT の lap_trigger をそのまま持つ。 */
  readonly trigger: string | null
}

/** グラフ用に間引いた点。横軸は距離、時間は停止を除いたタイマー秒。 */
export interface RunSample {
  readonly timerSec: number
  readonly distanceM: number
  /** 直近 30 秒の平均速度（m/s）。瞬間の速度は揺れが大きいため。 */
  readonly speedMps: number | null
  readonly heartRate: number | null
  readonly altitudeM: number | null
}

export interface RoutePoint {
  readonly latDeg: number
  readonly lonDeg: number
}

/** 1回のランの詳細。記録（cardioSessions）とは別のテーブルに置き、一覧を軽く保つ。 */
export interface RunDetail {
  /** 対応する有酸素の記録の id。 */
  readonly sessionId: number
  readonly splits: readonly RunSplit[]
  readonly laps: readonly RunLap[]
  readonly samples: readonly RunSample[]
  readonly route: readonly RoutePoint[]
}
