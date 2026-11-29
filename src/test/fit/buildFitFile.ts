/**
 * 試験用の FIT ファイルを作る。
 *
 * 本物と同じ経路（公式 SDK の Encoder でバイト列にし、Decoder で読む）を通すため、
 * 手で組んだオブジェクトでは見つからない型や尺度の取り違えも試験で拾える。
 * Suunto のアプリが書き出すファイルと同じ形にしてある:
 * 開発者フィールド（recovery_time など）・タイマーの start/stop・1 km ごとの自動ラップ。
 *
 * E2E（Playwright）からも読むため、`@/` の別名は使わず相対パスだけで書く。
 */
import { Encoder, Profile, type FieldDescription, type Mesg } from '@garmin/fitsdk'

/** 1秒ごとの記録 1点。経過秒は開始からの実時間（停止中も進む）。 */
export interface FixtureRecord {
  readonly elapsedSec: number
  readonly distanceM?: number
  readonly speedMps?: number
  readonly heartRate?: number
  readonly altitudeM?: number
  readonly latDeg?: number
  readonly lonDeg?: number
}

/** タイマーを止めていた区間（経過秒）。 */
export interface FixturePause {
  readonly fromSec: number
  readonly toSec: number
}

export interface FixtureLap {
  readonly fromSec: number
  readonly toSec: number
  readonly distanceM: number
  readonly timerSec: number
  readonly trigger: 'distance' | 'manual' | 'time' | 'sessionEnd'
  readonly avgHeartRate?: number
}

/** Suunto が開発者フィールドとして書く値。 */
export interface FixtureDeveloperValues {
  readonly recoveryTimeSec?: number
  readonly peakEpoc?: number
  readonly vo2max?: number
  readonly feeling?: number
}

export interface FixtureSession {
  readonly totalDistanceM: number
  readonly totalTimerSec: number
  readonly totalElapsedSec: number
  readonly kcal?: number
  readonly avgHeartRate?: number
  readonly maxHeartRate?: number
  readonly ascentM?: number
  readonly trainingEffect?: number
  readonly timeInHrZoneSec?: readonly number[]
}

export interface FitFixture {
  readonly startTime: Date
  readonly sport: string
  readonly subSport?: string
  readonly manufacturer?: string
  readonly productName?: string
  /** 現地時刻と UTC の差（秒）。null なら activity に現地時刻を書かない。 */
  readonly utcOffsetSec: number | null
  readonly fileType?: 'activity' | 'course'
  readonly records: readonly FixtureRecord[]
  readonly pauses?: readonly FixturePause[]
  readonly laps?: readonly FixtureLap[]
  readonly session: FixtureSession
  /** 2つ目以降の session を足す（複数種目のファイルを模す）。 */
  readonly extraSessionCount?: number
  readonly developer?: FixtureDeveloperValues
  /**
   * 開発者フィールドの書き方。
   * - 'float': 新しい機種（Race 2 など）。小数をそのまま float32 で書く
   * - 'scaled': 古い機種（9 Baro など）。peak_epoc と VO2max を 10 倍した uint16 で書き、scale 10 を添える
   */
  readonly developerEncoding?: 'float' | 'scaled'
}

/** FIT の時刻の原点（1989-12-31T00:00:00Z）の Unix 秒。 */
const FIT_EPOCH_UNIX_SEC = 631065600

/** メッセージの番号。SDK の Profile から引き、無ければすぐ気づけるよう例外にする。 */
function mesgNum(name: string): number {
  const value = Profile.MesgNum[name]
  if (value === undefined) throw new Error(`FIT のメッセージ ${name} が Profile にありません`)
  return value
}

/**
 * 1つのメッセージを書く。SDK の型（Mesg）は項目を列挙しないため、
 * オブジェクトをそのまま渡すと余分な項目として型検査に弾かれる。ここで1度だけ型を合わせる。
 */
function write(encoder: Encoder, num: number, mesg: Readonly<Record<string, unknown>>): void {
  encoder.onMesg(num, mesg as Mesg)
}

const MESG = {
  fileId: mesgNum('FILE_ID'),
  developerDataId: mesgNum('DEVELOPER_DATA_ID'),
  fieldDescription: mesgNum('FIELD_DESCRIPTION'),
  event: mesgNum('EVENT'),
  record: mesgNum('RECORD'),
  lap: mesgNum('LAP'),
  session: mesgNum('SESSION'),
  activity: mesgNum('ACTIVITY'),
} as const

/** 度 → semicircle（FIT の緯度経度の単位）。 */
const SEMICIRCLES_PER_DEGREE = 2 ** 31 / 180

