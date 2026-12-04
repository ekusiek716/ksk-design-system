/**
 * @vitest-environment jsdom
 *
 * native ListItem の showChevron の「›」は飾り。読み上げから隠す。
 *
 * 以前は隠しておらず、accessibilityLabel を渡さない押せる行では、iOS が子の文字をつないで作る
 * 読み上げ名（RCTViewComponentView の RCTRecursiveAccessibilityLabel。accessibilityElementsHidden の
 * 子だけを飛ばす）が「タイトル, 説明, ›」になり、Android / Web でも「›」が読まれていた。
 * 同じ「›」を出す SettingsListRow（issue #690）は iOS / Android では隠していたが、react-native-web が無視する
 * 属性だけだったので Web では読まれていた。aria-hidden を併記する。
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

import { ListItem } from "../src/native/components/ListItem"
import { SettingsListRow } from "../src/native/components/SettingsSection"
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

const leafWithText = (text: string) =>
  Array.from(container.querySelectorAll<HTMLElement>("*")).find(
    (el) => el.children.length === 0 && el.textContent === text,
  )

describe("native ListItem の「›」の読み上げ", () => {
  it.each([
    ["押せる行", { onPress: () => {} }],
    ["押せない行", {}],
  ])("%s: 「›」は読み上げから隠す", (_, props) => {
    render(<ListItem title="利用規約" description="最終更新 2026/12/01" showChevron {...props} />)
    const chevron = leafWithText("›")!
    expect(chevron).toBeDefined()
    expect(chevron.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it("見出し・説明・trailing は隠さない", () => {
    render(
      <ListItem title="利用規約" description="最終更新" trailing={<span>新着</span>} showChevron onPress={() => {}} />,
    )
    for (const text of ["利用規約", "最終更新", "新着"]) {
      expect(leafWithText(text)!.closest('[aria-hidden="true"]')).toBeNull()
    }
  })

  it("押せる行の役割は従来どおり button", () => {
    render(<ListItem title="利用規約" showChevron onPress={() => {}} />)
    expect(container.querySelectorAll('[role="button"]')).toHaveLength(1)
  })
})

describe("native SettingsListRow の「›」の読み上げ（Web）", () => {
  it("react-native-web でも aria-hidden で隠す", () => {
    render(<SettingsListRow title="通知" showChevron onPress={() => {}} />)
    const chevron = leafWithText("›")!
    expect(chevron).toBeDefined()
    expect(chevron.closest('[aria-hidden="true"]')).not.toBeNull()
  })
})
