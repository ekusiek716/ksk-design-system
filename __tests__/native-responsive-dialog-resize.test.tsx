/**
 * @vitest-environment jsdom
 *
 * native ResponsiveDialog は、幅が breakpoint 以下なら Sheet、超えれば Dialog を描く。
 * 幅は `useWindowDimensions` で購読する（#945: 以前は描画のたびに `Dimensions.get` を読むだけで、
 * 親が描き直したかどうかで切り替わったり切り替わらなかったりした）。
 *
 * 開いている間は開いた時点の形を固定し、閉じている間だけ幅に追従する（Web 版の
 * ui/responsive-dialog と同じ）。Sheet と Dialog は別の部品なので、開いたまま入れ替えると
 * 中身が作り直され、入力途中の TextInput が消えるため。
 * react-native を react-native-web に差し替え、window の resize で確かめる。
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

function render(props: { breakpoint?: number; open?: boolean } = {}) {
  const { open = true, ...rest } = props
  act(() =>
    root.render(
      <ThemeProvider>
        <ResponsiveDialog open={open} onClose={() => {}} title="用語" {...rest}>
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

  it("Sheet で開いたまま広くなっても Sheet のまま（中身を作り直さない）", () => {
    resizeTo(402)
    render()
    const body = host.querySelector("p")
    expect(kind()).toBe("sheet")
    resizeTo(1024)
    expect(kind()).toBe("sheet")
    expect(host.querySelector("p")).toBe(body)
  })

  it("Dialog で開いたまま狭くなっても Dialog のまま。親が描き直しても入れ替わらない", () => {
    resizeTo(1024)
    render()
    const body = host.querySelector("p")
    expect(kind()).toBe("dialog")
    resizeTo(390)
    expect(kind()).toBe("dialog")
    render()
    expect(kind()).toBe("dialog")
    expect(host.querySelector("p")).toBe(body)
  })

  it("閉じている間は幅に追従し、次に開いたときにその時点の幅で選び直す", () => {
    resizeTo(1024)
    render()
    resizeTo(390)
    expect(kind()).toBe("dialog")
    render({ open: false })
    expect(kind()).toBe("sheet")
    render()
    expect(kind()).toBe("sheet")
    render({ open: false })
    resizeTo(1024)
    render()
    expect(kind()).toBe("dialog")
  })

  it("breakpoint ちょうどは Sheet（従来どおり width <= breakpoint）", () => {
    resizeTo(700)
    render({ breakpoint: 700 })
    expect(kind()).toBe("sheet")
    render({ breakpoint: 700, open: false })
    resizeTo(701)
    render({ breakpoint: 700 })
    expect(kind()).toBe("dialog")
  })
})
