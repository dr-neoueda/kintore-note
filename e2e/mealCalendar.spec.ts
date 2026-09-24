import { expect, test, type Page } from '@playwright/test'
import { selectDateInCalendar } from './helpers/calendar'
import { markMealsSkipped } from './helpers/meals'
import { waitForPersisted } from './helpers/persistence'

/**
 * 食事の履歴のカレンダーと、3食そろった日だけを使うグラフ。
 * どの日のどの食事を書き忘れたかが分かり、書き忘れた日は分析に混ざらないことを確かめる。
 */

function dateKeyDaysAgo(daysAgo: number): string {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function calendarLabel(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  return `${year}年${month}月${day}日`
}

async function recordBananaBreakfast(page: Page): Promise<void> {
  await page.getByRole('button', { name: '朝食に追加' }).click()
  await page.getByLabel('食品名で探す').fill('バナナ')
  await page.getByRole('dialog').getByRole('button', { name: 'バナナを選ぶ' }).click()
  await page.getByRole('button', { name: '記録する' }).click()
  await expect(page.getByRole('main')).toContainText('バナナ')
}

const dayButton = (page: Page, dateKey: string) =>
  page
    .getByRole('region', { name: '食事の記録カレンダー' })
    .getByRole('button', { name: new RegExp(`^${calendarLabel(dateKey)}`) })

test.describe('食事の記録カレンダー', () => {
  test('3食それぞれの記録状況が日付ごとに分かる', async ({ page }) => {
    // Arrange: 朝食は食べ、昼食は食べず、夕食は書き忘れた
    await page.goto('/meals')
    await recordBananaBreakfast(page)
    await markMealsSkipped(page, ['昼食'])
    await waitForPersisted(page, 'meals', 1)

    // Act
    await page.goto('/meals/history')

    // Assert
    await expect(dayButton(page, dateKeyDaysAgo(0))).toHaveAccessibleName(
      `${calendarLabel(dateKeyDaysAgo(0))}（朝食 食べた、昼食 食べなかった、夕食 未記録）`,
    )
    const ring = dayButton(page, dateKeyDaysAgo(0)).locator('svg path')
    await expect(ring).toHaveCount(3)
    await expect(ring.nth(0)).toHaveAttribute('data-status', 'eaten')
    await expect(ring.nth(1)).toHaveAttribute('data-status', 'skipped')
    await expect(ring.nth(2)).toHaveAttribute('data-status', 'missing')
  })

  test('一覧に、書き忘れた食事を出す', async ({ page }) => {
    // Arrange
    await page.goto('/meals')
    await recordBananaBreakfast(page)
    await waitForPersisted(page, 'meals', 1)

    // Act
    await page.goto('/meals/history')

    // Assert
    await expect(page.getByRole('main')).toContainText('未記録: 昼食・夕食')
  })

  test('書き忘れた日を選ぶと、その日の記録画面が開く', async ({ page }) => {
    // Arrange: 2日前に記録を始め、昨日は何も書いていない
    const firstDay = dateKeyDaysAgo(2)
    const forgottenDay = dateKeyDaysAgo(1)
    await page.goto(`/meals?date=${firstDay}`)
    await recordBananaBreakfast(page)
    await waitForPersisted(page, 'meals', 1)
    await page.goto('/meals/history')
    // 月の初日に走らせると、昨日は前の月にある
    if (forgottenDay.slice(0, 7) !== dateKeyDaysAgo(0).slice(0, 7)) {
      await page.getByRole('button', { name: '前の月' }).click()
    }

    await expect(dayButton(page, forgottenDay)).toHaveAccessibleName(
      `${calendarLabel(forgottenDay)}（朝食 未記録、昼食 未記録、夕食 未記録）`,
    )

    // Act
    await selectDateInCalendar(page, forgottenDay)

    // Assert
    await expect(page).toHaveURL(new RegExp(`/meals\\?date=${forgottenDay}$`))
    await expect(page.getByRole('button', { name: '朝食は食べなかった' })).toBeVisible()
  })

  test('使い始める前の日には輪を出さない', async ({ page }) => {
    // Arrange: 今日から使い始めた
    await page.goto('/meals')
    await recordBananaBreakfast(page)
    await waitForPersisted(page, 'meals', 1)

    // Act
    await page.goto('/meals/history')

    // Assert: 使っていなかった日まで書き忘れに見えないようにする
    await expect(dayButton(page, dateKeyDaysAgo(0)).locator('svg')).toHaveCount(1)
    await page.getByRole('button', { name: '前の月' }).click()
    await expect(
      page.getByRole('region', { name: '食事の記録カレンダー' }).locator('button [data-status]'),
    ).toHaveCount(0)
  })
})

test.describe('グラフは3食そろった日だけで分析する', () => {
  test('1食しか記録していない日は使わない', async ({ page }) => {
    // Arrange: 朝食だけ記録し、昼と夕は書き忘れた
    await page.goto('/meals')
    await recordBananaBreakfast(page)
    await waitForPersisted(page, 'meals', 1)

    // Act
    await page.goto('/meals/charts')

    // Assert: 84kcal の日を平均に混ぜない
    await expect(page.getByRole('main')).toContainText('3食そろった日がありません')
    await expect(page.getByRole('main')).not.toContainText('エネルギーの推移')
  })

  test('「食べなかった」で埋めれば、そろった日として分析に入る', async ({ page }) => {
    // Arrange
    await page.goto('/meals')
    await recordBananaBreakfast(page)
    await markMealsSkipped(page, ['昼食', '夕食'])
    await waitForPersisted(page, 'meals', 1)

    // Act
    await page.goto('/meals/charts')

    // Assert
    await expect(page.getByTestId('analysis-days-note')).toContainText('3食とも記録した1日')
    await expect(page.getByRole('main')).toContainText('エネルギーの推移')
  })

  test('除いた日があれば、その数を断る', async ({ page }) => {
    // Arrange: 昨日は朝食だけ、今日は3食そろっている
    await page.goto(`/meals?date=${dateKeyDaysAgo(1)}`)
    await recordBananaBreakfast(page)
    await page.goto('/meals')
    await recordBananaBreakfast(page)
    await markMealsSkipped(page, ['昼食', '夕食'])
    await waitForPersisted(page, 'meals', 2)

    // Act
    await page.goto('/meals/charts')

    // Assert
    await expect(page.getByTestId('analysis-days-note')).toContainText('3食とも記録した1日')
    await expect(page.getByTestId('analysis-days-note')).toContainText('記録が欠けている1日')
  })
})
