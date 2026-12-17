/**
 * 触覚の差し込み口（Web）。共通の形は ./haptics-core.tsx、使い方は docs/haptics.md。
 *
 * 渡されなかったときの既定は navigator.vibrate（Android の Chrome 等。iPhone の Safari には
 * vibrate が無いので何も起きない）。iPhone で触覚を出すには、Capacitor 等のネイティブの殻から
 * 関数を渡す。
 */
import { resolveAndTriggerHaptic, useHapticWith, type HapticHandler, type HapticKind } from "./haptics-core"

export { configureHaptics, HapticsProvider } from "./haptics-core"
export type { HapticHandler, HapticKind, HapticsProviderProps } from "./haptics-core"

/** navigator.vibrate のパターン（ms）。Button の `haptic` の既定の動きでもある */
export const HAPTIC_VIBRATE_PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 5,
  light: 10,
  medium: 25,
  heavy: 50,
  success: [10, 40, 20],
  warning: [30, 50, 30],
  error: [40, 40, 40, 40, 40],
}

/** 既定の動き: navigator.vibrate があれば鳴らす。無ければ何もしない */
export const vibrateHaptic: HapticHandler = (kind) => {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return
  navigator.vibrate(HAPTIC_VIBRATE_PATTERNS[kind])
}

/**
 * 触覚を出す関数を返す。`<HapticsProvider onHaptic>` → `configureHaptics({ onHaptic })` →
 * navigator.vibrate の順に使う。
 *
 * @example
 * const haptic = useHaptic()
 * <Switch onCheckedChange={() => haptic("selection")} />
 */
export function useHaptic(): HapticHandler {
  return useHapticWith(vibrateHaptic)
}

/** React の外から触覚を出す（Provider は見ない。configureHaptics → navigator.vibrate の順） */
export function triggerHaptic(kind: HapticKind): void {
  resolveAndTriggerHaptic(undefined, kind, vibrateHaptic)
}