/**
 * FIT の基本型の番号。
 * SDK の Encoder は開発者フィールドの型を番号でしか読まない（'uint32' のような名前を渡すと
 * 0 = enum の1バイトとして書き、値が壊れる）。
 */
const FIT_BASE_TYPE = { uint8: 2, uint16: 132, uint32: 134, float32: 136 } as const

/** Suunto の開発者フィールドの定義。番号と型は実物のファイルに合わせた。 */
const SUUNTO_DEVELOPER_FIELDS = [
  { key: 0, name: 'feeling', number: 0, baseType: FIT_BASE_TYPE.uint8, units: '', value: 'feeling' },
  {
    key: 1,
    name: 'recovery_time',
    number: 2,
    baseType: FIT_BASE_TYPE.uint32,
    units: 's',
    value: 'recoveryTimeSec',
  },
  {
    key: 2,
    name: 'peak_epoc',
    number: 4,
    baseType: FIT_BASE_TYPE.float32,
    units: 'l/kg',
    value: 'peakEpoc',
  },
  {
    key: 3,
    name: 'estimated_vo2_max',
    number: 9,
    baseType: FIT_BASE_TYPE.float32,
    units: 'ml/min/kg',
    value: 'vo2max',
  },
] as const

/** 実物のファイルと同じ "SuuntoFitExport1"（ASCII）。 */
const SUUNTO_APPLICATION_ID = [...'SuuntoFitExport1'].map((char) => char.charCodeAt(0))

/** 'scaled' のときに 10 倍して整数で書く項目。 */
const SCALED_FIELD_NAMES = new Set(['peak_epoc', 'estimated_vo2_max'])
const LEGACY_SCALE = 10

type DeveloperField = (typeof SUUNTO_DEVELOPER_FIELDS)[number]

function isScaled(fixture: FitFixture, field: DeveloperField): boolean {
  return fixture.developerEncoding === 'scaled' && SCALED_FIELD_NAMES.has(field.name)
}

function encodeDeveloperValue(fixture: FitFixture, field: DeveloperField): number | undefined {
  const value = fixture.developer?.[field.value]
  if (value === undefined) return undefined
  return isScaled(fixture, field) ? Math.round(value * LEGACY_SCALE) : value
}

function at(startTime: Date, elapsedSec: number): Date {
  return new Date(startTime.getTime() + elapsedSec * 1000)
}

function toSemicircles(degrees: number): number {
  return Math.round(degrees * SEMICIRCLES_PER_DEGREE)
}

function presentDeveloperFields(developer: FixtureDeveloperValues | undefined) {
  if (developer === undefined) return []
  return SUUNTO_DEVELOPER_FIELDS.filter((field) => developer[field.value] !== undefined)
}

function writeTimerEvents(encoder: Encoder, fixture: FitFixture): void {
  const endSec = fixture.session.totalElapsedSec
  const toggles: { sec: number; eventType: 'start' | 'stop' }[] = [{ sec: 0, eventType: 'start' }]
  for (const pause of fixture.pauses ?? []) {
    toggles.push({ sec: pause.fromSec, eventType: 'stop' })
    toggles.push({ sec: pause.toSec, eventType: 'start' })
  }
  toggles.push({ sec: endSec, eventType: 'stop' })

  for (const toggle of toggles) {
    write(encoder, MESG.event, {
      timestamp: at(fixture.startTime, toggle.sec),
      event: 'timer',
      eventType: toggle.eventType,
    })
  }
}

function writeRecords(encoder: Encoder, fixture: FitFixture): void {
  for (const record of fixture.records) {
    write(encoder, MESG.record, {
      timestamp: at(fixture.startTime, record.elapsedSec),
      ...(record.distanceM !== undefined ? { distance: record.distanceM } : {}),
      ...(record.speedMps !== undefined ? { speed: record.speedMps } : {}),
      ...(record.heartRate !== undefined ? { heartRate: record.heartRate } : {}),
      ...(record.altitudeM !== undefined ? { altitude: record.altitudeM } : {}),
      ...(record.latDeg !== undefined ? { positionLat: toSemicircles(record.latDeg) } : {}),
      ...(record.lonDeg !== undefined ? { positionLong: toSemicircles(record.lonDeg) } : {}),
    })
  }
}

function writeLaps(encoder: Encoder, fixture: FitFixture): void {
  for (const lap of fixture.laps ?? []) {
    write(encoder, MESG.lap, {
      timestamp: at(fixture.startTime, lap.toSec),
      startTime: at(fixture.startTime, lap.fromSec),
      totalElapsedTime: lap.toSec - lap.fromSec,
      totalTimerTime: lap.timerSec,
      totalDistance: lap.distanceM,
      event: 'lap',
      eventType: 'stop',
      lapTrigger: lap.trigger,
      ...(lap.avgHeartRate !== undefined ? { avgHeartRate: lap.avgHeartRate } : {}),
    })
  }
}

