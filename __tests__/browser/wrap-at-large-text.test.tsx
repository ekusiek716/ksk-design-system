import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { Button } from "@/components/ui/button"
import { Chip } from "@/components/patterns/chip"
import { CollapsibleChipField } from "@/components/patterns/collapsible-chip-field"
import "@/index.css"

/**
 * Button / Chip の `wrap`（opt-in）と CollapsibleChipField の折り返しを実ブラウザ（chromium）で固定する。
 *
 * 背景（pita-diy#537 G1）: ブラウザの文字サイズ設定を 200% にし（root 32px）、`--Product-Type-Unit` で
 * 文字を root に追随させた製品が、幅 390px で横スクロールになった。Button / Chip は 1 行固定・高さ固定、
 * CollapsibleChipField は「ラベル（w-20 固定）＋チップ群」を折り返さない 1 行に並べていたため。
 *
 * 確かめること:
 * 1. 既定（wrap 無し）は変わらない: 長い文言は 1 行のまま窓から出る（= 従来どおり）。
 * 2. wrap を付けると窓に収まり、高さは内容に合わせて伸びる。1 行に収まるときは wrap 無しと同じ寸法。
 * 3. 200%・幅 390px でページ全体が横スクロールしない。
 * 4. CollapsibleChipField は、幅が足りるときは従来の 1 行、足りないときはチップ群が次の行へ回る。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const html = document.documentElement

let root: Root | undefined
let container: HTMLDivElement | undefined

function cleanup() {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
}

afterEach(() => {
  cleanup()
  html.style.removeProperty("font-size")
  html.style.removeProperty("--Product-Type-Unit")
})

/** 文字 200% 相当（root 32px + 文字が root に追随）と窓の幅を当ててから描画する。親の幅 = 窓 − 余白 */
async function mount(
  node: React.ReactElement,
  { width = 390, largeText = false }: { width?: number; largeText?: boolean } = {},
) {
  await page.viewport(width, 800)
  if (largeText) {
    html.style.setProperty("font-size", "32px")
    html.style.setProperty("--Product-Type-Unit", "0.0625rem")
  }
  container = document.createElement("div")
  container.id = "host"
  container.style.width = `${width - 32}px`
  container.style.marginInline = "16px"
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

const rect = (el: Element) => el.getBoundingClientRect()
const slot = (name: string) => {
  const el = document.querySelector(`[data-slot="${name}"]`)
  if (!el) throw new Error(`not found: [data-slot=${name}]`)
  return el as HTMLElement
}
const hostRight = () => rect(container!).right
const pageOverflows = () => html.scrollWidth > html.clientWidth

const LONG = "組み合わせをすべて見る（置ける収納の候補を幅と高さの条件ごとに一覧で確認する）"
const SHORT = "保存"
/** 区切りの無い長い 1 語（識別子・ファイル名など）。overflow-wrap: break-word では最小幅が縮まず窓から出る */
const UNBROKEN = "FJADERHARV_ABCDEFGHIJKLMNOPQRSTUVWXYZ_0123456789_composition_assembly_manual.pdf"

describe("Button wrap", () => {
  it("既定: 長い文言は 1 行のまま窓から出る（従来どおり）", async () => {
    await mount(<Button>{LONG}</Button>, { largeText: true })
    expect(rect(slot("button")).right).toBeGreaterThan(hostRight())
    expect(pageOverflows()).toBe(true)
  })

  it("wrap: 200%・幅 390px で窓に収まり、高さが内容に合わせて伸び、ページは横スクロールしない", async () => {
    await mount(<Button wrap>{LONG}</Button>, { largeText: true })
    const b = rect(slot("button"))
    expect(b.right).toBeLessThanOrEqual(hostRight() + 0.5)
    expect(b.left).toBeGreaterThanOrEqual(rect(container!).left - 0.5)
    const min = Number.parseFloat(getComputedStyle(slot("button")).minHeight)
    expect(min).toBeGreaterThan(0)
    expect(b.height).toBeGreaterThan(min * 1.5) // 複数行に折り返して伸びた
    expect(pageOverflows()).toBe(false)
  })

  it("wrap: 1 行に収まるときは wrap 無しと同じ寸法（既定の見た目を変えない）", async () => {
    await mount(<Button>{SHORT}</Button>)
    const before = rect(slot("button"))
    cleanup()
    await mount(<Button wrap>{SHORT}</Button>)
    const after = rect(slot("button"))
    expect(after.width).toBe(before.width)
    expect(after.height).toBe(before.height)
    // 最低の高さは今の高さ（size=default は Control-Height-Md = 40px）
    expect(after.height).toBe(40)
  })

  it("wrap + size=sm: 1 行なら高さは今のまま、押せる範囲（::before）は 44px を保つ", async () => {
    await mount(<Button size="sm" wrap>{SHORT}</Button>)
    const el = slot("button")
    expect(rect(el).height).toBe(32)
    const before = getComputedStyle(el, "::before")
    expect(Number.parseFloat(before.minHeight)).toBeGreaterThanOrEqual(44)
    expect(Number.parseFloat(before.minWidth)).toBeGreaterThanOrEqual(44)
  })

  it("wrap + size=sm: 200% で長い文言が折り返して窓に収まる", async () => {
    await mount(<Button size="sm" wrap>{LONG}</Button>, { largeText: true })
    expect(rect(slot("button")).right).toBeLessThanOrEqual(hostRight() + 0.5)
    expect(pageOverflows()).toBe(false)
  })
})

describe("区切りの無い長い 1 語", () => {
  it("Button wrap: 窓に収まる（wrap 無しは従来どおり窓から出る）", async () => {
    await mount(<Button>{UNBROKEN}</Button>, { largeText: true })
    expect(rect(slot("button")).right).toBeGreaterThan(hostRight())
    cleanup()
    await mount(<Button wrap>{UNBROKEN}</Button>, { largeText: true })
    expect(rect(slot("button")).right).toBeLessThanOrEqual(hostRight() + 0.5)
    expect(pageOverflows()).toBe(false)
  })

  it("Chip wrap（removable も）: 窓に収まる", async () => {
    await mount(<Chip wrap size="sm">{UNBROKEN}</Chip>, { largeText: true })
    expect(rect(slot("chip")).right).toBeLessThanOrEqual(hostRight() + 0.5)
    cleanup()
    await mount(<Chip wrap removable onRemove={() => undefined}>{UNBROKEN}</Chip>, { largeText: true })
    expect(rect(slot("chip")).right).toBeLessThanOrEqual(hostRight() + 0.5)
    expect(pageOverflows()).toBe(false)
  })

  it("CollapsibleChipField: 長い 1 語の選択肢名も窓に収まる", async () => {
    await mount(
      <CollapsibleChipField<"a">
        label="並び替え"
        options={["a"]}
        selected=""
        onSelect={() => undefined}
        getLabel={() => UNBROKEN}
      />,
      { width: 390, largeText: true },
    )
    expect(rect(slot("chip")).right).toBeLessThanOrEqual(hostRight() + 0.5)
    expect(pageOverflows()).toBe(false)
  })
})

describe("折り返して背が高くなっても、角丸が増えない", () => {
  it("Button wrap: 角丸は 1.75rem まで（既定の 9999px のままだと両端が大きな半円になり文字にかかる）", async () => {
    await mount(<Button wrap>{LONG}</Button>, { largeText: true })
    const radius = Number.parseFloat(getComputedStyle(slot("button")).borderTopLeftRadius)
    expect(radius).toBeLessThanOrEqual(56.5) // 1.75rem @ root 32px
    expect(rect(slot("button")).height).toBeGreaterThan(radius * 2) // 背は半径の 2 倍を超えて伸びている
  })

  // glass 系も同じ上限が効く（native の glass Button が複数行で両端の半円から文字がはみ出した件の Web 側の確認）
  it.each(["glass", "glass-inverse", "glass-accent"] as const)(
    "Button variant=%s の wrap: 角丸は 1.75rem まで",
    async (variant) => {
      await mount(<Button variant={variant} wrap>{LONG}</Button>, { largeText: true })
      const radius = Number.parseFloat(getComputedStyle(slot("button")).borderTopLeftRadius)
      expect(radius).toBeLessThanOrEqual(56.5) // 1.75rem @ root 32px
      expect(rect(slot("button")).height).toBeGreaterThan(radius * 2)
    },
  )

  it("Chip wrap（本体と ×）: 角丸は 1.125rem まで", async () => {
    await mount(<Chip wrap removable onRemove={() => undefined}>{LONG}</Chip>, { largeText: true })
    const body = slot("chip").querySelector("button:not([data-slot])")!
    expect(Number.parseFloat(getComputedStyle(body).borderTopLeftRadius)).toBeLessThanOrEqual(36.5) // 1.125rem @ root 32px
    expect(Number.parseFloat(getComputedStyle(slot("chip-remove")).borderTopRightRadius)).toBeLessThanOrEqual(36.5)
  })

  it("1 行のときは wrap 無しと同じピル（半径が高さの半分に収まる）", async () => {
    await mount(<Button wrap>{SHORT}</Button>)
    const el = slot("button")
    // 計算値は上限の 28px（1.75rem）。高さ 40px の半分 20px を超えるので、ブラウザが 20px に収めて完全なピルになる
    expect(rect(el).height).toBe(40)
    expect(Number.parseFloat(getComputedStyle(el).borderTopLeftRadius)).toBeGreaterThanOrEqual(20)
  })
})

describe("Chip wrap", () => {
  it("既定: 長い文言は 1 行のまま窓から出る（従来どおり）", async () => {
    await mount(<Chip>{LONG}</Chip>, { largeText: true })
    expect(rect(slot("chip")).right).toBeGreaterThan(hostRight())
  })

  it("wrap: 200%・幅 390px で窓に収まり、高さが伸びる", async () => {
    await mount(<Chip wrap size="sm">{LONG}</Chip>, { largeText: true })
    const c = rect(slot("chip"))
    expect(c.right).toBeLessThanOrEqual(hostRight() + 0.5)
    expect(c.height).toBeGreaterThan(Number.parseFloat(getComputedStyle(slot("chip")).minHeight) * 1.5)
    expect(pageOverflows()).toBe(false)
  })

  it("wrap: 1 行に収まるときは wrap 無しと同じ寸法（xs / sm / md / lg）", async () => {
    for (const size of ["xs", "sm", "md", "lg"] as const) {
      await mount(<Chip size={size}>{SHORT}</Chip>)
      const before = rect(slot("chip"))
      cleanup()
      await mount(<Chip size={size} wrap>{SHORT}</Chip>)
      const after = rect(slot("chip"))
      expect(after.width, `${size} の幅`).toBe(before.width)
      expect(after.height, `${size} の高さ`).toBe(before.height)
      cleanup()
    }
  })

  it("wrap + removable: × が本体と同じ高さで続き、全体が窓に収まる", async () => {
    await mount(<Chip wrap removable onRemove={() => undefined}>{LONG}</Chip>, { largeText: true })
    const outer = rect(slot("chip"))
    expect(outer.right).toBeLessThanOrEqual(hostRight() + 0.5)
    const body = rect(slot("chip").querySelector("button:not([data-slot])")!)
    const remove = rect(slot("chip-remove"))
    expect(remove.height).toBeCloseTo(body.height, 0)
    expect(remove.top).toBeCloseTo(body.top, 0)
    expect(pageOverflows()).toBe(false)
  })

  it("wrap + removable: 1 行なら × の高さも wrap 無しと同じ", async () => {
    await mount(<Chip removable onRemove={() => undefined}>{SHORT}</Chip>)
    const before = rect(slot("chip-remove"))
    cleanup()
    await mount(<Chip wrap removable onRemove={() => undefined}>{SHORT}</Chip>)
    const after = rect(slot("chip-remove"))
    expect(after.height).toBe(before.height)
    expect(after.width).toBe(before.width)
  })
})

describe("CollapsibleChipField の折り返し", () => {
  const options = ["popular", "newest", "price"] as const
  const labels: Record<(typeof options)[number], string> = {
    popular: "人気順",
    newest: "新しい順",
    price: "価格の安い順",
  }
  const field = (
    <CollapsibleChipField<(typeof options)[number]>
      label="並び替え"
      options={[...options]}
      selected=""
      onSelect={() => undefined}
      getLabel={(k) => labels[k]}
    />
  )

  it("幅が足りるとき（1280px・16px）: ラベルとチップ群は従来どおり 1 行に並ぶ", async () => {
    await mount(field, { width: 1280 })
    const label = rect(slot("collapsible-chip-field-label"))
    const group = rect(document.querySelector('[role="radiogroup"]')!)
    expect(group.left).toBeGreaterThanOrEqual(label.right)
    expect(group.top).toBeLessThan(label.bottom) // 次の行へ回っていない
    expect(label.width).toBe(80)
  })

  it("文字が通常の大きさでも、ふつうの狭い幅（枠 248px）では従来どおり 1 行に並ぶ", async () => {
    await mount(field, { width: 280 })
    const label = rect(slot("collapsible-chip-field-label"))
    const group = rect(document.querySelector('[role="radiogroup"]')!)
    expect(group.top).toBeLessThan(label.bottom)
    expect(group.left).toBeGreaterThanOrEqual(label.right)
  })

  it("200%・幅 390px: チップ群が次の行へ回り、枠からはみ出さない", async () => {
    await mount(field, { width: 390, largeText: true })
    const host = slot("collapsible-chip-field")
    expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth)
    const label = rect(slot("collapsible-chip-field-label"))
    const group = rect(document.querySelector('[role="radiogroup"]')!)
    expect(group.top).toBeGreaterThanOrEqual(label.bottom - 0.5)
    for (const chip of document.querySelectorAll('[data-slot="chip"]')) {
      expect(rect(chip).right).toBeLessThanOrEqual(hostRight() + 0.5)
    }
    expect(pageOverflows()).toBe(false)
  })

  it("200%・幅 390px: 長い選択肢名もチップの中で折り返して窓に収まる", async () => {
    await mount(
      <CollapsibleChipField<"a">
        label="並び替え"
        options={["a"]}
        selected=""
        onSelect={() => undefined}
        getLabel={() => LONG}
      />,
      { width: 390, largeText: true },
    )
    expect(rect(slot("chip")).right).toBeLessThanOrEqual(hostRight() + 0.5)
    expect(pageOverflows()).toBe(false)
  })

  it("幅が足りるとき: チップの高さは wrap 導入前と同じ（md = 32px）", async () => {
    await mount(field, { width: 1280 })
    expect(rect(slot("chip")).height).toBe(32)
  })
})
