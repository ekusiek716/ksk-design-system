import React from "react"
import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Button } from "../src/native/components/Button"
import { FloatingTabBar } from "../src/native/components/FloatingTabBar"
import { GradientSurface } from "../src/native/components/GradientSurface"
import { ThemeProvider, useTheme, type ThemeContextValue } from "../src/native/theme/ThemeProvider"
import { BRAND_RAMP_STEPS, createBrandTheme, type BrandRamp } from "../src/native/theme/brand-theme"
import { themes } from "../src/tokens/native/themes"

// issue #866: native の ThemeProvider にブランド色（50〜900）を渡す口。
type HostProps = Record<string, unknown> & { children?: unknown; style?: unknown }
const hosts = vi.hoisted(() => ({ records: [] as { host: string; style: Record<string, unknown> }[] }))
vi.mock("react-native", async () => {
  const R = await import("react")
  const flat = (style: unknown): Record<string, unknown> =>
    Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : (style as Record<string, unknown>) || {}
  const host = (name: string) => ({ children, style }: HostProps) => {
    const resolved = typeof style === "function" ? style({ pressed: false }) : style
    hosts.records.push({ host: name, style: flat(resolved) })
    const kids = typeof children === "function" ? children({ pressed: false }) : children
    return R.createElement(R.Fragment, null, kids as React.ReactNode)
  }
  return {
    View: host("View"), Text: host("Text"), Pressable: host("Pressable"), ActivityIndicator: host("ActivityIndicator"),
    useColorScheme: () => "light",
    useWindowDimensions: () => ({ width: 402, height: 874, scale: 3, fontScale: 1 }),
    StyleSheet: { create: <T,>(s: T) => s, flatten: flat, hairlineWidth: 1 },
    Platform: { OS: "ios", select: (o: Record<string, unknown>) => o.ios ?? o.default },
  }
})
beforeEach(() => { hosts.records = [] })

const ramp = (hexes: string[]): BrandRamp =>
  Object.fromEntries(BRAND_RAMP_STEPS.map((s, i) => [s, hexes[i]])) as BrandRamp
// ぴたDIY のアイコンの深い緑（#1E5F4B）を 600 に置いた例
const PITA = ramp(["#F2F7F5", "#DCEBE5", "#B5D3C8", "#86B5A5", "#5E9581", "#2F7A60", "#1E5F4B", "#194E3E", "#143F33", "#0E2B23"])

function capture(props: Partial<React.ComponentProps<typeof ThemeProvider>> = {}) {
  let ctx!: ThemeContextValue
  const Probe = () => { ctx = useTheme(); return null }
  renderToStaticMarkup(<ThemeProvider {...props}><Probe /></ThemeProvider>)
  return ctx
}

function cssRamp(file: string): BrandRamp {
  const css = readFileSync(new URL(file === "default" ? "../src/styles/primitive.css" : `../src/themes/${file}.css`, import.meta.url), "utf8")
  const hex = BRAND_RAMP_STEPS.map((s) => css.match(new RegExp(`--Primitive-Brand-${s}:\\s*(#[0-9A-Fa-f]{6})`))![1])
  return ramp(hex)
}

describe("createBrandTheme（#866）", () => {
  // PC 版と同じ対応表であること: 各テーマ CSS の 10 段から作ると、生成済みの themes と一致する
  for (const name of Object.keys(themes) as (keyof typeof themes)[]) {
    it(`${name} の 10 段から作ると生成済みの themes.${name} と完全一致する`, () => {
      expect(createBrandTheme(cssRamp(name))).toEqual(themes[name])
    })
  }

  it("Brand 以外の項目は base のまま、15 項目（ライト）だけが変わる", () => {
    const t = createBrandTheme(PITA)
    const changed: string[] = []
    for (const [g, values] of Object.entries(themes.default.light)) {
      for (const [k, v] of Object.entries(values as Record<string, string>)) {
        if ((t.light as Record<string, Record<string, string>>)[g][k] !== v) changed.push(`${g}.${k}`)
      }
    }
    expect(changed).toHaveLength(15)
    expect(t.light.brand.primary).toBe("#1E5F4B")
    expect(t.light.surface["accent-primary-subtle"]).toBe("rgba(47, 122, 96, 0.15)")
  })

  it("Brand から決まる項目はダークも 15 項目だけ", () => {
    const t = createBrandTheme(PITA)
    let changed = 0
    for (const [g, values] of Object.entries(themes.default.dark)) {
      for (const [k, v] of Object.entries(values as Record<string, string>)) {
        if ((t.dark as Record<string, Record<string, string>>)[g][k] !== v) changed++
      }
    }
    expect(changed).toBe(15)
  })

  it("base を選べる（Brand 以外は base の値）", () => {
    const t = createBrandTheme(PITA, { base: "violet" })
    expect(t.light.surface.primary).toBe(themes.violet.light.surface.primary)
    expect(t.light.brand.primary).toBe("#1E5F4B")
  })

  it("brandDark を渡すとダークだけ別の段になり、ライトは変わらない", () => {
    const dark = ramp(["#0E2B23", "#143F33", "#194E3E", "#1E5F4B", "#2F7A60", "#5E9581", "#558E7A", "#86B5A5", "#B5D3C8", "#DCEBE5"])
    const t = createBrandTheme(PITA, { brandDark: dark })
    expect(t.light).toEqual(createBrandTheme(PITA).light)
    expect(t.dark.hover["primary-button"]).toBe("#5E9581")
    expect(t.dark.active["primary-button"]).toBe("#558E7A")
  })

  it("#RGB は #RRGGBB（大文字）に正規化し、不正な値は段を示して投げる", () => {
    const short = { ...PITA, 500: "#abc" }
    expect(createBrandTheme(short).light.surface["accent-primary"]).toBe("#AABBCC")
    expect(() => createBrandTheme(PITA, { base: "constructor" as never })).toThrow(/base/)
    expect(() => createBrandTheme({ ...PITA, 700: "green" })).toThrow(/brand\[700\]/)
    expect(() => createBrandTheme({ ...PITA, 50: undefined as unknown as string })).toThrow(/brand\[50\]/)
  })

  it("base を書き換えない（themes は不変）", () => {
    const before = JSON.stringify(themes)
    createBrandTheme(PITA)
    expect(JSON.stringify(themes)).toBe(before)
  })
})

