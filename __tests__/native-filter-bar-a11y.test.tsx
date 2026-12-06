/**
 * @vitest-environment jsdom
 *
 * native FilterBar のフィルターと「並べ替え」は Pressable に役割が無く、読み上げでボタンと伝わらなかった。
 * 飾りの「▾」も「下向き三角」と読まれていた。Web の FilterBar（commerce）は <button> で、山形の絵は読まれない。
 * 役割 button を付け、「▾」を読み上げから隠す。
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

import { FilterBar } from "../src/native/components/FilterBar"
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

describe("native FilterBar の読み上げ", () => {
  const filters = [
    { key: "area", label: "エリア", value: "東京", onPress: () => {} },
    { key: "price", label: "価格", onPress: () => {} },
  ]

  it("フィルターと並べ替えはボタンとして読まれる", () => {
    render(<FilterBar filters={filters} onPressSort={() => {}} />)
    const buttons = Array.from(container.querySelectorAll<HTMLElement>('[role="button"]'))
    const names = buttons.map((b) => b.textContent?.replace("▾", "").trim())
    expect(names).toEqual(["エリア: 東京", "価格", "並べ替え"])
  })

  it("飾りの「▾」は読み上げから隠す", () => {
    render(<FilterBar filters={filters} />)
    const glyphs = Array.from(container.querySelectorAll<HTMLElement>("*")).filter(
      (el) => el.children.length === 0 && el.textContent === "▾",
    )
    expect(glyphs).toHaveLength(2)
    for (const g of glyphs) expect(g.closest('[aria-hidden="true"]')).not.toBeNull()
  })
})
