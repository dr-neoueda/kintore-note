import { formatPace } from '@/domain/cardio'
import { formatDuration } from '@/domain/duration'
import { splitPaceSecPerKm } from '@/domain/run/formatRun'
import styles from './SplitsTable.module.css'

/** 表の1行。1 km ごとの区間にも時計のラップにも使う。 */
export interface SplitRow {
  readonly label: string
  readonly distanceM: number
  readonly timerSec: number
  readonly avgHeartRate: number | null
}

interface SplitsTableProps {
  readonly title: string
  readonly firstColumn: string
  readonly rows: readonly SplitRow[]
}

/** 区間ごとのタイム・ペース・心拍。いちばん速い区間を太字にする。 */
export function SplitsTable({ title, firstColumn, rows }: SplitsTableProps) {
  const paces = rows.map((row) => splitPaceSecPerKm(row))
  const fastest = Math.min(...paces.filter((pace): pace is number => pace !== null))

  return (
    <section className={styles.card} aria-label={title}>
      <h2 className={styles.title}>{title}</h2>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">{firstColumn}</th>
            <th scope="col">タイム</th>
            <th scope="col">ペース</th>
            <th scope="col">心拍</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.label} className={paces[index] === fastest ? styles.fastest : undefined}>
              <td>{row.label}</td>
              <td>{formatDuration(row.timerSec)}</td>
              <td>{formatPace(paces[index] ?? null)}</td>
              <td>{row.avgHeartRate ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