function writeSession(
  encoder: Encoder,
  fixture: FitFixture,
  developerFields: ReturnType<typeof presentDeveloperFields>,
): void {
  const { session } = fixture
  const developerValues = Object.fromEntries(
    developerFields.map((field) => [field.key, encodeDeveloperValue(fixture, field)]),
  )
  const sessionMesg = {
    timestamp: at(fixture.startTime, session.totalElapsedSec),
    startTime: fixture.startTime,
    event: 'session',
    eventType: 'stop',
    sport: fixture.sport,
    ...(fixture.subSport !== undefined ? { subSport: fixture.subSport } : {}),
    totalDistance: session.totalDistanceM,
    totalTimerTime: session.totalTimerSec,
    totalElapsedTime: session.totalElapsedSec,
    ...(session.kcal !== undefined ? { totalCalories: session.kcal } : {}),
    ...(session.avgHeartRate !== undefined ? { avgHeartRate: session.avgHeartRate } : {}),
    ...(session.maxHeartRate !== undefined ? { maxHeartRate: session.maxHeartRate } : {}),
    ...(session.ascentM !== undefined ? { totalAscent: session.ascentM } : {}),
    ...(session.trainingEffect !== undefined
      ? { totalTrainingEffect: session.trainingEffect }
      : {}),
    ...(session.timeInHrZoneSec !== undefined
      ? { timeInHrZone: [...session.timeInHrZoneSec] }
      : {}),
    ...(developerFields.length > 0 ? { developerFields: developerValues } : {}),
  }

  const count = 1 + (fixture.extraSessionCount ?? 0)
  for (let index = 0; index < count; index += 1) {
    write(encoder, MESG.session, { ...sessionMesg, messageIndex: index })
  }
}

function writeActivity(encoder: Encoder, fixture: FitFixture): void {
  const endTime = at(fixture.startTime, fixture.session.totalElapsedSec)
  const endFitSec = Math.round(endTime.getTime() / 1000) - FIT_EPOCH_UNIX_SEC
  write(encoder, MESG.activity, {
    timestamp: endTime,
    totalTimerTime: fixture.session.totalTimerSec,
    numSessions: 1 + (fixture.extraSessionCount ?? 0),
    type: 'manual',
    event: 'activity',
    eventType: 'stop',
    ...(fixture.utcOffsetSec !== null
      ? { localTimestamp: endFitSec + fixture.utcOffsetSec }
      : {}),
  })
}

/** 試験用の FIT ファイルのバイト列を作る。 */
export function buildFitFile(fixture: FitFixture): Uint8Array {
  const developerFields = presentDeveloperFields(fixture.developer)
  const developerDataIdMesg = {
    developerDataIndex: 0,
    applicationId: SUUNTO_APPLICATION_ID,
    applicationVersion: 1,
  }
  const fieldDescriptions: Record<number, FieldDescription> = {}
  for (const field of developerFields) {
    fieldDescriptions[field.key] = {
      developerDataIdMesg,
      fieldDescriptionMesg: {
        developerDataIndex: 0,
        fieldDefinitionNumber: field.number,
        fitBaseTypeId: isScaled(fixture, field) ? FIT_BASE_TYPE.uint16 : field.baseType,
        fieldName: field.name,
        units: field.units,
        nativeMesgNum: MESG.session,
        ...(isScaled(fixture, field) ? { scale: LEGACY_SCALE } : {}),
      },
    }
  }

  const encoder = new Encoder({ fieldDescriptions })

  write(encoder, MESG.fileId, {
    type: fixture.fileType ?? 'activity',
    manufacturer: fixture.manufacturer ?? 'suunto',
    product: 0,
    timeCreated: fixture.startTime,
    ...(fixture.productName !== undefined ? { productName: fixture.productName } : {}),
  })

  if (developerFields.length > 0) {
    write(encoder, MESG.developerDataId, developerDataIdMesg)
    for (const { fieldDescriptionMesg } of Object.values(fieldDescriptions)) {
      write(encoder, MESG.fieldDescription, { ...fieldDescriptionMesg })
    }
  }

  writeTimerEvents(encoder, fixture)
  writeRecords(encoder, fixture)
  writeLaps(encoder, fixture)
  writeSession(encoder, fixture, developerFields)
  writeActivity(encoder, fixture)

  return encoder.close()
}

