/**
 * @vitest-environment jsdom
 *
 * native の Slider を react-native-web（Expo web・Storybook）で描いたとき、DOM に役割（slider）・
 * 値（aria-valuemin / max / now / valuetext）・名前・無効が出ること（issue #1038）。
 * react-native-web は accessibilityValue・accessibilityState を aria-* に変換しないので、部品が併記している。
 *
 * react-native を react-native-web に差し替えて実物の DOM で確かめる（native-select-family-a11y.test.tsx と同じ形）。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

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

import { Slider } from "../src/native/components/Slider"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let host: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  host?.remove()
  root = undefined
  host = undefined
})

function render(node: React.ReactNode) {
  host = document.createElement("div")
  document.body.append(host)
  root = createRoot(host)
  act(() => root!.render(<ThemeProvider>{node}</ThemeProvider>))
}

describe("native Slider を react-native-web で描いたときの DOM（#1038）", () => {
  it("role=slider・aria-valuemin / max / now・名前が出る", () => {
    render(<Slider value={30} min={0} max={100} step={10} accessibilityLabel="抵抗" />)
    const slider = host!.querySelector<HTMLElement>('[role="slider"]')
    expect(slider).not.toBeNull()
    expect(slider!.getAttribute("aria-valuemin")).toBe("0")
    expect(slider!.getAttribute("aria-valuemax")).toBe("100")
    expect(slider!.getAttribute("aria-valuenow")).toBe("30")
    expect(slider!.getAttribute("aria-label")).toBe("抵抗")
    expect(slider!.hasAttribute("aria-valuetext")).toBe(false)
    expect(slider!.hasAttribute("aria-disabled")).toBe(false)
  })

  it("accessibilityValue の text は aria-valuetext、disabled は aria-disabled になる", () => {
    render(<Slider value={3} min={0} max={12} disabled accessibilityValue={{ text: "3 ボルト" }} />)
    const slider = host!.querySelector<HTMLElement>('[role="slider"]')!
    expect(slider.getAttribute("aria-valuetext")).toBe("3 ボルト")
    expect(slider.getAttribute("aria-disabled")).toBe("true")
  })
})
