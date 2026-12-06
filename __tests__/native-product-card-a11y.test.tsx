/**
 * @vitest-environment jsdom
 *
 * native ProductCard は onPress を渡すと Pressable で包むが、role も状態も無かった。
 * そのため押せるカードがボタンと読まれず、売り切れ（soldOut）で押せないことも
 * 読み上げで伝わらなかった（押しても何も起きない理由が分からない）。
 * 押せるときだけ role="button" を持ち、売り切れは無効の状態（accessibilityState.disabled と
 * Web ビルドの aria-disabled）で伝える。押せないカードは今までどおりただの表示。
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

import { ProductCard } from "../src/native/components/ProductCard"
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

const button = () => container.querySelector<HTMLElement>('[role="button"]')

describe("native ProductCard の読み上げ", () => {
  it("押せるカードはボタンとして読まれ、押すと onPress が走る", () => {
    const onPress = vi.fn()
    render(<ProductCard title="木のスツール" price={3980} onPress={onPress} />)
    expect(button()).not.toBeNull()
    expect(button()!.textContent).toContain("木のスツール")
    expect(button()!.getAttribute("aria-disabled")).toBeNull()
    act(() => button()!.click())
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it("売り切れのカードは押せないことが読み上げで伝わり、押しても onPress は走らない", () => {
    const onPress = vi.fn()
    render(<ProductCard title="木のスツール" price={3980} soldOut onPress={onPress} />)
    expect(button()).not.toBeNull()
    expect(button()!.getAttribute("aria-disabled")).toBe("true")
    expect(button()!.textContent).toContain("売り切れ")
    act(() => button()!.click())
    expect(onPress).not.toHaveBeenCalled()
  })

  it("onPress が無いカードはただの表示で、ボタンの役割を持たない", () => {
    render(<ProductCard title="木のスツール" price={3980} soldOut />)
    expect(button()).toBeNull()
    expect(container.textContent).toContain("木のスツール")
  })
})
