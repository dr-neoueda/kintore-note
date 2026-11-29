import { describe, expect, test } from 'vitest'
import { projectRoute } from './routeProjection'

const BOX = { width: 300, height: 200, padding: 10 }

describe('projectRoute', () => {
  test('枠（余白を除く）に収め、縦横の比を保つ', () => {
    // Arrange: 赤道付近で東西 0.002°・南北 0.001°（東西が南北の2倍）
    const route = [
      { latDeg: 0, lonDeg: 0 },
      { latDeg: 0.001, lonDeg: 0.002 },
    ]

    // Act
    const points = projectRoute(route, BOX) ?? []

    // Assert
    const xs = points.map((point) => point.x)
    const ys = points.map((point) => point.y)
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(10)
    expect(Math.max(...xs)).toBeLessThanOrEqual(290)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(10)
    expect(Math.max(...ys)).toBeLessThanOrEqual(190)
    const width = Math.max(...xs) - Math.min(...xs)
    const height = Math.max(...ys) - Math.min(...ys)
    expect(width / height).toBeCloseTo(2, 2)
  })

  test('北が上になる（緯度が大きいほど y が小さい）', () => {
    // Arrange
    const route = [
      { latDeg: 35.0, lonDeg: 139.0 },
      { latDeg: 35.01, lonDeg: 139.0 },
    ]

    // Act
    const [south, north] = projectRoute(route, BOX) ?? []

    // Assert
    expect((north?.y ?? 0) < (south?.y ?? 0)).toBe(true)
  })

  test('経度は緯度に応じて縮める（北緯60度では経度1度が緯度0.5度ぶん）', () => {
    // Arrange: 東西 0.002° と南北 0.001° が同じ長さになる
    const route = [
      { latDeg: 60, lonDeg: 10 },
      { latDeg: 60.001, lonDeg: 10.002 },
    ]

    // Act
    const points = projectRoute(route, BOX) ?? []

    // Assert
    const width = Math.abs((points[1]?.x ?? 0) - (points[0]?.x ?? 0))
    const height = Math.abs((points[1]?.y ?? 0) - (points[0]?.y ?? 0))
    expect(width / height).toBeCloseTo(1, 2)
  })

  test('真ん中にそろえる', () => {
    // Arrange: 南北に長いコース
    const route = [
      { latDeg: 0, lonDeg: 0 },
      { latDeg: 0.01, lonDeg: 0 },
    ]

    // Act
    const points = projectRoute(route, BOX) ?? []

    // Assert
    expect(points[0]?.x).toBeCloseTo(150, 5)
  })

  test('点が2つ未満なら null', () => {
    expect(projectRoute([{ latDeg: 0, lonDeg: 0 }], BOX)).toBeNull()
    expect(projectRoute([], BOX)).toBeNull()
  })

  test('すべて同じ位置（トレッドミルなど）でも割り算で壊れない', () => {
    // Arrange
    const route = [
      { latDeg: 35, lonDeg: 139 },
      { latDeg: 35, lonDeg: 139 },
    ]

    // Act
    const points = projectRoute(route, BOX) ?? []

    // Assert
    expect(points).toHaveLength(2)
    expect(points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true)
  })
})

describe('projectRoute: 大きな入力', () => {
  test('30万点でも落ちない（引数の展開で上限を超えない）', () => {
    // Arrange
    const route = Array.from({ length: 300_000 }, (_, index) => ({ latDeg: 35 + index * 1e-7, lonDeg: 139 }))

    // Act & Assert
    expect(projectRoute(route, BOX)).toHaveLength(300_000)
  })
})
