import { describe, expect, it } from "vitest"
import {
  DIALOG_FOOTER_STACK_FONT_SCALE,
  resolveCenterDialogVerticalInset,
  shouldScrollDialogBody,
  shouldStackDialogFooter,
} from "../src/native/dialog-layout"

/**
 * native Dialog の文字の大きさ・画面の高さに合わせた並べ方の境界値（issue #1024）。
 * 実寸での見え方は __tests__/browser/native-dialog-large-text.test.tsx。
 */
describe("shouldStackDialogFooter（footer を縦に積むか）", () => {
  it("標準の文字の範囲（iOS の 0.823〜1.353・Android の 0.85〜1.3）は横のまま", () => {
    for (const k of [0.823, 0.882, 0.941, 1, 1.118, 1.235, 1.3, 1.353]) {
      expect(shouldStackDialogFooter(k)).toBe(false)
    }
  })

  it("アクセシビリティの大きさ（iOS の RN fontScale 1.786〜3.571・Android 14 の 1.5〜2.0）は縦に積む", () => {
    for (const k of [1.5, 1.786, 1.8, 2, 2.143, 2.643, 3.143, 3.571]) {
      expect(shouldStackDialogFooter(k)).toBe(true)
    }
  })

  it("境目は 1.4（ちょうどは横のまま）", () => {
    expect(DIALOG_FOOTER_STACK_FONT_SCALE).toBe(1.4)
    expect(shouldStackDialogFooter(1.4)).toBe(false)
    expect(shouldStackDialogFooter(1.401)).toBe(true)
  })

  it("値が取れないとき（NaN・0・負）は横のまま（従来の見た目）", () => {
    for (const k of [Number.NaN, 0, -1, Number.POSITIVE_INFINITY]) {
      expect(shouldStackDialogFooter(k)).toBe(false)
    }
  })
})

describe("resolveCenterDialogVerticalInset（center の上下に足す safe-area）", () => {
  it("上下の inset の大きい方を返す（上下同じ量にして中央の位置を変えない）", () => {
    expect(resolveCenterDialogVerticalInset({ top: 59, bottom: 34 }, true)).toBe(59)
    expect(resolveCenterDialogVerticalInset({ top: 20, bottom: 34 }, true)).toBe(34)
  })

  it("未供給・safeArea=false・不正な値は 0（従来の見た目）", () => {
    expect(resolveCenterDialogVerticalInset(null, true)).toBe(0)
    expect(resolveCenterDialogVerticalInset(undefined, true)).toBe(0)
    expect(resolveCenterDialogVerticalInset({ top: 59, bottom: 34 }, false)).toBe(0)
    expect(resolveCenterDialogVerticalInset({ top: Number.NaN, bottom: -3 }, true)).toBe(0)
  })
})

describe("shouldScrollDialogBody（中身のスクロールを有効にするか）", () => {
  it("中身が枠に収まっている間は止める（1px までの差は丸めの誤差）", () => {
    expect(shouldScrollDialogBody(400, 400)).toBe(false)
    expect(shouldScrollDialogBody(400, 401)).toBe(false)
    expect(shouldScrollDialogBody(400, 300)).toBe(false)
  })

  it("中身が枠より高いときだけ有効にする", () => {
    expect(shouldScrollDialogBody(400, 401.5)).toBe(true)
    expect(shouldScrollDialogBody(395, 900)).toBe(true)
  })

  it("測る前（0）・不正な値は止めたまま", () => {
    expect(shouldScrollDialogBody(0, 0)).toBe(false)
    expect(shouldScrollDialogBody(0, 500)).toBe(false)
    expect(shouldScrollDialogBody(Number.NaN, 500)).toBe(false)
  })
})
