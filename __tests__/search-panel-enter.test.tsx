/**
 * @vitest-environment jsdom
 *
 * SearchPanel: 検索条件のテキスト入力欄で Enter を押したら onSearch を呼ぶ（既定）。
 * IME の変換確定の Enter・defaultPrevented・修飾キー付き・textarea・checkbox では呼ばない。
 * submitOnEnter={false} で外せる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { fireEvent } from "@testing-library/dom"
import { createPortal } from "react-dom"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SearchPanel } from "../src/components/patterns/admin/search-panel"
import { NumberInput } from "../src/components/ui/number-input"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | null = null
let host: HTMLDivElement | null = null

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
  act(() => root?.unmount())
  host?.remove()
  root = null
  host = null
})

function mount(props: Partial<React.ComponentProps<typeof SearchPanel>> = {}) {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  act(() =>
    root!.render(
      <SearchPanel {...props}>
        <input aria-label="キーワード" />
        <input aria-label="メール" type="email" />
        <input aria-label="対象" type="checkbox" />
        <textarea aria-label="備考" />
        <input aria-label="展開中" role="combobox" aria-expanded="true" />
      </SearchPanel>,
    ),
  )
  return host
}

const field = (label: string) => host!.querySelector<HTMLElement>(`[aria-label="${label}"]`)!

function enter(el: Element, init: KeyboardEventInit & { keyCode?: number } = {}) {
  let notPrevented = true
  act(() => {
    notPrevented = fireEvent.keyDown(el, { key: "Enter", ...init })
  })
  // onSearch は Enter の次のタスクで呼ぶ（NumberInput の確定を待つため）
  act(() => {
    vi.runAllTimers()
  })
  return notPrevented
}

describe("SearchPanel: Enter で検索", () => {
  it("テキスト入力欄の Enter で onSearch を 1 回呼ぶ", () => {
    const onSearch = vi.fn()
    mount({ onSearch })
    enter(field("キーワード"))
    enter(field("メール"))
    expect(onSearch).toHaveBeenCalledTimes(2)
  })

  it("IME の変換確定の Enter（isComposing / keyCode 229）では呼ばない", () => {
    const onSearch = vi.fn()
    mount({ onSearch })
    enter(field("キーワード"), { isComposing: true })
    enter(field("キーワード"), { keyCode: 229 })
    expect(onSearch).not.toHaveBeenCalled()
  })

  it("入力欄の onKeyDown が preventDefault した Enter では呼ばない", () => {
    const onSearch = vi.fn()
    host = document.createElement("div")
    document.body.appendChild(host)
    root = createRoot(host)
    act(() =>
      root!.render(
        <SearchPanel onSearch={onSearch}>
          <input aria-label="キーワード" onKeyDown={(e) => e.preventDefault()} />
        </SearchPanel>,
      ),
    )
    enter(field("キーワード"))
    expect(onSearch).not.toHaveBeenCalled()
  })

  it("SearchPanel 自身の onKeyDown も呼び、そこで preventDefault した Enter では検索しない", () => {
    const onSearch = vi.fn()
    const onKeyDown = vi.fn((e: React.KeyboardEvent) => e.preventDefault())
    mount({ onSearch, onKeyDown })
    enter(field("キーワード"))
    expect(onKeyDown).toHaveBeenCalledTimes(1)
    expect(onSearch).not.toHaveBeenCalled()
  })

  it("修飾キー付きの Enter・Enter 以外のキーでは呼ばない", () => {
    const onSearch = vi.fn()
    mount({ onSearch })
    enter(field("キーワード"), { shiftKey: true })
    enter(field("キーワード"), { ctrlKey: true })
    enter(field("キーワード"), { metaKey: true })
    act(() => {
      fireEvent.keyDown(field("キーワード"), { key: "a" })
    })
    expect(onSearch).not.toHaveBeenCalled()
  })

  it("textarea・checkbox・候補を開いている入力欄の Enter では呼ばない", () => {
    const onSearch = vi.fn()
    mount({ onSearch })
    enter(field("備考"))
    enter(field("対象"))
    enter(field("展開中"))
    expect(onSearch).not.toHaveBeenCalled()
  })

  it("検索ボタンを Enter で押しても二重に呼ばない（ボタンの click だけ）", () => {
    const onSearch = vi.fn()
    mount({ onSearch })
    const button = host!.querySelector<HTMLButtonElement>("button:last-of-type")!
    enter(button)
    expect(onSearch).not.toHaveBeenCalled()
    act(() => button.click())
    expect(onSearch).toHaveBeenCalledTimes(1)
  })

  it("submitOnEnter={false} なら Enter では検索しない（ボタンは従来どおり）", () => {
    const onSearch = vi.fn()
    mount({ onSearch, submitOnEnter: false })
    enter(field("キーワード"))
    expect(onSearch).not.toHaveBeenCalled()
    act(() => host!.querySelector<HTMLButtonElement>("button:last-of-type")!.click())
    expect(onSearch).toHaveBeenCalledTimes(1)
  })

  it("onSearch は Enter のイベントの外（次のタスク）で呼ぶ", () => {
    const onSearch = vi.fn()
    mount({ onSearch })
    act(() => {
      fireEvent.keyDown(field("キーワード"), { key: "Enter" })
    })
    expect(onSearch).not.toHaveBeenCalled()
    act(() => {
      vi.runAllTimers()
    })
    expect(onSearch).toHaveBeenCalledTimes(1)
  })

  it("Enter を連打しても、次のタスクで 1 回だけ呼ぶ", () => {
    const onSearch = vi.fn()
    mount({ onSearch })
    act(() => {
      fireEvent.keyDown(field("キーワード"), { key: "Enter" })
      fireEvent.keyDown(field("キーワード"), { key: "Enter" })
    })
    act(() => {
      vi.runAllTimers()
    })
    expect(onSearch).toHaveBeenCalledTimes(1)
  })

  it("unmount した後は呼ばない", () => {
    const onSearch = vi.fn()
    mount({ onSearch })
    act(() => {
      fireEvent.keyDown(field("キーワード"), { key: "Enter" })
    })
    act(() => root!.unmount())
    root = null
    vi.runAllTimers()
    expect(onSearch).not.toHaveBeenCalled()
  })

  it("Portal の中の入力欄（DOM 上は SearchPanel の外）の Enter では呼ばない", () => {
    const onSearch = vi.fn()
    const outside = document.createElement("div")
    document.body.appendChild(outside)
    host = document.createElement("div")
    document.body.appendChild(host)
    root = createRoot(host)
    act(() =>
      root!.render(
        <SearchPanel onSearch={onSearch}>
          <input aria-label="キーワード" />
          {createPortal(<input aria-label="ポップオーバー内" />, outside)}
        </SearchPanel>,
      ),
    )
    const portalInput = outside.querySelector<HTMLInputElement>("input")!
    act(() => {
      fireEvent.keyDown(portalInput, { key: "Enter" })
    })
    act(() => {
      vi.runAllTimers()
    })
    expect(onSearch).not.toHaveBeenCalled()
    outside.remove()
  })

  it("NumberInput で Enter を押して値を確定したら、確定後の値で検索する（古い値で検索しない）", () => {
    const searched: number[] = []
    function Harness() {
      const [min, setMin] = React.useState(0)
      return (
        <SearchPanel onSearch={() => searched.push(min)}>
          <NumberInput aria-label="下限価格" value={min} onChange={setMin} />
        </SearchPanel>
      )
    }
    host = document.createElement("div")
    document.body.appendChild(host)
    root = createRoot(host)
    act(() => root!.render(<Harness />))
    const input = host.querySelector<HTMLInputElement>('[aria-label="下限価格"]')!
    act(() => input.focus())
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
    act(() => {
      setValue.call(input, "500")
      input.dispatchEvent(new Event("input", { bubbles: true }))
    })
    enter(input)
    expect(searched).toEqual([500])
  })

  it("onSearch が無くても Enter で落ちない", () => {
    mount()
    expect(() => enter(field("キーワード"))).not.toThrow()
  })
})
