// @vitest-environment jsdom
import React, { act } from "react"
import { createRoot } from "react-dom/client"
import { describe, expect, it } from "vitest"
import { ThemeProvider, useTheme, type ThemeContextValue } from "../src/native/theme/ThemeProvider"
import { BRAND_RAMP_STEPS, type BrandRamp } from "../src/native/theme/brand-theme"

// issue #866: brandRamp は初期値ではなく、値が変われば追従する。同じ中身の新しいオブジェクトでは作り直さない。
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const ramp = (c600: string): BrandRamp =>
  Object.fromEntries(BRAND_RAMP_STEPS.map((s) => [s, s === 600 ? c600 : "#EEEEEE"])) as BrandRamp

describe("ThemeProvider の brandRamp の追従（#866）", () => {
  it("値が変われば追従し、中身が同じなら context の値の参照を保つ", async () => {
    const seen: ThemeContextValue[] = []
    const Probe = () => { seen.push(useTheme()); return null }
    const el = document.createElement("div")
    const root = createRoot(el)
    const render = (r: BrandRamp) =>
      act(async () => { root.render(<ThemeProvider brandRamp={r}><Probe /></ThemeProvider>) })

    await render(ramp("#111111"))
    const first = seen[seen.length - 1]
    expect(first.theme.brand.primary).toBe("#111111")

    await render(ramp("#111111")) // 別オブジェクト・同じ中身
    expect(seen[seen.length - 1]).toBe(first)

    await render(ramp("#222222"))
    expect(seen[seen.length - 1].theme.brand.primary).toBe("#222222")
    await act(async () => root.unmount())
  })
})
