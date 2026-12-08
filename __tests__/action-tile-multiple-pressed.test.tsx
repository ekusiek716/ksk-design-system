/**
 * @vitest-environment jsdom
 *
 * selectionMode="multiple" の ActionTile は「トグルボタン」（issue #318 の JSDoc）。
 * トグルボタンは押されていない状態も aria-pressed="false" で伝える（WAI-ARIA の button パターン）。
 *
 * 未選択のタイルが aria-pressed を持たず、ただのボタンとして読まれていた。複数選択の
 * グリッドで選択を外すと「押されていない」ことが伝わらず、どのタイルが選べる項目かも分からない。
 * selectionMode 未指定（起動ボタンの集まり）は従来どおり、未選択に aria-pressed を付けない。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { ActionTile, QuickActionGrid } from "../src/components/patterns/quick-action-grid"

let container: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

function mount(ui: React.ReactElement) {
  act(() => root.render(ui))
}

function tile(label: string): HTMLButtonElement {
  const el = Array.from(container.querySelectorAll<HTMLButtonElement>('[data-slot="action-tile"]')).find(
    (t) => t.textContent?.includes(label),
  )
  expect(el, `タイル「${label}」が見つからない`).toBeDefined()
  return el!
}

function MultipleDemo() {
  const [values, setValues] = React.useState<string[]>(["通知"])
  const toggle = (v: string) => setValues((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]))
  return (
    <QuickActionGrid selectionMode="multiple" aria-label="設定">
      {["通知", "同期"].map((v) => (
        <ActionTile key={v} label={v} selected={values.includes(v)} onClick={() => toggle(v)} />
      ))}
    </QuickActionGrid>
  )
}

describe('selectionMode="multiple" の未選択タイルは aria-pressed="false"', () => {
  it("グリッド配下: 選択中は true、未選択は false", () => {
    mount(<MultipleDemo />)
    expect(tile("通知").getAttribute("aria-pressed")).toBe("true")
    expect(tile("同期").getAttribute("aria-pressed")).toBe("false")
  })

  it("選択を外すと aria-pressed が false になる（属性ごと消えない）", () => {
    mount(<MultipleDemo />)
    act(() => tile("通知").click())
    expect(tile("通知").getAttribute("aria-pressed")).toBe("false")
    act(() => tile("同期").click())
    expect(tile("同期").getAttribute("aria-pressed")).toBe("true")
  })

  it('タイル単体で selectionMode="multiple" を明示したときも同じ', () => {
    mount(<ActionTile label="単体" selectionMode="multiple" />)
    expect(tile("単体").getAttribute("aria-pressed")).toBe("false")
  })

  it("従来どおり: selectionMode 未指定の未選択タイルは aria-pressed を持たない", () => {
    mount(
      <QuickActionGrid>
        <ActionTile label="起動" />
        <ActionTile label="選択中" selected />
      </QuickActionGrid>,
    )
    expect(tile("起動").hasAttribute("aria-pressed")).toBe(false)
    expect(tile("選択中").getAttribute("aria-pressed")).toBe("true")
  })

  it('従来どおり: selectionMode="single" は aria-pressed を持たない（radio）', () => {
    mount(
      <QuickActionGrid selectionMode="single" aria-label="選択">
        <ActionTile label="a" selected />
        <ActionTile label="b" />
      </QuickActionGrid>,
    )
    expect(tile("a").hasAttribute("aria-pressed")).toBe(false)
    expect(tile("b").hasAttribute("aria-pressed")).toBe(false)
  })

  it("multiple の grid の中に入れ子にした未指定の grid のタイルは、文脈を引き継がない（未選択に付けない）", () => {
    mount(
      <QuickActionGrid selectionMode="multiple" aria-label="外側">
        <ActionTile label="外側" />
        <QuickActionGrid>
          <ActionTile label="内側" />
        </QuickActionGrid>
      </QuickActionGrid>,
    )
    expect(tile("外側").getAttribute("aria-pressed")).toBe("false")
    expect(tile("内側").hasAttribute("aria-pressed")).toBe(false)
  })

  it("呼び出し側が aria-pressed を明示したらそれが優先される", () => {
    mount(<ActionTile label="明示" selectionMode="multiple" aria-pressed="mixed" />)
    expect(tile("明示").getAttribute("aria-pressed")).toBe("mixed")
  })
})
