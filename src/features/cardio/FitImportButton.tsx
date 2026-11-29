import { useRef, useState } from 'react'
import { WatchIcon } from '@/components/icons'
import type { ImportDeviceRunResult } from '@/data/repositories/cardioRepository'
import { ValidationError } from '@/domain/validation'
import { describeFitImportError, importFitFile } from './importFitFile'
import styles from './FitImportButton.module.css'

interface FitImportButtonProps {
  readonly onImported: (result: ImportDeviceRunResult) => void
}

/**
 * Suunto アプリから書き出した FIT ファイルを選んで読み込む。
 *
 * accept は付けない。iPhone の Safari は拡張子での絞り込みに対応しておらず、
 * accept に .fit を入れると FIT ファイルが灰色になって選べなくなる報告がある。
 * 選んだ後に中身で確かめる（importFitFile）。
 */
export function FitImportButton({ onImported }: FitImportButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isImporting, setIsImporting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleFile = async (file: File) => {
    setIsImporting(true)
    setErrorMessage(null)
    try {
      onImported(await importFitFile(file, new Date().toISOString()))
    } catch (cause) {
      // ファイルの中身の問題（ValidationError）は画面の文言で足りる。それ以外は原因を残す
      if (!(cause instanceof ValidationError)) {
        console.error('FIT の読み込みに失敗しました', cause)
      }
      setErrorMessage(describeFitImportError(cause))
    } finally {
      setIsImporting(false)
    }
  }

  return (
    <div className={styles.wrapper}>
      <button
        type="button"
        className={styles.button}
        onClick={() => inputRef.current?.click()}
        disabled={isImporting}
      >
        <WatchIcon size={18} />
        {isImporting ? '読み込み中…' : 'Suunto から読み込む（FIT）'}
      </button>

      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        tabIndex={-1}
        aria-label="FIT ファイルを選ぶ"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file !== undefined) void handleFile(file)
          event.target.value = ''
        }}
      />

      {errorMessage !== null && (
        <p className="error-text" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  )
}
