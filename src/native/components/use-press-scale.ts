import { useReduceMotionState } from "./use-reduce-motion"
import { useTheme } from "../theme/ThemeProvider"

/** 押下の縮み率の段。Web の共通クラス ksk-press-{strong,medium,weak}（src/styles/press.css）と同じ。 */
export type PressScaleLevel = "strong" | "medium" | "weak"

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
  const { reduceMotion } = useReduceMotionState()
  const scale = reduceMotion ? 1 : scales.motion.pressScale[level]
  return (pressed) => (pressed ? scale : 1)
}
