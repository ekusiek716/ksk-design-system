/**
 * @vitest-environment jsdom
 *
 * MultiSelect の検索欄は大文字小文字しか吸収していなかった（toLowerCase().includes）。
 * Combobox と同じ照合（src/lib/text-match.ts）に揃え、全角・半角とひらがな・カタカナを区別しない。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { fireEvent, getByRole, queryAllByRole } from "@testing-library/dom"
import "@testing-library/jest-dom/vitest"
import { afterEach, describe, expect, it } from "vitest"
import { MultiSelect, type MultiSelectOption } from "../src/components/ui/multi-select"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
// Radix ScrollArea が使う。jsdom には無いので何もしない実装を置く
;(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const options: MultiSelectOption[] = [
  { value: "tokyo", label: "トウキョウ支店" },
  { value: "osaka", label: "Osaka Office" },
  { value: "plan", label: "ＰＬＡＮ１００" },
  { value: "ichigaya", label: "市ケ谷" },
]

let root: Root | null = null
let host: HTMLDivElement | null = null

afterEach(() => {
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

function openSearch() {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root!.render(<MultiSelect options={options} value={[]} onChange={() => {}} searchPlaceholder="検索" />))
  act(() => {
    fireEvent.click(host!.querySelector('[data-slot="multi-select-trigger"]')!)
  })
  return document.body.querySelector<HTMLInputElement>('input[placeholder="検索"]')!
}

function type(input: HTMLElement, text: string) {
  act(() => {
    fireEvent.change(input, { target: { value: text } })
  })
}

const labels = () => queryAllByRole(document.body, "option").map((o) => o.textContent)

describe("MultiSelect の絞り込み", () => {
  it("ひらがなで打ってもカタカナの候補に当たる", () => {
    const search = openSearch()
    type(search, "とうきょう")
    expect(labels()).toEqual(["トウキョウ支店"])
  })

  it("半角で打っても全角の候補に当たる（plan100 → ＰＬＡＮ１００）", () => {
    const search = openSearch()
    type(search, "plan100")
    expect(labels()).toEqual(["ＰＬＡＮ１００"])
  })

  it("全角で打っても半角の候補に当たり、大文字小文字も区別しない（ＯＳＡＫＡ）", () => {
    const search = openSearch()
    type(search, "ＯＳＡＫＡ")
    expect(labels()).toEqual(["Osaka Office"])
  })

  it("漢字に挟まれた ヶ / ケ を同一視する（市ヶ谷 → 市ケ谷）", () => {
    const search = openSearch()
    type(search, "市ヶ谷")
    expect(labels()).toEqual(["市ケ谷"])
  })

  it("前後の空白は無視する。空にすると全件に戻る", () => {
    const search = openSearch()
    type(search, "  osaka ")
    expect(labels()).toEqual(["Osaka Office"])
    type(search, "")
    expect(labels()).toHaveLength(4)
  })

  it("当たる候補が無ければ空表示（listbox に option が無い）", () => {
    const search = openSearch()
    type(search, "名古屋")
    expect(labels()).toEqual([])
    expect(getByRole(document.body, "listbox")).toBeInTheDocument()
  })
})
