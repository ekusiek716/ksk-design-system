/**
 * @vitest-environment jsdom
 *
 * TimePicker の時・分の選択肢が、どれが選択中かを読み上げで伝える。
 *
 * 以前は選択中の時・分を背景色だけで示しており、読み上げでは「09、ボタン」
 * 「10、ボタン」と並ぶだけで、今の値がどれか・その数字が時なのか分なのかが
 * 伝わらなかった。選択肢に aria-pressed を付け、列ごとに見出し（「時」「分」）を
 * 名前に持つ group でまとめる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { computeAccessibleName } from "dom-accessibility-api"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import { TimePicker } from "../src/components/ui/time-picker"
import { KskLabelsProvider } from "../src/components/ui/ksk-labels"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLElement | null = null
let root: Root | null = null

beforeAll(() => {
  // jsdom は scrollIntoView を持たない（列を開いたとき選択中へスクロールする処理用）
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn()
  }
})

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  host = null
  root = null
  document.body.innerHTML = ""
})

function render(node: React.ReactElement) {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => {
    root!.render(node)
  })
}

function rerender(node: React.ReactElement) {
  act(() => {
    root!.render(node)
  })
}

function open() {
  const trigger = document.querySelector('[data-slot="time-picker-trigger"]') as HTMLElement | null
  if (!trigger) throw new Error("trigger not found")
  act(() => {
    trigger.click()
  })
}

function groups(): HTMLElement[] {
  const content = document.querySelector('[data-slot="popover-content"]')
  if (!content) throw new Error("popover not open")
  return Array.from(content.querySelectorAll<HTMLElement>('[role="group"]'))
}

function optionsIn(group: HTMLElement): HTMLButtonElement[] {
  return Array.from(group.querySelectorAll("button"))
}

function pressedTexts(group: HTMLElement): string[] {
  return optionsIn(group)
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent ?? "")
}

describe("TimePicker: 選択肢の読み上げ", () => {
  it("時・分の列は見出しを名前に持つ group になる", () => {
    render(<TimePicker value="09:30" />)
    open()
    const [hour, minute] = groups()
    expect(hour).toBeDefined()
    expect(minute).toBeDefined()
    expect(computeAccessibleName(hour)).toBe("時")
    expect(computeAccessibleName(minute)).toBe("分")
  })

  it("見出しは KskLabelsProvider の文言に従う", () => {
    render(
      <KskLabelsProvider locale="en">
        <TimePicker value="09:30" />
      </KskLabelsProvider>
    )
    open()
    const [hour, minute] = groups()
    expect(computeAccessibleName(hour)).toBe("Hour")
    expect(computeAccessibleName(minute)).toBe("Min")
  })

  it("すべての選択肢が aria-pressed を持ち、選択中の時・分だけ true", () => {
    render(<TimePicker value="09:30" minuteStep={15} />)
    open()
    const [hour, minute] = groups()
    for (const b of [...optionsIn(hour), ...optionsIn(minute)]) {
      expect(b.getAttribute("aria-pressed")).toMatch(/^(true|false)$/)
    }
    expect(pressedTexts(hour)).toEqual(["09"])
    expect(pressedTexts(minute)).toEqual(["30"])
  })

  it("値が変わると選択状態も追従する", () => {
    render(<TimePicker value="09:30" minuteStep={15} />)
    open()
    rerender(<TimePicker value="14:45" minuteStep={15} />)
    const [hour, minute] = groups()
    expect(pressedTexts(hour)).toEqual(["14"])
    expect(pressedTexts(minute)).toEqual(["45"])
  })

  it("見た目の選択表示（data-selected）と aria-pressed が一致する", () => {
    render(<TimePicker value="07:05" minuteStep={5} />)
    open()
    expect(groups()).toHaveLength(2)
    for (const g of groups()) {
      for (const b of optionsIn(g)) {
        expect(b.getAttribute("aria-pressed")).toBe(b.getAttribute("data-selected"))
      }
    }
  })
})
