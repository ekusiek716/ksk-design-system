import React from "react"
import { View, Platform, StyleSheet, type ViewProps, type ViewStyle } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { useReduceTransparency } from "./use-reduce-transparency"
import { formatRgba, parseHexColor } from "../glass-accent-fill"

export type GlassIntensity = "subtle" | "regular" | "thick"
export type GlassTint = "light" | "dark" | "system"
export type GlassFallback = "blur" | "surface"
export type GlassEffectStyle = "clear" | "regular" | "none"

export interface GlassViewProps extends ViewProps {
  intensity?: GlassIntensity
  tint?: GlassTint
  /** iOS 26+ で expo-glass-effect を使う。未導入/非対応なら fallback に落ちる */
  nativeGlass?: boolean
  /** native Liquid Glass が使えない時の fallback */
  fallback?: GlassFallback
  /** expo-glass-effect の glassEffectStyle */
  glassEffectStyle?: GlassEffectStyle
  /** expo-glass-effect の isInteractive */
  interactive?: boolean
  /** native glass の tintColor。未指定なら DS tint から導出 */
  tintColor?: string
  /** fallback surface の塗り。tabBarBackground など absolute 背景で明示したい時に指定 */
  backgroundFill?: string
  /** rim（縁）の色 */
  rimColor?: string
  /** 上辺 highlight の色 */
  highlightColor?: string
  /** rim（縁の光屈折）を出す */
  showRim?: boolean
  /** 上辺 highlight を出す */
  showHighlight?: boolean
  /** 角丸 */
  borderRadius?: number
  /** 背景として絶対配置する */
  absoluteFill?: boolean
  children?: React.ReactNode
}

const intensityMap: Record<GlassIntensity, { blur: number; opacity: number }> = {
  subtle: { blur: 14, opacity: 0.10 },
  regular: { blur: 28, opacity: 0.18 },
  thick: { blur: 56, opacity: 0.28 },
}

const glassEffectStyleMap: Record<GlassIntensity, GlassEffectStyle> = {
  subtle: "clear",
  regular: "regular",
  thick: "regular",
}

/**
 * Liquid Glass マテリアル。
 *
 * 4-tier の表示戦略:
 *   1. iOS 26+ + expo-glass-effect が入っている → native Liquid Glass
 *   2. expo-blur が入っている → BlurView fallback
 *   3. Web (RNW) → CSS の backdrop-filter で擬似
 *   4. それ以外 (Android / optional peer 未導入) → 半透明 surface
 *
 * OS の「透明度を下げる」（iOS）が有効なときは、どの tier でも中身の後ろに不透明な面を敷く
 * （ぼかし・半透明を隠し、上辺の光をやめ、縁は低強調の線。外側の部品は入れ替えないので中身は作り直されない）。Web の glass.css の
 * `prefers-reduced-transparency` と同じ考え方で、面の明暗は tint に合わせる
 * （明るいガラス → 明るい面、暗いガラス → 暗い面。文字のコントラストを保つ）。
 *
 * expo-glass-effect / expo-blur は optional peerDependency。
 * consumer 側でインストールすると自動で上位 tier に切り替わる。
 */
