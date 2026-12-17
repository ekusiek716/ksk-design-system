import * as React from "react"

/**
 * 触覚（haptics）の差し込み口の共通部分。Web（src/lib/haptics.ts）と native
 * （src/native/components/Haptics.ts）が同じ形の API を、それぞれの「渡されなかったときの動き」で包む。
 *
 * DS は触覚のライブラリ（expo-haptics・Capacitor Haptics 等）に依存しない。利用側が
 * `<HapticsProvider onHaptic={...}>` か `configureHaptics({ onHaptic })` で関数を渡すと、
 * DS の部品（SwipeRow の開閉・Toast を払って消した時・Button の `haptic` など）がそれを呼ぶ。
 * 使い方と接続例は docs/haptics.md。
 */

/**
 * 触覚の種類。iOS の UIFeedbackGenerator（expo-haptics の selectionAsync / impactAsync /
 * notificationAsync）と 1 対 1 に写せる語にしている。
 * - selection: 段・目盛りを 1 つ移った
 * - light / medium / heavy: ものが当たった・決まった（強さ順）
 * - success / warning / error: 操作の結果の通知
 */
export type HapticKind = "selection" | "light" | "medium" | "heavy" | "success" | "warning" | "error"

/** 触覚を出す関数。DS の部品が種類を渡して呼ぶ。例外を投げても DS 側で握りつぶす。 */
export type HapticHandler = (kind: HapticKind) => void

export interface HapticsProviderProps {
  /**
   * 触覚を出す関数。省略・undefined なら外側の Provider → `configureHaptics` → 既定の動き
   * （Web は navigator.vibrate、native は何もしない）の順に使う。
   * `null` を渡すと、この Provider の内側では触覚を出さない（既定の動きも止める）。
   */
  onHaptic?: HapticHandler | null
  children?: React.ReactNode
}

const HapticsContext = React.createContext<HapticHandler | null | undefined>(undefined)

let configuredHandler: HapticHandler | null | undefined

/**
 * React の外（`toast()` が自動で作る通知の表示など、Provider が届かない場所）でも使う触覚の関数を
 * アプリ全体で 1 回設定する。Provider があればそちらが優先。`null` で触覚を止める、
 * `undefined` で設定を外して既定の動きに戻す。モジュール単位の値なので SSR で呼ばないこと。
 */
export function configureHaptics(options: { onHaptic?: HapticHandler | null }): void {
  configuredHandler = options.onHaptic
}

/** 触覚の関数を、この Provider の内側の DS 部品に渡す。アプリの一番外側に 1 回置く。 */
export function HapticsProvider({ onHaptic, children }: HapticsProviderProps) {
  const outer = React.useContext(HapticsContext)
  const value = onHaptic === undefined ? outer : onHaptic
  return <HapticsContext.Provider value={value}>{children}</HapticsContext.Provider>
}

function safeCall(handler: HapticHandler, kind: HapticKind) {
  try {
    handler(kind)
  } catch {
    // 触覚は飾り。利用側の関数が失敗しても部品の操作は止めない
  }
}

/** Provider → configureHaptics → fallback の順に解決して呼ぶ（React の外から呼ぶ用） */
export function resolveAndTriggerHaptic(
  provided: HapticHandler | null | undefined,
  kind: HapticKind,
  fallback: HapticHandler,
): void {
  const handler = provided !== undefined ? provided : configuredHandler !== undefined ? configuredHandler : fallback
  if (handler) safeCall(handler, kind)
}

/**
 * 触覚を出す関数を返す（参照は Provider の値が変わらない限り同じ）。
 * fallback は Provider も configureHaptics も無いときの動き（プラットフォームごとに渡す）。
 */
export function useHapticWith(fallback: HapticHandler): HapticHandler {
  const provided = React.useContext(HapticsContext)
  return React.useCallback(
    (kind: HapticKind) => resolveAndTriggerHaptic(provided, kind, fallback),
    [provided, fallback],
  )
}
