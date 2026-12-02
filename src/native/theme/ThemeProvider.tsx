import React, { createContext, useContext, useMemo, useState } from "react"
import {
  themes,
  scales,
  type ThemeName,
  type ColorMode,
  type ResolvedTheme,
} from "../../tokens/native"

import { createBrandTheme, brandRampKey, type BrandRamp, type BrandTheme } from "./brand-theme"

type Scales = typeof scales

export interface ThemeContextValue {
  name: ThemeName
  mode: ColorMode
  /** 解決済みカラートークン（surface/text/border/brand ...） */
  theme: ResolvedTheme
  /**
   * 現在のテーマのライト・ダーク両方（`brandRamp` / `customTheme` の差し替え込み）。
   * モードに依らず両端の色を使う部品（GradientSurface・FloatingTabBar の hero）が読む。
   * `themes[name]` を直接引くと差し替えが効かない。
   */
  themePair: BrandTheme
  /** spacing / borderRadius / typography / shadows / categorical ... */
  scales: Scales
  setName: (n: ThemeName) => void
  setMode: (m: ColorMode) => void
  toggleMode: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({
  children,
  initialName = "default",
  initialMode = "light",
  brandRamp,
  brandRampDark,
  customTheme,
}: {
  children: React.ReactNode
  initialName?: ThemeName
  initialMode?: ColorMode
  /**
   * アプリ独自のブランド色（50〜900 の 10 段。PC 版の `--Primitive-Brand-*` と同じ）。
   * 渡すと、Button・Chip・Switch・リンク・選択の印・フォーカスなど Brand から決まる
   * 15 項目だけを差し替え、残りは `initialName` / `setName` で選んだテーマのまま。
   * 値が変われば追従する（`initialName` と違い初期値ではない）。
   */
  brandRamp?: BrandRamp
  /** ダーク用の 10 段。省略するとライトと同じ段。暗いブランド色の押下面の補正に使う。`brandRamp` と一緒に渡したときだけ効く。 */
  brandRampDark?: BrandRamp
  /**
   * 解決済みのテーマをそのまま渡す（`createBrandTheme` の戻り値など）。
   * 渡すと `initialName` のテーマ・`brandRamp` より優先される（このとき `setName` は
   * 見た目を変えない）。毎 render 作り直さないよう、モジュール直下や useMemo で固定した値を渡す。
   */
  customTheme?: BrandTheme
}) {
  const [name, setName] = useState<ThemeName>(initialName)
  const [mode, setMode] = useState<ColorMode>(initialMode)

  const rampKey = brandRampKey(brandRamp)
  const rampDarkKey = brandRampKey(brandRampDark)
  const brandTheme = useMemo<BrandTheme | undefined>(
    () =>
      customTheme ??
      (brandRamp ? createBrandTheme(brandRamp, { base: name, brandDark: brandRampDark }) : undefined),
    // ramp は中身（rampKey）で比べる。インラインのオブジェクトでも毎 render 作り直さない
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customTheme, rampKey, rampDarkKey, name],
  )

  const value = useMemo<ThemeContextValue>(
    () => ({
      name,
      mode,
      theme: (brandTheme ? brandTheme[mode] : themes[name][mode]) as ResolvedTheme,
      themePair: brandTheme ?? (themes[name] as unknown as BrandTheme),
      scales,
      setName,
      setMode,
      toggleMode: () => setMode((m) => (m === "light" ? "dark" : "light")),
    }),
    [name, mode, brandTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error("useTheme は ThemeProvider の内側で使ってください")
  return ctx
}
