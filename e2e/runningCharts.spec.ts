import { expect, test, type Page } from '@playwright/test'
import { chooseFitFile, todayRun } from './helpers/fit'

/** グラフのタブの「ランニング」: 走った距離・自己ベスト・持久力の推移。 */

async function importTodayRun(page: Page, options: Parameters<typeof todayRun>[0] = {}): Promise<void> {
  await page.goto('/')
  await chooseFitFile(page, 'run.fit', todayRun(options))
  await expect(page).toHaveURL(/\/cardio\/\d+$/)
}

async function recordManualRun(page: Page, distanceKm: string, minutes: string): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'ランニング・自重トレを記録' }).click()
  await page.getByLabel('距離').fill(distanceKm)
  await page.getByLabel('時間（分）').fill(minutes)
  await page.getByRole('button', { name: '記録する' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

async function openRunningTab(page: Page): Promise<void> {
  await page.goto('/charts')
  await page.getByRole('tab', { name: 'ランニング' }).click()
}

test.describe('グラフのランニングのタブ', () => {
  test('今週の距離と走った日数に、時計の記録も手入力の記録も入る', async ({ page }) => {
    // Arrange
    await importTodayRun(page)
    await recordManualRun(page, '3', '18')

    // Act
    await openRunningTab(page)

    // Assert
    const card = page.getByRole('region', { name: '走った距離' })
    await expect(card.getByTestId('run-distance-current')).toHaveText('8 km')
    await expect(card).toContainText('今週（1日）')
  })

  test('月ごとに切り替えられる', async ({ page }) => {
    // Arrange
    await importTodayRun(page)
    await openRunningTab(page)

    // Act
    await page.getByRole('button', { name: '月' }).click()

    // Assert
    const card = page.getByRole('region', { name: '走った距離' })
    await expect(card).toContainText('今月（1日）')
    await expect(card.getByTestId('run-distance-current')).toHaveText('5 km')
  })

  test('自己ベストに、時計のランの最速区間と最長距離が出る', async ({ page }) => {
    // Arrange: 5 km を 5:30/km
    await importTodayRun(page)

    // Act
    await openRunningTab(page)

    // Assert
    const card = page.getByRole('region', { name: '自己ベスト' })
    await expect(card.getByTestId('best-1k')).toHaveText('5:30')
    await expect(card.getByTestId('best-5k')).toHaveText('27:30')
    await expect(card.getByTestId('best-longest')).toHaveText('5 km')
    await expect(card).toContainText('まだ記録がありません')
  })

  test('手で入れたちょうど 5 km の記録が速ければ、5 km のベストになる', async ({ page }) => {
    // Arrange
    await importTodayRun(page)
    await recordManualRun(page, '5', '25')

    // Act
    await openRunningTab(page)

    // Assert
    await expect(page.getByTestId('best-5k')).toHaveText('25:00')
  })

  test('自己ベストを押すとそのランの詳細が開き、戻るとランニングのタブのまま', async ({ page }) => {
    // Arrange
    await importTodayRun(page)
    await openRunningTab(page)

    // Act
    await page.getByTestId('best-1k').click()
    await expect(page).toHaveURL(/\/cardio\/\d+$/)
    await page.getByRole('button', { name: '戻る' }).click()

    // Assert
    await expect(page.getByRole('tab', { name: 'ランニング' })).toHaveAttribute('aria-selected', 'true')
  })

  test('持久力の推移に、推定 VO2max と1拍あたりの距離のグラフが出る', async ({ page }) => {
    // Arrange
    await importTodayRun(page)

    // Act
    await openRunningTab(page)

    // Assert
    const card = page.getByRole('region', { name: '持久力の推移' })
    await expect(card).toContainText('推定 VO2max')
    await expect(card).toContainText('1拍あたりの距離')
  })

  test('ランが無ければ、推移の代わりに案内が出る', async ({ page }) => {
    // Act
    await openRunningTab(page)

    // Assert
    await expect(page.getByRole('region', { name: '持久力の推移' })).toContainText('時計で記録したランを読み込むと')
    await expect(page.getByTestId('run-distance-current')).toHaveText('0 km')
  })

  test('筋トレのタブは今まで通り出る', async ({ page }) => {
    // Act
    await page.goto('/charts')

    // Assert
    await expect(page.getByRole('tab', { name: '筋トレ' })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('main')).toContainText('今週の部位別セット数')
  })
})
