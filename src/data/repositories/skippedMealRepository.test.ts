import { describe, test, expect, beforeEach } from 'vitest'
import { resetDatabase } from '@/test/dbTestUtils'
import { EMPTY_NUTRITION } from '@/domain/nutrition'
import type { MealType } from '@/domain/types'
import { ValidationError } from '@/domain/validation'
import { addMealEntry, updateMealEntry } from './mealRepository'
import {
  listAllSkippedMeals,
  listSkippedMealsByDate,
  markMealSkipped,
  unmarkMealSkipped,
} from './skippedMealRepository'

beforeEach(async () => {
  await resetDatabase()
})

const DATE = '2026-09-24'
const RECORDED_AT = '2026-09-24T12:00:00.000Z'

const recordFood = (mealType: MealType, date = DATE) =>
  addMealEntry({
    date,
    mealType,
    foodId: '1',
    foodName: 'バナナ',
    grams: 90,
    nutrition: EMPTY_NUTRITION,
    recordedAt: RECORDED_AT,
  })

describe('markMealSkipped', () => {
  test('その日の区分を「食べなかった」として残す', async () => {
    // Act
    await markMealSkipped(DATE, 'breakfast', RECORDED_AT)

    // Assert
    const skipped = await listSkippedMealsByDate(DATE)
    expect(skipped.map((meal) => meal.mealType)).toEqual(['breakfast'])
  })

  test('2回押しても1件のまま', async () => {
    // Arrange
    await markMealSkipped(DATE, 'lunch', RECORDED_AT)

    // Act
    await markMealSkipped(DATE, 'lunch', RECORDED_AT)

    // Assert
    expect(await listSkippedMealsByDate(DATE)).toHaveLength(1)
  })

  test('食べたものを記録済みの区分には付けられない', async () => {
    // Arrange: 食べた記録と「食べなかった」が同居すると、どちらが正しいか分からない
    await recordFood('dinner')

    // Act & Assert
    await expect(markMealSkipped(DATE, 'dinner', RECORDED_AT)).rejects.toThrow(ValidationError)
    expect(await listSkippedMealsByDate(DATE)).toEqual([])
  })

  test('壊れた日付は受け付けない', async () => {
    await expect(markMealSkipped('2026-9-24', 'breakfast', RECORDED_AT)).rejects.toThrow(
      ValidationError,
    )
  })

  test('間食には付けられない', async () => {
    // Arrange: 間食は食べない日が普通で、記録漏れの判断に使わない
    const snack = 'snack' as unknown as 'breakfast'

    // Act & Assert
    await expect(markMealSkipped(DATE, snack, RECORDED_AT)).rejects.toThrow(ValidationError)
  })

  test('別の日の記録には影響しない', async () => {
    // Arrange
    await markMealSkipped('2026-09-23', 'breakfast', RECORDED_AT)

    // Act
    await markMealSkipped(DATE, 'dinner', RECORDED_AT)

    // Assert
    expect((await listSkippedMealsByDate(DATE)).map((meal) => meal.mealType)).toEqual([
      'dinner',
    ])
    expect(await listAllSkippedMeals()).toHaveLength(2)
  })
})

describe('unmarkMealSkipped', () => {
  test('「食べなかった」を取り消す', async () => {
    // Arrange
    await markMealSkipped(DATE, 'breakfast', RECORDED_AT)
    await markMealSkipped(DATE, 'lunch', RECORDED_AT)

    // Act
    await unmarkMealSkipped(DATE, 'breakfast')

    // Assert
    expect((await listSkippedMealsByDate(DATE)).map((meal) => meal.mealType)).toEqual([
      'lunch',
    ])
  })

  test('付いていなければ何もしない', async () => {
    await expect(unmarkMealSkipped(DATE, 'breakfast')).resolves.toBeUndefined()
  })
})

describe('食べたものを記録したとき', () => {
  test('同じ区分の「食べなかった」は外れる', async () => {
    // Arrange: 「食べなかった」にしたあとで、実は食べていたと気づいた
    await markMealSkipped(DATE, 'breakfast', RECORDED_AT)
    await markMealSkipped(DATE, 'lunch', RECORDED_AT)

    // Act
    await recordFood('breakfast')

    // Assert: 別の区分は残す
    expect((await listSkippedMealsByDate(DATE)).map((meal) => meal.mealType)).toEqual([
      'lunch',
    ])
  })

  test('別の区分から移してきたときも外れる', async () => {
    // Arrange
    const id = await recordFood('snack')
    await markMealSkipped(DATE, 'breakfast', RECORDED_AT)

    // Act
    await updateMealEntry(id, { mealType: 'breakfast' })

    // Assert
    expect(await listSkippedMealsByDate(DATE)).toEqual([])
  })

  test('別の日の「食べなかった」は外さない', async () => {
    // Arrange
    await markMealSkipped('2026-09-23', 'breakfast', RECORDED_AT)

    // Act
    await recordFood('breakfast', DATE)

    // Assert
    expect(await listSkippedMealsByDate('2026-09-23')).toHaveLength(1)
  })
})
