import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { DateKey } from '@/domain/date'
import {
  averageRunDays,
  buildMonthlyDistance,
  buildWeeklyDistance,
  type DistanceBucket,
} from '@/domain/run/runStats'
import type { CardioSession } from '@/domain/types'
import { useChartTheme } from '../useChartTheme'
import styles from './RunningCharts.module.css'

type Unit = 'week' | 'month'

const UNITS: readonly { readonly key: Unit; readonly label: string }[] = [
  { key: 'week', label: '週' },
  { key: 'month', label: '月' },
]

interface RunDistanceCardProps {
  readonly sessions: readonly CardioSession[]
  readonly todayKey: DateKey
}

const CHART_MARGIN = { top: 8, right: 12, bottom: 0, left: -12 }

/** 週ごと（直近12週）・月ごと（直近12か月）の走った距離と日数。 */
export function RunDistanceCard({ sessions, todayKey }: RunDistanceCardProps) {
  const theme = useChartTheme()
  const [unit, setUnit] = useState<Unit>('week')
  const buckets =
    unit === 'week' ? buildWeeklyDistance(sessions, todayKey) : buildMonthlyDistance(sessions, todayKey)
  const current = buckets[buckets.length - 1]
  const previous = buckets[buckets.length - 2]
  const unitLabel = unit === 'week' ? '週' : '月'

  return (
    <section className={styles.card} aria-label="走った距離">
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>走った距離</h2>
        <div className={styles.toggle} role="group" aria-label="集計の単位">
          {UNITS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={unit === key}
              className={`${styles.toggleButton} ${unit === key ? styles.toggleActive : ''}`}
              onClick={() => setUnit(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.summary}>
        <div>
          <div className={styles.metricValue} data-testid="run-distance-current">
            {current?.km ?? 0} km
          </div>
          <div className={styles.metricLabel}>
            今{unitLabel}（{current?.runDays ?? 0}日）
          </div>
        </div>
        <div>
          <div className={styles.metricValue}>{previous?.km ?? 0} km</div>
          <div className={styles.metricLabel}>
            先{unitLabel}（{previous?.runDays ?? 0}日）
          </div>
        </div>
        <div>
          <div className={styles.metricValue} data-testid="run-days-average">
            {averageRunDays(buckets)} 日
          </div>
          <div className={styles.metricLabel}>
            1{unitLabel}あたりの走った日（今{unitLabel}を除く）
          </div>
        </div>
      </div>

      <div className={styles.chart}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={[...buckets]} margin={CHART_MARGIN}>
            <CartesianGrid stroke={theme.palette.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={theme.axisStyle} stroke={theme.palette.axis} interval="preserveStartEnd" />
            <YAxis tick={theme.axisStyle} stroke={theme.palette.axis} width={40} allowDecimals={false} />
            <Tooltip
              contentStyle={theme.tooltipStyle}
              labelStyle={theme.tooltipLabelStyle}
              cursor={theme.cursorStyle}
              formatter={(value, _name, item) => [
                `${String(value)} km（${(item.payload as DistanceBucket).runDays}日）`,
                '距離',
              ]}
            />
            <Bar dataKey="km" fill={theme.palette.maxWeight} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className={styles.hint}>
        ランニングだけを数えます（ウォーキング・バイクは含めません）。週は月曜はじまりです。
      </p>
    </section>
  )
}
