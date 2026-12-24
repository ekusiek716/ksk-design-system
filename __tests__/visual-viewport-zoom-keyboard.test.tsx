/**
 * @vitest-environment jsdom
 *
 * ピンチで拡大しただけで「キーボードが出た」と誤判定しない（issue #1006）。
 *
 * `visualViewport.height` はソフトキーボードでもピンチズームでも縮む。Chromium（Android の Chrome）は
 * 拡大しても `innerHeight` を変えないので、`innerHeight - height - offsetTop` だけで有無を決めると、
 * 拡大で見えなくなった分をキーボードと取り違える（下シートが跳ね上がって縮み、
 * KeyboardAwareSheetFooter behavior="hide" のフッターが消える）。
 * 拡大中（scale > 1）だけ、有無を倍率を打ち消した高さ（`innerHeight - height * scale`）で決める。
 * 持ち上げる量・高さの上限の式と、拡大していないときの値は変えない。
 *
 * 数値は issue #1006 の Chromium 153 の実測（390×844 のモバイル表示で 2 倍に拡大）:
 *   拡大前 innerHeight 844 / height 844 / offsetTop 0 / scale 1
 *   2 倍   innerHeight 844 / height 422 / offsetTop 200 / scale 2
 * 拡大したままのキーボードは、2 倍・キーボード 422px（見えている高さ (844 - 422) / 2 = 211）で表す。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { Sheet, SheetTitle, computeVisualViewportInset } from "../src/components/ui/sheet"
import { computeVisualViewportKeyboardState } from "../src/lib/use-visual-viewport-keyboard-inset"
import { BottomSheetFrame } from "../src/components/patterns/bottom-sheet-frame"
import { KeyboardAwareSheetFooter } from "../src/components/patterns/keyboard-aware-sheet-footer"
import { MobileAppShell } from "../src/components/patterns/mobile-app-shell"
import { mount } from "./helpers"

const CLOSED = { keyboardInset: 0, visibleHeight: null, isKeyboardOpen: false }

/** #1006 より前の式（拡大していないときは、これと 1px も変わらないことを固定する） */
function previousState(layoutHeight: number, visualHeight: number, visualOffsetTop: number) {
  const keyboardInset = Math.max(0, layoutHeight - visualHeight - visualOffsetTop)
  if (keyboardInset < 1) return CLOSED
  return { keyboardInset, visibleHeight: visualHeight, isKeyboardOpen: true }
}

describe("拡大中は、倍率を打ち消してキーボードの有無を決める（純粋関数）", () => {
  it("2 倍に拡大しただけ（キーボードなし）では、どこへ動かしてもキーボードなし", () => {
    for (const offsetTop of [0, 200, 422]) {
      expect(computeVisualViewportKeyboardState(844, 422, offsetTop, 2)).toEqual(CLOSED)
      expect(computeVisualViewportInset(844, 422, offsetTop, 2)).toEqual({ keyboardInset: 0, visibleHeight: null })
    }
  })

  it("拡大中の見えている高さの端数の揺れ（見えている所の 1px 未満）は、倍率が大きくてもキーボードにしない", () => {
    // 5 倍で本来 168.8 のところ 168.6: 倍率を掛けると 1px の差になるが、見えている所では 0.2px
    expect(computeVisualViewportKeyboardState(844, 168.6, 0, 5)).toEqual(CLOSED)
  })

  it("拡大したままキーボードが出たら、見えている所の下端まで持ち上げ、高さは見えている所に合わせる", () => {
    expect(computeVisualViewportKeyboardState(844, 211, 0, 2)).toEqual({
      keyboardInset: 633,
      visibleHeight: 211,
      isKeyboardOpen: true,
    })
    expect(computeVisualViewportInset(844, 211, 0, 2)).toEqual({ keyboardInset: 633, visibleHeight: 211 })
  })

  it("拡大したままキーボードを出して画面を動かしても（パン）、キーボードありのまま", () => {
    // 途中まで動かした: 持ち上げる量は見えている所の下端に合わせて減る
    expect(computeVisualViewportKeyboardState(844, 211, 211, 2)).toEqual({
      keyboardInset: 422,
      visibleHeight: 211,
      isKeyboardOpen: true,
    })
    // 一番下まで動かした: 見えている所の下端がレイアウトの下端と重なるので持ち上げないが、キーボードはある
    expect(computeVisualViewportKeyboardState(844, 211, 633, 2)).toEqual({
      keyboardInset: 0,
      visibleHeight: null,
      isKeyboardOpen: true,
    })
    expect(computeVisualViewportInset(844, 211, 633, 2)).toEqual({ keyboardInset: 0, visibleHeight: null })
  })

  it("拡大していない（scale が 1 以下・数でない・省略）ときは、#1006 より前と同じ値", () => {
    const cases = [
      [800, 800, 0],
      [800, 500, 0],
      [800, 500, 40],
      [800, 500, 300], // キーボードありで、見えている所が一番下まで動いている
      [800, 799.4, 0],
      [800, 820, 0],
      [844, 422, 200], // 拡大の値を scale なしで渡したら、従来どおりの結果
    ] as const
    for (const [l, h, t] of cases) {
      const previous = previousState(l, h, t)
      for (const scale of [undefined, 1, 0.5, 0, Number.NaN]) {
        expect(computeVisualViewportKeyboardState(l, h, t, scale)).toEqual(previous)
        expect(computeVisualViewportInset(l, h, t, scale)).toEqual({
          keyboardInset: previous.keyboardInset,
          visibleHeight: previous.visibleHeight,
        })
      }
    }
  })
})

