// =============================================================
// ksk-design-system/native/ui — RN/Expo 向け公開エントリ
//   - 解決済みトークン（themes / scales / primitives / getTheme ...）を再エクスポート
//   - ThemeProvider / useTheme（テーマ×モードの Context）
//   - DS コンポーネント（Text / Button / Card / Badge / Stack）
// 純データだけ欲しい場合は "ksk-design-system/native"（React/RN 非依存）を使う。
// =============================================================

export * from "../tokens/native"
export { ThemeProvider, useTheme, type ThemeContextValue } from "./theme/ThemeProvider"
export {
  createBrandTheme,
  BRAND_RAMP_STEPS,
  type BrandRamp,
  type BrandRampStep,
  type BrandTheme,
  type CreateBrandThemeOptions,
} from "./theme/brand-theme"
export {
  SafeAreaInsetsProvider,
  useSafeAreaInsets,
  type SafeAreaInsetsProviderProps,
} from "./theme/SafeAreaInsetsProvider"
export {
  APP_HEADER_IOS_FALLBACK_PADDING_TOP,
  hasInsetEdge,
  resolveAppHeaderPaddingTop,
  resolveBottomSheetTopInset,
  resolveFullscreenDialogPadding,
  resolveInsetEdge,
  resolveTopSheetPaddingTop,
  type EdgePadding,
  type SafeAreaEdge,
  type SafeAreaInsets,
} from "./safe-area"
export { resolveTypo, type TypoVariant, type TypoStyle } from "./typography"
// Sheet・Dialog ほか重ねる画面の「開き終わった」「閉じ終わった」の口の型（issue #1094）
export { type ModalOpenCompleteEvent, type ModalTransitionProps } from "./modal-transition-events"
export {
  resolveScrimAlignment,
  resolveScrimContentStyle,
  type ScrimAlignmentStyle,
  type ScrimContentStyle,
} from "./scrim-layout"
// さわり心地の土台（Web の ksk-design-system と同じ純粋な関数）。docs/motion-feel.md
export * from "../lib/motion"
export * from "./components"
