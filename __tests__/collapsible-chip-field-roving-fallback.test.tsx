/** @vitest-environment jsdom */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { CollapsibleChipField } from "../src/components/patterns/collapsible-chip-field"

/**
 * 選択中の値が options に無いとき（保存済みの古い値・選択肢の入れ替え等）は、畳むと
 * チップが 1 つも出ない手詰まりになるので全展開する作り。その展開中の radiogroup で、
 * roving tabindex が「選択中のチップ」を探して見つからず、全チップが tabIndex=-1 になっていた。
 * Tab でグループに一度も入れず、キーボードでは値を選び直せない。
 * 未選択のときと同じく、先頭のチップを Tab の止まり先にする。
 */
type K = "a" | "b" | "c"
const options: K[] = ["a", "b", "c"]
const base = {
  options,
  onSelect: () => undefined,
  getLabel: (k: K) => k.toUpperCase(),
  ariaLabel: "分類",
}
const host = (ui: React.ReactElement) => {
  const el = document.createElement("div")
  el.innerHTML = renderToStaticMarkup(ui)
  return el
}
const chips = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLButtonElement>('button[data-slot="chip"]'))
const tabbable = (el: HTMLElement) => chips(el).filter((chip) => chip.getAttribute("tabindex") === "0")

describe("CollapsibleChipField: 選択中の値が options に無いときの Tab の止まり先", () => {
  it("全展開した radiogroup の先頭のチップだけが tabIndex=0（Tab でグループに入れる）", () => {
    const el = host(<CollapsibleChipField<K> {...base} selected={"z" as K} />)
    expect(el.querySelector('[role="radiogroup"]')).not.toBeNull()
    expect(chips(el)).toHaveLength(3)
    expect(tabbable(el).map((chip) => chip.getAttribute("data-value"))).toEqual(["a"])
    // どれも選ばれていない
    expect(chips(el).every((chip) => chip.getAttribute("aria-checked") === "false")).toBe(true)
  })

  it("onClear があっても同じ（全展開・先頭が止まり先）", () => {
    const el = host(<CollapsibleChipField<K> {...base} selected={"z" as K} onClear={() => undefined} />)
    expect(tabbable(el).map((chip) => chip.getAttribute("data-value"))).toEqual(["a"])
  })

  it("alwaysExpanded でも同じ", () => {
    const el = host(<CollapsibleChipField<K> {...base} selected={"z" as K} alwaysExpanded />)
    expect(tabbable(el).map((chip) => chip.getAttribute("data-value"))).toEqual(["a"])
  })

  it("従来どおり: 未選択は先頭、選択ありの alwaysExpanded は選択中のチップが止まり先", () => {
    expect(tabbable(host(<CollapsibleChipField<K> {...base} selected="" />)).map((c) => c.getAttribute("data-value"))).toEqual(["a"])
    expect(tabbable(host(<CollapsibleChipField<K> {...base} selected={undefined} />)).map((c) => c.getAttribute("data-value"))).toEqual(["a"])
    expect(
      tabbable(host(<CollapsibleChipField<K> {...base} selected="b" alwaysExpanded />)).map((c) => c.getAttribute("data-value")),
    ).toEqual(["b"])
  })

  it("従来どおり: 選択中の値が options にあれば、その 1 チップに畳む（tabindex は付けない）", () => {
    const el = host(<CollapsibleChipField<K> {...base} selected="b" />)
    expect(el.querySelector('[role="radiogroup"]')).toBeNull()
    expect(chips(el).map((chip) => chip.getAttribute("data-value"))).toEqual(["b"])
    expect(chips(el)[0].hasAttribute("tabindex")).toBe(false)
  })
})

describe("CollapsibleChipField: 操作したあとの Tab の止まり先（従来どおりの確認と、選択肢が変わった場合）", () => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  let root: Root | undefined
  afterEach(() => {
    act(() => root?.unmount())
    root = undefined
    document.body.innerHTML = ""
    vi.unstubAllGlobals()
  })
  const mount = (ui: React.ReactElement) => {
    // 高さのアニメーションを止める（jsdom に matchMedia が無い）
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: true }))
    // jsdom に CSS.escape が無い（フォーカス移動のセレクタで使う）。値は英字だけなのでそのまま返す
    if (typeof globalThis.CSS?.escape !== "function") vi.stubGlobal("CSS", { escape: (s: string) => s })
    const el = document.createElement("div")
    document.body.append(el)
    root = createRoot(el)
    act(() => root!.render(ui))
    return el
  }
  const props = { onSelect: () => undefined, getLabel: (k: K) => k.toUpperCase(), ariaLabel: "分類", selected: "b" as K }

  it("選択中のチップを押して全展開したら、止まり先は選択中のチップだけ（従来どおり）", () => {
    const el = mount(<CollapsibleChipField<K> {...props} options={options} />)
    act(() => el.querySelector<HTMLButtonElement>('[data-value="b"]')!.click())
    expect(chips(el)).toHaveLength(3)
    expect(tabbable(el).map((chip) => chip.getAttribute("data-value"))).toEqual(["b"])
    expect(document.activeElement?.getAttribute("data-value")).toBe("b")
  })

  it("全展開中に選択中の値が options から外れても、先頭が止まり先になる", () => {
    const el = mount(<CollapsibleChipField<K> {...props} options={options} />)
    act(() => el.querySelector<HTMLButtonElement>('[data-value="b"]')!.click())
    act(() => root!.render(<CollapsibleChipField<K> {...props} options={["a", "c"]} />))
    expect(tabbable(el).map((chip) => chip.getAttribute("data-value"))).toEqual(["a"])
  })
})