export function GlassView({
  intensity = "regular",
  tint = "system",
  nativeGlass = true,
  fallback = "blur",
  glassEffectStyle,
  interactive = false,
  tintColor,
  backgroundFill,
  rimColor,
  highlightColor,
  showRim = true,
  showHighlight = true,
  borderRadius,
  absoluteFill = false,
  style,
  children,
  ...rest
}: GlassViewProps) {
  const { scales, mode, theme } = useTheme()
  const reduceTransparency = useReduceTransparency()
  const radius = borderRadius ?? scales.borderRadius.lg
  const cfg = intensityMap[intensity]
  const resolvedTint: "light" | "dark" =
    tint === "system" ? (mode === "dark" ? "dark" : "light") : tint
  const resolvedBackgroundFill = backgroundFill ??
    (resolvedTint === "light"
      ? `rgba(255, 255, 255, ${cfg.opacity})`
      : `rgba(20, 20, 30, ${cfg.opacity})`)
  const resolvedRimColor = rimColor ??
    (resolvedTint === "light" ? "rgba(255, 255, 255, 0.42)" : "rgba(255, 255, 255, 0.15)")
  const resolvedHighlightColor = highlightColor ??
    (resolvedTint === "light" ? "rgba(255, 255, 255, 0.72)" : "rgba(255, 255, 255, 0.22)")

  // 透明度を下げる設定では縁を低強調の線にする（ガラスの光る縁をやめる）
  const rimColorNow = reduceTransparency ? theme.border["low-emphasis"] : resolvedRimColor
  const showHighlightNow = showHighlight && !reduceTransparency

  const baseStyle: ViewStyle = {
    ...(absoluteFill ? StyleAbsoluteFill : {}),
    borderRadius: radius,
    overflow: "hidden",
    backgroundColor: resolvedBackgroundFill,
    borderWidth: showRim ? 1 : 0,
    borderColor: rimColorNow,
  }

  // ── 透明度を下げる: 中身の後ろに不透明な面を敷く ──
  // 外側の部品（Liquid Glass / BlurView / View）は設定で入れ替えない。入れ替えると中身が作り直され、
  // 入力中の値・スクロール位置・フォーカスが失われる（BottomSheetFrame の glass は本文ごと中に入る）。
  // 面はどの tier でも 1 枚目の子の位置に置き（無いときは null）、中身の位置を変えない。
  // 利用側が style で背景を透明・半透明にしていても（BottomSheetFrame / KeyboardAwareSheetFooter の glass は
  // "transparent" を渡す）この面で隠す。利用側が不透明な色を明示していればその色で敷く。
  let opaqueLayer: React.ReactNode = null
  if (reduceTransparency) {
    const consumerBackground = StyleSheet.flatten(style)?.backgroundColor
    const opaqueBackground =
      typeof consumerBackground === "string" && !isTranslucentColor(consumerBackground)
        ? consumerBackground
        : resolveOpaqueGlassFill(resolvedTint, mode, theme.surface, { tintColor, backgroundFill })
    opaqueLayer = (
      <View
        pointerEvents="none"
        style={{ ...StyleAbsoluteFill, borderRadius: radius, backgroundColor: opaqueBackground }}
      />
    )
  }

  // ── Tier 1: iOS 26+ + expo-glass-effect ──
  if (nativeGlass && LoadedGlassEffectView && isNativeLiquidGlassAvailable()) {
    return (
      <LoadedGlassEffectView
        colorScheme={resolvedTint}
        glassEffectStyle={glassEffectStyle ?? glassEffectStyleMap[intensity]}
        isInteractive={interactive}
        tintColor={tintColor}
        style={[baseStyle, { backgroundColor: "transparent" }, style]}
        {...rest}
      >
        {opaqueLayer}
        {showRim && <GlassRim borderRadius={radius} borderColor={rimColorNow} />}
        {showHighlightNow && <GlassHighlight borderRadius={radius} color={resolvedHighlightColor} />}
        {children}
      </LoadedGlassEffectView>
    )
  }

  // ── Tier 2: expo-blur fallback ──
  if (fallback === "blur" && LoadedBlurView && Platform.OS !== "web") {
    return (
      <LoadedBlurView
        intensity={cfg.blur * 2.5}
        tint={resolvedTint === "dark" ? "dark" : "light"}
        // Android の既定 "none" は半透明フィルのみで実際のぼかしがかからない。
        // "dimezisBlurView" で BlurView (RenderEffect/RenderScript) の本物のぼかしを使う。
        // 既知の注意点: react-native-screens の画面遷移中に描画が乱れることがある。
        experimentalBlurMethod={Platform.OS === "android" ? "dimezisBlurView" : undefined}
        style={[baseStyle, { backgroundColor: "transparent" }, style]}
        {...rest}
      >
        {opaqueLayer}
        {showRim && <GlassRim borderRadius={radius} borderColor={rimColorNow} />}
        {showHighlightNow && <GlassHighlight borderRadius={radius} color={resolvedHighlightColor} />}
        {children}
      </LoadedBlurView>
    )
  }

  // ── Tier 2: Web (RN Web で CSS が効く) ──
  if (Platform.OS === "web") {
    const webStyle: ViewStyle & { backdropFilter?: string; WebkitBackdropFilter?: string } = {
      ...baseStyle,
      // RN Web は未知のスタイルキーを CSS としてそのまま出力する
      WebkitBackdropFilter: `blur(${cfg.blur}px) saturate(1.9) brightness(1.06)`,
      backdropFilter: `blur(${cfg.blur}px) saturate(1.9) brightness(1.06)`,
    }
    return (
      <View style={[webStyle as ViewStyle, style]} {...rest}>
        {opaqueLayer}
        {showHighlightNow && <GlassHighlight borderRadius={radius} color={resolvedHighlightColor} />}
        {children}
      </View>
    )
  }

  // ── Tier 3: Android / expo-blur 未導入 ──
  return (
    <View style={[baseStyle, style]} {...rest}>
      {opaqueLayer}
      {showHighlightNow && <GlassHighlight borderRadius={radius} color={resolvedHighlightColor} />}
      {children}
    </View>
  )
}

