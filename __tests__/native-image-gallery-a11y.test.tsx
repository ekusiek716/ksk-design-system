/**
 * @vitest-environment jsdom
 *
 * native ImageGallery の読み上げ。
 *
 * - サムネイル（押すと全画面の表示を開く）の Pressable に role も名前も無く、画像だけが中にあるため、
 *   読み上げでは名前の無い要素になり、押せることも何番目の画像かも伝わらなかった
 * - 全画面の表示の閉じるボタンは中身が「×」の文字だけで、role も名前も無く、
 *   ボタンと読まれず「×（かける）」と読まれていた（SearchBar の「×」#872 と同じ型）
 * 部品が role="button" と名前（「画像 1 / 3 を拡大」「閉じる」）を持つ。
 *
 * react-native は react-native-web に差し替え、Modal は visible のときだけ中身を描く div にして
 * 実物の DOM で確かめる。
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
vi.mock("react-native", async () => {
  const ReactModule = await import("react")
  const actual = await vi.importActual<Record<string, unknown>>("react-native-web")
  function Modal({ visible, children }: { visible?: boolean; children?: React.ReactNode }) {
    if (!visible) return null
    return ReactModule.createElement("div", { "data-rn-modal": "" }, children)
  }
  return { ...actual, Modal }
})

import { ImageGallery } from "../src/native/components/ImageGallery"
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

const images = [{ uri: "https://example.com/a.png" }, { uri: "https://example.com/b.png" }, { uri: "https://example.com/c.png" }]

function render() {
  act(() =>
    root.render(
      <ThemeProvider>
        <ImageGallery images={images} />
      </ThemeProvider>
    )
  )
}

const buttons = () => Array.from(container.querySelectorAll<HTMLElement>('[role="button"]'))
const modal = () => container.querySelector<HTMLElement>("[data-rn-modal]")

describe("native ImageGallery の読み上げ", () => {
  it("サムネイルはボタンとして読まれ、何番目の画像かが名前で分かる", () => {
    render()
    const thumbs = buttons()
    expect(thumbs.map((b) => b.getAttribute("aria-label"))).toEqual([
      "画像 1 / 3 を拡大",
      "画像 2 / 3 を拡大",
      "画像 3 / 3 を拡大",
    ])
  })

  it("全画面の閉じるボタンは「閉じる」という名前のボタンとして読まれ、押すと閉じる", () => {
    render()
    act(() => buttons()[1].click())
    expect(modal()).not.toBeNull()
    const close = modal()!.querySelector<HTMLElement>('[role="button"][aria-label="閉じる"]')
    expect(close).not.toBeNull()
    act(() => close!.click())
    expect(modal()).toBeNull()
  })

  it("閉じるボタンの「×」は名前にならない（ボタンの名前は「閉じる」）", () => {
    render()
    act(() => buttons()[0].click())
    const named = Array.from(modal()!.querySelectorAll<HTMLElement>("[aria-label]")).map((el) =>
      el.getAttribute("aria-label")
    )
    expect(named).not.toContain("×")
  })
})
