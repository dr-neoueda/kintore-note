import { useLayoutEffect, useState } from 'react'

/**
 * 画面のうち、キーボードに隠れずに見えている範囲。
 *
 * iOS Safari はキーボードを出しても画面（レイアウトビューポート）の高さを変えない。
 * そのため画面下に固定したシートはキーボードの裏に回り、検索の候補が隠れて押せなくなる。
 * 見えている範囲（visualViewport）を追い、シートをその中に収めるために使う。
 *
 * キーボードの高さは端末・言語・予測変換の有無で変わるため、決め打ちせずに測る。
 */
export interface VisibleViewport {
  /** 見えている範囲の上端（レイアウトビューポートの上端から）。 */
  readonly top: number
  readonly height: number
  readonly isKeyboardOpen: boolean
}

/**
 * これより大きく隠れていればキーボードとみなす。
 * Safari のツールバーの伸び縮み（数十 px）をキーボードと取り違えないため。
 */
const KEYBOARD_MIN_HEIGHT_PX = 120

/** ピンチで拡大している間は、見えている範囲が狭いのはキーボードのせいではない。 */
const ZOOM_TOLERANCE = 0.01

function measure(visual: VisualViewport): VisibleViewport | null {
  if (Math.abs(visual.scale - 1) > ZOOM_TOLERANCE) return null

  const coveredHeight = window.innerHeight - visual.height
  return {
    top: visual.offsetTop,
    height: visual.height,
    isKeyboardOpen: coveredHeight > KEYBOARD_MIN_HEIGHT_PX,
  }
}

/**
 * isActive の間だけ見えている範囲を追う。追えない環境では null（画面全体を使う）。
 *
 * useLayoutEffect で測るのは、キーボードが出たままシートを開いたときに、
 * 画面全体の大きさで1度描かれてから縮む、というちらつきを出さないため。
 */
export function useVisibleViewport(isActive: boolean): VisibleViewport | null {
  const [viewport, setViewport] = useState<VisibleViewport | null>(null)

  useLayoutEffect(() => {
    const visual = window.visualViewport
    if (!isActive || visual === null || visual === undefined) {
      setViewport(null)
      return undefined
    }

    const update = () => setViewport(measure(visual))
    update()

    // キーボードの出し入れは resize、入力欄を見せるための iOS のずらしは scroll で届く
    visual.addEventListener('resize', update)
    visual.addEventListener('scroll', update)

    return () => {
      visual.removeEventListener('resize', update)
      visual.removeEventListener('scroll', update)
    }
  }, [isActive])

  return viewport
}
