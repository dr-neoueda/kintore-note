import { FEELING_LABELS, formatMetersPerBeat, formatRecoveryTime } from '@/domain/run/formatRun'
import type { DeviceRunSummary } from '@/domain/run/runTypes'
import styles from './RunDetailPage.module.css'

interface DeviceMetricsCardProps {
  readonly device: DeviceRunSummary
}

interface Metric {
  readonly label: string
  readonly value: string
}

function buildMetrics(device: DeviceRunSummary): Metric[] {
  const metrics: (Metric | null)[] = [
    device.recoveryTimeSec === null
      ? null
      : { label: '回復時間', value: formatRecoveryTime(device.recoveryTimeSec) },
    device.trainingEffect === null
      ? null
      : { label: 'トレーニング効果', value: `${device.trainingEffect.toFixed(1)} / 5` },
    device.vo2max === null ? null : { label: '推定 VO2max', value: device.vo2max.toFixed(1) },
    device.metersPerBeat === null
      ? null
      : { label: '1拍あたりの距離', value: formatMetersPerBeat(device.metersPerBeat) },
    device.feeling === null
      ? null
      : { label: '気分', value: FEELING_LABELS[device.feeling] ?? `${device.feeling}` },
  ]
  return metrics.filter((metric): metric is Metric => metric !== null)
}

/**
 * Suunto が計算した値（回復時間・トレーニング効果・VO2max・気分）と、1拍あたりの距離。
 * 時計が書き出していない値は出さない。
 */
export function DeviceMetricsCard({ device }: DeviceMetricsCardProps) {
  const metrics = buildMetrics(device)
  if (metrics.length === 0) return null

  return (
    <section className={styles.card} aria-label="時計の値">
      <h2 className={styles.cardTitle}>時計の値</h2>
      <div className={styles.grid}>
        {metrics.map((metric) => (
          <div key={metric.label}>
            <div className={styles.metricValue}>{metric.value}</div>
            <div className={styles.metricLabel}>{metric.label}</div>
          </div>
        ))}
      </div>
      <p className={styles.hint}>
        トレーニング効果は 1〜5（Suunto の PTE）。1拍あたりの距離は、走り始めの5分と止まっている間を除いた平均で、同じ心拍で速く走れるほど大きくなります。
      </p>
    </section>
  )
}
