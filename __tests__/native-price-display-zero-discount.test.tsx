/**
 * @vitest-environment jsdom
 *
 * native PriceDisplay は、元値が売値より高ければ（hasDiscount）割引率を「n% OFF」で出す。
 * 割引率は Math.round で整数に丸めるので、差が 0.5% 未満（例: 元値 1000 円・売値 998 円）だと
 * 「0% OFF」と出ていた（native ProductCard も PriceDisplay を使うので同じ表示になる）。
 * 0% に丸まるときは「n% OFF」を出さない。元値の取り消し線は値下げの事実なので従来どおり出す。
 *
 * react-native は react-native-web に差し替えて実物の DOM の文字で確かめる。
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

import { PriceDisplay } from "../src/native/components/PriceDisplay"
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

const text = () => container.textContent ?? ""

describe("native PriceDisplay の割引率", () => {
  it("割引が 0% に丸まるとき「0% OFF」を出さない", () => {
    render(<PriceDisplay price={998} originalPrice={1000} />)
    expect(text()).not.toContain("% OFF")
  })

  it("割引が 0% に丸まっても、元値（取り消し線）は出す", () => {
    render(<PriceDisplay price={998} originalPrice={1000} />)
    expect(text()).toContain("¥1,000")
    expect(text()).toContain("¥998")
  })

  it("1% 以上の割引は「n% OFF」を出す（従来どおり）", () => {
    render(<PriceDisplay price={800} originalPrice={1000} />)
    expect(text()).toMatch(/(^|[^0-9])20% OFF/)
    render(<PriceDisplay price={990} originalPrice={1000} />)
    expect(text()).toMatch(/(^|[^0-9])1% OFF/)
  })

  it("割引なし（元値なし・元値が売値以下）は割引率も元値も出さない", () => {
    render(<PriceDisplay price={1000} />)
    expect(text()).not.toContain("% OFF")
    render(<PriceDisplay price={1000} originalPrice={900} />)
    expect(text()).not.toContain("% OFF")
    expect(text()).not.toContain("¥900")
  })

  it("native ProductCard でも 0% に丸まる割引に「0% OFF」を出さない", () => {
    render(<ProductCard title="商品" price={998} originalPrice={1000} />)
    expect(text()).not.toContain("% OFF")
  })
})
