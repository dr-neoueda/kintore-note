import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import {
  deleteCardioSession,
  getCardioSession,
  getRunDetail,
  updateCardioSession,
} from '@/data/repositories/cardioRepository'
import { CARDIO_ACTIVITY_LABELS } from '@/domain/cardio'
import { formatDateLabelWithYear } from '@/domain/date'
import { hasCustomLaps } from '@/domain/run/lapDisplay'
import type { DeviceRunSummary, RunDetail } from '@/domain/run/runTypes'
import type { CardioSession } from '@/domain/types'
import type { RunDetailLocationState } from '../cardio/CardioSection'
import { WorkoutNoteSheet } from '../workout/WorkoutNoteSheet'
import { DeviceMetricsCard } from './DeviceMetricsCard'
import { HeartRateZonesCard } from './HeartRateZonesCard'
import { RouteMap } from './RouteMap'
import { RunSummaryCard } from './RunSummaryCard'
import { RunTrendCharts } from './RunTrendCharts'
import { SplitsTable, type SplitRow } from './SplitsTable'
import styles from './RunDetailPage.module.css'

const METERS_PER_KM = 1000

/** react-router が最初に開いた画面に付ける key。アプリの中に戻る先が無い印。 */
const INITIAL_LOCATION_KEY = 'default'

interface LoadedRun {
  readonly session: CardioSession | undefined
  readonly detail: RunDetail | undefined
}

async function loadRun(id: number): Promise<LoadedRun> {
  if (!Number.isInteger(id) || id <= 0) return { session: undefined, detail: undefined }
  const [session, detail] = await Promise.all([getCardioSession(id), getRunDetail(id)])
  return { session, detail }
}

function splitRows(detail: RunDetail): SplitRow[] {
  let distanceSoFar = 0
  return detail.splits.map((split) => {
    distanceSoFar += split.distanceM
    // 1 km ちょうどの区間は「3」、端数は「5.46」のように走った位置で表す
    const label =
      split.distanceM === METERS_PER_KM
        ? `${Math.round(distanceSoFar / METERS_PER_KM)}`
        : (distanceSoFar / METERS_PER_KM).toFixed(2)
    return { label, ...split }
  })
}

function lapRows(detail: RunDetail): SplitRow[] {
  return detail.laps.map((lap, index) => ({
    label: `${index + 1}`,
    distanceM: lap.distanceM,
    timerSec: lap.timerSec,
    avgHeartRate: lap.avgHeartRate,
  }))
}

function formatStartTime(startedAt: string): string {
  return new Date(startedAt).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })
}

interface RunDetailContentProps {
  readonly session: CardioSession & { readonly id: number }
  readonly device: DeviceRunSummary
  readonly detail: RunDetail | undefined
  readonly isDuplicate: boolean
}

function RunDetailContent({ session, device, detail, isDuplicate }: RunDetailContentProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const [isEditingNote, setIsEditingNote] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // 直接開いた（アプリの中に戻る先が無い）ときは、戻るとアプリの外に出てしまうのでホームへ
  const leave = () => {
    if (location.key === INITIAL_LOCATION_KEY) navigate('/', { replace: true })
    else navigate(-1)
  }

  const handleDelete = async () => {
    const isConfirmed = window.confirm('このランの記録を削除します。よろしいですか？')
    if (!isConfirmed) return
    try {
      await deleteCardioSession(session.id)
      leave()
    } catch (cause) {
      console.error('ランの記録を削除できませんでした', cause)
      setErrorMessage('削除できませんでした。もう一度お試しください')
    }
  }

  const saveNote = async ({ note }: { readonly note: string }) => {
    await updateCardioSession(session.id, {
      activity: session.activity,
      distanceKm: session.distanceKm,
      durationSec: session.durationSec,
      intensity: session.intensity,
      note,
    })
  }

  return (
    <div className={styles.content}>
      {isDuplicate && (
        <p className={styles.notice} role="status">
          このランは読み込み済みです。同じランは二重に保存しません。
        </p>
      )}

      <RunSummaryCard session={session} device={device} />
      <button
        type="button"
        className={styles.noteButton}
        aria-label="メモを記録"
        onClick={() => setIsEditingNote(true)}
      >
        {session.note === '' ? 'メモを記録' : session.note}
      </button>
      <DeviceMetricsCard device={device} />
      {device.hrZoneSec !== null && <HeartRateZonesCard zoneSec={device.hrZoneSec} />}

      {detail !== undefined && detail.splits.length > 0 && (
        <SplitsTable title="1 km ごと" firstColumn="km" rows={splitRows(detail)} />
      )}
      {detail !== undefined && hasCustomLaps(detail.laps) && (
        <SplitsTable title="時計のラップ" firstColumn="ラップ" rows={lapRows(detail)} />
      )}
      {detail !== undefined && <RunTrendCharts samples={detail.samples} />}
      {detail !== undefined && <RouteMap route={detail.route} />}

      {errorMessage !== null && (
        <p className="error-text" role="alert">
          {errorMessage}
        </p>
      )}
      <button type="button" className={`btn btn-danger btn-block ${styles.danger}`} onClick={handleDelete}>
        この記録を削除
      </button>

      <WorkoutNoteSheet
        isOpen={isEditingNote}
        initialValues={{ note: session.note }}
        onClose={() => setIsEditingNote(false)}
        onSubmit={saveNote}
      />
    </div>
  )
}

/** 時計から読み込んだラン1回の詳細。 */
export function RunDetailPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>()
  const location = useLocation()
  const id = Number(sessionId)
  const loaded = useLiveQuery(() => loadRun(id), [id])
  const isDuplicate = (location.state as RunDetailLocationState | null)?.isDuplicate === true

  if (loaded === undefined) {
    return (
      <>
        <PageHeader title="ランニング" showBack />
        <p className="empty-state">読み込み中…</p>
      </>
    )
  }

  const { session, detail } = loaded
  if (session?.id === undefined || session.device === null) {
    return (
      <>
        <PageHeader title="記録" showBack />
        <p className="empty-state">この記録は見つかりませんでした。</p>
      </>
    )
  }

  const subtitle = [
    `${formatDateLabelWithYear(session.date)} ${formatStartTime(session.device.startedAt)}`,
    ...(session.device.deviceName === null ? [] : [session.device.deviceName]),
  ].join(' · ')

  return (
    <>
      <PageHeader title={CARDIO_ACTIVITY_LABELS[session.activity]} subtitle={subtitle} showBack />
      <RunDetailContent
        session={{ ...session, id: session.id }}
        device={session.device}
        detail={detail}
        isDuplicate={isDuplicate}
      />
    </>
  )
}
