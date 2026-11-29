import type { RunSample } from './runTypes'

/** 推移のグラフ1点。横軸は距離（km）。 */
export interface RunChartPoint {
  readonly km: number
  readonly paceSecPerKm: number | null
  readonly heartRate: number | null
  readonly altitudeM: number | null
}

/**
 * 描く点の上限。iPhone で SVG を軽く保つため。
 * 375px 幅の画面では、これ以上増やしても線の見た目は変わらない。
 */
export const MAX_CHART_POINTS = 400

/**
 * これより遅い点はペースを出さない（m/s。16:40/km）。
 * 信号待ちの数秒が 30分/km のように出て、軸が伸びて走っている区間が潰れるのを防ぐ。
 */
const MIN_SPEED_FOR_PACE_MPS = 1.0

const METERS_PER_KM = 1000

function thin<T>(items: readonly T[], maxCount: number): T[] {
  if (items.length <= maxCount) return [...items]
  // 最後の点を足しても上限を超えないよう、残す間隔を決める
  const stride = Math.ceil((items.length - 1) / (maxCount - 1))
  const kept = items.filter((_, index) => index % stride === 0)
  const last = items[items.length - 1]
  return kept[kept.length - 1] === last || last === undefined ? kept : [...kept, last]
}

export function buildRunChartPoints(samples: readonly RunSample[]): RunChartPoint[] {
  return thin(samples, MAX_CHART_POINTS).map((sample) => ({
    km: Math.round(sample.distanceM) / METERS_PER_KM,
    paceSecPerKm:
      sample.speedMps === null || sample.speedMps < MIN_SPEED_FOR_PACE_MPS
        ? null
        : Math.round(METERS_PER_KM / sample.speedMps),
    heartRate: sample.heartRate,
    altitudeM: sample.altitudeM,
  }))
}

export interface PaceAxis {
  /** 速い（小さい）方から遅い方まで（秒/km）。 */
  readonly domain: readonly [number, number]
  readonly ticks: readonly number[]
}

/**
 * 遅い側でこの割合より外（歩いた区間・止まりかけ）は枠の端で切る。
 * 速い側は切らない。いちばん速く走った区間こそ見たい場所なので、GPS の飛びだけを除く（1%）。
 */
const SLOW_TRIM_RATIO = 0.05
const FAST_TRIM_RATIO = 0.01
/** 範囲の端をそろえる単位（秒）。 */
const PACE_ROUND_SEC = 15
/** 一定のペースでも、軸がつぶれないよう最低限取る幅（秒）。 */
const MIN_PACE_SPAN_SEC = 30
/** 目盛りの間隔の候補（秒）。目盛りが多すぎない最小のものを使う。 */
const PACE_TICK_STEPS = [30, 60, 120] as const
/** 候補で足りないほど広いときの間隔（秒）。 */
const WIDEST_PACE_TICK_STEP = 300
const MAX_PACE_TICKS = 5

function percentile(sorted: readonly number[], ratio: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * ratio)))
  return sorted[index] ?? 0
}

function paceTicks(min: number, max: number): number[] {
  const step =
    PACE_TICK_STEPS.find((candidate) => (max - min) / candidate <= MAX_PACE_TICKS) ??
    WIDEST_PACE_TICK_STEP
  const ticks: number[] = []
  for (let tick = Math.ceil(min / step) * step; tick <= max; tick += step) ticks.push(tick)
  return ticks
}

/**
 * ペースの軸の範囲と目盛り。
 *
 * そのままの最小・最大で軸を取ると、信号待ちの歩きや坂で歩いた数十秒が 16分/km のように
 * 端を決め、走っている区間が細い帯に潰れる。遅い側の 5% を除いた範囲で軸を取り、外れた値は切る。
 */
export function buildPaceAxis(points: readonly RunChartPoint[]): PaceAxis | null {
  const paces = points
    .map((point) => point.paceSecPerKm)
    .filter((pace): pace is number => pace !== null)
    .sort((a, b) => a - b)
  if (paces.length === 0) return null

  const low = percentile(paces, FAST_TRIM_RATIO)
  const high = percentile(paces, 1 - SLOW_TRIM_RATIO)
  const padding = Math.max(MIN_PACE_SPAN_SEC - (high - low), 0) / 2
  const min = Math.floor((low - padding) / PACE_ROUND_SEC) * PACE_ROUND_SEC
  const max = Math.ceil((high + padding) / PACE_ROUND_SEC) * PACE_ROUND_SEC
  return { domain: [min, max], ticks: paceTicks(min, max) }
}
