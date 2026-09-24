import { expect, type Page } from '@playwright/test'
import { waitForPersisted } from './persistence'

/**
 * 開いている日の食事を「食べなかった」にする。
 *
 * グラフの分析は3食とも記録した日だけを使う。
 * 1食だけ記録してグラフを確かめるテストは、残りをこれで埋めてそろった日にする。
 */
export async function markMealsSkipped(
  page: Page,
  mealLabels: readonly string[],
): Promise<void> {
  for (const label of mealLabels) {
    await page.getByRole('button', { name: `${label}は食べなかった` }).click()
    await expect(
      page.getByRole('button', { name: `${label}の「食べなかった」を取り消す` }),
    ).toBeVisible()
  }

  // 書き込みが確定する前にグラフへ移ると、そろっていない日として扱われる
  await waitForPersisted(page, 'skippedMeals', mealLabels.length)
}
