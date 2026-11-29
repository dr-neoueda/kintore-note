import { formatDuration } from '@/domain/duration'
import styles from './HeartRateZonesCard.module.css'

interface HeartRateZonesCardProps {
  /** ゾーン1から順に5つ（秒）。 */
  readonly zoneSec: readonly number[]
}

/**
 * 心拍ゾーンごとの時間。
 * ゾーンの境目は Suunto アプリで設定した値（時計が記録時に使ったもの）。
 * 時計と同じく、きついゾーンを上に並べる。
 */
export function HeartRateZonesCard({ zoneSec }: HeartRateZonesCardProps) {
  const total = zoneSec.reduce((sum, sec) => sum + sec, 0)
  const longest = Math.max(1, ...zoneSec)
  const zones = zoneSec.map((sec, index) => ({ zone: index + 1, sec })).reverse()

  return (
    <section className={styles.card} aria-label="心拍ゾーン">
      <h2 className={styles.title}>心拍ゾーンごとの時間</h2>
      <div className={styles.list}>
        {zones.map(({ zone, sec }) => (
          <div key={zone} className={styles.row}>
            <span className={styles.name}>ゾーン{zone}</span>
            <span className={styles.barArea}>
              <span className={styles.fill} style={{ width: `${(sec / longest) * 100}%` }} />
            </span>
            <span className={styles.value}>
              {formatDuration(sec)}
              <span className={styles.percent}>
                {total > 0 ? ` ${Math.round((sec / total) * 100)}%` : ''}
              </span>
            </span>
          </div>
        ))}
      </div>
      <p className={styles.legend}>ゾーンの境目は Suunto アプリの設定に従います。</p>
    </section>
  )
}
