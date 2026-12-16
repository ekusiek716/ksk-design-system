import { describe, expect, it } from "vitest"
import { flattenSurface } from "../src/native/flatten-surface"
import { themes } from "../src/tokens/native"

describe("flattenSurface（半透明の地を不透明な下地へ重ねた実色）", () => {
  it("rgba の地を下地へ線形に合成して #RRGGBB を返す", () => {
    // Blue-400 @ 14% を Gray-900（#18181B）へ: 96*0.14+24*0.86=34.08 / 165*0.14+24*0.86=43.74 / 250*0.14+27*0.86=58.22
    expect(flattenSurface("rgba(96, 165, 250, 0.14)", "#18181B")).toBe("#222C3A")
  })

  it("不透明な色はそのまま返す（ライトの状態色の地は見た目が変わらない）", () => {
    expect(flattenSurface("#EFF6FF", "#FFFFFF")).toBe("#EFF6FF")
    expect(flattenSurface("rgba(1, 2, 3, 1)", "#FFFFFF")).toBe("rgba(1, 2, 3, 1)")
  })

  it("解釈できない色・下地が半透明のときは元の色を返す", () => {
    expect(flattenSurface("transparent", "#FFFFFF")).toBe("transparent")
    expect(flattenSurface("rgba(96, 165, 250, 0.14)", "rgba(0, 0, 0, 0.5)")).toBe("rgba(96, 165, 250, 0.14)")
  })

  it("dark の状態色の地は全テーマで半透明で、Surface-Primary へ重ねると不透明な実色になる", () => {
    for (const [name, theme] of Object.entries(themes)) {
      for (const tone of ["info", "success", "warning", "caution"] as const) {
        const raw = theme.dark.surface[tone]
        expect(raw, `${name}.dark.surface.${tone}`).toMatch(/^rgba\(.+, 0\.14\)$/)
        expect(flattenSurface(raw, theme.dark.surface.primary), `${name}.dark.surface.${tone}`).toMatch(/^#[0-9A-F]{6}$/)
      }
    }
  })
})