describe("拡大しただけでは、下シートもフッターも動かない（描画）", () => {
  const originalVV = Object.getOwnPropertyDescriptor(window, "visualViewport")
  const originalInner = window.innerHeight
  const vv = {
    height: 844,
    offsetTop: 0,
    scale: 1,
    addEventListener: () => {},
    removeEventListener: () => {},
  }

  // 部品の描画と後始末は helpers の mount に任せ、ここでは visualViewport の差し替えと戻しだけを持つ
  beforeEach(() => {
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 })
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv })
  })

  afterEach(() => {
    Object.defineProperty(window, "innerHeight", { configurable: true, value: originalInner })
    if (originalVV) Object.defineProperty(window, "visualViewport", originalVV)
    else delete (window as { visualViewport?: unknown }).visualViewport
  })

  function mountSheet() {
    return mount(
      <Sheet open>
        <BottomSheetFrame preset="mobile-form">
          <SheetTitle>タスクの詳細</SheetTitle>
          <input aria-label="タイトル" />
          <KeyboardAwareSheetFooter behavior="hide">
            <button type="button">保存</button>
          </KeyboardAwareSheetFooter>
        </BottomSheetFrame>
      </Sheet>
    )
  }

  const content = () => document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!
  const footer = () => document.querySelector<HTMLElement>('[data-slot="keyboard-aware-sheet-footer"]')!

  it("2 倍に拡大しただけでは、シートは持ち上がらず、behavior=\"hide\" のフッターも隠れない", () => {
    Object.assign(vv, { height: 422, offsetTop: 200, scale: 2 })
    mountSheet()
    expect(content().style.bottom).toBe("")
    expect(content().style.maxHeight).toBe("")
    expect(content().hasAttribute("data-keyboard-lifted")).toBe(false)
    expect(footer().hasAttribute("data-keyboard-open")).toBe(false)
    expect(footer().className).not.toContain("opacity-0")
  })

  it("拡大したままキーボードが出たら、見えている所の下端まで持ち上がり、フッターは隠れる", () => {
    Object.assign(vv, { height: 211, offsetTop: 0, scale: 2 })
    mountSheet()
    expect(content().style.bottom).toBe("633px")
    expect(content().hasAttribute("data-keyboard-lifted")).toBe(true)
    expect(content().style.maxHeight).toContain("211px")
    expect(footer().hasAttribute("data-keyboard-open")).toBe(true)
    expect(footer().className).toContain("opacity-0")
  })

  it("拡大したままキーボードを出して一番下まで動かしても、フッターは隠れたまま（シートは持ち上げない）", () => {
    Object.assign(vv, { height: 211, offsetTop: 633, scale: 2 })
    mountSheet()
    expect(content().style.bottom).toBe("")
    expect(footer().hasAttribute("data-keyboard-open")).toBe(true)
    expect(footer().className).toContain("opacity-0")
  })

  it("MobileAppShell（viewport=\"fixed\"）は、拡大しただけでは高さを縮めない", () => {
    Object.assign(vv, { height: 422, offsetTop: 200, scale: 2 })
    const zoomed = mount(<MobileAppShell viewport="fixed">x</MobileAppShell>)
    const shell = () => document.querySelector<HTMLElement>('[data-slot="mobile-app-shell"]')!
    expect(shell().style.height).toBe("")
    zoomed.unmount()
    // 拡大したままキーボードが出たら、従来どおり見えている高さまで縮める
    Object.assign(vv, { height: 211, offsetTop: 0, scale: 2 })
    mount(<MobileAppShell viewport="fixed">x</MobileAppShell>)
    expect(shell().style.height).toBe("211px")
  })
})
