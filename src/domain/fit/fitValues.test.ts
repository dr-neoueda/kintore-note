import { describe, expect, test } from 'vitest'
import { nonEmptyString, numberInRange, semicirclesToDegrees, timeMsOf } from './fitValues'

describe('numberInRange', () => {
  test('範囲内の有限の数だけを返す', () => {
    expect(numberInRange(150, 20, 250)).toBe(150)
    expect(numberInRange(20, 20, 250)).toBe(20)
    expect(numberInRange(251, 20, 250)).toBeNull()
    expect(numberInRange(Number.NaN, 0, 10)).toBeNull()
    expect(numberInRange(Number.POSITIVE_INFINITY, 0, Infinity)).toBeNull()
    expect(numberInRange('150', 20, 250)).toBeNull()
    expect(numberInRange(undefined, 20, 250)).toBeNull()
  })
})

describe('nonEmptyString', () => {
  test('前後の空白を除き、空なら null', () => {
    expect(nonEmptyString(' Suunto Run ')).toBe('Suunto Run')
    expect(nonEmptyString('   ')).toBeNull()
    expect(nonEmptyString(42)).toBeNull()
  })
})

describe('timeMsOf', () => {
  test('正しい Date だけミリ秒にする', () => {
    expect(timeMsOf(new Date('2026-11-29T21:00:00Z'))).toBe(Date.parse('2026-11-29T21:00:00Z'))
    expect(timeMsOf(new Date('こわれた'))).toBeNull()
    expect(timeMsOf('2026-11-29T21:00:00Z')).toBeNull()
  })
})

describe('semicirclesToDegrees', () => {
  test('semicircle を度に直し、範囲外は null', () => {
    expect(semicirclesToDegrees(2 ** 30, 90)).toBeCloseTo(90, 10)
    expect(semicirclesToDegrees(-(2 ** 30), 90)).toBeCloseTo(-90, 10)
    expect(semicirclesToDegrees(2 ** 30 + 1000, 90)).toBeNull()
    expect(semicirclesToDegrees(null, 180)).toBeNull()
    expect(semicirclesToDegrees(Number.NaN, 180)).toBeNull()
  })
})
