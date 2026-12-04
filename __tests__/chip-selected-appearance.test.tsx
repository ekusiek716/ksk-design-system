/**
 * Chip / ChipSelector / FilterChip の selectedAppearance（issue #858）。
 *
 * 既定（primary）は従来どおり Brand 色の塗りで、既存の利用者の画面は変わらない。
 * subtle は Button の secondary-switch と同じ面・文字・枠にして、primary ボタンと同じ画面の
 * 絞り込みが ctaHierarchy（目立つ塗りは主な操作 1 つだけ）を守れるようにする。
 */
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Chip } from "../src/components/patterns/chip"
import { ChipSelector } from "../src/components/patterns/chip-selector"
import { FilterChip } from "../src/components/patterns/filter-chip"
import { buttonVariants } from "../src/lib/server-variants/button-variants"

const BRAND_FILL = "bg-[var(--Brand-Primary)]!"
const SUBTLE_BG = "bg-[var(--Surface-Accent-Primary-Light)]!"
const SUBTLE_TEXT = "text-[var(--Text-Accent-Primary)]!"
const SUBTLE_BORDER = "border-[var(--Border-Accent-Primary)]!"
const SUBTLE_HOVER = "hover:bg-[var(--Hover-Secondary-Button)]!"

// 実際に <button> へ付いた class だけを取り出す（stories などの文字列に惑わされない）
const firstChipClass = (html: string) => html.match(/<button[^>]*class="([^"]*)"/)![1]

describe("Chip selectedAppearance (#858)", () => {
  it("既定は primary で、従来と同じ Brand 色の塗り", () => {
    const cls = firstChipClass(renderToStaticMarkup(<Chip selected>a</Chip>))
    expect(cls).toContain(BRAND_FILL)
    expect(cls).toContain("text-[var(--Text-on-Inverse)]!")
    expect(cls).toContain("shadow-sm")
    expect(cls).not.toContain(SUBTLE_BG)
    // 明示しても同じ
    expect(firstChipClass(renderToStaticMarkup(<Chip selected selectedAppearance="primary">a</Chip>))).toBe(cls)
  })

  it("subtle は Button secondary-switch と同じトークンの面・文字・枠で、Brand の塗りを使わない", () => {
    const cls = firstChipClass(renderToStaticMarkup(<Chip selected selectedAppearance="subtle">a</Chip>))
    for (const token of [SUBTLE_BG, SUBTLE_TEXT, SUBTLE_BORDER, SUBTLE_HOVER]) expect(cls).toContain(token)
    expect(cls).not.toContain(BRAND_FILL)
    expect(cls).not.toContain("shadow-sm")
    // 枠は幅も持つ（色だけでは線が出ない）
    expect(cls.split(" ")).toContain("border")
    // 参照元の Button secondary-switch が実際に同じトークンを使っていること（食い違いの検出）
    const button = buttonVariants({ variant: "secondary-switch" })
    for (const token of ["bg-[var(--Surface-Accent-Primary-Light)]", "text-[var(--Text-Accent-Primary)]", "border-[var(--Border-Accent-Primary)]", "hover:bg-[var(--Hover-Secondary-Button)]"]) {
      expect(button).toContain(token)
    }
  })

  it("選択していないときは selectedAppearance が見た目に影響しない", () => {
    const base = firstChipClass(renderToStaticMarkup(<Chip>a</Chip>))
    // 色・面は変わらない。違いは subtle の未選択が透明の枠を持つ点だけ（選択で幅が動かないため）
    expect(firstChipClass(renderToStaticMarkup(<Chip selectedAppearance="subtle">a</Chip>))).toBe(`${base} border border-transparent`)
    // outline は元から枠があるので完全に同じ
    const outline = firstChipClass(renderToStaticMarkup(<Chip variant="outline">a</Chip>))
    expect(firstChipClass(renderToStaticMarkup(<Chip variant="outline" selectedAppearance="subtle">a</Chip>))).toBe(outline)
    expect(base).not.toContain(SUBTLE_BG)
    expect(base).not.toContain(BRAND_FILL)
  })

  it("subtle: filled / accent は未選択のうちから透明の枠を持ち、選択で幅が動かない（outline・primary は変えない）", () => {
    for (const variant of ["filled", "accent"] as const) {
      const off = firstChipClass(renderToStaticMarkup(<Chip variant={variant} selectedAppearance="subtle">a</Chip>))
      expect(off.split(" ")).toContain("border")
      expect(off).toContain("border-transparent")
    }
    // outline は元から枠がある。primary（既定）の未選択は従来どおり枠を足さない
    const outline = firstChipClass(renderToStaticMarkup(<Chip variant="outline" selectedAppearance="subtle">a</Chip>))
    expect(outline).not.toContain("border-transparent")
    const primaryOff = firstChipClass(renderToStaticMarkup(<Chip>a</Chip>))
    expect(primaryOff.split(" ")).not.toContain("border")
    expect(primaryOff).not.toContain("border-transparent")
    // 選択中は透明ではなく subtle の枠色
    const on = firstChipClass(renderToStaticMarkup(<Chip selected selectedAppearance="subtle">a</Chip>))
    expect(on).not.toContain("border-transparent")
    expect(on).toContain(SUBTLE_BORDER)
  })

  it("リンク（href）でも subtle が効く", () => {
    const html = renderToStaticMarkup(<Chip href="/x" selected selectedAppearance="subtle">a</Chip>)
    expect(html).toContain(SUBTLE_BG)
    expect(html).not.toContain(BRAND_FILL)
  })

  it("removable: 本体と × の両方が subtle で、継ぎ目の枠が二重にならない", () => {
    const html = renderToStaticMarkup(
      <Chip selected selectedAppearance="subtle" removable onRemove={() => {}}>a</Chip>,
    )
    const buttons = [...html.matchAll(/<button[^>]*class="([^"]*)"/g)].map((m) => m[1])
    expect(buttons).toHaveLength(2)
    const [body, remove] = buttons
    expect(body).toContain(SUBTLE_BG)
    expect(body.split(" ")).toContain("border-r-0")
    expect(remove).toContain("bg-[var(--Surface-Accent-Primary-Light)]")
    expect(remove).toContain("border-l-0")
    expect(html).not.toContain("bg-[var(--Brand-Primary)]")
  })

  it("removable の既定（primary）は従来どおり × も Brand 色", () => {
    const html = renderToStaticMarkup(<Chip selected removable onRemove={() => {}}>a</Chip>)
    expect(html).toContain("bg-[var(--Brand-Primary)] text-[var(--Text-on-Inverse)]")
    expect(html).not.toContain(SUBTLE_BG)
  })

  it("aria-pressed は見た目に依らず selected を表す", () => {
    expect(renderToStaticMarkup(<Chip selected selectedAppearance="subtle">a</Chip>)).toContain('aria-pressed="true"')
    expect(renderToStaticMarkup(<Chip selected={false} selectedAppearance="subtle">a</Chip>)).toContain('aria-pressed="false"')
  })
})

