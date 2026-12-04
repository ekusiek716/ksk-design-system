import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import "@/index.css"

/**
 * --Product-Type-Unit（issue #870 / pita-diy#537 G1）を実ブラウザ（chromium）で固定する。
 *
 * ブラウザの「フォントサイズ」設定は root（html）の font-size を変える。typo-* が px 指定だと
 * 文字は大きくならず、rem の余白・高さだけが伸びる。--Product-Type-Unit: 0.0625rem を
 * 宣言した消費側では typo-* も root に連動し、文字と余白が同じ比率で伸びることを確かめる。
 *
 * jsdom は calc() を評価しないので、計算値（getComputedStyle）はここで実測する。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const html = document.documentElement

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  html.style.removeProperty("font-size")
  html.style.removeProperty("--Product-Type-Unit")
})

/** html の font-size（ブラウザの文字サイズ設定の近似）と opt-in の有無を当ててから描画する */
async function mount(
  node: React.ReactElement,
  { rootFontSize, followRoot, width = 1280 }: { rootFontSize?: string; followRoot?: boolean; width?: number } = {},
) {
  await page.viewport(width, 800)
  if (rootFontSize) html.style.setProperty("font-size", rootFontSize)
  if (followRoot) html.style.setProperty("--Product-Type-Unit", "0.0625rem")
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

const px = (value: string) => Number.parseFloat(value)
const style = (id: string) => {
  const el = document.getElementById(id)
  if (!el) throw new Error(`not found: #${id}`)
  return getComputedStyle(el)
}

/** #870 以前の既定 px（__tests__/product-theme-defaults.test.ts の PINNED_PX と同じ値） */
const PINNED_PX: Record<string, number> = {
  "typo-heading-3xl": 28,
  "typo-heading-2xl": 24,
  "typo-heading-xl": 21,
  "typo-heading-lg": 18,
  "typo-heading-md": 16,
  "typo-heading-sm": 14,
  "typo-body-lg": 18,
  "typo-body-md": 16,
  "typo-body-sm": 14,
  "typo-body-xs": 12,
  "typo-label-lg": 16,
  "typo-label-md": 14,
  "typo-label-sm": 12,
  "typo-label-xs": 10,
  "typo-display-xl": 48,
  "typo-display-lg": 36,
  "typo-caption": 11,
}

/* クラス名は完全な文字列で列挙する（safelist の静的抽出と Tailwind の生成のため） */
const Samples = () => (
  <div>
    <p id="typo-heading-3xl" className="typo-heading-3xl">あ</p>
    <p id="typo-heading-2xl" className="typo-heading-2xl">あ</p>
    <p id="typo-heading-xl" className="typo-heading-xl">あ</p>
    <p id="typo-heading-lg" className="typo-heading-lg">あ</p>
    <p id="typo-heading-md" className="typo-heading-md">あ</p>
    <p id="typo-heading-sm" className="typo-heading-sm">あ</p>
    <p id="typo-body-lg" className="typo-body-lg">あ</p>
    <p id="typo-body-md" className="typo-body-md">あ</p>
    <p id="typo-body-sm" className="typo-body-sm">あ</p>
    <p id="typo-body-xs" className="typo-body-xs">あ</p>
    <p id="typo-label-lg" className="typo-label-lg">あ</p>
    <p id="typo-label-md" className="typo-label-md">あ</p>
    <p id="typo-label-sm" className="typo-label-sm">あ</p>
    <p id="typo-label-xs" className="typo-label-xs">あ</p>
    <p id="typo-display-xl" className="typo-display-xl">あ</p>
    <p id="typo-display-lg" className="typo-display-lg">あ</p>
    <p id="typo-caption" className="typo-caption">あ</p>
  </div>
)

const measureAll = () => Object.fromEntries(Object.keys(PINNED_PX).map((id) => [id, px(style(id).fontSize)]))

describe("--Product-Type-Unit（既定 1px）", () => {
  it("既定では全 typo-* の計算値が #870 以前の px と同じ", async () => {
    await mount(<Samples />)
    expect(measureAll()).toEqual(PINNED_PX)
  })

  it("既定では root を 200% にしても typo-* は大きくならない（従来どおり px 指定）", async () => {
    await mount(<Samples />, { rootFontSize: "200%" })
    expect(px(getComputedStyle(html).fontSize)).toBe(32)
    expect(measureAll()).toEqual(PINNED_PX)
  })
})

describe("--Product-Type-Unit: 0.0625rem（root 連動を有効にした消費側）", () => {
  it("root が既定の 16px なら全 typo-* の計算値は既定と同じ（有効にしても見た目は変わらない）", async () => {
    await mount(<Samples />, { followRoot: true })
    expect(measureAll()).toEqual(PINNED_PX)
  })

  it("root 200% で全 typo-* が 2 倍になる", async () => {
    await mount(<Samples />, { rootFontSize: "200%", followRoot: true })
    const doubled = Object.fromEntries(Object.entries(PINNED_PX).map(([k, v]) => [k, v * 2]))
    expect(measureAll()).toEqual(doubled)
  })

  it("root 200% で行の高さ（比率）・字間（em）も文字と一緒に 2 倍になる", async () => {
    await mount(
      <div>
        <p id="body" className="typo-body-md">本文</p>
        <p id="heading" className="typo-heading-lg">見出し</p>
      </div>,
      { rootFontSize: "200%", followRoot: true },
    )
    expect(px(style("body").fontSize)).toBe(32)
    expect(px(style("body").lineHeight)).toBe(56) // 1.75 × 32
    expect(px(style("heading").fontSize)).toBe(36)
    expect(px(style("heading").letterSpacing)).toBeCloseTo(1.44, 2) // 0.04em × 36
  })

  it("root 200% で文字と rem の余白・Control / Field の高さの比率が 100% のときと同じ", async () => {
    const Row = () => (
      <Card id="card">
        <CardContent>
          <p id="text" className="typo-body-md text-[var(--Text-High-Emphasis)]">寸法から探す</p>
          <Button id="button">比べる</Button>
          <Input id="input" aria-label="幅" />
        </CardContent>
      </Card>
    )
    const ratios = () => {
      const text = px(style("text").fontSize)
      return {
        cardPadding: px(style("card").paddingLeft) / text,
        buttonHeight: document.getElementById("button")!.getBoundingClientRect().height / text,
        buttonFont: px(style("button").fontSize) / text,
        inputHeight: document.getElementById("input")!.getBoundingClientRect().height / text,
      }
    }
    await mount(<Row />, { followRoot: true })
    const base = ratios()
    for (const value of Object.values(base)) expect(value).toBeGreaterThan(0)
    act(() => root!.unmount())
    container!.remove()
    await mount(<Row />, { rootFontSize: "200%", followRoot: true })
    const enlarged = ratios()
    for (const key of Object.keys(base) as (keyof typeof base)[]) {
      expect(enlarged[key], key).toBeCloseTo(base[key], 2)
    }
  })

  // 回帰ガード: 連動を有効にして文字が大きくなっても、折り返す並べ方なら横スクロールが出ないこと。
  // 文字が小さいままの既定でも通るので、連動の効き目そのものの根拠にはしない（効き目は上の比率のテスト）。
  it("回帰ガード: 連動ありの root 200%・幅 390px でも、折り返す行は横スクロールを出さない", async () => {
    await mount(
      <Card>
        <CardContent>
          <h2 className="typo-heading-lg text-[var(--Text-High-Emphasis)]">幅 800 × 奥行 300 × 高さ 1200 に入る棚</h2>
          <p className="typo-body-md text-[var(--Text-High-Emphasis)]">
            入力した寸法に収まる製品を、メーカーをまたいで比べられます。文字の大きさを変えても読めるように折り返します。
          </p>
          <div className="flex flex-wrap gap-2">
            <Button>比べる</Button>
            <Button variant="secondary">詳細を見る</Button>
          </div>
        </CardContent>
      </Card>,
      { rootFontSize: "200%", followRoot: true, width: 390 },
    )
    expect(html.scrollWidth).toBeLessThanOrEqual(html.clientWidth)
  })
})
