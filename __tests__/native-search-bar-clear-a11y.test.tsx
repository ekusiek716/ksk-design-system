/**
 * @vitest-environment jsdom
 *
 * native SearchBar の「×」（入力を消すボタン）は role も読み上げ名も持たず、
 * スクリーンリーダーでは「×」という文字としてしか読まれなかった（ボタンだと分からない）。
 * Chip の削除ボタン（#311 / #808）と同じく、部品側が既定の role と名前を持つことを固定する。
 *
 * react-native を react-native-web に差し替えて実物の DOM で確かめる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.hoisted(() => {
  // react-native-web の AccessibilityInfo / Dimensions が読み込み時に参照する。
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
})
vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import { SearchBar } from "../src/native/components/SearchBar"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let container: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
})

function render(node: React.ReactElement) {
  act(() => {
    root.render(<ThemeProvider>{node}</ThemeProvider>)
  })
}

const buttons = () => Array.from(container.querySelectorAll<HTMLElement>('[role="button"]'))

describe("native SearchBar の読み上げ（消去ボタン・飾りの絵文字）", () => {
  it("入力があるとき、ボタンとして名前付きで読み上げられる", () => {
    render(<SearchBar value="りんご" onChange={() => {}} />)
    const found = buttons()
    expect(found).toHaveLength(1)
    expect(found[0].getAttribute("aria-label")).toBe("入力をクリア")
  })

  it("入力が空のときは出さない", () => {
    render(<SearchBar value="" onChange={() => {}} />)
    expect(buttons()).toHaveLength(0)
  })

  it("押すと空文字で onChange し、onClear を呼ぶ", () => {
    const onChange = vi.fn()
    const onClear = vi.fn()
    render(<SearchBar value="りんご" onChange={onChange} onClear={onClear} />)
    act(() => {
      buttons()[0].click()
    })
    expect(onChange).toHaveBeenCalledWith("")
    expect(onClear).toHaveBeenCalledTimes(1)
  })

  it("飾りの虫眼鏡は読み上げから隠す（入力欄の前で「虫眼鏡」と読まれない）", () => {
    render(<SearchBar value="" onChange={() => {}} />)
    const glyph = Array.from(container.querySelectorAll<HTMLElement>("*")).find(
      (el) => el.children.length === 0 && el.textContent === "🔍",
    )!
    expect(glyph.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it("検索欄そのものの読み上げ名は変えない（呼び出し側の accessibilityLabel が入力欄に付く）", () => {
    render(<SearchBar value="りんご" onChange={() => {}} accessibilityLabel="商品を検索" />)
    const input = container.querySelector("input")!
    expect(input.getAttribute("aria-label")).toBe("商品を検索")
    expect(buttons()[0].getAttribute("aria-label")).toBe("入力をクリア")
  })
})
