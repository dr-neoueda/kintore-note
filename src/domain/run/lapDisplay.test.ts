import { describe, expect, test } from 'vitest'
import type { RunLap } from './runTypes'
import { hasCustomLaps } from './lapDisplay'

function lap(trigger: string | null, distanceM = 1000): RunLap {
  return { distanceM, timerSec: 330, avgHeartRate: 150, trigger }
}

describe('hasCustomLaps', () => {
  test('1 km ごとの自動ラップだけなら出さない（1 km ごとの表と同じ中身になるため）', () => {
    expect(hasCustomLaps([lap('distance'), lap('distance'), lap('sessionEnd', 420)])).toBe(false)
  })

  test('Suunto のように最後の端数のラップにも distance が付いていても出さない', () => {
    // Arrange: 実物の 9 Baro の記録と同じ並び（最後は 458 m で distance）
    const laps = [lap('distance'), lap('distance'), lap('distance'), lap('distance', 458)]

    // Act & Assert
    expect(hasCustomLaps(laps)).toBe(false)
  })

  test('手動のラップがあれば出す', () => {
    expect(hasCustomLaps([lap('manual', 400), lap('manual', 400)])).toBe(true)
  })

  test('時間やインターバルで区切ったラップがあれば出す', () => {
    expect(hasCustomLaps([lap('time', 800), lap('distance')])).toBe(true)
  })

  test('自動ラップでも 1 km 以外の区切り（例: 400 m）なら出す', () => {
    expect(hasCustomLaps([lap('distance', 400), lap('distance', 400), lap('sessionEnd', 200)])).toBe(true)
  })

  test('ラップが1つ（記録の終わりだけ）なら出さない', () => {
    expect(hasCustomLaps([lap('sessionEnd', 5000)])).toBe(false)
  })

  test('ラップが無ければ出さない', () => {
    expect(hasCustomLaps([])).toBe(false)
  })
})
