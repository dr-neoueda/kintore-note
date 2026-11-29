import {
  ASCENT_RANGE,
  FEELING_RANGE,
  HEART_RATE_RANGE,
  KCAL_RANGE,
  MAX_RUN_SEC,
  METERS_PER_BEAT_RANGE,
  RECOVERY_RANGE,
  SPEED_RANGE,
  ALTITUDE_RANGE,
  MAX_LAPS,
  MAX_RUN_DISTANCE_M,
  TRAINING_EFFECT_RANGE,
  VO2MAX_RANGE,
} from '../fit/fitRanges'
import { nonEmptyString, numberInRange } from '../fit/fitValues'
import {
  BEST_EFFORT_KEYS,
  HEART_RATE_ZONE_COUNT,
  type BestEfforts,
  type DeviceRunSummary,
  type RoutePoint,
  type RunDetail,
  type RunLap,
  type RunSample,
  type RunSplit,
} from './runTypes'
import { SAMPLE_INTERVAL_SEC } from './samples'

/**
 * バックアップから読んだ、時計のランの値を検査する。
 * 外から来たファイル（手で直したものもありうる）なので、FIT の読み込みと同じ範囲で確かめる。
 */

type UnknownRecord = Readonly<Record<string, unknown>>

const MAX_DISTANCE_M = MAX_RUN_DISTANCE_M

/**
 * 詳細の配列の長さの上限。取り込みで作れる長さ（24 時間・500 km）を超えるものは
 * 手で直したか壊れたファイルなので、詳細ごと捨てる。巨大な配列で画面が落ちるのを防ぐ。
 */
const MAX_SAMPLES = Math.ceil(MAX_RUN_SEC / SAMPLE_INTERVAL_SEC) + 2
const MAX_SPLITS = Math.ceil(MAX_RUN_DISTANCE_M / 1000) + 1

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function nonNegative(value: unknown, max: number): number | null {
  return numberInRange(value, 0, max)
}

function normalizeBestEfforts(raw: unknown): BestEfforts {
  const source = isRecord(raw) ? raw : {}
  const entries = BEST_EFFORT_KEYS.map((key) => [key, nonNegative(source[key], MAX_RUN_SEC)] as const)
  return Object.fromEntries(entries) as BestEfforts
}

function normalizeHeartRateZones(raw: unknown): readonly number[] | null {
  if (!Array.isArray(raw) || raw.length !== HEART_RATE_ZONE_COUNT) return null
  const seconds = raw.map((value) => nonNegative(value, MAX_RUN_SEC))
  return seconds.every((value): value is number => value !== null) ? seconds : null
}

function normalizeFeeling(raw: unknown): number | null {
  const feeling = numberInRange(raw, ...FEELING_RANGE)
  return feeling !== null && Number.isInteger(feeling) ? feeling : null
}

/** 時計の要約を検査する。開始時刻が読めなければ要約ごと null。ほかの値は項目ごとに null。 */
export function normalizeDeviceRunSummary(raw: unknown): DeviceRunSummary | null {
  if (!isRecord(raw)) return null
  const startedAt = raw.startedAt
  if (typeof startedAt !== 'string' || Number.isNaN(Date.parse(startedAt))) return null

  return {
    startedAt,
    elapsedSec: nonNegative(raw.elapsedSec, MAX_RUN_SEC) ?? 0,
    deviceName: nonEmptyString(raw.deviceName),
    kcal: numberInRange(raw.kcal, ...KCAL_RANGE),
    avgHeartRate: numberInRange(raw.avgHeartRate, ...HEART_RATE_RANGE),
    maxHeartRate: numberInRange(raw.maxHeartRate, ...HEART_RATE_RANGE),
    ascentM: numberInRange(raw.ascentM, ...ASCENT_RANGE),
    trainingEffect: numberInRange(raw.trainingEffect, ...TRAINING_EFFECT_RANGE),
    recoveryTimeSec: numberInRange(raw.recoveryTimeSec, ...RECOVERY_RANGE),
    vo2max: numberInRange(raw.vo2max, ...VO2MAX_RANGE),
    feeling: normalizeFeeling(raw.feeling),
    hrZoneSec: normalizeHeartRateZones(raw.hrZoneSec),
    metersPerBeat: numberInRange(raw.metersPerBeat, ...METERS_PER_BEAT_RANGE),
    bestEfforts: normalizeBestEfforts(raw.bestEfforts),
  }
}

function normalizeSplit(raw: unknown): RunSplit | null {
  if (!isRecord(raw)) return null
  const distanceM = nonNegative(raw.distanceM, MAX_DISTANCE_M)
  const timerSec = nonNegative(raw.timerSec, MAX_RUN_SEC)
  if (distanceM === null || timerSec === null) return null
  return { distanceM, timerSec, avgHeartRate: numberInRange(raw.avgHeartRate, ...HEART_RATE_RANGE) }
}

function normalizeLap(raw: unknown): RunLap | null {
  const split = normalizeSplit(raw)
  if (split === null || !isRecord(raw)) return null
  return { ...split, trigger: nonEmptyString(raw.trigger) }
}

function normalizeSample(raw: unknown): RunSample | null {
  if (!isRecord(raw)) return null
  const timerSec = nonNegative(raw.timerSec, MAX_RUN_SEC)
  const distanceM = nonNegative(raw.distanceM, MAX_DISTANCE_M)
  if (timerSec === null || distanceM === null) return null
  return {
    timerSec,
    distanceM,
    speedMps: numberInRange(raw.speedMps, ...SPEED_RANGE),
    heartRate: numberInRange(raw.heartRate, ...HEART_RATE_RANGE),
    altitudeM: numberInRange(raw.altitudeM, ...ALTITUDE_RANGE),
  }
}

function normalizeRoutePoint(raw: unknown): RoutePoint | null {
  if (!isRecord(raw)) return null
  const latDeg = numberInRange(raw.latDeg, -90, 90)
  const lonDeg = numberInRange(raw.lonDeg, -180, 180)
  return latDeg === null || lonDeg === null ? null : { latDeg, lonDeg }
}

/** 配列の各要素を検査し、形の合わない要素だけを外す。配列でない・長すぎるなら null。 */
function normalizeList<T>(
  raw: unknown,
  normalize: (item: unknown) => T | null,
  maxLength: number,
): T[] | null {
  if (!Array.isArray(raw) || raw.length > maxLength) return null
  return raw.map(normalize).filter((item): item is T => item !== null)
}

function normalizeRunDetail(raw: unknown): RunDetail | null {
  if (!isRecord(raw) || typeof raw.sessionId !== 'number') return null
  const splits = normalizeList(raw.splits, normalizeSplit, MAX_SPLITS)
  const laps = normalizeList(raw.laps, normalizeLap, MAX_LAPS)
  const samples = normalizeList(raw.samples, normalizeSample, MAX_SAMPLES)
  const route = normalizeList(raw.route, normalizeRoutePoint, MAX_SAMPLES)
  if (splits === null || laps === null || samples === null || route === null) return null
  return { sessionId: raw.sessionId, splits, laps, samples, route }
}

/** 詳細を検査する。形が合わないもの・対応する記録が無いもの・同じ記録の2つ目は捨てる。 */
export function normalizeRunDetails(raw: readonly unknown[], sessionIds: ReadonlySet<number>): RunDetail[] {
  const seen = new Set<number>()
  return raw.flatMap((item) => {
    const detail = normalizeRunDetail(item)
    if (detail === null || !sessionIds.has(detail.sessionId) || seen.has(detail.sessionId)) return []
    seen.add(detail.sessionId)
    return [detail]
  })
}
