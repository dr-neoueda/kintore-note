import { expect, test, type Page } from '@playwright/test'
import { selectDateInCalendar } from './helpers/calendar'
import { waitForPersisted } from './helpers/persistence'

/** 測り忘れた日の体組成と、身長から出す BMI。 */

async function openMeasurementSheet(page: Page): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: '体組成を記録' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
}

/**
 * 先月の15日を選ぶ。
 * 今日が何日でも過去になるので、月初に走らせても落ちない。
 */
async function selectPastDate(page: Page): Promise<void> {
  await page.getByRole('button', { name: '別の日にする' }).click()
  await page.getByRole('button', { name: '前の月' }).click()
  await page.getByRole('button', { name: /月15日/ }).click()
}

test.describe('過去の体組成', () => {
  test('はじめは今日の日付で開く', async ({ page }) => {
    // Arrange & Act
    await openMeasurementSheet(page)

    // Assert
    await expect(page.getByTestId('measurement-date')).toContainText('年')
  })

  test('別の日を選んで記録できる', async ({ page }) => {
    // Arrange
    await openMeasurementSheet(page)

    // Act
    await selectPastDate(page)
    await page.getByLabel('体重').fill('68.5')
    await page.getByRole('button', { name: '保存する' }).click()

    // Assert: 今日の体重としては出ない
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('main')).not.toContainText('68.5 kg')
  })

  test('記録済みの日を開くと、その日の値が出る', async ({ page }) => {
    // Arrange
    await openMeasurementSheet(page)
    await selectPastDate(page)
    await page.getByLabel('体重').fill('68.5')
    await page.getByRole('button', { name: '保存する' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // Act
    await openMeasurementSheet(page)
    await selectPastDate(page)

    // Assert
    await expect(page.getByLabel('体重')).toHaveValue('68.5')
  })

  test('日を移すと、その日の記録に入れ替わる', async ({ page }) => {
    // Arrange: 今日の体重を入れる
    await openMeasurementSheet(page)
    await page.getByLabel('体重').fill('70')
    await page.getByRole('button', { name: '保存する' }).click()
    await expect(page.getByRole('main')).toContainText('70 kg')

    // Act: 記録の無い日へ移す
    await openMeasurementSheet(page)
    await selectPastDate(page)

    // Assert: 今日の値を持ち込まない
    await expect(page.getByLabel('体重')).toHaveValue('')
  })
})

/** 先月の指定した日の 'YYYY-MM-DD'。今日が何日でも過去になる。 */
function lastMonthDateKey(day: number): string {
  const today = new Date()
  const target = new Date(today.getFullYear(), today.getMonth() - 1, day)
  const month = String(target.getMonth() + 1).padStart(2, '0')
  return `${target.getFullYear()}-${month}-${String(day).padStart(2, '0')}`
}

/** 'YYYY-MM-DD' を画面の「2026年11月15日」の形にする。 */
function toDateLabel(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  return `${year}年${month}月${day}日`
}

async function openHistoryDay(page: Page, dateKey: string): Promise<void> {
  await page.goto('/history')
  await selectDateInCalendar(page, dateKey)
  await expect(page).toHaveURL(new RegExp(`/history/${dateKey}$`))
}

/** 確定して保存された体組成の件数。 */
async function countMeasurements(page: Page): Promise<number> {
  await waitForPersisted(page, 'measurements', 1)
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const request = indexedDB.open('kintore-note')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const count = request.result
            .transaction('measurements', 'readonly')
            .objectStore('measurements')
            .count()
          count.onsuccess = () => {
            request.result.close()
            resolve(count.result)
          }
          count.onerror = () => reject(count.error)
        }
      }),
  )
}

test.describe('履歴の過去の日から体組成を記録する', () => {
  test('その日の日付でシートが開き、保存するとその日に出る', async ({ page }) => {
    // Arrange
    const target = lastMonthDateKey(15)
    await openHistoryDay(page, target)

    // Act
    await page.getByRole('button', { name: '体組成を記録' }).click()
    await expect(page.getByTestId('measurement-date')).toContainText(toDateLabel(target))
    await page.getByLabel('体重').fill('68.5')
    await page.getByLabel('体脂肪率').fill('15.2')
    await page.getByRole('button', { name: '保存する' }).click()

    // Assert: その日の画面に出て、今日の記録にはならない
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '体組成を記録' })).toHaveText('68.5 kg · 15.2%')
    await waitForPersisted(page, 'measurements', 1)
    await page.goto('/')
    await expect(page.getByRole('button', { name: '体組成を記録' })).toHaveText('体組成を記録')
  })

  test('記録済みの日を開くと値が入っていて、直しても件数は増えない', async ({ page }) => {
    // Arrange
    const target = lastMonthDateKey(15)
    await openHistoryDay(page, target)
    const button = page.getByRole('button', { name: '体組成を記録' })
    await button.click()
    await page.getByLabel('体重').fill('68.5')
    await page.getByRole('button', { name: '保存する' }).click()
    await expect(button).toHaveText('68.5 kg')

    // Act
    await button.click()
    await expect(page.getByLabel('体重')).toHaveValue('68.5')
    await page.getByLabel('体重').fill('67.9')
    await page.getByRole('button', { name: '保存する' }).click()

    // Assert
    await expect(button).toHaveText('67.9 kg')
    expect(await countMeasurements(page)).toBe(1)
  })

  test('シートのカレンダーは、開いている日の月から始まる', async ({ page }) => {
    // Arrange
    const target = lastMonthDateKey(15)
    await openHistoryDay(page, target)
    await page.getByRole('button', { name: '体組成を記録' }).click()

    // Act
    await page.getByRole('button', { name: '別の日にする' }).click()

    // Assert: 今月ではなく先月が出る。今日までは進める
    const monthLabel = toDateLabel(target).replace(/\d+日$/, '')
    await expect(page.getByRole('dialog').getByRole('heading')).toHaveText(monthLabel)
    await expect(page.getByRole('button', { name: '次の月' })).toBeEnabled()
  })
})

test.describe('身長とBMI', () => {
  test('身長を入れるとBMIが出る', async ({ page }) => {
    // Arrange
    await openMeasurementSheet(page)

    // Act: 70kg / 170cm
    await page.getByLabel('体重').fill('70')
    await page.getByLabel('身長').fill('170')

    // Assert
    await expect(page.getByTestId('measurement-bmi')).toContainText('24.2')
  })

  test('身長を入れなければBMIは出さない', async ({ page }) => {
    // Arrange & Act: 当て推量の数字は出さない
    await openMeasurementSheet(page)
    await page.getByLabel('体重').fill('70')

    // Assert
    await expect(page.getByTestId('measurement-bmi')).toHaveCount(0)
  })

  test('身長は次に開いたときも残る', async ({ page }) => {
    // Arrange
    await openMeasurementSheet(page)
    await page.getByLabel('体重').fill('70')
    await page.getByLabel('身長').fill('172')
    await page.getByRole('button', { name: '保存する' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)

    // Act
    await page.reload()
    await page.getByRole('button', { name: '体組成を記録' }).click()

    // Assert
    await expect(page.getByLabel('身長')).toHaveValue('172')
  })
})
