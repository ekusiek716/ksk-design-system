/**
 * @vitest-environment jsdom
 *
 * native ResponsiveDialog は、幅が breakpoint 以下なら Sheet、超えれば Dialog を描く。
 * 幅を `Dimensions.get("window")` で描画のたびに読むだけで変化を購読していなかったため、
 * 開いたまま画面幅が変わっても（Web 版のブラウザの幅の変更・iPad の Split View など）
 * 親が描き直すまで切り替わらなかった。Web 版（ui/responsive-dialog）は matchMedia を
 * 購読して切り替わる。react-native を react-native-web に差し替え、window の resize で確かめる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("react-native", async () => await vi.importActual("react-native-web"))
vi.mock("../src/native/components/Sheet", () => ({
  Sheet: ({ title, children }: { title?: string; children?: React.ReactNode }) => (
    <section data-kind="sheet">
      <h2>{title}</h2>
      {children}
    </section>
  ),
}))
vi.mock("../src/native/components/Dialog", () => ({
  Dialog: ({ title, children }: { title?: string; children?: React.ReactNode }) => (
    <section data-kind="dialog">
      <h2>{title}</h2>
      {children}
    </section>
  ),
}))

import { ResponsiveDialog } from "../src/native/components/ResponsiveDialog"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let host: HTMLDivElement
let root: Root

function setWidth(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width })
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: width })
}

function resizeTo(width: number) {
  setWidth(width)
  act(() => {
    window.dispatchEvent(new Event("resize"))
  })
}

function kind() {
  return host.querySelector("[data-kind]")?.getAttribute("data-kind")
}

function render(props: { breakpoint?: number } = {}) {
  act(() =>
    root.render(
      <ThemeProvider>
        <ResponsiveDialog open onClose={() => {}} title="用語" {...props}>
          <p>本文</p>
        </ResponsiveDialog>
      </ThemeProvider>,
    ),
  )
}

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe("native ResponsiveDialog — 開いたままの幅の変化", () => {
  it("初回の幅で Sheet / Dialog を選ぶ（従来どおり）", () => {
    setWidth(402)
    window.dispatchEvent(new Event("resize"))
    render()
    expect(kind()).toBe("sheet")
  })

  it("幅が breakpoint を超えたら、親が描き直さなくても Dialog に切り替わる", () => {
    resizeTo(402)
    render()
    expect(kind()).toBe("sheet")
    resizeTo(1024)
    expect(kind()).toBe("dialog")
  })

  it("幅が breakpoint 以下になったら、親が描き直さなくても Sheet に切り替わる", () => {
    resizeTo(1024)
    render()
    expect(kind()).toBe("dialog")
    resizeTo(390)
    expect(kind()).toBe("sheet")
  })

  it("breakpoint ちょうどは Sheet（従来どおり width <= breakpoint）", () => {
    resizeTo(1024)
    render({ breakpoint: 700 })
    expect(kind()).toBe("dialog")
    resizeTo(700)
    expect(kind()).toBe("sheet")
    resizeTo(701)
    expect(kind()).toBe("dialog")
  })
})
