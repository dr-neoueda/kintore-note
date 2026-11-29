/**
 * 時計の値として受け付ける範囲。外れた値は null にする。
 * FIT の読み込みとバックアップの読み戻しで同じ範囲を使う。
 */
export const HEART_RATE_RANGE = [20, 250] as const // bpm
export const SPEED_RANGE = [0, 30] as const // m/s
export const ALTITUDE_RANGE = [-500, 9000] as const // m
export const KCAL_RANGE = [0, 20000] as const // kcal
export const ASCENT_RANGE = [0, 20000] as const // m
export const TRAINING_EFFECT_RANGE = [0, 5] as const
export const RECOVERY_RANGE = [0, 14 * 24 * 3600] as const // s
export const VO2MAX_RANGE = [10, 100] as const // ml/kg/min
export const FEELING_RANGE = [1, 5] as const
/** 1拍あたりの距離（m/拍）。歩きでも 0.3 を下回らず、トップ選手でも 3 を超えない。 */
export const METERS_PER_BEAT_RANGE = [0.1, 5] as const
/** 記録の長さとして受け付ける上限（秒）。24時間を超える1回の運動は扱わない。 */
export const MAX_RUN_SEC = 24 * 3600
/** 1回の距離の上限（m）。手入力の上限（500 km）と同じ。 */
export const MAX_RUN_DISTANCE_M = 500_000
/** 1回の記録のラップの上限。24時間・500 km を 400 m の自動ラップで区切っても収まる。 */
export const MAX_LAPS = 2000
/** 機種名などの文字列の上限（字）。 */
export const MAX_TEXT_LENGTH = 100
