import { readFileSync } from "node:fs"
import { join } from "node:path"
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { Button } from "@/components/ui/button"
import { Chip, chipVariants } from "@/components/patterns/chip"
import { CollapsibleChipField } from "@/components/patterns/collapsible-chip-field"
import { buttonVariants } from "@/lib/server-variants/button-variants"

/**
 * Button / Chip の `wrap`（opt-in）と CollapsibleChipField の折り返し（文字を大きくする設定への対応）。
 *
 * 守ること: 既定（wrap を渡さない）の class・markup は変えない。wrap のときだけ、高さ固定と 1 行固定を
 * 「同じ高さが下限・折り返し可・親の幅まで」に置き換える。寸法・折り返しの実測は
 * __tests__/browser/wrap-at-large-text.test.tsx（実ブラウザ）。ここは class と markup の契約を固定する。
 */

/** wrap 導入前（v2.24.0 時点）の既定の class。1 文字でも変わったら既定の見た目が変わるので落とす */
const GOLDEN = {
  button: "inline-flex items-center justify-center gap-[var(--Control-Gap)] whitespace-nowrap typo-label-md focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)] disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer bg-[var(--Brand-Primary)] text-[var(--Text-on-Inverse)] hover:bg-[var(--Hover-Primary-Button)] active:bg-[var(--Active-Primary-Button)] rounded-[var(--Control-Radius)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--Surface-Primary)] h-[var(--Control-Height-Md)] px-[var(--Control-Padding-X-Md)] typo-label-md ksk-press-medium",
  buttonSmSecondary: "inline-flex items-center justify-center gap-[var(--Control-Gap)] whitespace-nowrap typo-label-md focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)] disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer bg-[var(--Surface-Secondary)] text-[var(--Text-High-Emphasis)] border border-[var(--Border-Medium-Emphasis)] hover:bg-[var(--Hover-Secondary-Button)] rounded-[var(--Control-Radius)] h-[var(--Control-Height-Sm)] px-[var(--Control-Padding-X-Sm)] typo-label-sm ksk-press-medium ksk-tap-target",
  chip: "inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation [-webkit-tap-highlight-color:transparent] [&_*]:[-webkit-tap-highlight-color:transparent] [@media(hover:hover)_and_(pointer:fine)]:transition-colors typo-label-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--Focus-High-Emphasis)] bg-[var(--Surface-Secondary)] text-[var(--Text-High-Emphasis)] hover:bg-[var(--Surface-Tertiary)] disabled:text-[var(--Text-Disable)] disabled:hover:bg-[var(--Surface-Secondary)] h-8 my-1.5 min-w-11 px-3 typo-label-sm ksk-tap-target-y rounded-[var(--Chip-Radius)]",
  chipXsOutline: "inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation [-webkit-tap-highlight-color:transparent] [&_*]:[-webkit-tap-highlight-color:transparent] [@media(hover:hover)_and_(pointer:fine)]:transition-colors typo-label-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--Focus-High-Emphasis)] border border-[var(--Border-Control,var(--Border-Medium-Emphasis))] text-[var(--Text-High-Emphasis)] hover:bg-[var(--Surface-Secondary)] disabled:text-[var(--Text-Disable)] h-5 my-3 min-w-11 px-2 typo-label-xs ksk-tap-target-y rounded-[var(--Chip-Radius)]",
}

const tokens = (className: string) => className.split(" ")

describe("既定（wrap 無し）の class は変わらない", () => {
  it("buttonVariants", () => {
    expect(buttonVariants()).toBe(GOLDEN.button)
    expect(buttonVariants({ wrap: false })).toBe(GOLDEN.button)
    expect(buttonVariants({ variant: "secondary", size: "sm" })).toBe(GOLDEN.buttonSmSecondary)
  })

  it("chipVariants", () => {
    expect(chipVariants()).toBe(GOLDEN.chip)
    expect(chipVariants({ wrap: false })).toBe(GOLDEN.chip)
    expect(chipVariants({ size: "xs", variant: "outline" })).toBe(GOLDEN.chipXsOutline)
  })

  it("Button / Chip の markup に wrap 用の class が出ない", () => {
    const button = renderToStaticMarkup(<Button>保存</Button>)
    expect(button).toContain("whitespace-nowrap")
    expect(button).toContain("h-[var(--Control-Height-Md)]")
    expect(button).not.toMatch(/h-auto|whitespace-normal|max-w-full/)
    for (const chip of [
      renderToStaticMarkup(<Chip>保存</Chip>),
      renderToStaticMarkup(<Chip removable>保存</Chip>),
    ]) {
      expect(chip).toContain("whitespace-nowrap")
      expect(chip).not.toMatch(/h-auto|whitespace-normal|items-stretch/)
    }
  })

  it("wrap は DOM の属性として出ない", () => {
    expect(renderToStaticMarkup(<Button wrap>保存</Button>)).not.toMatch(/\bwrap=/)
    expect(renderToStaticMarkup(<Chip wrap>保存</Chip>)).not.toMatch(/\bwrap=/)
  })
})

