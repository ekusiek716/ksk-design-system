/**
 * @vitest-environment jsdom
 *
 * native の文字の書かれた押せる要素のうち、次の 3 つは Pressable に role が無かった。
 * 読み上げでは文字として読まれるだけで、押せること（ボタン）が伝わらなかった。
 * - ShareButtons の「共有」と extra のボタン → role="button"
 * - SectionHeader の action（「もっと見る ›」）→ role="button"。名前は action.label（飾りの「›」を読ませない）
 * - MenuDrawer の各項目 → role="button"。active（今いる画面）は選択中の状態で伝える
 *   （Web ビルドでは aria-current="page"。ナビゲーションの現在位置）
 *
 * Web ビルドでは role="button" の Pressable は本物の <button> になり、ブラウザが Enter・Space で
 * click を出す（jsdom は出さないので、<button> で描かれることを確かめる）。
 * Footer のリンクも同じく role が無いが、role="link" にすると react-native-web では
 * <div role="link"> になり、Enter で onPress が呼ばれなくなる（PressResponder がブラウザ任せにする）ため対象外。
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

import { MenuDrawer } from "../src/native/components/MenuDrawer"
import { SectionHeader } from "../src/native/components/SectionHeader"
import { ShareButtons } from "../src/native/components/ShareButtons"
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

const byRole = (role: string) => Array.from(document.body.querySelectorAll<HTMLElement>(`[role="${role}"]`))

describe("native ShareButtons の読み上げ", () => {
  it("「共有」と extra のボタンはボタンとして読まれ、押すとそれぞれの処理が走る", () => {
    const onPress = vi.fn()
    render(<ShareButtons message="見てね" extra={[{ label: "LINE で送る", onPress }]} />)
    const buttons = byRole("button")
    expect(buttons.map((b) => b.textContent)).toEqual(["共有", "LINE で送る"])
    for (const b of buttons) expect(b.tagName).toBe("BUTTON")
    act(() => buttons[1].click())
    expect(onPress).toHaveBeenCalledTimes(1)
  })
})

describe("native SectionHeader の action の読み上げ", () => {
  it("action はボタンとして読まれ、名前は action.label だけ（「›」を含まない）", () => {
    const onPress = vi.fn()
    render(<SectionHeader title="新着" action={{ label: "もっと見る", onPress }} />)
    const buttons = byRole("button")
    expect(buttons).toHaveLength(1)
    expect(buttons[0].getAttribute("aria-label")).toBe("もっと見る")
    expect(buttons[0].tagName).toBe("BUTTON")
    act(() => buttons[0].click())
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it("action が無いときは押せる要素を出さない", () => {
    render(<SectionHeader title="新着" />)
    expect(byRole("button")).toHaveLength(0)
  })
})

describe("native MenuDrawer の項目の読み上げ", () => {
  it("各項目はボタンとして読まれ、今いる画面（active）だけが現在位置として伝わる", () => {
    const onPress = vi.fn()
    const onClose = vi.fn()
    render(
      <MenuDrawer
        open
        onClose={onClose}
        sections={[
          {
            title: "メニュー",
            items: [
              { key: "home", label: "ホーム", active: true },
              { key: "settings", label: "設定", onPress },
            ],
          },
        ]}
      />
    )
    const home = byRole("button").find((b) => b.textContent === "ホーム")
    const settings = byRole("button").find((b) => b.textContent === "設定")
    expect(home).toBeDefined()
    expect(settings).toBeDefined()
    expect(home!.tagName).toBe("BUTTON")
    expect(settings!.tagName).toBe("BUTTON")
    expect(home!.getAttribute("aria-current")).toBe("page")
    // ナビゲーションの現在位置なので、押した/押していないの切り替え（aria-pressed）にはしない
    expect(home!.getAttribute("aria-pressed")).toBeNull()
    expect(settings!.getAttribute("aria-current")).toBeNull()
    act(() => settings!.click())
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

