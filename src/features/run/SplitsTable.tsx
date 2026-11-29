import { formatPace } from '@/domain/cardio'
import { formatDuration } from '@/domain/duration'
import { splitPaceSecPerKm } from '@/domain/run/formatRun'
import { findFastestRowIndex } from '@/domain/run/lapDisplay'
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

/** 区間ごとのタイム・ペース・心拍。いちばん速い区間（短い端数は除く）を太字にする。 */
export function SplitsTable({ title, firstColumn, rows }: SplitsTableProps) {
  const paces = rows.map((row) => splitPaceSecPerKm(row))
  // 最後の短い端数や回復のラップは比べない（1 km あたりに直すと速く見えるため）
  const fastestIndex = findFastestRowIndex(rows)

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
            <tr key={row.label} className={index === fastestIndex ? styles.fastest : undefined}>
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
