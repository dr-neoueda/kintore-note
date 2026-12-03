import { describe, expect, test } from 'vitest'
import { FEELING_LABELS, formatMetersPerBeat, formatRecoveryTime, splitPaceSecPerKm } from './formatRun'

describe('formatRecoveryTime', () => {
  test('1時間以上は時間（小数1桁）', () => {
    expect(formatRecoveryTime(55980)).toBe('15.6 時間')
    expect(formatRecoveryTime(36000)).toBe('10 時間')
  })

  test('1時間未満は分', () => {
    expect(formatRecoveryTime(2700)).toBe('45 分')
    expect(formatRecoveryTime(0)).toBe('0 分')
  })
})

describe('splitPaceSecPerKm', () => {
  test('区間の時間を 1 km あたりに直す（端数の区間でも比べられる）', () => {
    expect(splitPaceSecPerKm({ distanceM: 1000, timerSec: 330 })).toBe(330)
    expect(splitPaceSecPerKm({ distanceM: 500, timerSec: 180 })).toBe(360)
  })

  test('距離が 0 なら null', () => {
    expect(splitPaceSecPerKm({ distanceM: 0, timerSec: 10 })).toBeNull()
  })
})

describe('FEELING_LABELS', () => {
  test('時計で選ぶ5段階と同じ名前（Poor・Average・Good・Very good・Excellent）', () => {
    // Suunto Run の実物の FIT で、時計で「平均」を選んだランの値が 2 だった（2026-12-03）
    expect([1, 2, 3, 4, 5].map((value) => FEELING_LABELS[value])).toEqual([
      '悪い',
      '平均',
      '良い',
      'とても良い',
      '最高',
    ])
  })
})

describe('formatMetersPerBeat', () => {
  test('小数2桁で m/拍 を付ける', () => {
    expect(formatMetersPerBeat(1.196)).toBe('1.20 m/拍')
  })
})
