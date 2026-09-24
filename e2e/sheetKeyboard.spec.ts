import { expect, test, type Locator, type Page } from '@playwright/test'

/**
 * キーボードが出ているときのシート。
 *
 * iOS Safari はキーボードを出しても画面の高さを変えず、見えている範囲（visualViewport）だけが縮む。
 * Chromium ではこの状態を作れないため、visualViewport を差し替えてキーボードが出た状況を再現する。
 * iOS の描画そのものではなく、「見えている範囲にシートを収める」仕組みが働くことを確かめる。
 */

/** iPhone 13 mini で日本語キーボード（予測変換つき）が占める高さの目安。 */
const KEYBOARD_HEIGHT = 336

declare global {
  interface Window {
    __setKeyboardHeight?: (height: number) => void
  }
}

async function installFakeKeyboard(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let keyboardHeight = 0
    const fake = new EventTarget()
    Object.defineProperties(fake, {
      height: { get: () => window.innerHeight - keyboardHeight },
      width: { get: () => window.innerWidth },
      offsetTop: { value: 0 },
      offsetLeft: { value: 0 },
      pageTop: { value: 0 },
      pageLeft: { value: 0 },
      scale: { value: 1 },
    })
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake })
    window.__setKeyboardHeight = (height: number) => {
      keyboardHeight = height
      fake.dispatchEvent(new Event('resize'))
    }
  })
}

async function setKeyboardHeight(page: Page, height: number): Promise<void> {
  await page.evaluate((value) => window.__setKeyboardHeight?.(value), height)
}

/** 要素の下端が、キーボードの上端より上にあるか。 */
async function expectAboveKeyboard(page: Page, locator: Locator): Promise<void> {
  const viewportHeight = await page.evaluate(() => window.innerHeight)
  const box = await locator.boundingBox()
  expect(box).not.toBeNull()
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewportHeight - KEYBOARD_HEIGHT + 1)
}

test.describe('キーボードが出ているときのシート', () => {
  test.beforeEach(async ({ page }) => {
    // せり上がるアニメーションの途中だと、位置を測っても定まらない
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await installFakeKeyboard(page)
  })

  test('食品の候補がキーボードに隠れない', async ({ page }) => {
    // Arrange
    await page.goto('/meals')
    await page.getByRole('button', { name: '朝食に追加' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()

    // Act: 入力欄を押すとキーボードが出る
    await page.getByLabel('食品名で探す').focus()
    await setKeyboardHeight(page, KEYBOARD_HEIGHT)
    await page.getByLabel('食品名で探す').fill('バナナ')

    // Assert: シートごとキーボードの上に収まり、候補を押せる
    const candidate = page.getByRole('dialog').getByRole('button', { name: 'バナナを選ぶ' })
    await expectAboveKeyboard(page, page.getByRole('dialog'))
    await expectAboveKeyboard(page, candidate)
    await candidate.click()
    await expect(page.getByRole('dialog')).toContainText('バナナ')
  })

  test('入力しても検索欄の位置が動かない', async ({ page }) => {
    // Arrange: 候補の数でシートの高さが変わると、打つたびに欄が上下して押しづらい
    await page.goto('/meals')
    await page.getByRole('button', { name: '朝食に追加' }).click()
    await setKeyboardHeight(page, KEYBOARD_HEIGHT)
    const search = page.getByLabel('食品名で探す')
    const before = await search.boundingBox()

    // Act
    await search.fill('バナナ')
    await expect(page.getByRole('dialog').getByRole('button', { name: 'バナナを選ぶ' })).toBeVisible()

    // Assert
    const after = await search.boundingBox()
    expect(after?.y).toBe(before?.y)
  })

  test('量を入れるシートでも、記録するボタンが隠れない', async ({ page }) => {
    // Arrange
    await page.goto('/meals')
    await page.getByRole('button', { name: '朝食に追加' }).click()
    await page.getByLabel('食品名で探す').fill('バナナ')
    await page.getByRole('dialog').getByRole('button', { name: 'バナナを選ぶ' }).click()

    // Act
    await setKeyboardHeight(page, KEYBOARD_HEIGHT)

    // Assert
    await expectAboveKeyboard(page, page.getByRole('button', { name: '記録する' }))
  })

  test('キーボードを閉じると、画面の下端に戻る', async ({ page }) => {
    // Arrange
    await page.goto('/meals')
    await page.getByRole('button', { name: '朝食に追加' }).click()
    await setKeyboardHeight(page, KEYBOARD_HEIGHT)

    // Act
    await setKeyboardHeight(page, 0)

    // Assert
    const viewportHeight = await page.evaluate(() => window.innerHeight)
    const box = await page.getByRole('dialog').boundingBox()
    expect(Math.round(box!.y + box!.height)).toBe(viewportHeight)
  })
})
