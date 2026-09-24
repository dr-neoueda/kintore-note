import { ChevronRightIcon } from './icons'
import { WEEKDAY_LABELS, addMonths, formatMonthLabel, type MonthKey } from '@/domain/calendar'
import styles from './MonthNavigator.module.css'

interface MonthNavigatorProps {
  readonly monthKey: MonthKey
  readonly onChange: (monthKey: MonthKey) => void
  /** 次の月へ進めるか。未来の月は記録できないので、今月で止める。 */
  readonly canGoNext: boolean
}

/** カレンダーの月送りと曜日の見出し。運動と食事のカレンダーで共有する。 */
export function MonthNavigator({ monthKey, onChange, canGoNext }: MonthNavigatorProps) {
  return (
    <>
      <div className={styles.header}>
        <button
          type="button"
          className={styles.navButton}
          onClick={() => onChange(addMonths(monthKey, -1))}
          aria-label="前の月"
        >
          <span className={styles.chevronLeft}>
            <ChevronRightIcon size={18} />
          </span>
        </button>

        <h2 className={styles.monthLabel}>{formatMonthLabel(monthKey)}</h2>

        <button
          type="button"
          className={styles.navButton}
          onClick={() => onChange(addMonths(monthKey, 1))}
          disabled={!canGoNext}
          aria-label="次の月"
        >
          <ChevronRightIcon size={18} />
        </button>
      </div>

      <div className={styles.weekdays} aria-hidden="true">
        {WEEKDAY_LABELS.map((label) => (
          <span key={label} className={styles.weekday}>
            {label}
          </span>
        ))}
      </div>
    </>
  )
}
