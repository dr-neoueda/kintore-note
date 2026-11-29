import { useLiveQuery } from 'dexie-react-hooks'
import { listAllCardioSessions } from '@/data/repositories/cardioRepository'
import { useTodayKey } from '@/hooks/useTodayKey'
import { FitnessTrendCard } from './FitnessTrendCard'
import { PersonalBestsCard } from './PersonalBestsCard'
import { RunDistanceCard } from './RunDistanceCard'
import styles from './RunningCharts.module.css'

/** グラフのタブの「ランニング」。積み重ね・自己ベスト・持久力の推移。 */
export function RunningChartsSection() {
  const todayKey = useTodayKey()
  const sessions = useLiveQuery(() => listAllCardioSessions(), [])

  if (sessions === undefined) return <p className="empty-state">読み込み中…</p>

  return (
    <div className={styles.section}>
      <RunDistanceCard sessions={sessions} todayKey={todayKey} />
      <PersonalBestsCard sessions={sessions} />
      <FitnessTrendCard sessions={sessions} />
    </div>
  )
}
