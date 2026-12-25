import { useState } from 'react'
import { MonthNavigator } from '@/components/MonthNavigator'
import { buildMonthGrid, formatMonthLabel, toMonthKey } from '@/domain/calendar'
import type { DateKey } from '@/domain/date'
import styles from './MonthCalendar.module.css'

interface MonthCalendarProps {
  readonly todayKey: DateKey
  /** 最初に出す月を決める日。省けば今日の月から始める。 */
  readonly initialDate?: DateKey
  /** 記録がある日。印を付けて、どこに記録済みかを分かるようにする。 */
  readonly recordedDates: ReadonlySet<DateKey>
  readonly onSelect: (date: DateKey) => void
}

/**
 * 月のカレンダー。
 *
 * `input[type="date"]` を使うと、iOS Safari では開いた瞬間に今日が確定して
 * change が飛び、過去の日を選べない。ネイティブの選択 UI に頼らず自前で描く。
 * ついでに、記録がある日が一目で分かるようになる。
 */
export function MonthCalendar({
  todayKey,
  initialDate = todayKey,
  recordedDates,
  onSelect,
}: MonthCalendarProps) {
  const [monthKey, setMonthKey] = useState(() => toMonthKey(initialDate))

  const weeks = buildMonthGrid(monthKey)
  const isCurrentMonth = monthKey === toMonthKey(todayKey)

  return (
    <section className={styles.calendar} aria-label="日付を選ぶ">
      <MonthNavigator monthKey={monthKey} onChange={setMonthKey} canGoNext={!isCurrentMonth} />

      <div className={styles.grid}>
        {weeks.flat().map((date, index) => {
          if (date === null) {
            // 前後の月にはみ出す枠。押せる要素にすると誤タップの的になる
            return <span key={`blank-${index}`} className={styles.blank} />
          }

          const day = Number(date.slice(8))
          const isFuture = date > todayKey
          const isToday = date === todayKey
          const hasRecord = recordedDates.has(date)

          const className = [
            styles.day,
            isToday ? styles.today : '',
            hasRecord ? styles.recorded : '',
          ]
            .filter((name) => name !== '')
            .join(' ')

          return (
            <button
              key={date}
              type="button"
              className={className}
              disabled={isFuture}
              onClick={() => onSelect(date)}
              aria-label={`${formatMonthLabel(monthKey)}${day}日${hasRecord ? '（記録あり）' : ''}`}
            >
              {day}
            </button>
          )
        })}
      </div>

      <p className={styles.hint}>
        日付を選ぶと、その日の記録を作ったり直したりできます。塗りつぶした日は記録済みです。
      </p>
    </section>
  )
}
