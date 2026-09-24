import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { ChevronRightIcon } from '@/components/icons'
import { listAllMealEntries } from '@/data/repositories/mealRepository'
import { getSettings } from '@/data/repositories/settingsRepository'
import { listAllSkippedMeals } from '@/data/repositories/skippedMealRepository'
import { toMonthKey, type MonthKey } from '@/domain/calendar'
import { formatDateLabelWithYear, isValidDateKey, type DateKey } from '@/domain/date'
import { DEFAULT_NUTRITION_TARGET } from '@/domain/nutritionTarget'
import { MEAL_TYPE_LABELS } from '@/domain/types'
import { useTodayKey } from '@/hooks/useTodayKey'
import { MealCalendar } from './MealCalendar'
import { listMissingMealTypes, summarizeMealDays } from './mealDays'
import styles from './MealHistoryPage.module.css'

export function MealHistoryPage() {
  const navigate = useNavigate()
  const todayKey = useTodayKey()
  const [monthKey, setMonthKey] = useState<MonthKey>(() => toMonthKey(todayKey))

  const entries = useLiveQuery(() => listAllMealEntries(), [])
  const skippedMeals = useLiveQuery(() => listAllSkippedMeals(), [])
  const settings = useLiveQuery(() => getSettings(), [])

  const days = useMemo(
    () => summarizeMealDays(entries ?? [], skippedMeals ?? []),
    [entries, skippedMeals],
  )
  const statusByDate = useMemo(
    () => new Map(days.map((day) => [day.date, day.mealStatus])),
    [days],
  )
  /** 新しい順に並んでいるので、最後が最初に記録した日。 */
  const firstRecordedDate = days[days.length - 1]?.date ?? null

  /** 一覧は、カレンダーで開いている月の分だけにする。全期間だと長くなりすぎる。 */
  const daysInMonth = useMemo(
    () => days.filter((day) => toMonthKey(day.date) === monthKey),
    [days, monthKey],
  )

  const target = settings?.nutritionTarget ?? DEFAULT_NUTRITION_TARGET
  const isLoading = entries === undefined || skippedMeals === undefined

  /** 書き忘れた日も、選べばその日の記録画面で埋められる。 */
  const openDate = (dateKey: DateKey) => {
    if (!isValidDateKey(dateKey)) return
    navigate(`/meals?date=${dateKey}`)
  }

  return (
    <>
      <PageHeader
        title="食事の履歴"
        subtitle={days.length === 0 ? undefined : `${days.length} 日ぶんの記録`}
      />

      <div className={styles.content}>
        <MealCalendar
          todayKey={todayKey}
          monthKey={monthKey}
          onMonthChange={setMonthKey}
          statusByDate={statusByDate}
          firstRecordedDate={firstRecordedDate}
          onSelect={openDate}
        />

        {isLoading && <p className="empty-state">読み込み中…</p>}

        {!isLoading && daysInMonth.length === 0 && (
          <p className="empty-state">この月の記録はありません。</p>
        )}

        {daysInMonth.map((day) => {
          const missing = listMissingMealTypes(day.mealStatus)

          return (
            <Link key={day.date} to={`/meals?date=${day.date}`} className={styles.item}>
              <div className={styles.main}>
                <div className={styles.date}>{formatDateLabelWithYear(day.date)}</div>
                <div className={styles.macros}>
                  P{day.nutrition.protein} F{day.nutrition.fat} C{day.nutrition.carb}
                </div>
                {missing.length > 0 && (
                  <div className={styles.missing}>
                    未記録: {missing.map((mealType) => MEAL_TYPE_LABELS[mealType]).join('・')}
                  </div>
                )}
              </div>
              <div className={styles.stats}>
                <div className={styles.kcal}>{day.nutrition.kcal} kcal</div>
                <div className={styles.diff}>
                  {day.nutrition.kcal <= target.kcal
                    ? `目標まで ${target.kcal - day.nutrition.kcal}`
                    : `${day.nutrition.kcal - target.kcal} 超過`}
                </div>
              </div>
              <span className={styles.chevron}>
                <ChevronRightIcon size={18} />
              </span>
            </Link>
          )
        })}
      </div>
    </>
  )
}