/**
 * 透明度を下げる設定のときの面の色。
 * - 呼び出し側が色付きのガラス（`tintColor` / `backgroundFill`。例: ブランド色のガラスの FAB）を
 *   渡していれば、その色を不透明にして使う（上の白い文字・アイコンのコントラストを保つ）。
 *   `tintColor` を優先する（native の Liquid Glass ではこちらが面の色を担う）。
 * - 渡していなければ、ガラスの明暗（tint）と同じ明暗の不透明な面（明るいガラスの上の文字は暗く、
 *   暗いガラスの上の文字は明るいので、明暗をそろえれば読める）。
 */
export function resolveOpaqueGlassFill(
  tint: "light" | "dark",
  mode: string,
  surface: { primary: string; inverse: string },
  supplied: { tintColor?: string; backgroundFill?: string } = {},
): string {
  const accent = supplied.tintColor ?? supplied.backgroundFill
  if (accent) return toOpaqueColor(accent)
  const modeTint = mode === "dark" ? "dark" : "light"
  return tint === modeTint ? surface.primary : surface.inverse
}

/** 透明・半透明の色か（`transparent`、`rgba()` / `hsla()` の 4 つ目が 1 未満、`#RGBA` / `#RRGGBBAA` の透明度が 1 未満） */
export function isTranslucentColor(color: string): boolean {
  const value = color.trim()
  if (value.toLowerCase() === "transparent") return true
  const fn = /^(rgba?|hsla?)\(\s*[^,)]+,\s*[^,)]+,\s*[^,)]+,\s*([^)]+)\)$/i.exec(value)
  if (fn) {
    const alpha = fn[2].trim()
    const n = alpha.endsWith("%") ? Number.parseFloat(alpha) / 100 : Number.parseFloat(alpha)
    return Number.isFinite(n) && n < 1
  }
  if (value.startsWith("#")) {
    const parsed = parseHexColor(value)
    return parsed !== null && parsed.a < 1
  }
  return false
}

/** 色の透明度を外す（`rgba()` / `hsla()` の 4 つ目と、`#RGBA` / `#RRGGBBAA` の末尾）。解釈できなければそのまま */
export function toOpaqueColor(color: string): string {
  const fn = /^\s*(rgba?|hsla?)\(\s*([^,)]+),\s*([^,)]+),\s*([^,)]+)(?:,\s*[^)]+)?\)\s*$/i.exec(color)
  if (fn) {
    const kind = fn[1].toLowerCase().startsWith("rgb") ? "rgb" : "hsl"
    return `${kind}(${fn[2].trim()}, ${fn[3].trim()}, ${fn[4].trim()})`
  }
  if (color.trim().startsWith("#")) {
    const parsed = parseHexColor(color)
    if (parsed && parsed.a < 1) return formatRgba({ ...parsed, a: 1 })
  }
  return color
}