describe("Button wrap", () => {
  it("1 行固定と高さ固定を、折り返し可・同じ高さが下限に置き換える", () => {
    const t = tokens(buttonVariants({ wrap: true }))
    expect(t).not.toContain("whitespace-nowrap")
    expect(t).not.toContain("h-[var(--Control-Height-Md)]")
    for (const c of ["whitespace-normal", "[overflow-wrap:anywhere]", "max-w-full", "text-center", "h-auto", "min-h-[var(--Control-Height-Md)]", "py-2"]) {
      expect(t).toContain(c)
    }
  })

  it("角丸は上限付きに差し替わる（折り返して背が高くなっても半円が増えない）", () => {
    const t = tokens(buttonVariants({ wrap: true }))
    expect(t).toContain("rounded-[min(var(--Control-Radius),1.75rem)]")
    expect(t).not.toContain("rounded-[var(--Control-Radius)]")
    // 既定は従来の角丸のまま
    expect(tokens(buttonVariants())).toContain("rounded-[var(--Control-Radius)]")
  })

  it("角丸の上限は glass 系を含め、--Control-Radius を使う全ての variant に付く", () => {
    for (const variant of ["default", "secondary", "destructive", "glass", "glass-inverse", "glass-accent"] as const) {
      const t = tokens(buttonVariants({ variant, wrap: true }))
      expect(t, variant).toContain("rounded-[min(var(--Control-Radius),1.75rem)]")
      expect(t, variant).not.toContain("rounded-[var(--Control-Radius)]")
    }
  })

  it("size ごとに下限が今の高さ（--Control-Height-*）になる", () => {
    const lower = { xs: "Xs", sm: "Sm", default: "Md", lg: "Lg", xl: "Xl", match: "Lg" } as const
    for (const [size, scale] of Object.entries(lower)) {
      const t = tokens(buttonVariants({ size: size as keyof typeof lower, wrap: true }))
      expect(t, size).toContain(`min-h-[var(--Control-Height-${scale})]`)
      expect(t, size).toContain("h-auto")
      expect(t.filter((c) => c.startsWith("h-[")), size).toEqual([])
      // min-h が 2 つ並ばない（生のまま使っても結果が決まる）
      expect(t.filter((c) => c.startsWith("min-h-")), size).toHaveLength(1)
    }
  })

  it("layout=vertical も下限は今の高さ（Xl）で、min-h は 1 つだけ", () => {
    const t = tokens(buttonVariants({ layout: "vertical", wrap: true }))
    expect(t).toContain("min-h-[var(--Control-Height-Xl)]")
    expect(t.filter((c) => c.startsWith("min-h-"))).toHaveLength(1)
    expect(t.filter((c) => c.startsWith("h-["))).toEqual([])
  })

  it("xs / sm は押せる範囲の拡張（ksk-tap-target）を保つ", () => {
    expect(tokens(buttonVariants({ size: "sm", wrap: true }))).toContain("ksk-tap-target")
    expect(tokens(buttonVariants({ size: "xs", wrap: true }))).toContain("ksk-tap-target")
  })

  it("icon 系の正方形の寸法は変えない", () => {
    const t = tokens(buttonVariants({ size: "icon", wrap: true }))
    expect(t).toContain("size-[var(--Control-Height-Md)]")
    expect(t).not.toContain("h-auto")
  })

  it("className は外さず後ろに付く", () => {
    const className = buttonVariants({ size: "sm", variant: "secondary", wrap: true, className: "mt-2" })
    expect(className.endsWith(" mt-2")).toBe(true)
    // consumer が渡した whitespace-nowrap は取り除かれない
    expect(tokens(buttonVariants({ wrap: true, className: "whitespace-nowrap" }))).toContain("whitespace-nowrap")
  })

  it("Button に渡すと button 要素へ反映され、unstyled では無視される", () => {
    const html = renderToStaticMarkup(<Button wrap size="sm">長い文言</Button>)
    expect(html).toContain("whitespace-normal")
    expect(html).toContain("min-h-[var(--Control-Height-Sm)]")
    expect(html).not.toContain("whitespace-nowrap")
    const unstyled = renderToStaticMarkup(<Button unstyled wrap>長い文言</Button>)
    expect(unstyled).not.toMatch(/whitespace|h-auto|min-h-/)
  })
})

