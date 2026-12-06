/**
 * @vitest-environment jsdom
 *
 * native StatusActionBadge（押せるバッジ）は、loading 中も押せていた。
 *
 * Web 版は `disabled={disabled || loading}` で読み込み中の押下を止めるが、native 版は
 * 読み上げに busy を伝えるだけで Pressable を止めておらず、再試行・同期の処理中に
 * もう一度押すと onPress がもう一度呼ばれた（二重送信）。
 *
 * loading の間は押下を止め、読み上げにも「使用不可」を伝える（Web 版と同じ）。
 * state="syncing" は従来どおり押せる（Web 版も syncing では止めない。表示中の同期の
 * 進み具合を開く等に使える）。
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
vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import { StatusActionBadge } from "../src/native/components/StatusActionBadge"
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
  return container.querySelector<HTMLElement>('[role="button"]')!
}

function press(el: HTMLElement) {
  act(() => {
    el.click()
  })
}

describe("native StatusActionBadge: 読み込み中の押下", () => {
  it("loading 中は押しても onPress を呼ばない", () => {
    const onPress = vi.fn()
    const button = render(<StatusActionBadge label="未同期" state="warning" loading onPress={onPress} />)
    press(button)
    expect(onPress).not.toHaveBeenCalled()
  })

  it("loading 中は読み上げに使用不可と処理中を伝える", () => {
    const button = render(<StatusActionBadge label="未同期" state="warning" loading onPress={() => {}} />)
    expect(button.getAttribute("aria-disabled")).toBe("true")
    expect(button.getAttribute("aria-busy")).toBe("true")
  })

  it("loading が終われば押せる（従来どおり）", () => {
    const onPress = vi.fn()
    render(<StatusActionBadge label="未同期" state="warning" loading onPress={onPress} />)
    const button = render(<StatusActionBadge label="未同期" state="warning" loading={false} onPress={onPress} />)
    press(button)
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(button.getAttribute("aria-disabled")).not.toBe("true")
  })

  it("state=\"syncing\" は従来どおり押せる（Web 版と同じ）", () => {
    const onPress = vi.fn()
    const button = render(<StatusActionBadge label="同期中" state="syncing" onPress={onPress} />)
    press(button)
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(button.getAttribute("aria-busy")).toBe("true")
  })

  it("呼び出し側の disabled も従来どおり効く", () => {
    const onPress = vi.fn()
    const button = render(<StatusActionBadge label="未同期" disabled onPress={onPress} />)
    press(button)
    expect(onPress).not.toHaveBeenCalled()
    expect(button.getAttribute("aria-disabled")).toBe("true")
  })

  it("disabled={false} を明示しても loading 中は押せない", () => {
    const onPress = vi.fn()
    const button = render(<StatusActionBadge label="未同期" loading disabled={false} onPress={onPress} />)
    press(button)
    expect(onPress).not.toHaveBeenCalled()
  })
})
