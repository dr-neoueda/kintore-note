import { expect, test } from '@playwright/test'
import { chooseFitFile as chooseFile, todayRun } from './helpers/fit'
import { waitForPersisted } from './helpers/persistence'

/** Suunto アプリから書き出した FIT ファイルの読み込み。 */

test.describe('Suunto の FIT の読み込み', () => {
  test('読み込むと詳細が開き、距離・ペース・時計の kcal・Suunto の値が出る', async ({ page }) => {
    // Arrange
    await page.goto('/')

    // Act
    await chooseFile(page, 'run.fit', todayRun())

    // Assert
    await expect(page).toHaveURL(/\/cardio\/\d+$/)
    await expect(page.getByTestId('run-distance')).toHaveText('5 km')
    await expect(page.getByTestId('run-duration')).toHaveText('27:30')
    await expect(page.getByTestId('run-pace')).toHaveText('5\'30"/km')
    await expect(page.getByTestId('run-kcal')).toHaveText('380')
    const metrics = page.getByRole('region', { name: '時計の値' })
    await expect(metrics).toContainText('10 時間')
    await expect(metrics).toContainText('52.1')
    await expect(metrics).toContainText('とても良い')
  })

  test('心拍ゾーン・1 km ごとの表・グラフ・コースが出る', async ({ page }) => {
    // Arrange
    await page.goto('/')

    // Act
    await chooseFile(page, 'run.fit', todayRun())

    // Assert
    await expect(page.getByRole('region', { name: '心拍ゾーン' })).toContainText('ゾーン5')
    const splits = page.getByRole('region', { name: '1 km ごと' })
    await expect(splits.getByRole('row')).toHaveCount(6)
    await expect(splits).toContainText('5\'30"')
    await expect(page.getByRole('region', { name: '推移のグラフ' })).toContainText('ペース（/km）')
    await expect(page.getByRole('img', { name: '走ったコースの線（上が北）' })).toBeVisible()
    // 1 km の自動ラップだけなら、同じ中身の「時計のラップ」は出さない
    await expect(page.getByRole('region', { name: '時計のラップ' })).toHaveCount(0)
  })

  test('ホームに「時計」の印付きで出て、体重を測っていなくても時計の kcal が合計に入る', async ({ page }) => {
    // Arrange
    await page.goto('/')
    await chooseFile(page, 'run.fit', todayRun())
    await expect(page).toHaveURL(/\/cardio\/\d+$/)

    // Act
    await page.getByRole('button', { name: '戻る' }).click()

    // Assert
    const item = page.getByRole('link', { name: 'ランニングの詳細を見る' })
    await expect(item).toContainText('ランニング 5 km')
    await expect(item).toContainText('時計')
    await expect(item).toContainText('380 kcal')
    await expect(page.getByTestId('active-kcal')).toHaveText('380')
  })

  test('同じファイルをもう一度読み込むと、読み込み済みと出て記録は増えない', async ({ page }) => {
    // Arrange
    const file = todayRun()
    await page.goto('/')
    await chooseFile(page, 'run.fit', file)
    await expect(page).toHaveURL(/\/cardio\/\d+$/)
    const firstUrl = page.url()
    await page.getByRole('button', { name: '戻る' }).click()

    // Act
    await chooseFile(page, 'run.fit', file)

    // Assert
    await expect(page.getByRole('status')).toContainText('読み込み済み')
    expect(page.url()).toBe(firstUrl)
    await page.getByRole('button', { name: '戻る' }).click()
    await expect(page.getByRole('link', { name: 'ランニングの詳細を見る' })).toHaveCount(1)
  })

  test('FIT ではないファイルを選ぶと、理由が出て記録されない', async ({ page }) => {
    // Arrange
    await page.goto('/')

    // Act
    await chooseFile(page, 'route.gpx', Buffer.from('<gpx></gpx>'))

    // Assert
    await expect(page.getByRole('alert')).toContainText('FIT ファイルではありません')
    await expect(page.getByRole('link', { name: 'ランニングの詳細を見る' })).toHaveCount(0)
  })

  test('読み込み直しても残る', async ({ page }) => {
    // Arrange
    await page.goto('/')
    await chooseFile(page, 'run.fit', todayRun())
    await expect(page).toHaveURL(/\/cardio\/\d+$/)
    await waitForPersisted(page, 'runDetails', 1)

    // Act
    await page.reload()

    // Assert
    await expect(page.getByTestId('run-distance')).toHaveText('5 km')
    await expect(page.getByRole('region', { name: '1 km ごと' }).getByRole('row')).toHaveCount(6)
  })

  test('詳細から記録を消せる', async ({ page }) => {
    // Arrange
    await page.goto('/')
    await chooseFile(page, 'run.fit', todayRun())
    await expect(page).toHaveURL(/\/cardio\/\d+$/)
    page.once('dialog', (dialog) => void dialog.accept())

    // Act
    await page.getByRole('button', { name: 'この記録を削除' }).click()

    // Assert
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('link', { name: 'ランニングの詳細を見る' })).toHaveCount(0)
  })

  test('メモを残すと、詳細とホームの一覧に出る', async ({ page }) => {
    // Arrange
    await page.goto('/')
    await chooseFile(page, 'run.fit', todayRun())
    await expect(page).toHaveURL(/\/cardio\/\d+$/)

    // Act
    await page.getByRole('button', { name: 'メモを記録' }).click()
    await page.getByRole('textbox', { name: 'メモ', exact: true }).fill('皇居を2周')
    await page.getByRole('button', { name: '保存する' }).click()

    // Assert
    await expect(page.getByRole('button', { name: 'メモを記録' })).toHaveText('皇居を2周')
    await page.getByRole('button', { name: '戻る' }).click()
    await expect(page.getByRole('link', { name: 'ランニングの詳細を見る' })).toContainText('皇居を2周')
  })

  test('詳細を直接開いて消すと、アプリの外ではなくホームに戻る', async ({ page }) => {
    // Arrange: 読み込んだ後、詳細のアドレスを新しいタブで開く（そのタブには戻る先が無い）。
    // 同じタブで開き直すと、ブラウザは履歴を置き換えるだけで戻る先が残ってしまう
    await page.goto('/')
    await chooseFile(page, 'run.fit', todayRun())
    await expect(page).toHaveURL(/\/cardio\/\d+$/)
    await waitForPersisted(page, 'runDetails', 1)
    const fresh = await page.context().newPage()
    await fresh.goto(page.url())
    // react-router がそのタブで最初に開いた画面（idx 0）＝アプリの中に戻る先が無い。
    // 戻る操作をすると、新しいタブの最初の空のページ（about:blank）へ出てしまう
    expect(await fresh.evaluate(() => (window.history.state as { idx?: number } | null)?.idx)).toBe(0)
    fresh.once('dialog', (dialog) => void dialog.accept())

    // Act
    await fresh.getByRole('button', { name: 'この記録を削除' }).click()

    // Assert
    await expect(fresh).toHaveURL(/\/$/)
    await expect(fresh.getByRole('button', { name: 'Suunto から読み込む（FIT）' })).toBeVisible()
  })

  test('止めていた時間は除き、含めた時間も添える', async ({ page }) => {
    // Arrange
    await page.goto('/')

    // Act: 途中で2分止めた
    await chooseFile(page, 'run.fit', todayRun({ pauses: [{ fromSec: 600, toSec: 720 }] }))

    // Assert
    await expect(page.getByTestId('run-duration')).toHaveText('27:30')
    await expect(page.getByRole('region', { name: 'ランの要約' })).toContainText('含めると 29:30')
  })
})
