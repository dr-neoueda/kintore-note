import type { FitMessages, LapMesg, RecordMesg, SessionMesg } from '@garmin/fitsdk'
import { ValidationError } from '../validation'
import type { FitActivity, FitLapRecord, FitRecordPoint, FitTimerEvent } from './fitActivity'
import {
  ALTITUDE_RANGE,
  ASCENT_RANGE,
  FEELING_RANGE,
  HEART_RATE_RANGE,
  KCAL_RANGE,
  MAX_LAPS,
  RECOVERY_RANGE,
  SPEED_RANGE,
  TRAINING_EFFECT_RANGE,
  VO2MAX_RANGE,
} from './fitRanges'
import { nonEmptyString, numberInRange, semicirclesToDegrees, timeMsOf } from './fitValues'

/** FIT の時刻の原点（1989-12-31T00:00:00Z）の Unix 秒。 */
const FIT_EPOCH_UNIX_SEC = 631065600

/** 現地時刻との差として受け付ける幅（±14時間）。 */
const MAX_UTC_OFFSET_SEC = 14 * 3600
const SECONDS_PER_MINUTE = 60

const HEART_RATE_ZONE_COUNT = 5

/**
 * 1秒ごとの記録の点の上限。24時間を 2 Hz で記録しても収まる。
 * 細工したファイルで点を増やし、後の計算で画面を固まらせないため。
 */
export const MAX_FIT_RECORDS = 200_000

/** Suunto が開発者フィールドに使う名前。 */
const SUUNTO_FIELD = {
  recoveryTime: 'recovery_time',
  vo2max: 'estimated_vo2_max',
  feeling: 'feeling',
} as const

const TIMER_STOP_TYPES = new Set(['stop', 'stopAll', 'stopDisable', 'stopDisableAll'])

interface DeveloperFieldInfo {
  readonly name: string
  readonly scale: number
  readonly offset: number
}

/** 倍率は正の有限数のときだけ使う。無ければ 1。 */
function validScale(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 1
}

