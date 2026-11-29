import type { CardioActivity } from '../cardio'
import type { DateKey } from '../date'
import type { FitActivity, FitLapRecord } from '../fit/fitActivity'
import { MAX_RUN_DISTANCE_M, MAX_RUN_SEC } from '../fit/fitRanges'
import { roundTo } from '../number'
import { ValidationError } from '../validation'
import { findBestEfforts } from './bestEfforts'
import { calcMetersPerBeat } from './efficiency'
import { buildRunPoints, type RunPoint } from './runTimeline'
import type { BestEfforts, DeviceRunSummary, RunDetail, RunLap } from './runTypes'
import { buildRoute, downsampleRun } from './samples'
import { buildKmSplits } from './splits'

type DistanceActivity = Exclude<CardioActivity, 'calisthenics'>

/** FIT から作った、保存する直前の記録。 */
export interface ImportedRun {
  readonly date: DateKey
  readonly activity: DistanceActivity
  readonly distanceKm: number
  readonly durationSec: number
  readonly device: DeviceRunSummary
  readonly detail: Omit<RunDetail, 'sessionId'>
}

export interface ImportRunOptions {
  /** ファイルに現地時刻が無いときに使う時差（秒）。省略すると端末の時刻帯。 */
  readonly fallbackUtcOffsetSec?: number
}

/**
 * FIT の sport とアプリの種目の対応。
 * trail・treadmill・road などの細目（subSport）は、どれも同じ種目として数える。
 */
const ACTIVITY_BY_SPORT: Readonly<Record<string, DistanceActivity>> = {
  running: 'running',
  walking: 'walking',
  hiking: 'walking',
  cycling: 'cycling',
}

const NO_BEST_EFFORTS: BestEfforts = { '1k': null, '5k': null, '10k': null }

const METERS_PER_KM = 1000

const MILLISECONDS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60

function resolveActivity(sport: string): DistanceActivity {
  const activity = ACTIVITY_BY_SPORT[sport]
  if (activity === undefined) {
    throw new ValidationError('ランニング・ウォーキング・バイクの記録だけを読み込めます')
  }
  return activity
}

/** 走り始めた場所の現地の日付。 */
function resolveLocalDate(fit: FitActivity, options: ImportRunOptions): DateKey {
  const deviceOffsetSec = -fit.startedAt.getTimezoneOffset() * SECONDS_PER_MINUTE
  const offsetSec = fit.utcOffsetSec ?? options.fallbackUtcOffsetSec ?? deviceOffsetSec
  const localMs = fit.startedAt.getTime() + offsetSec * MILLISECONDS_PER_SECOND
  return new Date(localMs).toISOString().slice(0, 10)
}

function toRunLap(lap: FitLapRecord): RunLap {
  return {
    distanceM: Math.round(lap.distanceM),
    timerSec: roundTo(lap.timerSec, 1),
    avgHeartRate: lap.avgHeartRate,
    trigger: lap.trigger,
  }
}

function buildDeviceSummary(
  fit: FitActivity,
  activity: DistanceActivity,
  points: readonly RunPoint[],
): DeviceRunSummary {
  // 自己ベストと1拍あたりの距離は、ランニングどうしで比べるものなので、ほかの種目では出さない
  const isRunning = activity === 'running'
  return {
    startedAt: fit.startedAt.toISOString(),
    elapsedSec: Math.round(fit.totalElapsedSec),
    deviceName: fit.deviceName,
    kcal: fit.kcal === null ? null : Math.round(fit.kcal),
    avgHeartRate: fit.avgHeartRate,
    maxHeartRate: fit.maxHeartRate,
    ascentM: fit.ascentM,
    trainingEffect: fit.trainingEffect === null ? null : roundTo(fit.trainingEffect, 1),
    recoveryTimeSec: fit.recoveryTimeSec,
    vo2max: fit.vo2max === null ? null : roundTo(fit.vo2max, 1),
    feeling: fit.feeling,
    hrZoneSec: fit.hrZoneSec === null ? null : fit.hrZoneSec.map((sec) => Math.round(sec)),
    metersPerBeat: isRunning ? calcMetersPerBeat(points) : null,
    bestEfforts: isRunning ? findBestEfforts(points) : NO_BEST_EFFORTS,
  }
}

/**
 * FIT から、保存する記録（要約）と詳細を作る。
 *
 * 時間は停止を除いたタイマー時間を使う（時計の表示と同じ。ペースもこれで出る）。
 * 1秒ごとの点は、ここで自己ベストなどを計算したら捨て、間引いた点だけを残す。
 */
/** 要約の距離と時間を、重い計算の前に確かめる。 */
function requireSummaryInRange(fit: FitActivity): void {
  if (fit.totalDistanceM <= 0) {
    throw new ValidationError('距離が記録されていません。GPS か距離の計測を入れて記録したランを選んでください')
  }
  if (fit.totalDistanceM > MAX_RUN_DISTANCE_M) {
    throw new ValidationError('距離が 500 km を超える記録は読み込めません')
  }
  if (fit.totalTimerSec <= 0) {
    throw new ValidationError('時間が記録されていません。書き出し直してください')
  }
  if (fit.totalTimerSec > MAX_RUN_SEC) {
    throw new ValidationError('24 時間を超える記録は読み込めません')
  }
}

/**
 * 点から作った時間軸と距離が、上限の中に収まっているか。
 * 要約が正しくても、1点だけ何年も先の時刻や桁違いの距離を持つファイルがありうる。
 * そのまま間引きや 1 km ごとの区切りに進むと、点が億を超えて画面が固まる。
 */
function requirePointsInRange(points: readonly RunPoint[]): void {
  const last = points[points.length - 1]
  if (last === undefined) return
  if (last.timerSec > MAX_RUN_SEC || last.distanceM > MAX_RUN_DISTANCE_M) {
    throw new ValidationError('記録の時刻か距離が壊れています。Suunto アプリから書き出し直してください')
  }
}

export function buildImportedRun(fit: FitActivity, options: ImportRunOptions = {}): ImportedRun {
  const activity = resolveActivity(fit.sport)
  requireSummaryInRange(fit)
  const distanceKm = roundTo(fit.totalDistanceM / METERS_PER_KM, 2)
  const durationSec = Math.round(fit.totalTimerSec)

  const points = buildRunPoints(fit)
  requirePointsInRange(points)
  return {
    date: resolveLocalDate(fit, options),
    activity,
    distanceKm,
    durationSec,
    device: buildDeviceSummary(fit, activity, points),
    detail: {
      splits: buildKmSplits(points),
      laps: fit.laps.map(toRunLap),
      samples: downsampleRun(points),
      route: buildRoute(points),
    },
  }
}

