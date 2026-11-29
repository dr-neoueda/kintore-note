import { useMemo } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatPace } from '@/domain/cardio'
import { buildPaceAxis, buildRunChartPoints, type PaceAxis, type RunChartPoint } from '@/domain/run/chartPoints'
import type { RunSample } from '@/domain/run/runTypes'
import { useChartTheme } from '../charts/useChartTheme'
import styles from './RunTrendCharts.module.css'

interface RunTrendChartsProps {
  readonly samples: readonly RunSample[]
}

type ValueKey = Exclude<keyof RunChartPoint, 'km'>

interface ChartSpec {
  readonly key: ValueKey
  readonly title: string
  /** ペースは数字が小さいほど速いので、上を速くするため軸を逆にする。 */
  readonly isReversed: boolean
  readonly format: (value: number) => string
}

const CHARTS: readonly ChartSpec[] = [
  { key: 'paceSecPerKm', title: 'ペース（/km）', isReversed: true, format: (value) => formatPace(value) },
  { key: 'heartRate', title: '心拍（拍/分）', isReversed: false, format: (value) => `${Math.round(value)}` },
  { key: 'altitudeM', title: '標高（m）', isReversed: false, format: (value) => `${Math.round(value)}` },
]

const CHART_MARGIN = { top: 4, right: 12, bottom: 0, left: 0 }

/** 縦軸の数字の幅（px）。ペースの「16'45"」が欠けない幅。 */
const Y_AXIS_WIDTH = 52

/** 横軸の距離は小数1桁まで（最後の目盛りが 10.142 km のように細かくならないように）。 */
function formatKmTick(km: number): string {
  return `${Math.round(km * 10) / 10}`
}

interface AxisOptions {
  readonly domain: readonly [number | string, number | string]
  readonly ticks?: readonly number[]
  readonly allowDataOverflow: boolean
}

/** ペースは極端な値を切った範囲、ほかは値の範囲に少し余白を足す。 */
function axisOptions(spec: ChartSpec, paceAxis: PaceAxis | null): AxisOptions {
  if (spec.key === 'paceSecPerKm' && paceAxis !== null) {
    return { domain: paceAxis.domain, ticks: paceAxis.ticks, allowDataOverflow: true }
  }
  return { domain: ['dataMin - 5', 'dataMax + 5'], allowDataOverflow: false }
}

function hasValues(points: readonly RunChartPoint[], key: ValueKey): boolean {
  return points.some((point) => point[key] !== null)
}

/** 距離を横軸にした、ペース・心拍・標高の推移。 */
export function RunTrendCharts({ samples }: RunTrendChartsProps) {
  const theme = useChartTheme()
  // 記録の購読が更新されるたびに作り直さないよう、点が変わったときだけ計算する
  const points = useMemo(() => buildRunChartPoints(samples), [samples])
  const paceAxis = useMemo(() => buildPaceAxis(points), [points])
  const specs = useMemo(() => CHARTS.filter((spec) => hasValues(points, spec.key)), [points])
  if (specs.length === 0) return null

  return (
    <section className={styles.card} aria-label="推移のグラフ">
      {specs.map((spec) => {
        const axis = axisOptions(spec, paceAxis)
        return (
        <div key={spec.key} className={styles.block}>
          <h2 className={styles.title}>{spec.title}</h2>
          <div className={styles.chart}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={CHART_MARGIN}>
                <CartesianGrid stroke={theme.palette.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="km"
                  type="number"
                  domain={[0, 'dataMax']}
                  tick={theme.axisStyle}
                  stroke={theme.palette.axis}
                  tickFormatter={formatKmTick}
                  unit=" km"
                />
                <YAxis
                  reversed={spec.isReversed}
                  domain={[...axis.domain]}
                  {...(axis.ticks !== undefined ? { ticks: [...axis.ticks] } : {})}
                  allowDataOverflow={axis.allowDataOverflow}
                  tick={theme.axisStyle}
                  stroke={theme.palette.axis}
                  width={Y_AXIS_WIDTH}
                  tickFormatter={(value: number) => spec.format(value)}
                />
                <Tooltip
                  contentStyle={theme.tooltipStyle}
                  labelStyle={theme.tooltipLabelStyle}
                  labelFormatter={(km) => `${Number(km).toFixed(2)} km`}
                  formatter={(value) => [spec.format(Number(value)), spec.title]}
                />
                <Line
                  type="monotone"
                  dataKey={spec.key}
                  stroke={theme.palette.maxWeight}
                  strokeWidth={1.75}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        )
      })}
    </section>
  )
}
