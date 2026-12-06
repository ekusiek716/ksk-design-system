/**
 * @vitest-environment jsdom
 *
 * native FileUpload（ファイル選択を起動するタッチ領域）の読み上げ。
 *
 * Pressable に role も名前も無かったため、
 * - ボタンと読まれない（押せる領域だと伝わらない）
 * - 名前が中の文字の連結になり、飾りの絵文字「📤」まで読まれる（iOS では「送信トレイ」等）
 * - Web ビルド（react-native-web）では、無効でも aria-disabled が出ない
 *   （react-native-web 0.21 は disabled / accessibilityState を aria-* に変換しない。issue #808）
 * DS の他のタッチ領域（CheckboxCard・StatusActionBadge）と同じく、role="button"・名前は title・
 * 補足は description（accessibilityHint）・無効の状態を部品が持ち、絵文字は読み上げから外す。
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

import { FileUpload } from "../src/native/components/FileUpload"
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

function trigger(): HTMLElement {
  const el = container.querySelector<HTMLElement>('[role="button"]')
  if (!el) throw new Error('role="button" の要素が無い')
  return el
}

describe("native FileUpload の読み上げ", () => {
  it("ボタンとして読まれ、名前は title（既定「ファイルを選択」）", () => {
    render(<FileUpload onPress={() => {}} />)
    expect(trigger().getAttribute("aria-label")).toBe("ファイルを選択")
  })

  it("渡した title が名前になる", () => {
    render(<FileUpload title="写真を選ぶ" description="JPEG / PNG" onPress={() => {}} />)
    expect(trigger().getAttribute("aria-label")).toBe("写真を選ぶ")
  })

  it("飾りの絵文字は読み上げから外す", () => {
    render(<FileUpload onPress={() => {}} />)
    const emoji = Array.from(container.querySelectorAll<HTMLElement>("*")).find(
      (el) => el.children.length === 0 && el.textContent === "📤"
    )
    expect(emoji).toBeDefined()
    expect(emoji!.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it("無効のとき aria-disabled を出し、押しても onPress を呼ばない", () => {
    const onPress = vi.fn()
    render(<FileUpload onPress={onPress} disabled />)
    expect(trigger().getAttribute("aria-disabled")).toBe("true")
    act(() => trigger().click())
    expect(onPress).not.toHaveBeenCalled()
  })

  it("有効のときは aria-disabled を出さず、押すと onPress を呼ぶ", () => {
    const onPress = vi.fn()
    render(<FileUpload onPress={onPress} />)
    expect(trigger().hasAttribute("aria-disabled")).toBe(false)
    act(() => trigger().click())
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it("title と description は画面に文字として出る（見た目は変えない）", () => {
    render(<FileUpload title="写真を選ぶ" description="JPEG / PNG" onPress={() => {}} />)
    expect(container.textContent).toContain("写真を選ぶ")
    expect(container.textContent).toContain("JPEG / PNG")
  })
})
