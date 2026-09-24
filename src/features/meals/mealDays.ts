import type { DateKey } from '@/domain/date'
import { sumNutrition, type Nutrition } from '@/domain/nutrition'
import {
  MAIN_MEAL_TYPES,
  type MainMealType,
  type MealEntry,
  type SkippedMeal,
} from '@/domain/types'

/**
 * 1食ぶんの記録の状況。
 * - eaten: 食べたものを記録した
 * - skipped: 「食べなかった」と記録した
 * - missing: どちらも無い（書き忘れの可能性がある）
 */
export type MealStatus = 'eaten' | 'skipped' | 'missing'

export type DayMealStatus = Readonly<Record<MainMealType, MealStatus>>

export interface MealDaySummary {
  readonly date: DateKey
  readonly nutrition: Nutrition
  readonly itemCount: number
  /** 朝・昼・夕それぞれを記録したか。 */
  readonly mealStatus: DayMealStatus
}

function buildMealStatus(
  dayEntries: readonly MealEntry[],
  daySkips: readonly SkippedMeal[],
): DayMealStatus {
  const statusOf = (mealType: MainMealType): MealStatus => {
    // 食べた記録を優先する。同居していたら「食べなかった」の方が誤り
    if (dayEntries.some((entry) => entry.mealType === mealType)) return 'eaten'
    if (daySkips.some((skip) => skip.mealType === mealType)) return 'skipped'
    return 'missing'
  }

  return {
    breakfast: statusOf('breakfast'),
    lunch: statusOf('lunch'),
    dinner: statusOf('dinner'),
  }
}

function groupByDate<T extends { readonly date: DateKey }>(items: readonly T[]): Map<DateKey, T[]> {
  const byDate = new Map<DateKey, T[]>()
  for (const item of items) {
    byDate.set(item.date, [...(byDate.get(item.date) ?? []), item])
  }
  return byDate
}

/**
 * 食事の記録を日ごとにまとめ、新しい日から順に返す。
 * 履歴の一覧・カレンダーとグラフで使う。
 *
 * 「食べなかった」だけの日も並べる。3食とも食べなかった日は、書き忘れではなく本当に0だから。
 */
export function summarizeMealDays(
  entries: readonly MealEntry[],
  skippedMeals: readonly SkippedMeal[] = [],
): MealDaySummary[] {
  const entriesByDate = groupByDate(entries)
  const skipsByDate = groupByDate(skippedMeals)
  const dates = new Set([...entriesByDate.keys(), ...skipsByDate.keys()])

  return [...dates]
    .map((date) => {
      const dayEntries = entriesByDate.get(date) ?? []
      return {
        date,
        nutrition: sumNutrition(dayEntries.map((entry) => entry.nutrition)),
        itemCount: dayEntries.length,
        mealStatus: buildMealStatus(dayEntries, skipsByDate.get(date) ?? []),
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** まだ記録していない区分を、朝・昼・夕の順で返す。 */
export function listMissingMealTypes(status: DayMealStatus): MainMealType[] {
  return MAIN_MEAL_TYPES.filter((mealType) => status[mealType] === 'missing')
}

/**
 * 3食とも記録した日か。「食べなかった」も記録に数える。
 *
 * 1食でも書き忘れた日を集計に混ぜると、摂取が実際より極端に少なく出る。
 * グラフの分析は、そろっている日だけで行う。
 */
export function isCompleteDay(day: Pick<MealDaySummary, 'mealStatus'>): boolean {
  return listMissingMealTypes(day.mealStatus).length === 0
}

/** 直近 days 日ぶんを、古い順（グラフの並び）で返す。 */
export function takeRecentDays(
  summaries: readonly MealDaySummary[],
  days: number,
): MealDaySummary[] {
  return [...summaries].slice(0, days).reverse()
}

/** 記録がある日だけを対象にした平均。記録のない日を0として薄めない。 */
export function averageNutrition(summaries: readonly MealDaySummary[]): Nutrition {
  if (summaries.length === 0) {
    return { kcal: 0, protein: 0, fat: 0, carb: 0, fiber: 0, salt: 0 }
  }

  const total = sumNutrition(summaries.map((summary) => summary.nutrition))
  const count = summaries.length

  return {
    kcal: Math.round(total.kcal / count),
    protein: Math.round((total.protein / count) * 10) / 10,
    fat: Math.round((total.fat / count) * 10) / 10,
    carb: Math.round((total.carb / count) * 10) / 10,
    fiber: Math.round((total.fiber / count) * 10) / 10,
    salt: Math.round((total.salt / count) * 10) / 10,
  }
}
