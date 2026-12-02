// =============================================================
// ブランド色（50〜900 の 10 段）から native の解決済みテーマを作る（issue #866）。
//
// PC 版は `--Primitive-Brand-50〜900` を差し替えるだけで全部品に効く。native は
// 解決済みトークン（src/tokens/native/themes.ts）を引くだけなので、同じ対応表
// （src/styles/semantic.css の `--Primitive-Brand-*` の参照）をここに持つ。
// Brand から決まるのは、ライト・ダークそれぞれ 15 項目だけ。残りは base テーマのまま。
//
// React / RN に依存しない純関数。
// =============================================================

import { themes, type ThemeName, type ResolvedTheme } from "../../tokens/native"

export const BRAND_RAMP_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const
export type BrandRampStep = (typeof BRAND_RAMP_STEPS)[number]

/** PC 版の `--Primitive-Brand-50〜900` と同じ 10 段。値は `#RGB` / `#RRGGBB`。 */
export type BrandRamp = Record<BrandRampStep, string>

/** ライト・ダークの解決済みテーマの組。 */
export interface BrandTheme {
  light: ResolvedTheme
  dark: ResolvedTheme
}

export interface CreateBrandThemeOptions {
  /** 土台にする既存テーマ。Brand 以外の項目はここから引く。既定 "default" */
  base?: ThemeName
  /**
   * ダーク用の段。省略するとライトと同じ段を使う（PC 版で `.dark` の Primitive を
   * 上書きしないときと同じ）。暗いブランド色でダークの押下面のコントラストが足りない
   * ときに、別の段を渡す。
   */
  brandDark?: BrandRamp
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

function normalizeRamp(ramp: BrandRamp, label: string): BrandRamp {
  const out = {} as BrandRamp
  for (const step of BRAND_RAMP_STEPS) {
    const v = ramp?.[step]
    if (typeof v !== "string" || !HEX.test(v)) {
      throw new TypeError(
        `${label}[${step}] は "#RGB" か "#RRGGBB" の色で指定してください（受け取った値: ${String(v)}）`,
      )
    }
    const six = v.length === 4 ? `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}` : v
    out[step] = six.toUpperCase()
  }
  return out
}

function rgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

type Group = Record<string, string>
type Mutable = Record<string, Group>

function withOverrides(base: ResolvedTheme, overrides: Record<string, Group>): ResolvedTheme {
  const next: Mutable = {}
  for (const [group, values] of Object.entries(base as unknown as Mutable)) {
    next[group] = overrides[group] ? { ...values, ...overrides[group] } : { ...values }
  }
  return next as unknown as ResolvedTheme
}

/** semantic.css（ライト）の Brand 参照と同じ対応。 */
function lightOverrides(r: BrandRamp): Record<string, Group> {
  return {
    surface: {
      "accent-primary": r[500],
      "accent-primary-light": r[50],
      "accent-primary-subtle": rgba(r[500], 0.15),
    },
    text: { "accent-primary": r[600] },
    object: { "accent-primary": r[500] },
    border: { "accent-primary": r[500] },
    brand: { primary: r[600], action: r[700], light: r[100], "ultra-light": r[50] },
    hover: { "primary-button": r[700], "secondary-button": r[50] },
    active: { "primary-button": r[800], "secondary-button": r[100] },
    focus: { "high-emphasis": r[600] },
  }
}

/** semantic.css（.dark）の Brand 参照と同じ対応。 */
function darkOverrides(r: BrandRamp): Record<string, Group> {
  return {
    surface: {
      "accent-primary": r[500],
      "accent-primary-light": r[900],
      "accent-primary-subtle": rgba(r[400], 0.2),
    },
    text: { "accent-primary": r[300] },
    object: { "accent-primary": r[400] },
    border: { "accent-primary": r[400] },
    brand: { primary: r[400], action: r[300], light: r[900], "ultra-light": r[900] },
    hover: { "primary-button": r[500], "secondary-button": r[900] },
    active: { "primary-button": r[600], "secondary-button": r[800] },
    focus: { "high-emphasis": r[400] },
  }
}

/**
 * ブランドの 10 段から、ライト・ダークの解決済みテーマを作る。
 * `ThemeProvider` の `brandRamp` はこれを使う。
 *
 * @example
 * const pita = createBrandTheme(ramp, { brandDark: darkRamp })
 * <ThemeProvider customTheme={pita} />
 */
export function createBrandTheme(brand: BrandRamp, options: CreateBrandThemeOptions = {}): BrandTheme {
  const { base = "default", brandDark } = options
  if (!Object.prototype.hasOwnProperty.call(themes, base)) throw new TypeError(`base "${String(base)}" は既存のテーマ名ではありません`)
  const light = normalizeRamp(brand, "brand")
  const dark = brandDark ? normalizeRamp(brandDark, "brandDark") : light
  return {
    light: withOverrides(themes[base].light as ResolvedTheme, lightOverrides(light)),
    dark: withOverrides(themes[base].dark as ResolvedTheme, darkOverrides(dark)),
  }
}

/** 段の値を並べた文字列。インラインで渡された ramp の identity が変わっても再計算しないためのキー。 */
export function brandRampKey(ramp: BrandRamp | undefined): string {
  return ramp ? BRAND_RAMP_STEPS.map((s) => ramp[s]).join(",") : ""
}