function validOffset(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/**
 * 開発者フィールドを名前で引けるようにする。
 *
 * SDK が付ける番号（key）はファイルに含まれる項目の並びで変わるので、番号では引かない。
 * また SDK は開発者フィールドの倍率を当てない。古い Suunto（9 Baro など）は
 * VO2max 53.0 を 530（scale 10）と書くので、FIT の決まり（値 = 生の値 / scale − offset）で戻す。
 */
function developerValuesByName(messages: FitMessages, session: SessionMesg): Map<string, unknown> {
  const infoByKey = new Map<string, DeveloperFieldInfo>()
  for (const description of messages.fieldDescriptionMesgs ?? []) {
    const name = nonEmptyString(description.fieldName)
    // key は SDK が読み込み時に足す項目で、型定義には無い
    const key = (description as { readonly key?: unknown }).key
    if (name === null || typeof key !== 'number') continue
    infoByKey.set(String(key), {
      name,
      scale: validScale(description.scale),
      offset: validOffset(description.offset),
    })
  }

  const values = new Map<string, unknown>()
  for (const [key, value] of Object.entries(session.developerFields ?? {})) {
    const info = infoByKey.get(key)
    if (info === undefined) continue
    values.set(info.name, typeof value === 'number' ? value / info.scale - info.offset : value)
  }
  return values
}

function readUtcOffsetSec(messages: FitMessages): number | null {
  const activity = messages.activityMesgs?.[0]
  const timestampMs = timeMsOf(activity?.timestamp)
  const local = activity?.localTimestamp
  if (timestampMs === null || typeof local !== 'number' || !Number.isFinite(local)) return null

  const offsetSec = local + FIT_EPOCH_UNIX_SEC - timestampMs / 1000
  if (Math.abs(offsetSec) > MAX_UTC_OFFSET_SEC) return null
  // 記録の時刻に端数の秒が混ざっても、時差は分単位でしかありえない
  return Math.round(offsetSec / SECONDS_PER_MINUTE) * SECONDS_PER_MINUTE
}

function readHeartRateZones(session: SessionMesg): readonly number[] | null {
  const zones = session.timeInHrZone
  if (!Array.isArray(zones) || zones.length !== HEART_RATE_ZONE_COUNT) return null
  const seconds = zones.map((value) => numberInRange(value, 0, Number.MAX_SAFE_INTEGER))
  return seconds.every((value): value is number => value !== null) ? seconds : null
}

function readRecord(record: RecordMesg): FitRecordPoint | null {
  const timeMs = timeMsOf(record.timestamp)
  if (timeMs === null) return null

  const latDeg = semicirclesToDegrees(record.positionLat, 90)
  const lonDeg = semicirclesToDegrees(record.positionLong, 180)
  const hasPosition = latDeg !== null && lonDeg !== null

  return {
    timeMs,
    distanceM: numberInRange(record.distance, 0, Number.MAX_SAFE_INTEGER),
    speedMps: numberInRange(record.enhancedSpeed ?? record.speed, ...SPEED_RANGE),
    heartRate: numberInRange(record.heartRate, ...HEART_RATE_RANGE),
    altitudeM: numberInRange(record.enhancedAltitude ?? record.altitude, ...ALTITUDE_RANGE),
    latDeg: hasPosition ? latDeg : null,
    lonDeg: hasPosition ? lonDeg : null,
  }
}

function readTimerEvents(messages: FitMessages): FitTimerEvent[] {
  return (messages.eventMesgs ?? [])
    .filter((event) => event.event === 'timer')
    .flatMap((event) => {
      const timeMs = timeMsOf(event.timestamp)
      const type = String(event.eventType)
      if (timeMs === null) return []
      if (type === 'start') return [{ timeMs, isRunning: true }]
      if (TIMER_STOP_TYPES.has(type)) return [{ timeMs, isRunning: false }]
      return []
    })
    .sort((a, b) => a.timeMs - b.timeMs)
}

function readLap(lap: LapMesg): FitLapRecord | null {
  const startTimeMs = timeMsOf(lap.startTime)
  const timerSec = numberInRange(lap.totalTimerTime, 0, Number.MAX_SAFE_INTEGER)
  const distanceM = numberInRange(lap.totalDistance, 0, Number.MAX_SAFE_INTEGER)
  if (startTimeMs === null || timerSec === null || distanceM === null) return null

  return {
    startTimeMs,
    timerSec,
    distanceM,
    avgHeartRate: numberInRange(lap.avgHeartRate, ...HEART_RATE_RANGE),
    trigger: nonEmptyString(lap.lapTrigger),
  }
}

function requireSingleSession(messages: FitMessages): SessionMesg {
  const fileType = messages.fileIdMesgs?.[0]?.type
  if (fileType !== 'activity') {
    throw new ValidationError(
      '運動の記録ではありません。Suunto アプリのカレンダーから、記録したランを書き出してください',
    )
  }

  const sessions = messages.sessionMesgs ?? []
  const session = sessions[0]
  if (session === undefined) {
    throw new ValidationError('記録の要約が見つかりません。書き出し直してください')
  }
  if (sessions.length > 1) {
    throw new ValidationError('複数の種目を含む記録（トライアスロンなど）には対応していません')
  }
  return session
}

function requireReasonableSize(messages: FitMessages): void {
  if ((messages.recordMesgs ?? []).length > MAX_FIT_RECORDS) {
    throw new ValidationError('記録の点が多すぎます（24 時間を超える記録は読み込めません）')
  }
  if ((messages.lapMesgs ?? []).length > MAX_LAPS) {
    throw new ValidationError('ラップが多すぎます。ファイルが壊れている可能性があります')
  }
}

/** 公式 SDK で読んだメッセージから、アプリで使う値だけを検査して取り出す。 */
export function readFitActivity(messages: FitMessages): FitActivity {
  const session = requireSingleSession(messages)
  requireReasonableSize(messages)
  const records = (messages.recordMesgs ?? [])
    .map(readRecord)
    .filter((record): record is FitRecordPoint => record !== null)
    .sort((a, b) => a.timeMs - b.timeMs)

  const startedAtMs = timeMsOf(session.startTime) ?? records[0]?.timeMs ?? null
  if (startedAtMs === null) {
    throw new ValidationError('記録の開始時刻が読み取れません。書き出し直してください')
  }

  const developer = developerValuesByName(messages, session)
  const feeling = numberInRange(developer.get(SUUNTO_FIELD.feeling), ...FEELING_RANGE)

  return {
    deviceName: nonEmptyString(messages.fileIdMesgs?.[0]?.productName),
    sport: nonEmptyString(session.sport) ?? 'generic',
    subSport: nonEmptyString(session.subSport),
    startedAt: new Date(startedAtMs),
    utcOffsetSec: readUtcOffsetSec(messages),
    totalDistanceM: numberInRange(session.totalDistance, 0, Number.MAX_SAFE_INTEGER) ?? 0,
    totalTimerSec: numberInRange(session.totalTimerTime, 0, Number.MAX_SAFE_INTEGER) ?? 0,
    totalElapsedSec: numberInRange(session.totalElapsedTime, 0, Number.MAX_SAFE_INTEGER) ?? 0,
    kcal: numberInRange(session.totalCalories, ...KCAL_RANGE),
    avgHeartRate: numberInRange(session.avgHeartRate, ...HEART_RATE_RANGE),
    maxHeartRate: numberInRange(session.maxHeartRate, ...HEART_RATE_RANGE),
    ascentM: numberInRange(session.totalAscent, ...ASCENT_RANGE),
    trainingEffect: numberInRange(session.totalTrainingEffect, ...TRAINING_EFFECT_RANGE),
    hrZoneSec: readHeartRateZones(session),
    recoveryTimeSec: numberInRange(developer.get(SUUNTO_FIELD.recoveryTime), ...RECOVERY_RANGE),
    vo2max: numberInRange(developer.get(SUUNTO_FIELD.vo2max), ...VO2MAX_RANGE),
    feeling: feeling !== null && Number.isInteger(feeling) ? feeling : null,
    records,
    timerEvents: readTimerEvents(messages),
    laps: (messages.lapMesgs ?? [])
      .map(readLap)
      .filter((lap): lap is FitLapRecord => lap !== null),
  }
}
