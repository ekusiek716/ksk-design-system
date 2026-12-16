import { useEffect } from "react"
import { Animated, Easing } from "react-native"
import { scales } from "../../tokens/native"
import { startAnimationWithFallback } from "../modal-reveal-lifecycle"

/** 開始までの待ち */
const EMOJI_BOUNCE_START_DELAY = 200
/**
 * 1.4 倍まで膨らむ区間。Web の Slow（押下バウンスなど強調したい変化）と同じ尺なのでトークンを参照する
 * （scales.motion.duration.slow = src/styles/motion.css の --Motion-Duration-Slow）。
 * 3 区間（300 / 120 / 180）は同じ 600ms の keyframe を分けた値の組なので、Slow を変えるときは
 * 下の 2 区間との比率も見直す（契約テストが slow = 300 を固定しているので、気づかずには変わらない）。
 */
const EMOJI_BOUNCE_PEAK_DURATION = scales.motion.duration.slow
// 0.9 倍へ戻る区間と 1 倍に落ち着く区間は、belle-todo の keyframe（70% / 100%）を写した値。
// Web のどの尺にも当たらない（120 / 180）ので直書きのまま（理由は __tests__/native-motion-z-tokens-contract.test.ts）。
const EMOJI_BOUNCE_DIP_DURATION = 120
const EMOJI_BOUNCE_REST_DURATION = 180
/** emoji bounce の総尺（start delay + 膨らむ + 戻る + 落ち着く）＋余裕 200ms */
const EMOJI_BOUNCE_FALLBACK_DELAY =
  EMOJI_BOUNCE_START_DELAY + EMOJI_BOUNCE_PEAK_DURATION + EMOJI_BOUNCE_DIP_DURATION + EMOJI_BOUNCE_REST_DURATION + 200

export interface EmojiBounceOptions {
  /** バウンスさせる条件（表示中 かつ emojiAnimation === "bounce"） */
  enabled: boolean
  reduceMotion: boolean
}

/**
 * belle-todo の milestone-emoji keyframe（0%→0, 50%→1.4, 70%→0.9, 100%→1、
 * 600ms ease-out, 200ms delay）を Animated.sequence で再現する。
 *
 * scale 0 から始まるため、Modal 表示前にアニメーションが走って失われると
 * emoji が不可視のまま残る。完走しなかった場合は最終 scale へ復旧させる（#250）。
 *
 * Celebration / CelebrationDialog の両方から使う。片方だけ直して挙動が
 * 分岐しないよう、ここを唯一の実装とする。
 */
export function useEmojiBounce(
  emojiScale: Animated.Value,
  { enabled, reduceMotion }: EmojiBounceOptions,
) {
  useEffect(() => {
    if (!enabled) return
    if (reduceMotion) {
      // Reduce Motion 有効時はバウンスさせず最終スケールで静止表示する
      // （初期値 0 のまま return すると絵文字が不可視になる）
      emojiScale.setValue(1)
      return
    }
    emojiScale.setValue(0)
    const animation = Animated.sequence([
      Animated.delay(EMOJI_BOUNCE_START_DELAY),
      Animated.timing(emojiScale, {
        toValue: 1.4,
        duration: EMOJI_BOUNCE_PEAK_DURATION,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(emojiScale, {
        toValue: 0.9,
        duration: EMOJI_BOUNCE_DIP_DURATION,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(emojiScale, {
        toValue: 1,
        duration: EMOJI_BOUNCE_REST_DURATION,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ])
    const cancelFallback = startAnimationWithFallback(
      EMOJI_BOUNCE_FALLBACK_DELAY,
      (complete) => animation.start(({ finished }) => complete(finished)),
      () => emojiScale.setValue(1),
    )
    return () => {
      cancelFallback()
      animation.stop()
    }
  }, [enabled, reduceMotion, emojiScale])
}
