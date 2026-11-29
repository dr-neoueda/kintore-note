/// <reference types="node" />
// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { decodeFitActivity } from '../fit/decodeFit'
import { buildImportedRun } from './importRun'
import { buildRunPoints } from './runTimeline'

/**
 * 実物の FIT ファイルで、取り込みの結果が時計の値と食い違わないかを確かめる。
 *
 * ファイルは個人の記録（位置を含む）なのでリポジトリには入れない。
 * 確かめるときだけ、置き場所を環境変数で渡す:
 *   KINTORE_REAL_FIT_DIR=/path/to/fits npx vitest run src/domain/run/realFitFiles.test.ts
 */
const directory = process.env.KINTORE_REAL_FIT_DIR

const SUPPORTED_SPORTS = new Set(['running', 'walking', 'hiking', 'cycling'])

/** 時計の自動ラップと、こちらで計算した 1 km ごとの時間の許容差（秒）。 */
const LAP_TOLERANCE_SEC = 3

function listFitFiles(dir: string | undefined): string[] {
  if (dir === undefined) return []
  return readdirSync(dir).filter((name) => name.toLowerCase().endsWith('.fit'))
}

describe.skipIf(directory === undefined)('実物の FIT ファイル', () => {
  test.each(listFitFiles(directory))('%s', (name) => {
    // Arrange
    const fit = decodeFitActivity(new Uint8Array(readFileSync(join(directory as string, name))))
    if (!SUPPORTED_SPORTS.has(fit.sport)) {
      expect(() => buildImportedRun(fit)).toThrow(/ランニング・ウォーキング・バイク/)
      return
    }

    // Act
    const run = buildImportedRun(fit)
    const points = buildRunPoints(fit)

    // Assert: 要約は時計の値のまま
    expect(Math.abs(run.distanceKm * 1000 - fit.totalDistanceM)).toBeLessThanOrEqual(5)
    expect(run.durationSec).toBe(Math.round(fit.totalTimerSec))
    expect(run.device.kcal).toBe(fit.kcal === null ? null : Math.round(fit.kcal))

    // 停止を除いた時間軸が、時計のタイマー時間と合う（2% 以内）
    const lastTimerSec = points.at(-1)?.timerSec ?? 0
    expect(Math.abs(lastTimerSec - fit.totalTimerSec) / fit.totalTimerSec).toBeLessThan(0.02)

    // 1 km ごとの時間が、時計の自動ラップ（1 km）と合う
    const autoLaps = run.detail.laps.filter((lap) => lap.trigger === 'distance' && Math.abs(lap.distanceM - 1000) <= 1)
    autoLaps.forEach((lap, index) => {
      const split = run.detail.splits[index]
      expect(split?.distanceM).toBe(1000)
      expect(Math.abs((split?.timerSec ?? 0) - lap.timerSec)).toBeLessThanOrEqual(LAP_TOLERANCE_SEC)
    })

    // 最速 1 km は、どの 1 km の区間より遅くならない
    if (run.activity === 'running') {
      const fullSplits = run.detail.splits.filter((split) => split.distanceM === 1000)
      const fastestSplit = Math.min(...fullSplits.map((split) => split.timerSec))
      const best1k = run.device.bestEfforts['1k']
      if (fullSplits.length > 0) {
        expect(best1k).not.toBeNull()
        expect(best1k ?? Infinity).toBeLessThanOrEqual(Math.round(fastestSplit) + 1)
        expect(best1k ?? 0).toBeGreaterThanOrEqual(120)
      }
      if (run.device.metersPerBeat !== null) {
        expect(run.device.metersPerBeat).toBeGreaterThan(0.5)
        expect(run.device.metersPerBeat).toBeLessThan(2.5)
      }
    }

    // グラフの点はおよそ 5 秒ごと
    expect(Math.abs(run.detail.samples.length - (Math.floor(lastTimerSec / 5) + 1))).toBeLessThanOrEqual(1)

    console.log(
      name,
      JSON.stringify({
        device: fit.deviceName,
        sport: `${fit.sport}/${fit.subSport}`,
        date: run.date,
        km: run.distanceKm,
        sec: run.durationSec,
        kcal: run.device.kcal,
        te: run.device.trainingEffect,
        recoveryH: run.device.recoveryTimeSec === null ? null : run.device.recoveryTimeSec / 3600,
        vo2: run.device.vo2max,
        feeling: run.device.feeling,
        best: run.device.bestEfforts,
        mpb: run.device.metersPerBeat,
        splits: run.detail.splits.map((split) => Math.round(split.timerSec)),
        laps: run.detail.laps.map((lap) => Math.round(lap.timerSec)),
        samples: run.detail.samples.length,
        route: run.detail.route.length,
      }),
    )
  })
})