describe("ChipSelector selectedAppearance (#858)", () => {
  const options = [
    { label: "動画", value: "video" },
    { label: "Shorts", value: "short" },
  ]

  it("既定は選択中が accent + Brand 色の塗り（従来どおり）", () => {
    const html = renderToStaticMarkup(
      <ChipSelector selectionMode="multiple" aria-label="種別" options={options} value={["video"]} onChange={() => {}} />,
    )
    expect(html).toContain(BRAND_FILL)
    expect(html).not.toContain(SUBTLE_BG)
  })

  it("subtle: 複数選択・単一選択とも選択中が subtle で、塗りは Brand にならない", () => {
    const multiple = renderToStaticMarkup(
      <ChipSelector selectionMode="multiple" aria-label="種別" selectedAppearance="subtle" options={options} value={["video", "short"]} onChange={() => {}} />,
    )
    expect(multiple.split(SUBTLE_BG).length - 1).toBeGreaterThanOrEqual(2)
    expect(multiple).not.toContain("bg-[var(--Brand-Primary)]")

    const single = renderToStaticMarkup(
      <ChipSelector selectionMode="single" aria-label="グループ" selectedAppearance="subtle" options={options} value="video" onChange={() => {}} />,
    )
    expect(single).toContain(SUBTLE_BG)
    expect(single).not.toContain("bg-[var(--Brand-Primary)]")
    // 選択の意味論は変わらない
    expect(single).toContain('role="radiogroup"')
    expect(single).toContain('aria-checked="true"')
  })

  it("subtle: 選択・未選択とも outline の枠を持つ（切り替えで幅が動かない）", () => {
    const html = renderToStaticMarkup(
      <ChipSelector selectionMode="single" aria-label="グループ" selectedAppearance="subtle" options={options} value="video" onChange={() => {}} />,
    )
    const classes = [...html.matchAll(/<button[^>]*class="([^"]*)"/g)].map((m) => m[1])
    expect(classes).toHaveLength(2)
    for (const cls of classes) expect(cls).toContain("border-[var(--Border-Control,var(--Border-Medium-Emphasis))]")
  })
})

describe("FilterChip selectedAppearance (#858)", () => {
  it("既定は絞り込み中が Brand 色の塗り（従来どおり）", () => {
    const html = renderToStaticMarkup(<FilterChip label="エリア" isActive onClick={() => {}} />)
    expect(html).toContain(BRAND_FILL)
  })

  it("subtle: 絞り込み中が subtle で、解除中と同じ outline の枠を持つ", () => {
    const active = firstChipClass(
      renderToStaticMarkup(<FilterChip label="Shorts を隠す" selectedAppearance="subtle" isActive onClick={() => {}} />),
    )
    const inactive = firstChipClass(
      renderToStaticMarkup(<FilterChip label="Shorts を隠す" selectedAppearance="subtle" onClick={() => {}} />),
    )
    expect(active).toContain(SUBTLE_BG)
    expect(active).not.toContain(BRAND_FILL)
    expect(inactive).not.toContain(SUBTLE_BG)
    for (const cls of [active, inactive]) expect(cls).toContain("border-[var(--Border-Control,var(--Border-Medium-Emphasis))]")
  })
})
