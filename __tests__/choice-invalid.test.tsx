/** @vitest-environment jsdom */
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { CheckboxGroup, CheckboxGroupItem } from "../src/components/ui/checkbox-group"
import { RadioGroup, RadioGroupItem } from "../src/components/ui/radio-group"

// グループがエラーのとき、未選択の選択肢の枠を赤くする。
// グループ → 子へは context で渡し、子の描画は読み上げに出ない data-invalid だけ。
// aria-invalid を子に重複して付けると、選択肢ごとに「無効」と読まれてしまう。
function host(ui: React.ReactElement) {
  const el = document.createElement("div")
  el.innerHTML = renderToStaticMarkup(ui)
  return el
}

describe("CheckboxGroup: エラー時の選択肢", () => {
  const group = (error?: string) => (
    <CheckboxGroup label="規約" error={error}>
      <CheckboxGroupItem>A</CheckboxGroupItem>
      <CheckboxGroupItem defaultChecked>B</CheckboxGroupItem>
    </CheckboxGroup>
  )

  it("error があると、全ての選択肢に data-invalid が付く。aria-invalid は fieldset だけ", () => {
    const el = host(group("1つ以上選んでください"))
    const boxes = el.querySelectorAll('[role="checkbox"]')
    expect(boxes).toHaveLength(2)
    boxes.forEach((box) => {
      expect(box.hasAttribute("data-invalid")).toBe(true)
      expect(box.hasAttribute("aria-invalid")).toBe(false)
    })
    expect(el.querySelector("fieldset")!.getAttribute("aria-invalid")).toBe("true")
  })

  it("error が無ければ data-invalid は付かない", () => {
    const el = host(group())
    el.querySelectorAll('[role="checkbox"]').forEach((box) => {
      expect(box.hasAttribute("data-invalid")).toBe(false)
    })
  })

  it("赤枠の class は「未選択」「フォーカス中でない」ときだけ border を Caution にする", () => {
    const box = host(group("x")).querySelector('[role="checkbox"]')!
    expect(box.className).toContain(
      "data-[invalid]:data-[state=unchecked]:not-focus-visible:border-[var(--Border-Caution)]",
    )
  })
})

describe("RadioGroup: エラー時の選択肢", () => {
  const group = (props: React.ComponentProps<typeof RadioGroup>) => (
    <RadioGroup aria-label="配送" {...props}>
      <RadioGroupItem value="a">A</RadioGroupItem>
      <RadioGroupItem value="b">B</RadioGroupItem>
    </RadioGroup>
  )

  it("invalid のとき、グループに aria-invalid、選択肢には data-invalid だけが付く", () => {
    const el = host(group({ invalid: true }))
    expect(el.querySelector('[role="radiogroup"]')!.getAttribute("aria-invalid")).toBe("true")
    el.querySelectorAll('[role="radio"]').forEach((radio) => {
      expect(radio.hasAttribute("data-invalid")).toBe(true)
      expect(radio.hasAttribute("aria-invalid")).toBe(false)
    })
  })

  it("FormControl が付ける aria-invalid（呼び出し側）でも同じ表示になる", () => {
    const el = host(group({ "aria-invalid": true }))
    expect(el.querySelector('[role="radiogroup"]')!.getAttribute("aria-invalid")).toBe("true")
    expect(el.querySelector('[role="radio"]')!.hasAttribute("data-invalid")).toBe(true)
  })

  it("エラーでなければ aria-invalid も data-invalid も付かない", () => {
    const el = host(group({}))
    expect(el.querySelector('[role="radiogroup"]')!.hasAttribute("aria-invalid")).toBe(false)
    expect(el.querySelector('[role="radio"]')!.hasAttribute("data-invalid")).toBe(false)
  })

  it("invalid={false} でも、呼び出し側の aria-invalid=true は消えない（読み上げのエラーを落とさない）", () => {
    const el = host(group({ invalid: false, "aria-invalid": true }))
    expect(el.querySelector('[role="radiogroup"]')!.getAttribute("aria-invalid")).toBe("true")
    expect(el.querySelector('[role="radio"]')!.hasAttribute("data-invalid")).toBe(true)
  })

  it('aria-invalid="grammar" などの値は通し、赤枠（data-invalid）は付けない', () => {
    const el = host(group({ "aria-invalid": "grammar" }))
    expect(el.querySelector('[role="radiogroup"]')!.getAttribute("aria-invalid")).toBe("grammar")
    expect(el.querySelector('[role="radio"]')!.hasAttribute("data-invalid")).toBe(false)
  })

  it("card 行にも data-invalid と赤枠の class が付く", () => {
    const el = host(group({ invalid: true, variant: "card" }))
    const row = el.querySelector('[data-slot="radio-group-card"]')!
    expect(row.hasAttribute("data-invalid")).toBe(true)
    expect(row.hasAttribute("aria-invalid")).toBe(false)
    expect(row.className).toContain("not-focus-visible:border-[var(--Border-Caution)]")
  })

  it("ラベル内包の行（description 付き）でも data-invalid が付く", () => {
    const el = host(
      <RadioGroup invalid aria-label="x">
        <RadioGroupItem value="a" description="補足">A</RadioGroupItem>
      </RadioGroup>,
    )
    expect(el.querySelector('[role="radio"]')!.hasAttribute("data-invalid")).toBe(true)
  })
})
