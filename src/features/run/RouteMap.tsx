import { projectRoute } from '@/domain/run/routeProjection'
import type { RoutePoint } from '@/domain/run/runTypes'
import styles from './RouteMap.module.css'

interface RouteMapProps {
  readonly route: readonly RoutePoint[]
}

/** 描く枠（SVG の座標）。375px 幅の画面で、カードの内側にちょうど収まる。 */
const BOX = { width: 320, height: 240, padding: 12 } as const
const MARKER_SIZE = 7

/**
 * 走ったコースを地図なしの線で描く。
 * 地図の画像を取りに行くと、地図の配信元に走った場所が送られる。
 * 線だけなら位置は端末の外に出ず、圏外でも表示できる。
 */
export function RouteMap({ route }: RouteMapProps) {
  const points = projectRoute(route, BOX)
  if (points === null) return null

  const start = points[0]
  const end = points[points.length - 1]
  const path = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')

  return (
    <section className={styles.card} aria-label="走ったコース">
      <h2 className={styles.title}>コース</h2>
      <svg
        className={styles.map}
        viewBox={`0 0 ${BOX.width} ${BOX.height}`}
        role="img"
        aria-label="走ったコースの線（上が北）"
      >
        <polyline points={path} className={styles.line} />
        {start !== undefined && <circle cx={start.x} cy={start.y} r={MARKER_SIZE / 2 + 1} className={styles.start} />}
        {end !== undefined && (
          <rect
            x={end.x - MARKER_SIZE / 2}
            y={end.y - MARKER_SIZE / 2}
            width={MARKER_SIZE}
            height={MARKER_SIZE}
            className={styles.end}
          />
        )}
      </svg>
      <p className={styles.legend}>● スタート　□ ゴール　上が北。地図は使わず、位置は端末の外に送りません。</p>
    </section>
  )
}
