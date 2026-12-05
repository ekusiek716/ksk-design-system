/**
 * Sheet（bottom・swipeToClose）— アイコン（SVG）の上から始めた下方向のドラッグでも、
 * 本文が途中までスクロールしていれば本文のスクロールを優先する。
 *
 * 不具合: 閉じドラッグの判定は「押した場所を含むスクロール領域が先頭か」を見るが、
 * 祖先をたどる処理が HTMLElement からしか始められず、押した場所が SVG（リストの
 * アイコン・ボタンの中の絵）だとスクロール領域が見つからず「先頭」と扱っていた。
 * その結果、本文を下までスクロールした状態でアイコンの上から指を下へ動かすと
 * （＝上へ戻そうとすると）、本文が戻らずシートが閉じた。文字の上から同じ操作を
 * すると本文がスクロールする。横ドロワーの判定（findHorizontalScrollableAncestor）は
 * 既に Element から始めている。
 *
 * @vitest-environment jsdom
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, it, expect, vi } from "vitest"
import { Sheet, SheetContent, SheetTitle } from "../src/components/ui/sheet"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
let root: Root | null = null

afterEach(() => {
  if (root) act(() => root!.unmount())
  root = null
  container?.remove()
  container = null
  document.body.innerHTML = ""
  vi.restoreAllMocks()
})

/** jsdom には Touch のコンストラクタが無いので、touches を後付けした Event を投げる。 */
function touch(target: Element, type: string, x: number, y: number) {
  const ev = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(ev, "touches", {
    value: type === "touchend" || type === "touchcancel" ? [] : [{ clientX: x, clientY: y, target }],
  })
  act(() => {
    target.dispatchEvent(ev)
  })
  return ev
}

function touchSwipeDown(target: Element) {
  touch(target, "touchstart", 100, 100)
  const moves: Event[] = []
  for (let i = 1; i <= 5; i++) moves.push(touch(target, "touchmove", 100, 100 + 50 * i))
  touch(target, "touchend", 100, 350)
  return moves
}

function mountBottom(onOpenChange: (open: boolean) => void, scrollTop: number) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() =>
    root!.render(
      <Sheet open onOpenChange={onOpenChange}>
        <SheetContent side="bottom" swipeToClose>
          <SheetTitle>一覧</SheetTitle>
          <div data-testid="scroller" style={{ overflowY: "auto" }}>
            <button type="button" data-testid="row">
              <svg data-testid="row-icon" aria-hidden viewBox="0 0 16 16">
                <path data-testid="row-icon-path" d="M0 0h16v16z" />
              </svg>
              <span data-testid="row-text">項目</span>
            </button>
          </div>
        </SheetContent>
      </Sheet>
    )
  )
  const content = document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!
  // jsdom はレイアウトしないので、縦にはみ出してスクロールした状態を手で作る。
  const scroller = content.querySelector<HTMLElement>('[data-testid="scroller"]')!
  Object.defineProperty(scroller, "scrollHeight", { configurable: true, value: 1200 })
  Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 300 })
  Object.defineProperty(scroller, "scrollTop", { configurable: true, writable: true, value: scrollTop })
  return content
}

describe("Sheet swipeToClose: SVG の上から始めた下方向ドラッグ", () => {
  it.each(["row-icon", "row-icon-path"])(
    "本文がスクロール途中なら、%s の上から下へドラッグしても閉じず、スクロールを奪わない",
    (id) => {
      const onOpenChange = vi.fn()
      const content = mountBottom(onOpenChange, 400)
      const moves = touchSwipeDown(content.querySelector(`[data-testid="${id}"]`)!)
      expect(onOpenChange).not.toHaveBeenCalled()
      expect(content.style.transform).toBe("translate3d(0, 0px, 0)")
      // 本文のスクロールを止めていない（preventDefault していない）
      expect(moves.some((e) => e.defaultPrevented)).toBe(false)
    }
  )

  it("マウスでも、本文がスクロール途中なら SVG の上からの下方向ドラッグで閉じない", () => {
    const onOpenChange = vi.fn()
    const content = mountBottom(onOpenChange, 400)
    const icon = content.querySelector('[data-testid="row-icon-path"]')!
    // jsdom には PointerEvent が無いので MouseEvent に pointerType を後付けする。
    const fire = (type: string, y: number, buttons: number) => {
      const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 100, clientY: y, button: 0, buttons })
      Object.defineProperty(ev, "pointerType", { value: "mouse" })
      Object.defineProperty(ev, "pointerId", { value: 1 })
      act(() => {
        icon.dispatchEvent(ev)
      })
    }
    fire("pointerdown", 100, 1)
    for (let i = 1; i <= 5; i++) fire("pointermove", 100 + 50 * i, 1)
    fire("pointerup", 350, 0)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(content.style.transform).toBe("translate3d(0, 0px, 0)")
  })

  it("比較: 同じ行の文字の上からでも閉じない（従来どおり）", () => {
    const onOpenChange = vi.fn()
    const content = mountBottom(onOpenChange, 400)
    touchSwipeDown(content.querySelector('[data-testid="row-text"]')!)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it.each(["row-icon", "row-icon-path", "row-text"])(
    "本文が先頭（scrollTop 0）なら、%s の上からの下方向ドラッグで閉じる（従来どおり）",
    (id) => {
      const onOpenChange = vi.fn()
      const content = mountBottom(onOpenChange, 0)
      touchSwipeDown(content.querySelector(`[data-testid="${id}"]`)!)
      expect(onOpenChange).toHaveBeenCalledWith(false)
    }
  )
})
