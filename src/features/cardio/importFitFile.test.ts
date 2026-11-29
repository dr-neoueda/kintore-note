import { beforeEach, describe, expect, test } from 'vitest'
import { db } from '@/data/db'
import { MAX_FIT_FILE_BYTES } from '@/domain/fit/fitLimits'
import { ValidationError } from '@/domain/validation'
import { resetDatabase } from '@/test/dbTestUtils'
import { buildFitFile, buildSteadyRun } from '@/test/fit/buildFitFile'
import { describeFitImportError, importFitFile } from './importFitFile'

const NOW = '2026-11-30T07:00:00.000Z'

function fitFile(name = 'run.fit'): File {
  const bytes = buildFitFile(
    buildSteadyRun({ startTime: new Date('2026-11-29T21:00:00Z'), distanceKm: 3, paceSecPerKm: 330 }),
  )
  // File は ArrayBuffer を持つ Uint8Array しか受け取らないため、写しを渡す
  return new File([new Uint8Array(bytes)], name, { type: 'application/octet-stream' })
}

beforeEach(async () => {
  await resetDatabase()
})

describe('importFitFile', () => {
  test('選んだ FIT を読み込んで保存する', async () => {
    // Act
    const result = await importFitFile(fitFile(), NOW)

    // Assert
    expect(result.isDuplicate).toBe(false)
    const session = await db.cardioSessions.get(result.id)
    expect(session?.distanceKm).toBe(3)
    expect(session?.device?.deviceName).toBe('Suunto Run')
  })

  test('拡張子に関係なく中身で判断する（iPhone で名前が変わっても読める）', async () => {
    // Act
    const result = await importFitFile(fitFile('Suunto-2026-11-30'), NOW)

    // Assert
    expect(result.isDuplicate).toBe(false)
  })

  test('FIT ではないファイルは理由つきで断る', async () => {
    // Arrange
    const file = new File(['<gpx></gpx>'], 'route.gpx')

    // Act & Assert
    await expect(importFitFile(file, NOW)).rejects.toThrow(/FIT ファイルではありません/)
    expect(await db.cardioSessions.count()).toBe(0)
  })

  test('大きすぎるファイルは読む前に断る', async () => {
    // Arrange
    const file = new File([new Uint8Array(MAX_FIT_FILE_BYTES + 1)], 'huge.fit')

    // Act & Assert
    await expect(importFitFile(file, NOW)).rejects.toThrow(/大きすぎます/)
  })
})

describe('describeFitImportError', () => {
  test('ValidationError はその文言を出す', () => {
    expect(describeFitImportError(new ValidationError('距離が記録されていません'))).toBe(
      '距離が記録されていません',
    )
  })

  test('想定外のエラーは中身を見せず、やり直しを促す', () => {
    expect(describeFitImportError(new TypeError('x is undefined'))).toBe(
      '読み込めませんでした。もう一度お試しください',
    )
  })
})
