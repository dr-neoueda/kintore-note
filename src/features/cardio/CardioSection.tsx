import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRightIcon, PlusIcon } from '@/components/icons'
import {
  addCardioSession,
  deleteCardioSession,
  listCardioSessionsByDate,
  updateCardioSession,
  type ImportDeviceRunResult,
} from '@/data/repositories/cardioRepository'
import {
  CARDIO_ACTIVITY_LABELS,
  CARDIO_INTENSITY_LABELS,
  DEFAULT_CARDIO_INTENSITY,
  calcPaceSecPerKm,
  formatPace,
  usesDistance,
} from '@/domain/cardio'
import type { DateKey } from '@/domain/date'
import { formatDuration } from '@/domain/duration'
import { resolveCardioKcal } from '@/domain/energyExpenditure'
import type { CardioSession } from '@/domain/types'
import { CardioSheet, type CardioValues } from './CardioSheet'
import { FitImportButton } from './FitImportButton'
import styles from './CardioSection.module.css'

interface CardioSectionProps {
  readonly date: DateKey
  /** 消費エネルギーの推定に使う体重。 */
  readonly weightKg: number | null
}

/** 読み込んだ直後の詳細画面に渡す情報。同じランを読み込み直したことを知らせる。 */
export interface RunDetailLocationState {
  readonly isDuplicate: boolean
}

function describeSession(session: CardioSession): string {
  if (!usesDistance(session.activity)) {
    return `強度 ${CARDIO_INTENSITY_LABELS[session.intensity ?? DEFAULT_CARDIO_INTENSITY]}`
  }
  const pace = formatPace(calcPaceSecPerKm(session.distanceKm, session.durationSec))
  const heartRate = session.device?.avgHeartRate
  return [
    formatDuration(session.durationSec),
    `${pace}/km`,
    ...(heartRate == null ? [] : [`心拍 ${heartRate}`]),
  ].join(' · ')
}

function SessionContent({ session, weightKg }: { session: CardioSession; weightKg: number | null }) {
  const kcal = resolveCardioKcal(session, weightKg)
  const label = CARDIO_ACTIVITY_LABELS[session.activity]

  return (
    <>
      <span className={styles.itemMain}>
        <span className={styles.itemTitle}>
          {label}
          {usesDistance(session.activity)
            ? ` ${session.distanceKm} km`
            : ` ${formatDuration(session.durationSec)}`}
          {session.device !== null && <span className={styles.badge}>時計</span>}
        </span>
        <span className={styles.itemDetail}>
          {describeSession(session)}
          {session.note !== '' && ` · ${session.note}`}
        </span>
      </span>
      {kcal !== null && <span className={styles.itemKcal}>{kcal.kcal} kcal</span>}
    </>
  )
}

/**
 * その日の有酸素運動。
 * ランニングは距離と時間を手で入れるか、Suunto から書き出した FIT を読み込む。
 * 時計から読み込んだ記録は、押すとラップやグラフの詳細を開く。
 */
export function CardioSection({ date, weightKg }: CardioSectionProps) {
  const navigate = useNavigate()
  const sessions = useLiveQuery(() => listCardioSessionsByDate(date), [date])
  const [editing, setEditing] = useState<CardioSession | null>(null)
  const [isCreating, setIsCreating] = useState(false)

  const submit = async (values: CardioValues) => {
    if (editing?.id !== undefined) {
      await updateCardioSession(editing.id, values)
      return
    }
    await addCardioSession(date, values, new Date().toISOString())
  }

  const remove = async () => {
    if (editing?.id === undefined) return
    await deleteCardioSession(editing.id)
  }

  const close = () => {
    setEditing(null)
    setIsCreating(false)
  }

  const openImported = (result: ImportDeviceRunResult) => {
    const state: RunDetailLocationState = { isDuplicate: result.isDuplicate }
    navigate(`/cardio/${result.id}`, { state })
  }

  return (
    <section className={styles.section}>
      <div className={styles.header}>
        <h2 className={styles.title}>有酸素・自重トレ</h2>
      </div>

      {(sessions ?? []).map((session) => {
        const label = CARDIO_ACTIVITY_LABELS[session.activity]
        if (session.device !== null && session.id !== undefined) {
          return (
            <Link
              key={session.id}
              to={`/cardio/${session.id}`}
              className={styles.item}
              aria-label={`${label}の詳細を見る`}
            >
              <SessionContent session={session} weightKg={weightKg} />
              <ChevronRightIcon size={16} />
            </Link>
          )
        }
        return (
          <button
            key={session.id}
            type="button"
            className={styles.item}
            onClick={() => setEditing(session)}
            aria-label={`${label}の記録を編集`}
          >
            <SessionContent session={session} weightKg={weightKg} />
          </button>
        )
      })}

      <FitImportButton onImported={openImported} />

      <button type="button" className={styles.addButton} onClick={() => setIsCreating(true)}>
        <PlusIcon size={18} />
        ランニング・自重トレを記録
      </button>

      {(isCreating || editing !== null) && (
        <CardioSheet
          isOpen
          session={editing}
          weightKg={weightKg}
          onClose={close}
          onSubmit={submit}
          {...(editing !== null ? { onDelete: remove } : {})}
        />
      )}
    </section>
  )
}
