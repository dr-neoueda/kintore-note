import { Link } from 'react-router-dom'
import { formatPace } from '@/domain/cardio'
import { formatShortDateLabel } from '@/domain/date'
import { formatDuration } from '@/domain/duration'
import { buildPersonalBests, type BestRecord, type LongestRun } from '@/domain/run/runStats'
import { BEST_EFFORT_DISTANCE_M, BEST_EFFORT_KEYS, BEST_EFFORT_LABELS } from '@/domain/run/runTypes'
import type { CardioSession } from '@/domain/types'
import styles from './RunningCharts.module.css'

interface PersonalBestsCardProps {
  readonly sessions: readonly CardioSession[]
}

const METERS_PER_KM = 1000

/** 時計の記録はランの詳細へ、手入力の記録はその日の記録へ。 */
function recordPath(record: BestRecord | LongestRun): string {
  return record.isFromDevice ? `/cardio/${record.sessionId}` : `/history/${record.date}`
}

/** 1 km・5 km・10 km の最速と、いちばん長く走った距離。 */
export function PersonalBestsCard({ sessions }: PersonalBestsCardProps) {
  const bests = buildPersonalBests(sessions)

  return (
    <section className={styles.card} aria-label="自己ベスト">
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>自己ベスト</h2>
      </div>
      <table className={styles.table}>
        <tbody>
          {BEST_EFFORT_KEYS.map((key) => {
            const record = bests.efforts[key]
            const pace = record === null ? null : Math.round(record.sec / (BEST_EFFORT_DISTANCE_M[key] / METERS_PER_KM))
            return (
              <tr key={key}>
                <th scope="row">{BEST_EFFORT_LABELS[key]}</th>
                <td>
                  {record === null ? (
                    <span className="text-faint">まだ記録がありません</span>
                  ) : (
                    <Link to={recordPath(record)} className={styles.recordLink}>
                      <span className={styles.recordValue} data-testid={`best-${key}`}>
                        {formatDuration(record.sec)}
                      </span>
                      <span className={styles.recordMeta}>
                        {formatPace(pace)}/km · {formatShortDateLabel(record.date)}
                      </span>
                    </Link>
                  )}
                </td>
              </tr>
            )
          })}
          <tr>
            <th scope="row">最長距離</th>
            <td>
              {bests.longest === null ? (
                <span className="text-faint">まだ記録がありません</span>
              ) : (
                <Link to={recordPath(bests.longest)} className={styles.recordLink}>
                  <span className={styles.recordValue} data-testid="best-longest">
                    {bests.longest.km} km
                  </span>
                  <span className={styles.recordMeta}>{formatShortDateLabel(bests.longest.date)}</span>
                </Link>
              )}
            </td>
          </tr>
        </tbody>
      </table>
      <p className={styles.hint}>
        時計で記録したランは、途中の最速区間も数えます。手で入れた記録は、距離がちょうど 1・5・10 km のときだけ数えます。
      </p>
    </section>
  )
}
