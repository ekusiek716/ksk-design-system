/**
 * issue #1059: 刻みの増減の小数の誤差を落とす純粋関数（Web・native の NumberInput と native Slider で共通）。
 */
import { describe, expect, it } from "vitest"

import { addStep, decimalDigits } from "../src/lib/step-value"

describe("decimalDigits", () => {
  it("小数点以下の桁数を数える（整数は 0、指数表記も数える）", () => {
    expect(decimalDigits(3)).toBe(0)
    expect(decimalDigits(0.5)).toBe(1)
    expect(decimalDigits(1.234)).toBe(3)
    expect(decimalDigits(1e-7)).toBe(7)
    expect(decimalDigits(1.5e-7)).toBe(8)
  })
})

describe("addStep (#1059)", () => {
  it("小数の刻みの誤差を落とす", () => {
    expect(addStep(0.2, 0.1)).toBe(0.3)
    expect(addStep(1.4, -0.5)).toBe(0.9)
    expect(addStep(0.7, 0.1)).toBe(0.8)
  })

  it("起点がすでに誤差を含む値でも、次の増減で落とす", () => {
    expect(addStep(0.30000000000000004, 0.1)).toBe(0.4)
  })

  it("起点の桁が刻みより多いときは起点の桁を残す", () => {
    expect(addStep(1.234, 0.5)).toBe(1.734)
    expect(addStep(1.23456, -0.1)).toBe(1.13456)
  })

  it("整数どうしは丸めの前後で同じ", () => {
    expect(addStep(3, 1)).toBe(4)
    expect(addStep(-2, -5)).toBe(-7)
    expect(addStep(1_000_000, 250)).toBe(1_000_250)
  })

  it("指数表記の小さい刻みも桁を数えて丸める", () => {
    expect(addStep(1e-7, 2e-7)).toBe(3e-7)
  })

  it("負の値でも誤差を落とす", () => {
    expect(addStep(-0.1, -0.2)).toBe(-0.3)
    expect(addStep(0.1, -0.4)).toBe(-0.3)
  })

  it("小数点以下が 15 桁を超える起点は、結果を 15 桁に丸める", () => {
    expect(addStep(1 / 3, 1)).toBe(1.333333333333333)
  })

  it("NaN・Infinity はそのまま通す（丸めで別の値にしない）", () => {
    expect(addStep(Number.NaN, 1)).toBeNaN()
    expect(addStep(Number.POSITIVE_INFINITY, 1)).toBe(Number.POSITIVE_INFINITY)
    expect(addStep(Number.NEGATIVE_INFINITY, -0.5)).toBe(Number.NEGATIVE_INFINITY)
  })
})
