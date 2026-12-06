/**
 * @vitest-environment jsdom
 *
 * native SimplePagination の「‹」「›」のボタンは、role も名前も無かった。
 * そのため読み上げでは「‹」「›」の記号（または名前の無い要素）として扱われ、
 * 前後のページへ送るボタンだと伝わらなかった（2 回目のバグ狩りから引き継ぎ）。
 * role="button" と、Web の SimplePagination の既定文言と同じ名前（「前へ」「次へ」）を部品が持つ。
 * 端のページで押せないことは無効の状態で伝わる。
 *
 * react-native は react-native-web に差し替えて実物の DOM で確かめる。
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
vi.mock("react-native", async () => vi.importActual<Record<string, unknown>>("react-native-web"))

import { SimplePagination } from "../src/native/components/SimplePagination"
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
  act(() => root.unmount())
  container.remove()
})

function render(ui: React.ReactElement) {
  act(() => root.render(<ThemeProvider>{ui}</ThemeProvider>))
}

const byName = (name: string) =>
  container.querySelector<HTMLElement>(`[role="button"][aria-label="${name}"]`)

describe("native SimplePagination の読み上げ", () => {
  it("前後のボタンは「前へ」「次へ」という名前のボタンとして読まれ、押すとそのページへ送る", () => {
    const onChange = vi.fn()
    render(<SimplePagination page={3} total={10} onChange={onChange} />)
    expect(container.querySelectorAll('[role="button"]')).toHaveLength(2)
    const prev = byName("前へ")
    const next = byName("次へ")
    expect(prev).not.toBeNull()
    expect(next).not.toBeNull()
    expect(prev!.getAttribute("aria-disabled")).toBeNull()
    expect(next!.getAttribute("aria-disabled")).toBeNull()
    act(() => prev!.click())
    expect(onChange).toHaveBeenLastCalledWith(2)
    act(() => next!.click())
    expect(onChange).toHaveBeenLastCalledWith(4)
  })

  it("最初のページでは「前へ」だけ、最後のページでは「次へ」だけが押せないことが伝わる", () => {
    render(<SimplePagination page={1} total={5} onChange={() => {}} />)
    expect(byName("前へ")!.getAttribute("aria-disabled")).toBe("true")
    expect(byName("次へ")!.getAttribute("aria-disabled")).toBeNull()
    render(<SimplePagination page={5} total={5} onChange={() => {}} />)
    expect(byName("前へ")!.getAttribute("aria-disabled")).toBeNull()
    expect(byName("次へ")!.getAttribute("aria-disabled")).toBe("true")
  })

  it("1 ページしかないときは前後とも押せず、押しても onChange は走らない", () => {
    const onChange = vi.fn()
    render(<SimplePagination page={1} total={1} onChange={onChange} />)
    expect(byName("前へ")!.getAttribute("aria-disabled")).toBe("true")
    expect(byName("次へ")!.getAttribute("aria-disabled")).toBe("true")
    act(() => {
      byName("前へ")!.click()
      byName("次へ")!.click()
    })
    expect(onChange).not.toHaveBeenCalled()
  })
})
