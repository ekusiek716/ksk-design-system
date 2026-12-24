/**
 * @vitest-environment jsdom
 *
 * ピンチで拡大しただけで「キーボードが出た」と誤判定しない（issue #1006）。
 *
 * `visualViewport.height` はソフトキーボードでもピンチズームでも縮む。Chromium（Android の Chrome）は
 * 拡大しても `innerHeight` を変えないので、`innerHeight - height - offsetTop` だけを見ると、
 * 拡大で見えなくなった分をキーボードと取り違える（下シートが跳ね上がって縮み、
 * KeyboardAwareSheetFooter behavior="hide" のフッターが消える）。
 * ResponsiveOverlayFrame（#487）と同じく倍率で打ち消す。
 *
 * 数値は issue #1006 の Chromium 153 の実測（390×844 のモバイル表示で 2 倍に拡大）:
 *   拡大前 innerHeight 844 / height 844 / offsetTop 0 / scale 1
 *   2 倍   innerHeight 844 / height 422 / offsetTop 200 / scale 2
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { Sheet, SheetTitle, computeVisualViewportInset } from "../src/components/ui/sheet"
import { computeVisualViewportKeyboardState } from "../src/lib/use-visual-viewport-keyboard-inset"
import { resolveOverlayKeyboardInset } from "../src/components/patterns/responsive-overlay-frame"
import { BottomSheetFrame } from "../src/components/patterns/bottom-sheet-frame"
import { KeyboardAwareSheetFooter } from "../src/components/patterns/keyboard-aware-sheet-footer"
import { MobileAppShell } from "../src/components/patterns/mobile-app-shell"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe("キーボードの高さの計算は倍率を打ち消す（純粋関数）", () => {
  it("2 倍に拡大しただけ（キーボードなし）ではキーボードなし", () => {
    expect(computeVisualViewportKeyboardState(844, 422, 200, 2)).toEqual({
      keyboardInset: 0,
      visibleHeight: null,
      isKeyboardOpen: false,
    })
    expect(computeVisualViewportInset(844, 422, 200, 2)).toEqual({ keyboardInset: 0, visibleHeight: null })
  })

  it("拡大したまま一番下まで動かしても（offsetTop が最大）キーボードなし", () => {
    expect(computeVisualViewportKeyboardState(844, 422, 422, 2).keyboardInset).toBe(0)
    expect(computeVisualViewportInset(844, 422, 422, 2).keyboardInset).toBe(0)
  })

  it("拡大したままキーボードが出たら、キーボードの分だけが残る。見えている高さは拡大していないときの値に戻す", () => {
    // 2 倍・キーボード 422px（レイアウトの px）: 見えている高さは (844 - 422) / 2 = 211
    expect(computeVisualViewportKeyboardState(844, 211, 0, 2)).toEqual({
      keyboardInset: 422,
      visibleHeight: 422,
      isKeyboardOpen: true,
    })
    expect(computeVisualViewportInset(844, 211, 0, 2)).toEqual({ keyboardInset: 422, visibleHeight: 422 })
  })

  it("拡大していない（scale 1・省略）ときは従来と同じ値", () => {
    for (const args of [
      [800, 800, 0],
      [800, 500, 0],
      [800, 500, 40],
      [800, 799.4, 0],
      [800, 820, 0],
    ] as const) {
      expect(computeVisualViewportInset(...args, 1)).toEqual(computeVisualViewportInset(...args))
      expect(computeVisualViewportKeyboardState(...args, 1)).toEqual(computeVisualViewportKeyboardState(...args))
    }
    expect(computeVisualViewportInset(800, 500, 40)).toEqual({ keyboardInset: 260, visibleHeight: 500 })
  })

  it("ResponsiveOverlayFrame（#487）と同じキーボードの高さを返す", () => {
    for (const [l, h, t, s] of [
      [844, 422, 200, 2],
      [844, 211, 0, 2],
      [800, 500, 40, 1],
      [768, 468, 0, 1],
    ] as const) {
      expect(computeVisualViewportInset(l, h, t, s).keyboardInset).toBe(resolveOverlayKeyboardInset(l, h, t, s))
      expect(computeVisualViewportKeyboardState(l, h, t, s).keyboardInset).toBe(resolveOverlayKeyboardInset(l, h, t, s))
    }
  })

  it("倍率が数でない・0 以下なら 1 として扱う", () => {
    expect(computeVisualViewportInset(800, 500, 0, Number.NaN)).toEqual({ keyboardInset: 300, visibleHeight: 500 })
    expect(computeVisualViewportKeyboardState(800, 500, 0, 0).keyboardInset).toBe(300)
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
  let container: HTMLDivElement | null = null
  let root: Root | null = null

  beforeEach(() => {
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 })
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv })
  })

  afterEach(() => {
    if (root) act(() => root!.unmount())
    root = null
    container?.remove()
    container = null
    document.body.innerHTML = ""
    Object.defineProperty(window, "innerHeight", { configurable: true, value: originalInner })
    if (originalVV) Object.defineProperty(window, "visualViewport", originalVV)
    else delete (window as { visualViewport?: unknown }).visualViewport
  })

  function render(ui: React.ReactElement) {
    container = document.createElement("div")
    document.body.appendChild(container)
    root = createRoot(container)
    act(() => root!.render(ui))
  }

  function mount() {
    render(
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
    mount()
    expect(content().style.bottom).toBe("")
    expect(content().style.maxHeight).toBe("")
    expect(content().hasAttribute("data-keyboard-lifted")).toBe(false)
    expect(footer().hasAttribute("data-keyboard-open")).toBe(false)
    expect(footer().className).not.toContain("opacity-0")
  })

  it("拡大したままキーボードが出たら、キーボードの分だけ持ち上がり、フッターは隠れる", () => {
    Object.assign(vv, { height: 211, offsetTop: 0, scale: 2 })
    mount()
    expect(content().style.bottom).toBe("422px")
    expect(content().hasAttribute("data-keyboard-lifted")).toBe(true)
    // 高さの上限は拡大していないときと同じ「キーボードの上に見えている高さ」（422px）から決める
    expect(content().style.maxHeight).toContain("422px")
    expect(footer().hasAttribute("data-keyboard-open")).toBe(true)
    expect(footer().className).toContain("opacity-0")
  })

  it("MobileAppShell（viewport=\"fixed\"）は、拡大しただけでは高さを縮めない。拡大したままキーボードが出たら、拡大していないときの見えている高さにする", () => {
    Object.assign(vv, { height: 422, offsetTop: 200, scale: 2 })
    render(<MobileAppShell viewport="fixed">x</MobileAppShell>)
    const shell = () => document.querySelector<HTMLElement>('[data-slot="mobile-app-shell"]')!
    expect(shell().style.height).toBe("")
    act(() => root!.unmount())
    root = null
    Object.assign(vv, { height: 211, offsetTop: 0, scale: 2 })
    render(<MobileAppShell viewport="fixed">x</MobileAppShell>)
    expect(shell().style.height).toBe("422px")
  })
})