describe("ThemeProvider の brandRamp / customTheme（#866）", () => {
  it("brandRamp なしは従来どおり themes[name][mode]（同じ参照）", () => {
    const c = capture({ initialName: "green", initialMode: "dark" })
    expect(c.theme).toBe(themes.green.dark)
    expect(c.name).toBe("green")
  })

  it("brandRamp でライト・ダークの theme.brand が変わる", () => {
    expect(capture({ brandRamp: PITA }).theme.brand.primary).toBe("#1E5F4B")
    expect(capture({ brandRamp: PITA, initialMode: "dark" }).theme.brand.primary).toBe("#5E9581")
    expect(capture({ brandRamp: PITA }).theme.surface.primary).toBe(themes.default.light.surface.primary)
  })

  it("brandRampDark でダークだけ段を変えられる", () => {
    const dark = { ...PITA, 500: "#111111" }
    const c = capture({ brandRamp: PITA, brandRampDark: dark, initialMode: "dark" })
    expect(c.theme.hover["primary-button"]).toBe("#111111")
  })

  it("customTheme は brandRamp より優先される", () => {
    const custom = createBrandTheme({ ...PITA, 600: "#123456" })
    expect(capture({ customTheme: custom, brandRamp: PITA }).theme.brand.primary).toBe("#123456")
  })

  it("Button primary の面が brandRamp の色になる（既定は従来の青）", () => {
    renderToStaticMarkup(<ThemeProvider brandRamp={PITA}><Button variant="primary">保存</Button></ThemeProvider>)
    const branded = hosts.records.find((r) => r.host === "Pressable")!.style.backgroundColor
    hosts.records = []
    renderToStaticMarkup(<ThemeProvider><Button variant="primary">保存</Button></ThemeProvider>)
    const plain = hosts.records.find((r) => r.host === "Pressable")!.style.backgroundColor
    expect(plain).toBe(themes.default.light.brand.primary)
    expect(branded).not.toBe(plain)
    expect([PITA[500], PITA[600], PITA[700]]).toContain(branded)
  })

  it("brandRamp を渡したまま setName しても Brand は保たれ、土台だけが替わる", () => {
    const c = capture({ brandRamp: PITA, initialName: "violet" })
    expect(c.theme.surface.primary).toBe(themes.violet.light.surface.primary)
    expect(c.theme.brand.primary).toBe("#1E5F4B")
    expect(c.themePair.dark.brand.primary).toBe(PITA[400])
  })

  it("themePair は brandRamp なしなら themes[name] の同じ参照", () => {
    expect(capture({ initialName: "orange" }).themePair).toBe(themes.orange)
  })

  it("GradientSurface の既定グラデが brandRamp に追従する（#866 レビュー）", () => {
    renderToStaticMarkup(<ThemeProvider brandRamp={PITA}><GradientSurface /></ThemeProvider>)
    // react-native-svg 無しの単色フォールバックは中間 stop（dark の surface.accent-primary = 500）
    const bg = hosts.records.find((r) => r.host === "View")!.style.backgroundColor
    expect(bg).toBe(PITA[500])
  })

  it("FloatingTabBar hero のラベル・ピルが brandRamp に追従する（#866 レビュー）", () => {
    renderToStaticMarkup(
      <ThemeProvider brandRamp={PITA}>
        <FloatingTabBar tone="hero" items={[{ key: "a", label: "ホーム" }]} activeKey="a" onSelect={() => {}} />
      </ThemeProvider>,
    )
    const colors = hosts.records.flatMap((r) => [r.style.backgroundColor, r.style.color])
    expect(colors).toContain(PITA[50]) // pillBg = light.brand.ultra-light
    expect(colors).toContain(PITA[900]) // label = dark.brand.light
    expect(colors).not.toContain(themes.default.light.brand["ultra-light"])
  })

  it("不正な ramp は描画時に段を示して投げる", () => {
    expect(() => capture({ brandRamp: { ...PITA, 600: "nope" } })).toThrow(/brand\[600\]/)
  })
})
