import { describe, test, expect } from 'vitest'
import type { MainMealType, MealEntry, MealType, SkippedMeal } from '@/domain/types'
import {
  averageNutrition,
  isCompleteDay,
  listMissingMealTypes,
  summarizeMealDays,
  takeRecentDays,
} from './mealDays'

const entry = (
  date: string,
  kcal: number,
  protein = 0,
  mealType: MealType = 'breakfast',
): MealEntry => ({
  date,
  mealType,
  foodId: '1',
  foodName: '食品',
  grams: 100,
  nutrition: { kcal, protein, fat: 0, carb: 0, fiber: 0, salt: 0 },
  order: 1,
  recordedAt: `${date}T10:00:00.000Z`,
})

describe('summarizeMealDays', () => {
  test('日ごとに合計する', () => {
    // Arrange
    const entries = [entry('2026-08-08', 300), entry('2026-08-08', 200), entry('2026-08-07', 500)]

    // Act
    const days = summarizeMealDays(entries)

    // Assert
    expect(days).toHaveLength(2)
    expect(days[0]?.nutrition.kcal).toBe(500)
    expect(days[0]?.itemCount).toBe(2)
  })

  test('新しい日から順に並べる', () => {
    // Arrange
    const entries = [entry('2026-08-06', 100), entry('2026-08-08', 100), entry('2026-08-07', 100)]

    // Act & Assert
    expect(summarizeMealDays(entries).map((day) => day.date)).toEqual([
      '2026-08-08',
      '2026-08-07',
      '2026-08-06',
    ])
  })

  test('記録が無ければ空', () => {
    expect(summarizeMealDays([])).toEqual([])
  })
})

describe('takeRecentDays', () => {
  test('直近だけを古い順で返す', () => {
    // Arrange: グラフは左から右へ時間が進む
    const days = summarizeMealDays([
      entry('2026-08-06', 100),
      entry('2026-08-07', 100),
      entry('2026-08-08', 100),
    ])

    // Act & Assert
    expect(takeRecentDays(days, 2).map((day) => day.date)).toEqual(['2026-08-07', '2026-08-08'])
  })
})

describe('averageNutrition', () => {
  test('記録がある日だけで割る', () => {
    // Arrange: 記録の無い日を0として混ぜると、実態より低く見える
    const days = summarizeMealDays([entry('2026-08-08', 2000, 100), entry('2026-08-06', 1000, 50)])

    // Act
    const average = averageNutrition(days)

    // Assert
    expect(average.kcal).toBe(1500)
    expect(average.protein).toBe(75)
  })

  test('記録が無ければ0', () => {
    expect(averageNutrition([]).kcal).toBe(0)
  })
})

const skipped = (date: string, mealType: MainMealType): SkippedMeal => ({
  date,
  mealType,
  recordedAt: `${date}T10:00:00.000Z`,
})

describe('3食の記録状況', () => {
  test('食べた区分・食べなかった区分・未記録の区分を見分ける', () => {
    // Arrange
    const entries = [entry('2026-09-24', 500, 0, 'breakfast')]
    const skips = [skipped('2026-09-24', 'lunch')]

    // Act
    const [day] = summarizeMealDays(entries, skips)

    // Assert
    expect(day?.mealStatus).toEqual({ breakfast: 'eaten', lunch: 'skipped', dinner: 'missing' })
  })

  test('「食べなかった」だけの日も、摂取0の日として並ぶ', () => {
    // Arrange: 3食とも食べなかった日は、記録漏れではなく本当に0
    const skips = [
      skipped('2026-09-24', 'breakfast'),
      skipped('2026-09-24', 'lunch'),
      skipped('2026-09-24', 'dinner'),
    ]

    // Act
    const days = summarizeMealDays([], skips)

    // Assert
    expect(days).toHaveLength(1)
    expect(days[0]?.nutrition.kcal).toBe(0)
    expect(days[0]?.itemCount).toBe(0)
    expect(isCompleteDay(days[0]!)).toBe(true)
  })

  test('食べた記録と「食べなかった」が同居していたら、食べた方を採る', () => {
    // Arrange: 手で直したバックアップなどで起こりうる
    const days = summarizeMealDays(
      [entry('2026-09-24', 500, 0, 'dinner')],
      [skipped('2026-09-24', 'dinner')],
    )

    // Assert
    expect(days[0]?.mealStatus.dinner).toBe('eaten')
  })

  test('間食は3食の判断に含めない', () => {
    // Arrange
    const days = summarizeMealDays([entry('2026-09-24', 200, 0, 'snack')])

    // Assert
    expect(days[0]?.mealStatus).toEqual({
      breakfast: 'missing',
      lunch: 'missing',
      dinner: 'missing',
    })
  })
})

describe('isCompleteDay', () => {
  test('3食とも食べていればそろっている', () => {
    const [day] = summarizeMealDays([
      entry('2026-09-24', 400, 0, 'breakfast'),
      entry('2026-09-24', 600, 0, 'lunch'),
      entry('2026-09-24', 800, 0, 'dinner'),
    ])

    expect(isCompleteDay(day!)).toBe(true)
  })

  test('「食べなかった」も記録済みとして数える', () => {
    const [day] = summarizeMealDays(
      [entry('2026-09-24', 600, 0, 'lunch'), entry('2026-09-24', 800, 0, 'dinner')],
      [skipped('2026-09-24', 'breakfast')],
    )

    expect(isCompleteDay(day!)).toBe(true)
  })

  test('1食でも未記録ならそろっていない', () => {
    // Arrange: 夕食を書き忘れた日。摂取が実際より極端に少なく出る
    const [day] = summarizeMealDays([
      entry('2026-09-24', 400, 0, 'breakfast'),
      entry('2026-09-24', 600, 0, 'lunch'),
    ])

    expect(isCompleteDay(day!)).toBe(false)
  })
})

describe('listMissingMealTypes', () => {
  test('未記録の区分を朝・昼・夕の順で返す', () => {
    // Arrange
    const [day] = summarizeMealDays([entry('2026-09-24', 600, 0, 'lunch')])

    // Act & Assert
    expect(listMissingMealTypes(day!.mealStatus)).toEqual(['breakfast', 'dinner'])
  })
})
