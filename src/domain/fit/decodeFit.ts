import { Decoder, Stream } from '@garmin/fitsdk'
import { ValidationError } from '../validation'
import type { FitActivity } from './fitActivity'
import { MAX_FIT_FILE_BYTES } from './fitLimits'
import { readFitActivity } from './readFitActivity'

/**
 * FIT ファイルを読む入口。
 *
 * 公式 SDK（@garmin/fitsdk）は 400 KB を超えるため、
 * 画面からはこのモジュールを読み込むときだけ動的に import する。
 */

export { MAX_FIT_FILE_BYTES }

const NOT_FIT_MESSAGE =
  'FIT ファイルではありません。Suunto アプリの記録の「…」から「FIT で書き出す」を選んで保存したファイルを選んでください'

const BROKEN_MESSAGE = 'ファイルが壊れています。Suunto アプリから書き出し直してください'

function openDecoder(bytes: Uint8Array): Decoder {
  try {
    const decoder = new Decoder(Stream.fromByteArray(bytes))
    if (!decoder.isFIT()) throw new ValidationError(NOT_FIT_MESSAGE)
    return decoder
  } catch (error) {
    if (error instanceof ValidationError) throw error
    // 短すぎて見出しすら読めないファイルは、SDK が例外を投げる
    throw new ValidationError(NOT_FIT_MESSAGE)
  }
}

/** FIT ファイルのバイト列を読み、アプリで使う形にする。 */
export function decodeFitActivity(bytes: Uint8Array): FitActivity {
  if (bytes.byteLength > MAX_FIT_FILE_BYTES) {
    throw new ValidationError('ファイルが大きすぎます（10 MB まで）')
  }

  const decoder = openDecoder(bytes)
  if (!decoder.checkIntegrity()) throw new ValidationError(BROKEN_MESSAGE)

  const { messages, errors } = decoder.read()
  if (errors.length > 0) throw new ValidationError(BROKEN_MESSAGE)

  return readFitActivity(messages)
}
