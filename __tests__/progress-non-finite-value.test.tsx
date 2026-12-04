/**
 * @vitest-environment jsdom
 *
 * 進捗の値が数でない（NaN・±Infinity）ときに、棒・輪が「満タン」で描かれないこと。
 *
 * `正解数 / 問題数 * 100` のように割合を計算すると、問題数 0 のとき NaN になる。
 * Web Progress は `translateX(-NaN%)`、Web ProgressRing は `stroke-dashoffset=NaN`、
 * native Progress は `width: "NaN%"` を出しており、どれもブラウザ / レイアウトに無視されて
 * 「何も無いのに満タン」（輪は「NaN%」の表示付き）になっていた。
 * native ProgressRing は既に数でない値を 0 として描いている（progress-ring-geometry.ts）ので、それに揃える。
 */
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { Progress } from "../src/components/ui/progress"
import { ProgressRing } from "../src/components/ui/progress-ring"
import { resolveProgressPct } from "../src/native/progress-logic"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root
beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

const indicator = () => container.querySelector<HTMLElement>('[data-slot="progress-indicator"]')!

describe("Web Progress: 数でない value", () => {
  it.each([NaN, Infinity, -Infinity])("value=%s は 0% として描く（満タンにしない）", (value) => {
    act(() => root.render(<Progress value={value} />))
    expect(indicator().style.transform).toBe("translateX(-100%)")
  })

  it("通常の値は従来どおり", () => {
    act(() => root.render(<Progress value={30} />))
    expect(indicator().style.transform).toBe("translateX(-70%)")
  })
})

describe("Web ProgressRing: 数でない value", () => {
  const ring = () => container.querySelector<HTMLElement>('[data-slot="progress-ring"]')!
  const arc = () => container.querySelectorAll("circle")[1]

  it.each([NaN, Infinity, -Infinity])("value=%s は 0% として描く", (value) => {
    act(() => root.render(<ProgressRing value={value} showLabel />))
    const dasharray = Number(arc().getAttribute("stroke-dasharray"))
    const dashoffset = Number(arc().getAttribute("stroke-dashoffset"))
    // 円周ぶんずらす = 弧を描かない
    expect(Number.isFinite(dashoffset)).toBe(true)
    expect(dashoffset).toBeCloseTo(dasharray)
    expect(ring().getAttribute("aria-valuenow")).toBe("0")
    expect(ring().textContent).toBe("0%")
  })

  it("通常の値は従来どおり", () => {
    act(() => root.render(<ProgressRing value={25} showLabel />))
    expect(ring().getAttribute("aria-valuenow")).toBe("25")
    expect(ring().textContent).toBe("25%")
  })
})

describe("native Progress: 数でない value / max", () => {
  it.each([
    [NaN, 100],
    [Infinity, 100],
    [-Infinity, 100],
    [5, NaN],
    [5, Infinity],
    [5, -10],
  ])("value=%s max=%s は 0（幅 NaN% にしない）", (value, max) => {
    expect(resolveProgressPct(value, max, false)).toBe(0)
  })

  it("通常の値は従来どおり", () => {
    expect(resolveProgressPct(3, 4, false)).toBe(75)
    expect(resolveProgressPct(120, 100, false)).toBe(100)
  })
})
