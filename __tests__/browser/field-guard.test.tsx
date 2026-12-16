import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import "@/index.css"

/**
 * 入力欄（Input / Textarea）のブラウザ対策 `ksk-field-guard`（src/styles/field-guard.css）を実ブラウザで固定する。
 *
 * 1. スマホ幅（767px 以下）で、--Product-Type-Scale が 1 未満でも入力欄の文字が 16px を下回らない
 *    （iOS Safari は 16px 未満の欄へのフォーカスで画面を拡大する）。デスクトップ幅では下限を掛けない。
 * 2. 自動入力（:-webkit-autofill / :autofill）の規則が、塗りつぶしを Tailwind の ring と同じ box-shadow の
 *    合成に入れている。実際の autofill はブラウザ内部の状態でテストから起こせないため、コンパイル後の CSSOM
 *    を読んで、ring 変数を落としていないこと（ring が消えないこと）を確かめる。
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
  html.style.removeProperty("--Product-Type-Scale")
})

async function mount(node: React.ReactElement, { width, scale }: { width: number; scale?: number }) {
  await page.viewport(width, 800)
  if (scale !== undefined) html.style.setProperty("--Product-Type-Scale", String(scale))
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

const fontSize = (selector: string) => Number.parseFloat(getComputedStyle(container!.querySelector(selector)!).fontSize)

describe("入力欄の文字サイズの下限（iOS の拡大対策）", () => {
  it("スマホ幅・倍率 0.8 でも Input / Textarea は 16px（下限）", async () => {
    await mount(
      <>
        <Input aria-label="名前" />
        <Textarea aria-label="備考" />
        <Input variant="inline" aria-label="inline" />
      </>,
      { width: 390, scale: 0.8 },
    )
    expect(fontSize("input[aria-label=名前]")).toBe(16)
    expect(fontSize("textarea")).toBe(16)
    expect(fontSize("input[aria-label=inline]")).toBe(16)
  })

  it("デスクトップ幅では下限を掛けず、倍率どおり（0.8 → 12.8px）", async () => {
    await mount(<Input aria-label="名前" />, { width: 1280, scale: 0.8 })
    expect(fontSize("input")).toBeCloseTo(12.8, 5)
  })

  it("倍率 1（既定）のスマホ幅は 16px のまま", async () => {
    await mount(<Input aria-label="名前" />, { width: 390 })
    expect(fontSize("input")).toBe(16)
  })

  it("倍率 1.25 のスマホ幅は下限で縮めず 20px のまま", async () => {
    await mount(<Input aria-label="名前" />, { width: 390, scale: 1.25 })
    expect(fontSize("input")).toBe(20)
  })

  it("className で別の typo-* に差し替えたら、その大きさを尊重する（スマホ幅でも 14px）", async () => {
    await mount(<Input aria-label="名前" className="typo-body-sm" />, { width: 390 })
    expect(fontSize("input")).toBe(14)
  })

  it("見出し相当の inline-title は下限で縮めない（16px より大きいまま）", async () => {
    await mount(<Input variant="inline-title" aria-label="タイトル" />, { width: 390 })
    expect(fontSize("input")).toBeGreaterThan(16)
  })
})

function* walkRules(rules: CSSRuleList): Generator<CSSRule> {
  for (const rule of Array.from(rules)) {
    yield rule
    const nested = (rule as CSSGroupingRule).cssRules
    if (nested) yield* walkRules(nested)
  }
}

function allRules(): CSSStyleRule[] {
  const found: CSSStyleRule[] = []
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList
    try {
      rules = sheet.cssRules
    } catch {
      continue
    }
    for (const rule of walkRules(rules)) if ("selectorText" in rule) found.push(rule as CSSStyleRule)
  }
  return found
}

describe("自動入力（autofill）の背景", () => {
  it(":-webkit-autofill と :autofill の両方に、文字色の固定と ring を落とさない box-shadow がある", async () => {
    await mount(<Input aria-label="名前" />, { width: 390 })
    const rules = allRules().filter((r) => r.selectorText.includes("autofill"))
    const withKind = (kind: string) =>
      rules.filter((r) => r.selectorText.includes(kind) && !r.selectorText.includes("data-variant"))
    for (const kind of [":-webkit-autofill", ":autofill"]) {
      const rule = withKind(kind).find((r) => r.style.getPropertyValue("box-shadow"))
      expect(rule, `${kind} の規則`).toBeTruthy()
      // 1 つのセレクタ列にまとめない（未対応の疑似クラスが 1 つでもあると規則全体が無効になるため）
      expect(rule!.selectorText, `${kind} は単独の規則`).not.toContain(",")
      const shadow = rule!.style.getPropertyValue("box-shadow")
      for (const v of ["--tw-inset-shadow", "--tw-ring-shadow", "--tw-ring-offset-shadow", "--tw-shadow"]) {
        expect(shadow, `${kind} の box-shadow に ${v}`).toContain(v)
      }
      expect(rule!.style.getPropertyValue("--tw-inset-shadow")).toMatch(/inset 0(px)? 0(px)? 0(px)? 1000px/)
      expect(rule!.style.getPropertyValue("-webkit-text-fill-color")).toBe("var(--Text-High-Emphasis)")
    }
  })

  it("inline variant は面を塗らない（--tw-inset-shadow を打ち消す）", async () => {
    await mount(<Input variant="inline" aria-label="タイトル" />, { width: 390 })
    const inline = allRules().filter((r) => r.selectorText.includes("autofill") && r.selectorText.includes("data-variant"))
    expect(inline.length).toBeGreaterThanOrEqual(2)
    for (const r of inline) {
      expect(r.style.getPropertyValue("--tw-inset-shadow").replace(/\s+/g, " ")).toMatch(/^0(px)? 0(px)? #0000|transparent/)
    }
  })

  it("前提: Tailwind の ring は box-shadow の先頭に --tw-inset-shadow を含む（塗りつぶしと ring が同居できる）", async () => {
    await mount(<Input aria-label="名前" />, { width: 390 })
    // Chromium は CSS の入れ子を保つ: `.focus-visible\:ring-\[3px\] { &:focus-visible { ... } }`
    const ring = allRules().find(
      (r) =>
        r.selectorText === "&:focus-visible" &&
        (r.parentRule as CSSStyleRule | null)?.selectorText === ".focus-visible\\:ring-\\[3px\\]",
    )
    expect(ring, "focus-visible:ring-[3px] の規則").toBeTruthy()
    expect(ring!.style.getPropertyValue("box-shadow")).toContain("--tw-inset-shadow")
  })
})
