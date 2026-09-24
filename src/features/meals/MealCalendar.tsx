import { MonthNavigator } from '@/components/MonthNavigator'
import { buildMonthGrid, formatMonthLabel, toMonthKey, type MonthKey } from '@/domain/calendar'
import type { DateKey } from '@/domain/date'
import { MAIN_MEAL_TYPES, MEAL_TYPE_LABELS } from '@/domain/types'
import type { DayMealStatus, MealStatus } from './mealDays'
import { MealStatusRing } from './MealStatusRing'
import styles from './MealCalendar.module.css'

interface MealCalendarProps {
  readonly todayKey: DateKey
  readonly monthKey: MonthKey
  readonly onMonthChange: (monthKey: MonthKey) => void
  readonly statusByDate: ReadonlyMap<DateKey, DayMealStatus>
  /**
   * 最初に記録した日。これより前はアプリを使う前なので輪を出さない。
   * 出すと、使っていなかった日まで書き忘れに見える。
   */
  readonly firstRecordedDate: DateKey | null
  readonly onSelect: (date: DateKey) => void
}

/** 記録の無い日。3食とも未記録として輪を出す。 */
const UNRECORDED_DAY: DayMealStatus = {
  breakfast: 'missing',
  lunch: 'missing',
  dinner: 'missing',
}

const STATUS_LABELS: Readonly<Record<MealStatus, string>> = {
  eaten: '食べた',
  skipped: '食べなかった',
  missing: '未記録',
}

function describeStatus(status: DayMealStatus): string {
  return MAIN_MEAL_TYPES.map(
    (mealType) => `${MEAL_TYPE_LABELS[mealType]} ${STATUS_LABELS[status[mealType]]}`,
  ).join('、')
}

/**
 * 食事の記録状況を月で見るカレンダー。
 *
 * どの日のどの食事を書き忘れたかを一目で分かるようにする。
 * 書き忘れた日はグラフの集計から外れるため、見つけて埋められるようにしたい。
 */
export function MealCalendar({
  todayKey,
  monthKey,
  onMonthChange,
  statusByDate,
  firstRecordedDate,
  onSelect,
}: MealCalendarProps) {
  const weeks = buildMonthGrid(monthKey)
  const monthLabel = formatMonthLabel(monthKey)

  return (
    <section className={styles.calendar} aria-label="食事の記録カレンダー">
      <MonthNavigator
        monthKey={monthKey}
        onChange={onMonthChange}
        canGoNext={monthKey < toMonthKey(todayKey)}
      />

      <div className={styles.grid}>
        {weeks.flat().map((date, index) => {
          if (date === null) {
            // 前後の月にはみ出す枠。押せる要素にすると誤タップの的になる
            return <span key={`blank-${index}`} className={styles.blank} />
          }

          const day = Number(date.slice(8))
          const isFuture = date > todayKey
          const isBeforeFirstRecord = firstRecordedDate === null || date < firstRecordedDate
          const status = statusByDate.get(date) ?? UNRECORDED_DAY
          const hasRing = !isFuture && !isBeforeFirstRecord

          const className = [styles.day, date === todayKey ? styles.today : '']
            .filter((name) => name !== '')
            .join(' ')

          return (
            <button
              key={date}
              type="button"
              className={className}
              disabled={isFuture}
              onClick={() => onSelect(date)}
              aria-label={`${monthLabel}${day}日${hasRing ? `（${describeStatus(status)}）` : ''}`}
            >
              {hasRing && <MealStatusRing status={status} className={styles.ring} />}
              <span className={styles.dayNumber}>{day}</span>
            </button>
          )
        })}
      </div>

      <div className={styles.legend}>
        <div className={styles.legendRow}>
          <MealStatusRing
            status={{ breakfast: 'eaten', lunch: 'eaten', dinner: 'eaten' }}
            className={styles.legendRing}
          />
          <span>左上が朝食、右上が昼食、下が夕食</span>
        </div>
        <ul className={styles.legendRow}>
          <li className={styles.legendItem}>
            <span className={`${styles.swatch} ${styles.swatchEaten}`} />
            食べた
          </li>
          <li className={styles.legendItem}>
            <span className={`${styles.swatch} ${styles.swatchSkipped}`} />
            食べなかった
          </li>
          <li className={styles.legendItem}>
            <span className={`${styles.swatch} ${styles.swatchMissing}`} />
            未記録
          </li>
        </ul>
        <p className={styles.hint}>
          日付を押すと、その日の記録を直せます。3食そろった日だけがグラフの分析に使われます。
        </p>
      </div>
    </section>
  )
}
