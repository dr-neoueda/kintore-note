import { decodeFitActivity } from '@/domain/fit/decodeFit'
import { buildImportedRun, type ImportedRun } from '@/domain/run/importRun'
import { buildFitFile, buildSteadyRun, type SteadyRunOptions } from './buildFitFile'

/**
 * 取り込み直前の記録を、本物と同じ経路（FIT のバイト列 → 読み込み → 組み立て）で作る。
 * データ層や画面の試験で、手で組んだ値の代わりに使う。
 */
export function buildImportedRunFixture(options: Partial<SteadyRunOptions> = {}): ImportedRun {
  const fixture = buildSteadyRun({
    startTime: new Date('2026-11-29T21:00:00Z'),
    distanceKm: 5,
    paceSecPerKm: 330,
    heartRate: 150,
    kcal: 380,
    developer: { recoveryTimeSec: 36000, vo2max: 52.1, feeling: 4 },
    ...options,
  })
  return buildImportedRun(decodeFitActivity(buildFitFile(fixture)), { fallbackUtcOffsetSec: 9 * 3600 })
}
