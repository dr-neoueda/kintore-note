import type { RunPoint } from '@/domain/run/runTimeline'

/** 一定のペースで走る区間。 */
export interface PaceSegment {
  readonly distanceM: number
  readonly paceSecPerKm: number
  readonly heartRate?: number
}

/**
 * ペースの区間を並べて、1秒ごとの点を作る。
 * 取り込み（buildRunPoints）の出力と同じ形・同じ数の型（number）で作る。
 */
export function pointsFromSegments(segments: readonly PaceSegment[]): RunPoint[] {
  const points: RunPoint[] = [
    { timerSec: 0, distanceM: 0, speedMps: 0, heartRate: segments[0]?.heartRate ?? null, altitudeM: null, latDeg: null, lonDeg: null },
  ]
  let distanceM = 0
  let timerSec = 0
  for (const segment of segments) {
    const speedMps = 1000 / segment.paceSecPerKm
    const segmentStart = distanceM
    const segmentStartSec = timerSec
    const segmentEnd = distanceM + segment.distanceM
    // 1秒ずつ足すと小数の誤差がたまるので、区間の始まりからの時間 × 速さで出す
    while (distanceM < segmentEnd - 1e-6) {
      timerSec += 1
      distanceM = Math.min(segmentEnd, segmentStart + (timerSec - segmentStartSec) * speedMps)
      points.push({
        timerSec,
        distanceM,
        speedMps,
        heartRate: segment.heartRate ?? null,
        altitudeM: null,
        latDeg: null,
        lonDeg: null,
      })
    }
  }
  return points
}
