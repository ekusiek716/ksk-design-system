/**
 * @vitest-environment jsdom
 *
 * native EmptyState の絵（既定の「📭」と、呼び出し側が渡した icon）は読み上げから隠す。
 *
 * 以前は隠しておらず、icon を渡さない画面では見出しの前に「閉じた郵便受け…」と
 * 絵文字の名前が読み上げられていた。Web の EmptyState は icon を IconBadge（aria-hidden）で
 * 包んで隠しており、native だけ揃っていなかった（SearchBar の虫眼鏡 #872 と同じ型）。
 * ErrorState の既定の「!」も同じく「感嘆符」と読まれていたので隠す（呼び出し側の icon は Web の ErrorState と同じく隠さない）。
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

import { Text } from "react-native"
import { EmptyState } from "../src/native/components/EmptyState"
import { ErrorState } from "../src/native/components/ErrorState"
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

describe("native EmptyState の絵の読み上げ", () => {
  it("既定の絵文字は読み上げから隠す", () => {
    render(<EmptyState title="まだありません" />)
    const glyph = leafWithText("📭")!
    expect(glyph).toBeDefined()
    expect(glyph.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it("呼び出し側が渡した icon も隠す（Web の EmptyState と同じ）", () => {
    render(<EmptyState title="まだありません" icon={<Text>🗂</Text>} />)
    const glyph = leafWithText("🗂")!
    expect(glyph).toBeDefined()
    expect(glyph.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it.each([false, true, ""] as const)("icon=%j のときは絵も包みも置かない（余白を変えない）", (icon) => {
    render(<EmptyState title="まだありません" icon={icon} />)
    expect(leafWithText("📭")).toBeUndefined()
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull()
  })

  it("icon={null} は従来どおり既定の絵文字（隠した状態で）", () => {
    render(<EmptyState title="まだありません" icon={null} />)
    expect(leafWithText("📭")!.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it("見出し・説明・操作は隠さない", () => {
    render(
      <EmptyState
        title="まだありません"
        description="追加するとここに出ます"
        action={<Text accessibilityRole="button">追加する</Text>}
      />,
    )
    for (const text of ["まだありません", "追加するとここに出ます", "追加する"]) {
      const el = leafWithText(text)!
      expect(el).toBeDefined()
      expect(el.closest('[aria-hidden="true"]')).toBeNull()
    }
  })

  it("accessibilityLabel を渡したときの 1 要素へのまとまりは変えない", () => {
    render(<EmptyState title="まだありません" accessibilityLabel="履歴はまだありません" />)
    const grouped = container.querySelector<HTMLElement>('[aria-label="履歴はまだありません"]')
    expect(grouped).not.toBeNull()
    expect(grouped!.textContent).toContain("まだありません")
  })
})

describe("native ErrorState の既定の絵の読み上げ", () => {
  it("既定の「!」は読み上げから隠す", () => {
    render(<ErrorState />)
    const glyph = leafWithText("!")!
    expect(glyph).toBeDefined()
    expect(glyph.closest('[aria-hidden="true"]')).not.toBeNull()
  })

  it("呼び出し側の icon は Web の ErrorState と同じく隠さない", () => {
    render(<ErrorState icon={<Text>⚠️</Text>} />)
    expect(leafWithText("⚠️")!.closest('[aria-hidden="true"]')).toBeNull()
  })

  it("見出し・説明は隠さない", () => {
    render(<ErrorState />)
    for (const text of ["エラーが発生しました", "しばらくしてからもう一度お試しください"]) {
      expect(leafWithText(text)!.closest('[aria-hidden="true"]')).toBeNull()
    }
  })
})