export interface SteadyRunOptions {
  readonly startTime: Date
  readonly distanceKm: number
  readonly paceSecPerKm: number
  readonly heartRate?: number
  /** 途中で止めた区間（経過秒）。止めている間は距離が増えない。 */
  readonly pauses?: readonly FixturePause[]
  readonly utcOffsetSec?: number | null
  readonly sport?: string
  readonly subSport?: string
  readonly developer?: FixtureDeveloperValues
  readonly kcal?: number
  /** 位置の起点。省略すると東京駅付近から東へ走る。 */
  readonly origin?: { readonly latDeg: number; readonly lonDeg: number }
}

const METERS_PER_DEGREE_LAT = 111_320

/** 到達の判定に使う許容差（m）。 */
const DISTANCE_EPSILON_M = 1e-6

function isPausedAt(elapsedSec: number, pauses: readonly FixturePause[]): boolean {
  return pauses.some((pause) => elapsedSec > pause.fromSec && elapsedSec <= pause.toSec)
}

/**
 * 一定のペースで走った記録を作る。1秒ごとの記録・1 km ごとの自動ラップ付き。
 * 試験で「どの区間が最速か」を作り分けるときは、records を直接書き換えて使う。
 */
export function buildSteadyRun(options: SteadyRunOptions): FitFixture {
  const pauses = options.pauses ?? []
  const totalDistanceM = options.distanceKm * 1000
  const speedMps = 1000 / options.paceSecPerKm
  const origin = options.origin ?? { latDeg: 35.681, lonDeg: 139.767 }
  const metersPerDegreeLon = METERS_PER_DEGREE_LAT * Math.cos((origin.latDeg * Math.PI) / 180)

  const records: FixtureRecord[] = []
  let distanceM = 0
  let elapsedSec = 0
  let timerSec = 0
  records.push({
    elapsedSec: 0,
    distanceM: 0,
    speedMps: 0,
    heartRate: options.heartRate ?? 150,
    altitudeM: 10,
    latDeg: origin.latDeg,
    lonDeg: origin.lonDeg,
  })

  // 1秒ずつ足すと小数の誤差がたまり、到達が1秒ずれる。時間 × 速さで直接出す
  while (distanceM < totalDistanceM - DISTANCE_EPSILON_M) {
    elapsedSec += 1
    const isPaused = isPausedAt(elapsedSec, pauses)
    if (!isPaused) {
      timerSec += 1
      distanceM = Math.min(totalDistanceM, timerSec * speedMps)
    }
    records.push({
      elapsedSec,
      distanceM: Math.round(distanceM * 100) / 100,
      speedMps: isPaused ? 0 : Math.round(speedMps * 1000) / 1000,
      heartRate: options.heartRate ?? 150,
      altitudeM: 10 + Math.round(Math.sin(distanceM / 500) * 50) / 10,
      latDeg: origin.latDeg,
      lonDeg: origin.lonDeg + distanceM / metersPerDegreeLon,
    })
  }

  const laps: FixtureLap[] = []
  const lapCount = Math.ceil(totalDistanceM / 1000)
  let lapStartSec = 0
  for (let lap = 1; lap <= lapCount; lap += 1) {
    const lapEndDistance = Math.min(lap * 1000, totalDistanceM)
    const end = records.find((record) => (record.distanceM ?? 0) >= lapEndDistance - 1e-6)
    const toSec = end?.elapsedSec ?? elapsedSec
    laps.push({
      fromSec: lapStartSec,
      toSec,
      distanceM: lapEndDistance - (lap - 1) * 1000,
      timerSec: toSec - lapStartSec,
      // 実物の Suunto は最後の端数のラップにも 'distance' を付ける
      trigger: 'distance',
      ...(options.heartRate !== undefined ? { avgHeartRate: options.heartRate } : {}),
    })
    lapStartSec = toSec
  }

  return {
    startTime: options.startTime,
    sport: options.sport ?? 'running',
    ...(options.subSport !== undefined ? { subSport: options.subSport } : {}),
    productName: 'Suunto Run',
    utcOffsetSec: options.utcOffsetSec === undefined ? 9 * 3600 : options.utcOffsetSec,
    records,
    pauses,
    laps,
    session: {
      totalDistanceM,
      totalTimerSec: timerSec,
      totalElapsedSec: elapsedSec,
      kcal: options.kcal ?? 420,
      avgHeartRate: options.heartRate ?? 150,
      maxHeartRate: (options.heartRate ?? 150) + 15,
      ascentM: 12,
      trainingEffect: 2.9,
      timeInHrZoneSec: [60, 600, 900, 240, 30],
    },
    ...(options.developer !== undefined ? { developer: options.developer } : {}),
  }
}
