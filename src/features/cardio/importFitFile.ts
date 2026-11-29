import {
  importDeviceRun,
  type ImportDeviceRunResult,
} from '@/data/repositories/cardioRepository'
import { MAX_FIT_FILE_BYTES } from '@/domain/fit/fitLimits'
import { buildImportedRun } from '@/domain/run/importRun'
import { ValidationError } from '@/domain/validation'

/** 読み込みに失敗したときの文言。ValidationError ならその文言をそのまま出す。 */
export function describeFitImportError(cause: unknown): string {
  return cause instanceof ValidationError ? cause.message : '読み込めませんでした。もう一度お試しください'
}

/**
 * 選んだ FIT ファイルを読み込んで保存する。
 *
 * ファイル名や拡張子では判断しない。iPhone の「ファイル」アプリでは名前が変わることがあり、
 * 中身の見出し（.FIT の印）と CRC で確かめる方が確実なため。
 *
 * FIT を読む公式 SDK は大きいので、ここで初めて読み込む（動的 import）。
 * 普段の起動は重くならず、PWA が事前に保存しておくので圏外でも動く。
 */
export async function importFitFile(file: File, nowIso: string): Promise<ImportDeviceRunResult> {
  if (file.size > MAX_FIT_FILE_BYTES) {
    throw new ValidationError('ファイルが大きすぎます（10 MB まで）')
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  const { decodeFitActivity } = await import('@/domain/fit/decodeFit')
  const run = buildImportedRun(decodeFitActivity(bytes))
  return importDeviceRun(run, nowIso)
}
