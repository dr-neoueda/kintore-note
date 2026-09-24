import { db } from '../db'
import { isValidDateKey, type DateKey } from '@/domain/date'
import { isMainMealType, type MainMealType, type SkippedMeal } from '@/domain/types'
import { ValidationError } from '@/domain/validation'

/**
 * 「食べなかった」の記録。
 *
 * 食べた記録と同じ区分に同居させない。どちらが正しいか分からなくなるため、
 * 付けるときは食べた記録が無いことを確かめ、食べた記録を足すときは外す（mealRepository 側）。
 */

function requireValidTarget(date: DateKey, mealType: MainMealType): void {
  if (!isValidDateKey(date)) {
    throw new ValidationError('日付の形式が正しくありません')
  }
  if (!isMainMealType(mealType)) {
    throw new ValidationError('「食べなかった」は朝食・昼食・夕食にだけ付けられます')
  }
}

/** その日の区分を「食べなかった」にする。すでに付いていれば何もしない。 */
export async function markMealSkipped(
  date: DateKey,
  mealType: MainMealType,
  recordedAt: string,
): Promise<void> {
  requireValidTarget(date, mealType)

  await db.transaction('rw', db.meals, db.skippedMeals, async () => {
    const eatenCount = await db.meals.where('[date+mealType]').equals([date, mealType]).count()
    if (eatenCount > 0) {
      throw new ValidationError('食べたものを記録済みの食事は「食べなかった」にできません')
    }

    const existing = await db.skippedMeals
      .where('[date+mealType]')
      .equals([date, mealType])
      .first()
    if (existing !== undefined) return

    await db.skippedMeals.add({ date, mealType, recordedAt })
  })
}

/** 「食べなかった」を取り消す。付いていなければ何もしない。 */
export async function unmarkMealSkipped(date: DateKey, mealType: MainMealType): Promise<void> {
  await db.skippedMeals.where('[date+mealType]').equals([date, mealType]).delete()
}

export async function listSkippedMealsByDate(date: DateKey): Promise<SkippedMeal[]> {
  return db.skippedMeals.where('date').equals(date).toArray()
}

/** バックアップと集計で使う、全期間の記録。 */
export async function listAllSkippedMeals(): Promise<SkippedMeal[]> {
  return db.skippedMeals.toArray()
}
