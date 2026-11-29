import Dexie, { type Table } from 'dexie'
import type { BackupTarget } from './repositories/backupTargetRepository'
import {
  defaultRestSecForMuscleGroup,
  defaultTargetForArchitecture,
  resolveArchitecture,
} from '@/domain/muscle'
import { DEFAULT_PROGRESSION_TARGET } from '@/domain/progression'
import type {
  BodyMeasurement,
  CardioSession,
  CustomFood,
  MealEntry,
  MealTemplate,
  AppSettings,
  Exercise,
  MuscleArchitecture,
  MuscleGroup,
  ProgressionTarget,
  SkippedMeal,
  Workout,
  WorkoutSet,
  WorkoutTemplate,
} from '@/domain/types'
import type { RunDetail } from '@/domain/run/runTypes'

export const DATABASE_NAME = 'kintore-note'

/** 移行前の種目レコード。新しい項目を持っていない可能性がある。 */
interface UpgradingExercise {
  name: string
  muscleGroup: MuscleGroup
  muscleArchitecture?: MuscleArchitecture
  target?: ProgressionTarget
  restSec?: number
  referenceUrl?: string | null
}

/** 移行前のワークアウト。v8 より前は体重をここに持っていた。 */
interface UpgradingWorkout {
  date: string
  bodyWeightKg?: number | null
  startedAt?: string
}

/** 移行前のセットレコード。新しい項目を持っていない可能性がある。 */
interface UpgradingSet {
  restTargetSec?: number | null
}

/** v2 で一律に入れていた目標。利用者が変えていなければ v3 で筋構造別の値に置き換える。 */
function isUntouchedV2Target(target: ProgressionTarget | undefined): boolean {
  if (target === undefined) return true
  return (
    target.repsMin === DEFAULT_PROGRESSION_TARGET.repsMin &&
    target.repsMax === DEFAULT_PROGRESSION_TARGET.repsMax &&
    target.sets === DEFAULT_PROGRESSION_TARGET.sets
  )
}

/**
 * IndexedDB のスキーマ定義。
 *
 * 設計上の決定:
 * - ワークアウトは日付でユニーク（1日1セッションに束ねる）。
 * - boolean は IndexedDB のキーとして使えないため isArchived / isWarmup は索引に含めない。
 * - テンプレートの種目構成は件数が少ないためドキュメント内に埋め込む。
 */
export class KintoreDatabase extends Dexie {
  declare exercises: Table<Exercise, number>
  declare workouts: Table<Workout, number>
  declare sets: Table<WorkoutSet, number>
  declare templates: Table<WorkoutTemplate, number>
  declare settings: Table<AppSettings, number>
  declare meals: Table<MealEntry, number>
  declare customFoods: Table<CustomFood, number>
  declare mealTemplates: Table<MealTemplate, number>
  declare measurements: Table<BodyMeasurement, number>
  declare cardioSessions: Table<CardioSession, number>
  declare backupTargets: Table<BackupTarget, number>
  declare skippedMeals: Table<SkippedMeal, number>
  declare runDetails: Table<RunDetail, number>