const StyleAbsoluteFill = {
  position: "absolute" as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
}

function GlassRim({ borderRadius, borderColor }: { borderRadius: number; borderColor: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        ...StyleAbsoluteFill,
        borderRadius,
        borderWidth: 1,
        borderColor,
      }}
    />
  )
}

function GlassHighlight({ borderRadius, color }: { borderRadius: number; color: string }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: 0,
        left: 1,
        right: 1,
        height: 1,
        borderTopLeftRadius: borderRadius,
        borderTopRightRadius: borderRadius,
        backgroundColor: color,
      }}
    />
  )
}

/**
 * expo-blur をランタイムで try-load する。
 * 失敗（未インストール）なら null を返してフォールバックパスへ。
 */
type BlurViewComponent = React.ComponentType<{
  intensity?: number
  tint?: "light" | "dark" | "default"
  /** Android のみ。既定 "none" は半透明フィルにしかならず、実際のぼかしがかからない。 */
  experimentalBlurMethod?: "none" | "dimezisBlurView"
  style?: ViewProps["style"]
  children?: React.ReactNode
}>

let cachedBlurView: BlurViewComponent | null | undefined = undefined

function tryLoadBlurView(): BlurViewComponent | null {
  if (cachedBlurView !== undefined) return cachedBlurView
  try {
    // optional peerDep: 入ってない環境では throw → null フォールバック
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-blur") as { BlurView?: BlurViewComponent }
    cachedBlurView = mod.BlurView ?? null
  } catch {
    cachedBlurView = null
  }
  return cachedBlurView
}

type GlassEffectViewComponent = React.ComponentType<{
  colorScheme?: "auto" | "light" | "dark"
  glassEffectStyle?: GlassEffectStyle
  isInteractive?: boolean
  tintColor?: string
  style?: ViewProps["style"]
  children?: React.ReactNode
}>

type ExpoGlassEffectModule = {
  GlassView?: GlassEffectViewComponent
  isLiquidGlassAvailable?: () => boolean
  isGlassEffectAPIAvailable?: () => boolean
}

let cachedGlassEffectModule: ExpoGlassEffectModule | null | undefined = undefined

function tryLoadGlassEffectModule(): ExpoGlassEffectModule | null {
  if (cachedGlassEffectModule !== undefined) return cachedGlassEffectModule
  try {
    // optional peerDep: 入ってない環境では throw → null フォールバック
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedGlassEffectModule = require("expo-glass-effect") as ExpoGlassEffectModule
  } catch {
    cachedGlassEffectModule = null
  }
  return cachedGlassEffectModule
}

function tryLoadGlassEffectView(): GlassEffectViewComponent | null {
  return tryLoadGlassEffectModule()?.GlassView ?? null
}

// optional peerDep はモジュール初期化時に一度だけ解決する
// （render 中に component を生成すると再マウントの原因になるため）。
// cached* 変数（let）の TDZ を避けるため、宣言より後のここで評価すること。
const LoadedGlassEffectView = tryLoadGlassEffectView()
const LoadedBlurView = tryLoadBlurView()

function isNativeLiquidGlassAvailable(): boolean {
  if (Platform.OS !== "ios") return false
  const mod = tryLoadGlassEffectModule()
  if (!mod?.GlassView) return false
  const liquidAvailable = mod.isLiquidGlassAvailable?.() ?? true
  const apiAvailable = mod.isGlassEffectAPIAvailable?.() ?? true
  return liquidAvailable && apiAvailable
}

export { isNativeLiquidGlassAvailable }
