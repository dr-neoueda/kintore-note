import { calcPaceSecPerKm, formatPace } from '@/domain/cardio'
import { formatDuration } from '@/domain/duration'
import type { DeviceRunSummary } from '@/domain/run/runTypes'
import type { CardioSession } from '@/domain/types'
import styles from './RunDetailPage.module.css'

interface RunSummaryCardProps {
  readonly session: CardioSession
  readonly device: DeviceRunSummary
}

/** 止めていた時間がこれより長ければ、経過時間も添える（秒）。 */
const SHOW_ELAPSED_AFTER_PAUSE_SEC = 30

interface Metric {
  readonly label: string
  readonly value: string
  readonly testId?: string
}

function buildMetrics(session: CardioSession, device: DeviceRunSummary): Metric[] {
  const pace = formatPace(calcPaceSecPerKm(session.distanceKm, session.durationSec))
  const optional: (Metric | null)[] = [
    device.kcal === null ? null : { label: 'kcal（時計）', value: `${device.kcal}`, testId: 'run-kcal' },
    device.avgHeartRate === null ? null : { label: '平均心拍', value: `${device.avgHeartRate}` },
    device.maxHeartRate === null ? null : { label: '最高心拍', value: `${device.maxHeartRate}` },
    device.ascentM === null ? null : { label: '獲得標高', value: `${Math.round(device.ascentM)} m` },
  ]
  return [
    { label: '距離', value: `${session.distanceKm} km`, testId: 'run-distance' },
    { label: '時間', value: formatDuration(session.durationSec), testId: 'run-duration' },
    { label: 'ペース', value: `${pace}/km`, testId: 'run-pace' },
    ...optional.filter((metric): metric is Metric => metric !== null),
  ]
}

/** 距離・時間・ペース・kcal・心拍・獲得標高。時間は止めていた時間を除く（時計の表示と同じ）。 */
export function RunSummaryCard({ session, device }: RunSummaryCardProps) {
  const pausedSec = device.elapsedSec - session.durationSec

  return (
    <section className={styles.card} aria-label="ランの要約">
      <div className={styles.grid}>
        {buildMetrics(session, device).map((metric) => (
          <div key={metric.label}>
            <div className={styles.metricValue} data-testid={metric.testId}>
              {metric.value}
            </div>
            <div className={styles.metricLabel}>{metric.label}</div>
          </div>
        ))}
      </div>
      {pausedSec > SHOW_ELAPSED_AFTER_PAUSE_SEC && (
        <p className={styles.hint}>
          止めていた {formatDuration(pausedSec)} を除いた時間です（含めると {formatDuration(device.elapsedSec)}）。
        </p>
      )}
    </section>
  )
}
