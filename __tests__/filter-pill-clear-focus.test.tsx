/**
 * @vitest-environment jsdom
 *
 * FilterPill のクリアボタン（×）は絞り込み中だけ出るので、キーボードで押すとボタンごと消え、
 * フォーカスが document.body へ落ちていた（Tab で続けて操作していた人は、ページの先頭からたどり直しになる）。
 * クリアした後は、同じピルのトリガー（Popover を開くボタン）へ移す。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { FilterPill } from "../src/components/patterns/filter-pill"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function Harness({
  clearMode = "sync",
  onClearSpy,
}: {
  clearMode?: "sync" | "ignore" | "deferred"
  onClearSpy?: () => void
}) {
  const [area, setArea] = React.useState<string | undefined>("東京")
  const [deferredClear, setDeferredClear] = React.useState(false)
  return (
    <>
      <FilterPill
        label="エリア"
        value={area}
        onClear={() => {
          onClearSpy?.()
          if (clearMode === "sync") setArea(undefined)
          if (clearMode === "deferred") setDeferredClear(true)
        }}
      >
        <p>中身</p>
      </FilterPill>
      <button type="button" onClick={() => setArea(undefined)}>
        すべて解除
      </button>
      {deferredClear && (
        <button type="button" onClick={() => setArea(undefined)}>
          確定
        </button>
      )}
    </>
  )
}

function trigger() {
  return host.querySelector<HTMLButtonElement>('[data-slot="filter-pill"] button[aria-haspopup="dialog"]')!
}

function clearButton() {
  return host.querySelector<HTMLButtonElement>('[data-slot="filter-pill"] button[aria-label="エリアをクリア"]')
}

function outsideButton(text: string) {
  return Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((b) => b.textContent === text)!
}

describe("FilterPill のクリア後のフォーカス", () => {
  it("キーボードでクリアすると、フォーカスがトリガーへ移る（body へ落ちない）", () => {
    act(() => root.render(<Harness />))
    const clear = clearButton()!
    act(() => clear.focus())
    act(() => clear.click())
    expect(clearButton()).toBeNull()
    expect(document.activeElement).toBe(trigger())
    expect(trigger().textContent).toBe("エリア")
  })

  it("マウスでクリアしたとき（フォーカスが × に無い）は、フォーカスを動かさない", () => {
    act(() => root.render(<Harness />))
    const outside = outsideButton("すべて解除")
    act(() => outside.focus())
    act(() => clearButton()!.click())
    expect(clearButton()).toBeNull()
    expect(document.activeElement).toBe(outside)
  })

  it("親が値を消さなかったときは、× にフォーカスが残る", () => {
    act(() => root.render(<Harness clearMode="ignore" />))
    const clear = clearButton()!
    act(() => clear.focus())
    act(() => clear.click())
    expect(clearButton()).toBe(clear)
    expect(document.activeElement).toBe(clear)
  })

  it("親が値を消さなかった後、別のボタンで解除しても、そのボタンからフォーカスを奪わない", () => {
    act(() => root.render(<Harness clearMode="ignore" />))
    const clear = clearButton()!
    act(() => clear.focus())
    act(() => clear.click())
    const outside = outsideButton("すべて解除")
    act(() => outside.focus())
    act(() => outside.click())
    expect(clearButton()).toBeNull()
    expect(document.activeElement).toBe(outside)
  })

  it("× を押した後に別の場所へ移ってから値が消えても、フォーカスを奪わない", () => {
    act(() => root.render(<Harness clearMode="deferred" />))
    const clear = clearButton()!
    act(() => clear.focus())
    act(() => clear.click())
    const confirm = outsideButton("確定")
    act(() => confirm.focus())
    act(() => confirm.click())
    expect(clearButton()).toBeNull()
    expect(document.activeElement).toBe(confirm)
  })
})
