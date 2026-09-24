import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { useVisibleViewport } from '@/hooks/useVisibleViewport'
import { CloseIcon } from './icons'
import styles from './Sheet.module.css'

interface SheetProps {
  readonly isOpen: boolean
  readonly title: string
  readonly onClose: () => void
  readonly children: ReactNode
  readonly footer?: ReactNode
  /**
   * 中身の量によらず高さを固定する。
   * 検索のように入力のたびに中身が増減するシートで、入力欄の位置が上下に動かないようにする。
   */
  readonly isTall?: boolean
}

/**
 * 画面下から出るモーダル。
 * 片手で操作しやすいよう、主要な入力は下寄せで表示する。
 *
 * キーボードが出ている間は、背面の膜ごとキーボードの上の見えている範囲に収める。
 * iOS Safari は画面の高さを変えないため、そのままだとシートの下半分がキーボードに隠れる。
 */
export function Sheet({ isOpen, title, onClose, children, footer, isTall = false }: SheetProps) {
  const viewport = useVisibleViewport(isOpen)

  useEffect(() => {
    if (!isOpen) return undefined

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    // 背面のスクロールを止める
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const overlayStyle: CSSProperties | undefined =
    viewport === null
      ? undefined
      : { top: viewport.top, height: viewport.height, bottom: 'auto' }

  const overlayClassName = [styles.overlay, viewport?.isKeyboardOpen ? styles.keyboardOpen : '']
    .filter((name) => name !== '')
    .join(' ')

  return (
    <div
      className={overlayClassName}
      style={overlayStyle}
      onClick={onClose}
      role="presentation"
    >
      <div
        className={isTall ? `${styles.sheet} ${styles.tall}` : styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.header}>
          <span className={styles.title}>{title}</span>
          <button type="button" className={styles.close} onClick={onClose} aria-label="閉じる">
            <CloseIcon size={22} />
          </button>
        </div>

        <div className={styles.body}>{children}</div>

        {footer !== undefined && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>
  )
}
