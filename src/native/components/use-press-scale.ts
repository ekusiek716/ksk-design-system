import { useSyncExternalStore } from "react"
import { AccessibilityInfo } from "react-native"
import { useTheme } from "../theme/ThemeProvider"

/** 押下の縮み率の段。Web の共通クラス ksk-press-{strong,medium,weak}（src/styles/press.css）と同じ。 */
export type PressScaleLevel = "strong" | "medium" | "weak"

/**
 * OS の「視差効果を減らす」設定を、押下を使う部品の全体で 1 つだけ購読する。
 *
 * Button・IconButton・Card は一覧に何十個も並ぶので、use-reduce-motion の useReduceMotionState
 * （部品ごとに購読・問い合わせ・setState）をそのまま使うと、マウントのたびに購読と再描画が増える。
 * ここでは最初の 1 個が購読を始め、最後の 1 個が外れたら止める（参照数で管理）。
 */
let reduceMotion = false
let receivedEvent = false
let subscription: { remove: () => void } | undefined
const listeners = new Set<() => void>()

function setReduceMotion(next: boolean) {
  if (next === reduceMotion) return
  reduceMotion = next
  listeners.forEach((listener) => listener())
}

function start() {
  receivedEvent = false
  // react-native-web は matchMedia の無い環境（jsdom など）で購読を返さない（undefined）ことがある。
  subscription = AccessibilityInfo?.addEventListener?.("reduceMotionChanged", (enabled) => {
    receivedEvent = true
    setReduceMotion(enabled)
  }) as { remove: () => void } | undefined
  AccessibilityInfo?.isReduceMotionEnabled?.()
    .then((enabled) => {
      // 設定変更後に届いた初回取得結果で、新しい設定を巻き戻さない
      if (!receivedEvent && listeners.size > 0) setReduceMotion(enabled)
    })
    .catch(() => {
      // 取得できなければ既定（縮ませる）のまま。後続の設定変更イベントで解決できる
    })
}

function stop() {
  subscription?.remove()
  subscription = undefined
  reduceMotion = false
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) start()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) stop()
  }
}

const getSnapshot = () => reduceMotion
const getServerSnapshot = () => false

/**
 * 押している間の縮み率を返す。押していないときは 1 を当てる（`transform: [{ scale }]` にそのまま使える）。
 *
 * - 値は scales.motion.pressScale（正本は src/styles/motion.css の --Motion-Press-Scale-*）。
 *   Web の `ksk-press-*` と同じ値なので、Web と native で押した感じがそろう。
 * - Pressable の `pressed` は指が触れた瞬間に変わるので、沈む側は即時（Web の約 100ms と同じく
 *   「押した瞬間」）。離したときも即時に戻る。
 * - OS の「視差効果を減らす」が有効なときは縮まない（色の変化だけ残る）。
 *   設定が未取得の間は縮ませる（取得は数 ms で終わり、押下がそれより早いことは実用上ない）。
 */
export function usePressScale(level: PressScaleLevel): (pressed: boolean) => number {
  const { scales } = useTheme()
  const reduced = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const scale = reduced ? 1 : scales.motion.pressScale[level]
  return (pressed) => (pressed ? scale : 1)
}
