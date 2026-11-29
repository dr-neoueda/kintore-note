import type { Page } from '@playwright/test'
import { buildFitFile, buildSteadyRun, type SteadyRunOptions } from '../../src/test/fit/buildFitFile'

/**
 * Suunto の FIT を読み込む操作。
 * ファイルは単体試験と同じ道具（公式 SDK の Encoder）で、Suunto と同じ形に作る。
 */

/** 今日の日付になるよう、1時間前に走り始めたラン（既定は 5 km を 5:30/km）。 */
export function todayRun(options: Partial<SteadyRunOptions> = {}): Buffer {
  const startTime = new Date(Date.now() - 60 * 60 * 1000)
  startTime.setSeconds(0, 0)
  const fixture = buildSteadyRun({
    startTime,
    distanceKm: 5,
    paceSecPerKm: 330,
    heartRate: 150,
    kcal: 380,
    utcOffsetSec: -startTime.getTimezoneOffset() * 60,
    developer: { recoveryTimeSec: 36000, vo2max: 52.1, feeling: 4 },
    ...options,
  })
  return Buffer.from(buildFitFile(fixture))
}

/** ホームの「Suunto から読み込む」からファイルを選ぶ。 */
export async function chooseFitFile(page: Page, name: string, buffer: Buffer): Promise<void> {
  const chooserPromise = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Suunto から読み込む（FIT）' }).click()
  const chooser = await chooserPromise
  await chooser.setFiles({ name, mimeType: 'application/octet-stream', buffer })
}
