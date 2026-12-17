/**
 * 触覚の差し込み口（native）。Web の `ksk-design-system` と同じ形
 * （HapticsProvider / configureHaptics / useHaptic / triggerHaptic）。使い方は docs/haptics.md。
 *
 * DS は expo-haptics 等に依存しない。渡されなかったときは何もしない（従来どおり）。
 *
 * @example
 * import * as Haptics from "expo-haptics"
 * <HapticsProvider onHaptic={(kind) => { ... Haptics.impactAsync(...) }}>
 */
import {
  resolveAndTriggerHaptic,
  useHapticWith,
  type HapticHandler,
  type HapticKind,
} from "../../lib/haptics-core"

export { configureHaptics, HapticsProvider } from "../../lib/haptics-core"
export type { HapticHandler, HapticKind, HapticsProviderProps } from "../../lib/haptics-core"

const noHaptic: HapticHandler = () => {}

/** 触覚を出す関数を返す。`<HapticsProvider onHaptic>` → `configureHaptics({ onHaptic })` → 何もしない、の順 */
export function useHaptic(): HapticHandler {
  return useHapticWith(noHaptic)
}

/** React の外から触覚を出す（Provider は見ない。configureHaptics → 何もしない、の順） */
export function triggerHaptic(kind: HapticKind): void {
  resolveAndTriggerHaptic(undefined, kind, noHaptic)
}
