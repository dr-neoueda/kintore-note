import { expect, test, type Page } from '@playwright/test'
import { markMealsSkipped } from './helpers/meals'
import { waitForPersisted } from './helpers/persistence'

/**
 * 「食べなかった」の記録。
 * 記録が無いだけでは書き忘れと区別できず、摂取が実際より少なく集計されてしまう。
 */

async function openMeals(page: Page): Promise<void> {
  await page.goto('/meals')
  await expect(page.getByRole('heading', { name: '食事' })).toBeVisible()
}

async function addBanana(page: Page, mealLabel: string): Promise<void> {
  await page.getByRole('button', { name: `${mealLabel}に追加` }).click()
  await page.getByLabel('食品名で探す').fill('バナナ')
  await page.getByRole('dialog').getByRole('button', { name: 'バナナを選ぶ' }).click()
  await page.getByRole('button', { name: '記録する' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

const section = (page: Page, label: string) => page.getByRole('region', { name: label })

test.describe('食べなかった食事', () => {
  test('朝食を「食べなかった」にできる', async ({ page }) => {
    // Arrange
    await openMeals(page)

    // Act
    await page.getByRole('button', { name: '朝食は食べなかった' }).click()

    // Assert: 記録済みの1件として出る。あとから食べたものを足す道も残す
    await expect(section(page, '朝食')).toContainText('食べなかった')
    await expect(page.getByRole('button', { name: '朝食の「食べなかった」を取り消す' })).toBeVisible()
    await expect(page.getByRole('button', { name: '朝食に追加' })).toBeVisible()
    await expect(page.getByRole('button', { name: '朝食は食べなかった' })).toHaveCount(0)
  })

  test('取り消すと、未記録に戻る', async ({ page }) => {
    // Arrange
    await openMeals(page)
    await page.getByRole('button', { name: '昼食は食べなかった' }).click()

    // Act
    await page.getByRole('button', { name: '昼食の「食べなかった」を取り消す' }).click()

    // Assert
    await expect(page.getByRole('button', { name: '昼食は食べなかった' })).toBeVisible()
    await expect(section(page, '昼食')).not.toContainText('取り消す')
  })

  test('食べたものを足すと「食べなかった」は外れる', async ({ page }) => {
    // Arrange: 抜いたつもりが、実は食べていた
    await openMeals(page)
    await page.getByRole('button', { name: '夕食は食べなかった' }).click()

    // Act
    await addBanana(page, '夕食')

    // Assert
    await expect(section(page, '夕食')).toContainText('バナナ')
    await expect(
      page.getByRole('button', { name: '夕食の「食べなかった」を取り消す' }),
    ).toHaveCount(0)
  })

  test('食べたものを記録済みの食事には出さない', async ({ page }) => {
    // Arrange & Act
    await openMeals(page)
    await addBanana(page, '朝食')

    // Assert
    await expect(page.getByRole('button', { name: '朝食は食べなかった' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: '昼食は食べなかった' })).toBeVisible()
  })

  test('間食には出さない', async ({ page }) => {
    // Arrange & Act: 間食は食べない日が普通で、書き忘れの判断に使わない
    await openMeals(page)

    // Assert
    await expect(section(page, '間食')).toBeVisible()
    await expect(page.getByRole('button', { name: '間食は食べなかった' })).toHaveCount(0)
  })

  test('読み込み直しても残る', async ({ page }) => {
    // Arrange
    await openMeals(page)
    await markMealsSkipped(page, ['朝食'])

    // Act
    await page.reload()

    // Assert
    await expect(page.getByRole('button', { name: '朝食の「食べなかった」を取り消す' })).toBeVisible()
  })

  test('前の日と同じにすると、「食べなかった」もなぞる', async ({ page }) => {
    // Arrange: 前日は朝食を抜いて、昼にバナナを食べた
    await openMeals(page)
    await page.getByRole('button', { name: '前の日' }).click()
    await page.getByRole('button', { name: '朝食は食べなかった' }).click()
    await addBanana(page, '昼食')
    await waitForPersisted(page, 'meals', 1)

    // Act
    await page.getByRole('button', { name: '今日に戻る' }).click()
    await page.getByRole('button', { name: '前の日と同じにする' }).click()

    // Assert
    await expect(section(page, '昼食')).toContainText('バナナ')
    await expect(page.getByRole('button', { name: '朝食の「食べなかった」を取り消す' })).toBeVisible()
  })
})
