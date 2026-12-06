/**
 * @vitest-environment jsdom
 *
 * native AppHeader の onBack で出る戻るボタンは「‹」の記号だけで、role も名前も無かった。
 * 読み上げでは記号（または名前の無い要素）として扱われ、戻るボタンだと伝わらなかった。
 * native Breadcrumb の戻るボタンも role が無く、名前に「‹」の記号が混ざっていた。
 * どちらも role="button" と名前「戻る」（Breadcrumb は backLabel）を部品が持つ。
 * 「戻る」は Breadcrumb の backLabel の既定・Web の NavigationBar の既定文言（KskLabels の back）と同じ語。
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

import { AppHeader } from "../src/native/components/AppHeader"
import { Breadcrumb } from "../src/native/components/Breadcrumb"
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

const buttons = () => Array.from(container.querySelectorAll<HTMLElement>('[role="button"]'))

describe("native AppHeader の戻るボタンの読み上げ", () => {
  it("onBack の戻るボタンは「戻る」という名前のボタンとして読まれ、押すと onBack が走る", () => {
    const onBack = vi.fn()
    render(<AppHeader title="設定" onBack={onBack} />)
    expect(buttons()).toHaveLength(1)
    const back = buttons()[0]
    expect(back.getAttribute("aria-label")).toBe("戻る")
    act(() => back.click())
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it("leading を渡したときは、部品の戻るボタンを出さない（今までどおり）", () => {
    render(<AppHeader title="設定" onBack={() => {}} leading={<React.Fragment />} />)
    expect(buttons()).toHaveLength(0)
  })
})

describe("native Breadcrumb の戻るボタンの読み上げ", () => {
  it("戻るボタンはボタンとして読まれ、名前は backLabel だけ（「‹」の記号を含まない）", () => {
    const onBack = vi.fn()
    render(<Breadcrumb title="注文の詳細" onBack={onBack} />)
    expect(buttons()).toHaveLength(1)
    expect(buttons()[0].getAttribute("aria-label")).toBe("戻る")
    act(() => buttons()[0].click())
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it("backLabel を渡すと、その文字が名前になる", () => {
    render(<Breadcrumb title="Order" onBack={() => {}} backLabel="Back" />)
    expect(buttons()[0].getAttribute("aria-label")).toBe("Back")
  })

  it("onBack が無いときは戻るボタンを出さない", () => {
    render(<Breadcrumb title="注文の詳細" />)
    expect(buttons()).toHaveLength(0)
  })
})
