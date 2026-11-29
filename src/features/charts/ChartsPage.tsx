import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { RunningChartsSection } from './running/RunningChartsSection'
import { StrengthChartsSection } from './StrengthChartsSection'
import styles from './ChartsPage.module.css'

type Tab = 'strength' | 'running'

const TABS: readonly { readonly key: Tab; readonly label: string }[] = [
  { key: 'strength', label: '筋トレ' },
  { key: 'running', label: 'ランニング' },
]

const TAB_PARAM = 'tab'

/**
 * 運動の振り返り。筋トレとランニングを切り替えて見る。
 *
 * 切り替えはアドレス（?tab=running）に持たせる。自己ベストを押してランの詳細へ行き、
 * 戻ってきたときにランニングの表示のまま戻れるようにするため。
 */
export function ChartsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tab: Tab = searchParams.get(TAB_PARAM) === 'running' ? 'running' : 'strength'

  const selectTab = (next: Tab) => {
    setSearchParams(next === 'strength' ? {} : { [TAB_PARAM]: next }, { replace: true })
  }

  return (
    <>
      <PageHeader title="グラフ" />

      <div className={styles.content}>
        <div className={styles.segmented} role="tablist" aria-label="グラフの種類">
          {TABS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`${styles.segment} ${tab === key ? styles.segmentActive : ''}`}
              onClick={() => selectTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'strength' ? <StrengthChartsSection /> : <RunningChartsSection />}
      </div>
    </>
  )
}
