import { MAIN_MEAL_TYPES, type MainMealType } from '@/domain/types'
import type { DayMealStatus } from './mealDays'
import styles from './MealStatusRing.module.css'

/**
 * 1日の3食を、円を3等分した輪で表す。
 *
 * 輪の中に日付の数字を置けるよう、塗りつぶしの円ではなく輪にしている。
 * 読む順（左上→右上→下）が時計回りになるよう、朝食を左上に置く。
 */

const VIEWBOX_SIZE = 40
const CENTER = VIEWBOX_SIZE / 2
const RADIUS = 17
/** 区切りの隙間。無いと3つの区分が1本の輪に見える。 */
const GAP_DEG = 14

/** 各区分が占める角度（12時の位置から時計回り）。 */
const SEGMENT_DEGREES: Readonly<Record<MainMealType, readonly [number, number]>> = {
  breakfast: [240, 360],
  lunch: [0, 120],
  dinner: [120, 240],
}

function toPoint(degrees: number): string {
  const radians = (degrees * Math.PI) / 180
  const x = CENTER + RADIUS * Math.sin(radians)
  const y = CENTER - RADIUS * Math.cos(radians)
  return `${x.toFixed(2)} ${y.toFixed(2)}`
}

/** 1区分ぶんの弧。120° より小さいので large-arc は常に 0。 */
function buildSegmentPath(mealType: MainMealType): string {
  const [start, end] = SEGMENT_DEGREES[mealType]
  const from = toPoint(start + GAP_DEG / 2)
  const to = toPoint(end - GAP_DEG / 2)
  return `M ${from} A ${RADIUS} ${RADIUS} 0 0 1 ${to}`
}

interface MealStatusRingProps {
  readonly status: DayMealStatus
  readonly className?: string
}

export function MealStatusRing({ status, className }: MealStatusRingProps) {
  return (
    <svg
      className={[styles.ring, className].filter(Boolean).join(' ')}
      viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
      aria-hidden="true"
    >
      {MAIN_MEAL_TYPES.map((mealType) => (
        <path
          key={mealType}
          d={buildSegmentPath(mealType)}
          className={`${styles.segment} ${styles[status[mealType]]}`}
          data-meal={mealType}
          data-status={status[mealType]}
        />
      ))}
    </svg>
  )
}