  /** データベース名を差し替えられるようにしているのは、移行のテストのため。 */
  constructor(databaseName: string = DATABASE_NAME) {
    super(databaseName)

    this.version(1).stores({
      exercises: '++id, &name, muscleGroup',
      workouts: '++id, &date',
      sets: '++id, workoutId, exerciseId, [workoutId+order], [exerciseId+recordedAt]',
      templates: '++id, order',
      settings: 'id',
    })

    // v2: 種目ごとの目標（ダブルプログレッションの基準）を追加。索引は変えていない。
    this.version(2).upgrade(async (transaction) => {
      await transaction
        .table('exercises')
        .toCollection()
        .modify((exercise: UpgradingExercise) => {
          // Dexie の modify は対象をその場で書き換える API のため、ここだけは代入で更新する
          if (exercise.target === undefined) {
            exercise.target = { ...DEFAULT_PROGRESSION_TARGET }
          }
        })
    })

    // v3: 筋構造（平行筋／羽状筋）と種目ごとの休憩時間を追加。索引は変えていない。
    this.version(3).upgrade(async (transaction) => {
      await transaction
        .table('exercises')
        .toCollection()
        .modify((exercise: UpgradingExercise) => {
          const architecture =
            exercise.muscleArchitecture ??
            resolveArchitecture(exercise.name, exercise.muscleGroup)
          exercise.muscleArchitecture = architecture

          // 利用者が目標を変えていた場合はその値を尊重する
          if (isUntouchedV2Target(exercise.target)) {
            exercise.target = defaultTargetForArchitecture(architecture)
          }

          exercise.restSec ??= defaultRestSecForMuscleGroup(exercise.muscleGroup)
        })
    })

    // v4: フォーム確認用の参照 URL を追加。未設定なら種目名での検索にフォールバックする。
    this.version(4).upgrade(async (transaction) => {
      await transaction
        .table('exercises')
        .toCollection()
        .modify((exercise: UpgradingExercise) => {
          exercise.referenceUrl ??= null
        })
    })

    // v5: セットごとの休憩の目安を追加。
    // 既存のセットは null のままにし、表示時に種目の設定で補う。
    this.version(5).upgrade(async (transaction) => {
      await transaction
        .table('sets')
        .toCollection()
        .modify((set: UpgradingSet) => {
          set.restTargetSec ??= null
        })
    })

    // v6: 食事の記録とマイ食品を追加。既存のテーブルは変えていない。
    this.version(6).stores({
      meals: '++id, date, [date+mealType]',
      customFoods: '++id, &name',
    })

    // v7: 献立テンプレートを追加。
    this.version(7).stores({
      mealTemplates: '++id, order',
    })

    // v8: 体組成と有酸素運動を追加。
    this.version(8)
      .stores({
        measurements: '++id, &date',
        cardioSessions: '++id, date',
      })
      .upgrade(async (transaction) => {
        // 体重はワークアウトに載せていたが、トレーニングの有無と体組成は別の話。
        // 記録済みの体重を体組成へ移し、以後はこちらを唯一の置き場にする。
        const workouts = await transaction.table('workouts').toArray()
        const moved = workouts
          .filter((workout: UpgradingWorkout) => typeof workout.bodyWeightKg === 'number')
          .map((workout: UpgradingWorkout) => ({
            date: workout.date,
            weightKg: workout.bodyWeightKg as number,
            bodyFatPercent: null,
            muscleMassKg: null,
            visceralFatLevel: null,
            basalMetabolicRateKcal: null,
            recordedAt: workout.startedAt ?? `${workout.date}T12:00:00.000Z`,
          }))

        if (moved.length > 0) {
          await transaction.table('measurements').bulkAdd(moved)
        }
      })

    // v11: 自重トレーニングの強度を追加。距離のある運動では使わないため null。
    this.version(11).upgrade(async (transaction) => {
      await transaction
        .table('cardioSessions')
        .toCollection()
        .modify((session: { intensity?: unknown }) => {
          session.intensity ??= null
        })
    })

    // v10: 献立から「入れる区分」を外す。
    // どの区分にも入れられるようにしたため、持っている意味がなくなった。
    this.version(10).upgrade(async (transaction) => {
      await transaction
        .table('mealTemplates')
        .toCollection()
        .modify((template: Record<string, unknown>) => {
          // Dexie の modify はその場で書き換える API のため、ここだけは delete で消す
          delete template.mealType
        })
    })

    // v9: バックアップの書き出し先を覚える置き場。
    // 端末とブラウザに紐づくため、バックアップの中身には含めない。
    this.version(9).stores({
      backupTargets: 'id',
    })

    // v12: 「食べなかった」の記録を追加。同じ日・同じ区分に2件は持たない。
    this.version(12).stores({
      skippedMeals: '++id, date, &[date+mealType]',
    })

    // v13: 時計の FIT から読み込んだランを追加。
    // 要約は有酸素の記録に持たせ（device）、開始時刻で同じランの二重の読み込みを見分ける。
    // グラフとコースの点は量が多いので、一覧を軽く保つため別のテーブル（runDetails）に置く。
    this.version(13)
      .stores({
        cardioSessions: '++id, date, device.startedAt',
        runDetails: 'sessionId',
      })
      .upgrade(async (transaction) => {
        // これまでの記録はすべて手で入れたもの
        await transaction
          .table('cardioSessions')
          .toCollection()
          .modify((session: { device?: unknown }) => {
            session.device ??= null
          })
      })
  }
}

export const db = new KintoreDatabase()
