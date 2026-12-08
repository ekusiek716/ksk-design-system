/**
 * @vitest-environment jsdom
 *
 * native GradientSurface の stops。
 *
 * グラデの各 stop を `key={stop.offset}` で描いていたため、同じ offset の stop を 2 つ並べる
 * 「くっきり切り替わるグラデ」（例: 0.5 で A → B に切り替える）を渡すと key が重複した。
 * React は重複 key を警告し、stops を差し替えたときに stop を取り違えて描くことがある。
 *
 * react-native-svg は DS の依存に無いので、部品が実行時に読む `require("react-native-svg")` を
 * Node の Module._load で差し替え、各部品を data 属性付きの div として描いて確かめる。
 */
import Module from "node:module"
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

const svg = vi.hoisted(() => {
  const R = { createElement: null as unknown as typeof import("react").createElement }
  const host =
    (name: string) =>
    ({ children, ...props }: Record<string, unknown> & { children?: React.ReactNode }) => {
      const attrs: Record<string, string> = { "data-svg": name }
      for (const [k, v] of Object.entries(props)) if (typeof v === "string") attrs[`data-${k.toLowerCase()}`] = v
      return R.createElement("div", attrs, children)
    }
  const fakeSvg = {
    Svg: host("Svg"),
    Defs: host("Defs"),
    LinearGradient: host("LinearGradient"),
    Stop: host("Stop"),
    Rect: host("Rect"),
  }
  ;(globalThis as { __ksk_setCreateElement?: (fn: typeof R.createElement) => void }).__ksk_setCreateElement = (fn) => {
    R.createElement = fn
  }
  return { fakeSvg }
})

// vitest はモジュールに Node の require（createRequire）を渡すので、Module._load で
// react-native-svg だけを差し替える（vi.mock は require に効かない）。
const originalLoad = (Module as unknown as { _load: (...args: unknown[]) => unknown })._load
beforeAll(() => {
  ;(Module as unknown as { _load: (...args: unknown[]) => unknown })._load = function (request: unknown, ...rest: unknown[]) {
    if (request === "react-native-svg") return svg.fakeSvg
    return originalLoad.call(this, request, ...rest)
  }
})
afterAll(() => {
  ;(Module as unknown as { _load: (...args: unknown[]) => unknown })._load = originalLoad
})

vi.mock("react-native", async () => {
  const R = await import("react")
  const View = ({ children }: { children?: React.ReactNode }) => R.createElement("div", { "data-rn": "View" }, children)
  return { View }
})

import { GradientSurface } from "../src/native/components/GradientSurface"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

;(globalThis as { __ksk_setCreateElement?: (fn: typeof React.createElement) => void }).__ksk_setCreateElement!(
  React.createElement,
)

let host: HTMLDivElement
let root: Root
let errorSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  errorSpy.mockRestore()
})

function render(stops: { offset: number; color: string }[]) {
  act(() => {
    root.render(
      <ThemeProvider>
        <GradientSurface stops={stops} />
      </ThemeProvider>,
    )
  })
}

function drawnStops(): string[] {
  return Array.from(host.querySelectorAll<HTMLElement>('[data-svg="Stop"]')).map(
    (el) => `${el.dataset.offset}:${el.dataset.stopcolor}`,
  )
}

function duplicateKeyWarnings(): unknown[][] {
  return errorSpy.mock.calls.filter((call) => call.some((arg) => typeof arg === "string" && /same key/.test(arg)))
}

describe("native GradientSurface の stops", () => {
  it("react-native-svg があればグラデを描く（このテストの前提）", () => {
    render([
      { offset: 0, color: "#111111" },
      { offset: 1, color: "#999999" },
    ])
    expect(host.querySelector('[data-svg="LinearGradient"]')).not.toBeNull()
    expect(drawnStops()).toEqual(["0:#111111", "1:#999999"])
  })

  it("同じ offset の stop（くっきり切り替わるグラデ）でも key が重複せず、全部の stop を順に描く", () => {
    const hard = [
      { offset: 0, color: "#111111" },
      { offset: 0.5, color: "#222222" },
      { offset: 0.5, color: "#333333" },
      { offset: 1, color: "#444444" },
    ]
    render(hard)
    expect(duplicateKeyWarnings()).toEqual([])
    expect(drawnStops()).toEqual(["0:#111111", "0.5:#222222", "0.5:#333333", "1:#444444"])
  })

  it("stops を差し替えても、渡した順・渡した数のとおりに描く", () => {
    render([
      { offset: 0, color: "#111111" },
      { offset: 0.5, color: "#222222" },
      { offset: 0.5, color: "#333333" },
      { offset: 1, color: "#444444" },
    ])
    render([
      { offset: 0, color: "#aaaaaa" },
      { offset: 0.5, color: "#bbbbbb" },
      { offset: 1, color: "#cccccc" },
    ])
    expect(drawnStops()).toEqual(["0:#aaaaaa", "0.5:#bbbbbb", "1:#cccccc"])
    expect(duplicateKeyWarnings()).toEqual([])
  })
})
