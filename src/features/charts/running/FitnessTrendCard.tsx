import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDateLabelWithYear, formatShortDateLabel } from '@/domain/date'
import { buildFitnessTrend, type FitnessPoint } from '@/domain/run/runStats'
import type { CardioSession } from '@/domain/types'
import { useChartTheme } from '../useChartTheme'
import styles from './RunningCharts.module.css'

interface FitnessTrendCardProps {
  readonly sessions: readonly CardioSession[]
}

type TrendKey = 'vo2max' | 'metersPerBeat'

interface TrendSpec {
  readonly key: TrendKey
  readonly title: string
  readonly format: (value: number) => string
}

const TRENDS: readonly TrendSpec[] = [
  { key: 'vo2max', title: '推定 VO2max（ml/kg/分）', format: (value) => value.toFixed(1) },
  { key: 'metersPerBeat', title: '1拍あたりの距離（m/拍）', format: (value) => value.toFixed(2) },
]

const CHART_MARGIN = { top: 8, right: 12, bottom: 0, left: -4 }

function hasValues(points: readonly FitnessPoint[], key: TrendKey): boolean {
  return points.some((point) => point[key] !== null)
}

/**
 * 持久力の推移。どちらも大きくなるほど持久力が伸びている。
 * VO2max は Suunto が計算した値、1拍あたりの距離はこのアプリが記録から計算した値。
 */
export function FitnessTrendCard({ sessions }: FitnessTrendCardProps) {
  const theme = useChartTheme()
  const points = buildFitnessTrend(sessions).map((point) => ({
    ...point,
    label: formatShortDateLabel(point.date),
  }))
  const specs = TRENDS.filter((spec) => hasValues(points, spec.key))

  return (
    <section className={styles.card} aria-label="持久力の推移">
      <div className={styles.cardHeader}>
        <h2 className={styles.cardTitle}>持久力の推移</h2>
      </div>
      {specs.length === 0 ? (
        <p className={styles.empty}>時計で記録したランを読み込むと、ここに推移が出ます。</p>
      ) : (
        specs.map((spec) => (
          <div key={spec.key}>
            <h3 className={styles.chartTitle}>{spec.title}</h3>
            <div className={styles.smallChart}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={points} margin={CHART_MARGIN}>
                  <CartesianGrid stroke={theme.palette.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={theme.axisStyle} stroke={theme.palette.axis} interval="preserveStartEnd" />
                  <YAxis
                    tick={theme.axisStyle}
                    stroke={theme.palette.axis}
                    width={44}
                    domain={['auto', 'auto']}
                    tickFormatter={(value: number) => spec.format(value)}
                  />
                  <Tooltip
                    contentStyle={theme.tooltipStyle}
                    labelStyle={theme.tooltipLabelStyle}
                    formatter={(value) => [spec.format(Number(value)), spec.title]}
                    // 軸は「11/28」と短くし、吹き出しでは年まで出す（1年以上たつと月日だけでは紛れる）
                    labelFormatter={(label, payload) => {
                      const date = (payload?.[0]?.payload as FitnessPoint | undefined)?.date
                      return date === undefined ? String(label) : formatDateLabelWithYear(date)
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey={spec.key}
                    stroke={theme.palette.maxWeight}
                    strokeWidth={2}
                    dot={{ r: 3, fill: theme.palette.maxWeight, stroke: theme.palette.maxWeight }}
                    connectNulls
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))
      )}
      <p className={styles.hint}>
        どちらも大きくなるほど持久力が伸びています。1拍あたりの距離は、同じ心拍でどれだけ進めたか（走り始めの5分と止まっている間を除く）。
      </p>
    </section>
  )
}
