import { beforeEach, describe, expect, test } from 'vitest'
import { db } from '@/data/db'
import { resetDatabase } from '@/test/dbTestUtils'
import { buildImportedRunFixture } from '@/test/fit/importedRunFixture'
import {
  addCardioSession,
  deleteCardioSession,
  getCardioSession,
  getRunDetail,
  importDeviceRun,
  listCardioSessionsByDate,
  updateCardioSession,
} from './cardioRepository'

const NOW = '2026-11-30T07:00:00.000Z'

beforeEach(async () => {
  await resetDatabase()
})

describe('addCardioSession', () => {
  test('手で入れた記録には時計の要約が無い（null）', async () => {
    // Act
    const id = await addCardioSession(
      '2026-11-30',
      { activity: 'running', distanceKm: 5, durationSec: 1800, intensity: null, note: '' },
      NOW,
    )

    // Assert
    expect((await getCardioSession(id))?.device).toBeNull()
  })
})

describe('importDeviceRun', () => {
  test('記録と詳細を保存し、走った日の一覧に出る', async () => {
    // Arrange
    const run = buildImportedRunFixture()

    // Act
    const result = await importDeviceRun(run, NOW)

    // Assert
    expect(result.isDuplicate).toBe(false)
    const [session] = await listCardioSessionsByDate('2026-11-30')
    expect(session?.id).toBe(result.id)
    expect(session).toMatchObject({
      activity: 'running',
      distanceKm: 5,
      durationSec: 1650,
      intensity: null,
      note: '',
      recordedAt: NOW,
    })
    expect(session?.device?.kcal).toBe(380)
    expect(session?.device?.startedAt).toBe('2026-11-29T21:00:00.000Z')
    const detail = await getRunDetail(result.id)
    expect(detail?.sessionId).toBe(result.id)
    expect(detail?.splits).toHaveLength(5)
    expect(detail?.samples.length).toBeGreaterThan(300)
  })

  test('同じランをもう一度読み込んでも増えず、前の記録の id を返す', async () => {
    // Arrange
    const run = buildImportedRunFixture()
    const first = await importDeviceRun(run, NOW)

    // Act
    const second = await importDeviceRun(run, '2026-11-30T08:00:00.000Z')

    // Assert
    expect(second).toEqual({ id: first.id, isDuplicate: true })
    expect(await db.cardioSessions.count()).toBe(1)
    expect(await db.runDetails.count()).toBe(1)
  })

  test('開始時刻が違えば別のランとして保存する', async () => {
    // Arrange
    await importDeviceRun(buildImportedRunFixture(), NOW)

    // Act
    const other = await importDeviceRun(
      buildImportedRunFixture({ startTime: new Date('2026-11-30T09:00:00Z') }),
      NOW,
    )

    // Assert
    expect(other.isDuplicate).toBe(false)
    expect(await db.cardioSessions.count()).toBe(2)
  })

  test('距離が上限を超える記録は保存しない', async () => {
    // Arrange
    const run = { ...buildImportedRunFixture(), distanceKm: 600 }

    // Act & Assert
    await expect(importDeviceRun(run, NOW)).rejects.toThrow(/500km以下/)
    expect(await db.cardioSessions.count()).toBe(0)
  })
})

describe('FIT の記録の編集と削除', () => {
  test('メモを直しても時計の要約は残る', async () => {
    // Arrange
    const { id } = await importDeviceRun(buildImportedRunFixture(), NOW)
    const session = await getCardioSession(id)

    // Act
    await updateCardioSession(id, {
      activity: 'running',
      distanceKm: session?.distanceKm ?? 0,
      durationSec: session?.durationSec ?? 0,
      intensity: null,
      note: '皇居ラン',
    })

    // Assert
    const updated = await getCardioSession(id)
    expect(updated?.note).toBe('皇居ラン')
    expect(updated?.device?.kcal).toBe(380)
  })

  test('記録を消すと詳細も消える', async () => {
    // Arrange
    const { id } = await importDeviceRun(buildImportedRunFixture(), NOW)

    // Act
    await deleteCardioSession(id)

    // Assert
    expect(await getCardioSession(id)).toBeUndefined()
    expect(await getRunDetail(id)).toBeUndefined()
  })
})
