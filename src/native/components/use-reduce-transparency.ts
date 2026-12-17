import { useSyncExternalStore } from "react"
import { AccessibilityInfo } from "react-native"

/**
 * OS の「透明度を下げる」（iOS のアクセシビリティ設定）を、ガラスを使う部品の全体で 1 つだけ購読する。
 *
 * GlassView はタブバー・ボタン・シートの面など 1 画面に何個も並ぶので、部品ごとに購読・問い合わせ・
 * setState をしない（use-press-scale と同じく参照数で管理し、最初の 1 個が購読を始め、最後の 1 個が
 * 外れたら止める）。
 *
 * - Android と react-native-web には同じ設定が無い（RN の isReduceTransparencyEnabled は常に false）。
 *   その場合は false のまま＝従来どおりのガラス。Web の DS（CSS）は `prefers-reduced-transparency` で従う。
 * - 一度も取得していない間は false（従来どおり）。取得は数 ms で終わる。購読をやめても最後の値は残す。
 */
let reduceTransparency = false
let receivedEvent = false
let subscription: { remove: () => void } | undefined
const listeners = new Set<() => void>()

function setReduceTransparency(next: boolean) {
  if (next === reduceTransparency) return
  reduceTransparency = next
  listeners.forEach((listener) => listener())
}

function start() {
  receivedEvent = false
  // 古い RN・react-native-web では API や購読が無いことがある（undefined を許す）
  subscription = AccessibilityInfo?.addEventListener?.("reduceTransparencyChanged", (enabled) => {
    receivedEvent = true
    setReduceTransparency(enabled)
  }) as { remove: () => void } | undefined
  AccessibilityInfo?.isReduceTransparencyEnabled?.()
    .then((enabled) => {
      // 設定変更後に届いた初回取得結果で、新しい設定を巻き戻さない
      if (!receivedEvent && listeners.size > 0) setReduceTransparency(enabled)
    })
    .catch(() => {
      // 取得できなければ既定（ガラス）のまま。後続の設定変更イベントで解決できる
    })
}

function stop() {
  subscription?.remove()
  subscription = undefined
  // 値は残す: GlassView が全部外れて再び現れたとき、取得し直すまでの数フレームを
  // 「透けたガラス」で描かない（最後に分かった設定から始めて、取得の結果で直す）
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) start()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) stop()
  }
}

const getSnapshot = () => reduceTransparency
const getServerSnapshot = () => false

/** OS の「透明度を下げる」が有効か（未取得・非対応の環境では false） */
export function useReduceTransparency(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
