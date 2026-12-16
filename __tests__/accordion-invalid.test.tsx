/**
 * @vitest-environment jsdom
 *
 * Accordion を閉じたまま中の入力がエラーになると、送信しても気付けない。
 * `invalid` で、見出しに警告の印と読み上げ用の「エラーあり」を出す。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../src/components/ui/accordion"
import { KskLabelsProvider } from "../src/components/ui/ksk-labels"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

function Sample({
  itemInvalid,
  triggerInvalid,
  invalidLabel,
}: {
  itemInvalid?: boolean
  triggerInvalid?: boolean
  invalidLabel?: string
}) {
  return (
    <Accordion type="multiple">
      <AccordionItem value="profile" invalid={itemInvalid}>
        <AccordionTrigger invalid={triggerInvalid} invalidLabel={invalidLabel}>プロフィール</AccordionTrigger>
        <AccordionContent>
          <input aria-label="名前" />
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="other">
        <AccordionTrigger>その他</AccordionTrigger>
        <AccordionContent>本文</AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}

const trigger = (name: string) =>
  Array.from(container.querySelectorAll<HTMLButtonElement>('[data-slot="accordion-trigger"]')).find((b) =>
    b.textContent?.startsWith(name),
  )!
const mark = (el: HTMLElement) => el.querySelector('[data-slot="accordion-invalid"]')

describe("Accordion invalid", () => {
  it("閉じたままでも、見出しに警告の印と「エラーあり」が出る", () => {
    act(() => root.render(<Sample itemInvalid />))
    const t = trigger("プロフィール")
    expect(t.getAttribute("aria-expanded")).toBe("false")
    expect(mark(t)).not.toBeNull()
    // 印は装飾（読み上げは sr-only の語が担う）
    const icon = mark(t)!.querySelector("svg")!
    expect(icon.getAttribute("aria-hidden")).toBe("true")
    const sr = mark(t)!.querySelector(".sr-only")!
    expect(sr.textContent?.trim()).toBe("エラーあり")
    expect(t.hasAttribute("data-invalid")).toBe(true)
  })

  it("見出しの読み上げ名に「エラーあり」が入り、語の間は空白で区切られる", () => {
    act(() => root.render(<Sample itemInvalid />))
    const t = trigger("プロフィール")
    expect(t.textContent).toBe("プロフィール エラーあり")
  })

  it("invalid でない見出しには何も足さない（印も data-invalid も無い）", () => {
    act(() => root.render(<Sample />))
    const t = trigger("プロフィール")
    expect(mark(t)).toBeNull()
    expect(t.hasAttribute("data-invalid")).toBe(false)
    expect(t.textContent).toBe("プロフィール")
    expect(mark(trigger("その他"))).toBeNull()
  })

  it("invalid の項目だけに出て、ほかの項目には出ない", () => {
    act(() => root.render(<Sample itemInvalid />))
    expect(mark(trigger("その他"))).toBeNull()
    expect(container.querySelectorAll('[data-slot="accordion-invalid"]')).toHaveLength(1)
  })

  it("AccordionItem の invalid が Item に data-invalid を付ける", () => {
    act(() => root.render(<Sample itemInvalid />))
    const items = container.querySelectorAll('[data-slot="accordion-item"]')
    expect(items[0].hasAttribute("data-invalid")).toBe(true)
    expect(items[1].hasAttribute("data-invalid")).toBe(false)
  })

  it("AccordionTrigger の invalid が Item の指定より優先される", () => {
    act(() => root.render(<Sample itemInvalid triggerInvalid={false} />))
    expect(mark(trigger("プロフィール"))).toBeNull()
    act(() => root.render(<Sample triggerInvalid />))
    expect(mark(trigger("プロフィール"))).not.toBeNull()
  })

  it("開閉しても印は残り、開いても閉じても同じ", () => {
    act(() => root.render(<Sample itemInvalid />))
    const t = trigger("プロフィール")
    act(() => t.click())
    expect(t.getAttribute("aria-expanded")).toBe("true")
    expect(mark(t)).not.toBeNull()
    act(() => t.click())
    expect(mark(t)).not.toBeNull()
  })

  it("KskLabelsProvider の文言（en・labels の差し替え）に従い、invalidLabel が最優先", () => {
    act(() =>
      root.render(
        <KskLabelsProvider locale="en">
          <Sample itemInvalid />
        </KskLabelsProvider>,
      ),
    )
    expect(trigger("プロフィール").textContent).toBe("プロフィール Has errors")
    act(() =>
      root.render(
        <KskLabelsProvider labels={{ accordionInvalid: "未入力あり" }}>
          <Sample itemInvalid />
        </KskLabelsProvider>,
      ),
    )
    expect(trigger("プロフィール").textContent).toBe("プロフィール 未入力あり")
    act(() => root.render(<Sample itemInvalid invalidLabel="要確認" />))
    expect(trigger("プロフィール").textContent).toBe("プロフィール 要確認")
  })

  it("印は見出しのすぐ後ろへ寄り（mr-auto）、矢印は右端のまま", () => {
    act(() => root.render(<Sample itemInvalid />))
    const t = trigger("プロフィール")
    const kids = Array.from(t.children)
    // [印][矢印]。文字は text ノード
    expect(kids[0].getAttribute("data-slot")).toBe("accordion-invalid")
    expect(kids[0].className).toContain("mr-auto")
    expect(kids[kids.length - 1].tagName.toLowerCase()).toBe("svg")
    expect(kids[kids.length - 1].getAttribute("class")).toContain("shrink-0")
  })

  it("印の色は semantic token（Object-Caution）。生の色を使わない", () => {
    act(() => root.render(<Sample itemInvalid />))
    const icon = mark(trigger("プロフィール"))!.querySelector("svg")!
    expect(icon.getAttribute("class")).toContain("text-[var(--Object-Caution)]")
    expect(icon.getAttribute("class")).not.toContain("Text-High-Emphasis")
  })

  it("invalid 未指定の出力は従来と変わらない（SSR のマークアップに印も data-invalid も出ない）", () => {
    const html = renderToStaticMarkup(
      <Accordion type="single" collapsible>
        <AccordionItem value="a">
          <AccordionTrigger>見出し</AccordionTrigger>
          <AccordionContent>本文</AccordionContent>
        </AccordionItem>
      </Accordion>,
    )
    expect(html).not.toContain("data-invalid")
    expect(html).not.toContain("accordion-invalid")
  })

  it("SSR でも invalid の印と語が出る", () => {
    const html = renderToStaticMarkup(
      <Accordion type="single" collapsible>
        <AccordionItem value="a" invalid>
          <AccordionTrigger>見出し</AccordionTrigger>
          <AccordionContent>本文</AccordionContent>
        </AccordionItem>
      </Accordion>,
    )
    expect(html).toContain("accordion-invalid")
    expect(html).toContain("エラーあり")
  })
})
