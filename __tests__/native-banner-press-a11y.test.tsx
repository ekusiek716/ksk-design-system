/**
 * @vitest-environment jsdom
 *
 * native Banner は onPress を渡すと Pressable で包むが、role も名前も無かった。
 * そのため押せるバナーがボタンと読まれず、押せることが読み上げで伝わらなかった
 * （BannerCarousel の各バナーも同じ）。押せるときだけ role="button" を持ち、
 * 名前は「title、description」（空の項目は飛ばす）にする。押せないバナーは今までどおり
 * ただの表示で、role を付けない。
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

import { Banner } from "../src/native/components/Banner"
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

describe("native Banner の読み上げ", () => {
  it("押せるバナーはボタンとして読まれ、名前は「title、description」", () => {
    const onPress = vi.fn()
    render(<Banner title="春のセール" description="全品 10% OFF" onPress={onPress} />)
    expect(button()).not.toBeNull()
    expect(button()!.getAttribute("aria-label")).toBe("春のセール、全品 10% OFF")
    act(() => button()!.click())
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it("title だけのときは title が名前になる", () => {
    render(<Banner title="お知らせ" onPress={() => {}} />)
    expect(button()!.getAttribute("aria-label")).toBe("お知らせ")
  })

  it("description だけのときは description が名前になる", () => {
    render(<Banner description="詳しくはこちら" onPress={() => {}} />)
    expect(button()!.getAttribute("aria-label")).toBe("詳しくはこちら")
  })

  it("title も description も無い（画像だけの）押せるバナーは、ボタンだが名前を付けない", () => {
    render(<Banner image={{ uri: "https://example.com/a.png" }} onPress={() => {}} />)
    expect(button()).not.toBeNull()
    expect(button()!.hasAttribute("aria-label")).toBe(false)
  })

  it("押せないバナーにはボタンの役割を付けない（見た目・中身は今までどおり）", () => {
    render(<Banner title="春のセール" description="全品 10% OFF" />)
    expect(button()).toBeNull()
    expect(container.textContent).toContain("春のセール")
    expect(container.textContent).toContain("全品 10% OFF")
  })
})
