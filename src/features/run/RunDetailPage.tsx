import { useLiveQuery } from 'dexie-react-hooks'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import {
  deleteCardioSession,
  getCardioSession,
  getRunDetail,
} from '@/data/repositories/cardioRepository'
import { CARDIO_ACTIVITY_LABELS } from '@/domain/cardio'
import { formatDateLabelWithYear } from '@/domain/date'
import { hasCustomLaps } from '@/domain/run/lapDisplay'
import type { RunDetail } from '@/domain/run/runTypes'
import type { CardioSession } from '@/domain/types'
import type { RunDetailLocationState } from '../cardio/CardioSection'
import { DeviceMetricsCard } from './DeviceMetricsCard'
import { HeartRateZonesCard } from './HeartRateZonesCard'
import { RouteMap } from './RouteMap'
import { RunSummaryCard } from './RunSummaryCard'
import { RunTrendCharts } from './RunTrendCharts'
import { SplitsTable, type SplitRow } from './SplitsTable'
import styles from './RunDetailPage.module.css'

const METERS_PER_KM = 1000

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

/** 時計から読み込んだラン1回の詳細。 */
export function RunDetailPage() {
  const { sessionId = '' } = useParams<{ sessionId: string }>()
  const navigate = useNavigate()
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

  const device = session.device
  const sessionIdValue = session.id
  const handleDelete = async () => {
    const isConfirmed = window.confirm('このランの記録を削除します。よろしいですか？')
    if (!isConfirmed) return
    await deleteCardioSession(sessionIdValue)
    navigate(-1)
  }

  const subtitle = [
    `${formatDateLabelWithYear(session.date)} ${formatStartTime(device.startedAt)}`,
    ...(device.deviceName === null ? [] : [device.deviceName]),
  ].join(' · ')

  return (
    <>
      <PageHeader title={CARDIO_ACTIVITY_LABELS[session.activity]} subtitle={subtitle} showBack />

      <div className={styles.content}>
        {isDuplicate && (
          <p className={styles.notice} role="status">
            このランは読み込み済みです。同じランは二重に保存しません。
          </p>
        )}

        <RunSummaryCard session={session} device={device} />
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

        {session.note !== '' && <p className={styles.note}>{session.note}</p>}

        <button type="button" className={`btn btn-danger btn-block ${styles.danger}`} onClick={handleDelete}>
          この記録を削除
        </button>
      </div>
    </>
  )
}
