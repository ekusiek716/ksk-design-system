/**
 * @vitest-environment jsdom
 *
 * native DropdownMenu の項目が、押せるボタンとして読み上げられる。
 *
 * 以前は項目の Pressable に役割が無く、VoiceOver / TalkBack では「編集」「削除」が
 * ただの文字として読まれ、押せることが伝わらなかった（CLAUDE.md の「インタラクティブな部品は
 * a11y 既定値を自分で持つ」。単一選択の Select / Combobox は #873 で対応済み）。
 * iOS は accessibilityRole="menuitem" に trait を割り当てない（accessibilityPropsConversions.h）
 * ので、確実に「ボタン」と読まれる button にする。無効の項目は Pressable の disabled から
 * accessibilityState.disabled が付く。
 *
 * react-native を react-native-web に差し替えて実物の DOM で確かめる。Popover は Modal を使うため、
 * 開いているときだけ中身をそのまま描く代用品にする。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.hoisted(() => {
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
vi.mock("../src/native/components/Popover", () => ({
  Popover: ({ open, children }: { open?: boolean; children?: React.ReactNode }) =>
    open ? <div data-testid="popover">{children}</div> : null,
}))

import { DropdownMenu } from "../src/native/components/DropdownMenu"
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

// 項目は役割に頼らず探す（react-native-web の Pressable は tabindex を持つ）。役割は各テストで確かめる
const items = () => Array.from(container.querySelectorAll<HTMLElement>('[data-testid="popover"] [tabindex]'))
const buttons = () => Array.from(container.querySelectorAll<HTMLElement>('[data-testid="popover"] [role="button"]'))

describe("native DropdownMenu の項目の読み上げ", () => {
  it("各項目は button の役割を持ち、名前は項目の文字", () => {
    render(
      <DropdownMenu
        open
        onClose={() => {}}
        items={[
          { key: "edit", label: "編集" },
          { key: "delete", label: "削除", destructive: true },
        ]}
      />,
    )
    expect(items().map((b) => b.textContent)).toEqual(["編集", "削除"])
    expect(buttons()).toEqual(items())
  })

  it("無効の項目は aria-disabled、有効な項目には付かない", () => {
    render(
      <DropdownMenu
        open
        onClose={() => {}}
        items={[
          { key: "edit", label: "編集" },
          { key: "share", label: "共有", disabled: true },
        ]}
      />,
    )
    const [edit, share] = items()
    expect(edit.getAttribute("role")).toBe("button")
    expect(share.getAttribute("role")).toBe("button")
    expect(edit.getAttribute("aria-disabled")).not.toBe("true")
    expect(share.getAttribute("aria-disabled")).toBe("true")
  })

  it("押すと onSelect と onClose が呼ばれる（従来どおり）。無効の項目は呼ばれない", () => {
    const onClose = vi.fn()
    const onSelect = vi.fn()
    const onSelectDisabled = vi.fn()
    render(
      <DropdownMenu
        open
        onClose={onClose}
        items={[
          { key: "edit", label: "編集", onSelect },
          { key: "share", label: "共有", disabled: true, onSelect: onSelectDisabled },
        ]}
      />,
    )
    const [edit, share] = items()
    act(() => share.click())
    expect(onSelectDisabled).not.toHaveBeenCalled()
    act(() => edit.click())
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
