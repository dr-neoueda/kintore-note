import type { RoutePoint } from './runTypes'

/**
 * コースを地図なしの線として描くための投影。
 *
 * 数 km の範囲なら、経度を緯度の cos で縮めるだけ（正距円筒図法）で形は崩れない。
 * 北を上にし、縦横の比を保ったまま枠の真ん中に収める。
 */

export interface ProjectedPoint {
  readonly x: number
  readonly y: number
}

export interface RouteBox {
  readonly width: number
  readonly height: number
  readonly padding: number
}

const DEGREES_TO_RADIANS = Math.PI / 180

/**
 * 最小と最大。Math.min(...values) は点が十数万を超えると引数の上限で落ちるため、ループで求める。
 */
function extent(values: readonly number[]): { readonly min: number; readonly span: number } {
  let min = Infinity
  let max = -Infinity
  for (const value of values) {
    if (value < min) min = value
    if (value > max) max = value
  }
  return { min, span: max - min }
}

/** 枠に収めた点。点が2つ未満なら線にならないので null。 */
export function projectRoute(route: readonly RoutePoint[], box: RouteBox): ProjectedPoint[] | null {
  if (route.length < 2) return null

  const meanLatRad =
    (route.reduce((sum, point) => sum + point.latDeg, 0) / route.length) * DEGREES_TO_RADIANS
  const flat = route.map((point) => ({
    x: point.lonDeg * Math.cos(meanLatRad),
    // 画面の y は下向きなので、北（緯度が大きい）ほど小さくする
    y: -point.latDeg,
  }))

  const xs = extent(flat.map((point) => point.x))
  const ys = extent(flat.map((point) => point.y))
  const innerWidth = box.width - box.padding * 2
  const innerHeight = box.height - box.padding * 2
  const largestSpan = Math.max(xs.span / innerWidth, ys.span / innerHeight)
  // 全部同じ位置なら広がりが 0。真ん中に置くだけにする
  const scale = largestSpan > 0 ? 1 / largestSpan : 0

  const offsetX = (box.width - xs.span * scale) / 2
  const offsetY = (box.height - ys.span * scale) / 2
  return flat.map((point) => ({
    x: offsetX + (point.x - xs.min) * scale,
    y: offsetY + (point.y - ys.min) * scale,
  }))
}