describe("Chip wrap", () => {
  it("size ごとに下限が今の高さ（h-5 / h-7 / h-8 / h-9）になり、縦 margin と押せる範囲は残る", () => {
    const lower = { xs: ["h-5", "min-h-5", "my-3"], sm: ["h-7", "min-h-7", "my-2"], md: ["h-8", "min-h-8", "my-1.5"], lg: ["h-9", "min-h-9", "my-1"] } as const
    for (const [size, [fixed, min, margin]] of Object.entries(lower)) {
      const t = tokens(chipVariants({ size: size as keyof typeof lower, wrap: true }))
      expect(t, size).not.toContain(fixed)
      expect(t, size).not.toContain("whitespace-nowrap")
      for (const c of [min, margin, "h-auto", "whitespace-normal", "max-w-full", "ksk-tap-target-y", "min-w-11"]) expect(t, size).toContain(c)
    }
  })

  it("角丸は上限付きに差し替わる（本体と ×）", () => {
    const t = tokens(chipVariants({ wrap: true }))
    expect(t).toContain("rounded-[min(var(--Chip-Radius),1.125rem)]")
    expect(t).not.toContain("rounded-[var(--Chip-Radius)]")
    const html = renderToStaticMarkup(<Chip wrap removable>ラベル</Chip>)
    expect(html).toContain("rounded-r-[min(var(--Chip-Radius),1.125rem)]")
    expect(html).not.toContain("rounded-r-[var(--Chip-Radius)]")
  })

  it("tile の正方形の寸法は変えない", () => {
    const t = tokens(chipVariants({ size: "tile", wrap: true }))
    expect(t).toContain("size-12")
    expect(t).not.toContain("h-auto")
  })

  it("removable: 外側が親の幅に収まり、× は本体と同じ縦 margin で高さを合わせる", () => {
    const html = renderToStaticMarkup(<Chip wrap removable size="sm">ラベル</Chip>)
    expect(html).toContain("max-w-full items-stretch")
    // × は h-7 ではなく h-auto + 本体と同じ my-2
    const remove = html.slice(html.indexOf('data-slot="chip-remove"'))
    expect(remove).toContain("h-auto")
    expect(remove).toContain("my-2")
    expect(remove).not.toMatch(/\bh-7\b/)
  })
})

describe("CollapsibleChipField の折り返し", () => {
  const html = renderToStaticMarkup(
    <CollapsibleChipField<"a" | "b">
      label="並び替え"
      options={["a", "b"]}
      selected=""
      onSelect={() => undefined}
      getLabel={(k) => k}
    />,
  )

  it("外側が折り返せ、ラベルは w-20 固定のまま", () => {
    expect(html).toContain("flex flex-wrap items-start gap-x-4 gap-y-0 py-3")
    expect(html).toContain("w-20 min-w-20")
  })

  it("チップ群は 6rem を下限にし、チップは wrap で折り返せる（高さは md のまま）", () => {
    expect(html).toContain("min-w-[min(6rem,100%)]")
    expect(html).toContain("whitespace-normal")
    expect(html).toContain("min-h-8")
  })
})

describe("native Chip の wrap（ソースの契約）", () => {
  const source = readFileSync(join(__dirname, "..", "src/native/components/Chip.tsx"), "utf8")

  it("既定 false で、wrap のときだけ縦の余白を足して親の幅へ縮める。wrap なしも高さは下限（#1039）", () => {
    expect(source).toContain("wrap = false,")
    expect(source).toContain("{ minHeight: heightMap[size], paddingVertical: 4, flexShrink: 1 }")
    // wrap なし: 高さ固定だと文字を大きくしたとき文字が面から上下にはみ出すので、今の高さを下限にする（縦の余白・縮みは足さない）
    expect(source).toContain(": { minHeight: heightMap[size] }")
    expect(source).not.toContain("height: heightMap[size] }")
    expect(source).toContain('maxWidth: "100%"')
  })

  it("removable の × も同じ高さに伸びる", () => {
    expect(source).toContain('alignSelf: "stretch" as const')
  })
})
