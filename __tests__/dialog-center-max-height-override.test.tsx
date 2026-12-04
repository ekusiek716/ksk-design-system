/**
 * @vitest-environment jsdom
 *
 * 中央表示の DialogContent に既定の高さ上限（`max-h-[calc(100dvh_-_4rem)] overflow-y-auto`）を
 * 足した変更で、呼び出し側が自分で決めていた高さ・スクロールの指定が置き換わらず、そのまま
 * 勝つことを固定する。
 *
 * - ResponsiveOverlayFrame のデスクトップ分岐（preset / float / plain）は中央の DialogContent を
 *   使い、自前の `max-h-[min(...)]` と overflow を持つ。belle-todo の初回の課金案内
 *   （InitialPaywallScreen: `preset="mobile-full" desktopPosition="center"`）はこの経路で、
 *   面は overflow-hidden・内側の DetailSheetBody がスクロールする。既定の overflow-y-auto が
 *   残るとスクロール領域が二重になる。
 * - 使う側が DialogContent に直接 `max-h-[...] overflow-y-auto` を渡す回避策
 *   （belle-todo の BulkInviteDialog・SeatingPlacementDialog・WebPaywallSheet）も、
 *   渡した上限だけが残る。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Dialog, DialogContent, DialogTitle } from "../src/components/ui/dialog"
import { ResponsiveDialog } from "../src/components/ui/responsive-dialog"
import { SheetTitle } from "../src/components/ui/sheet"
import { ResponsiveOverlayFrame } from "../src/components/patterns/responsive-overlay-frame"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const DEFAULT_CAP = "max-h-[calc(100dvh_-_4rem)]"

/** viewport 幅を px で与え、matchMedia を `(min-width: Npx)` に応答させる。 */
function stubViewport(width: number) {
  vi.stubGlobal("matchMedia", (query: string) => {
    const match = /min-width:\s*(\d+(?:\.\d+)?)px/.exec(query)
    const min = match ? Number(match[1]) : Number.POSITIVE_INFINITY
    return {
      matches: width >= min,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }
  })
}

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

function contentClasses(): string[] {
  const el = document.querySelector<HTMLElement>('[data-slot="dialog-content"]')
  expect(el).not.toBeNull()
  return el!.className.split(/\s+/)
}

/** 置き換えが起きていれば、高さ上限のクラスは 1 つだけ残る */
function maxHeightClasses(classes: string[]) {
  return classes.filter((c) => /^max-h-/.test(c))
}

describe("中央 DialogContent の既定の高さ上限は、呼び出し側の指定に置き換わる", () => {
  it("呼び出し側が何も渡さなければ既定の上限とスクロールが付く", () => {
    act(() =>
      root.render(
        <Dialog open>
          <DialogContent>
            <DialogTitle>t</DialogTitle>
          </DialogContent>
        </Dialog>
      )
    )
    const classes = contentClasses()
    expect(maxHeightClasses(classes)).toEqual([DEFAULT_CAP])
    expect(classes).toContain("overflow-y-auto")
  })

  it("DialogContent に直接渡した max-h / overflow が既定を置き換える（belle-todo の回避策の形）", () => {
    act(() =>
      root.render(
        <Dialog open>
          <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogTitle>t</DialogTitle>
          </DialogContent>
        </Dialog>
      )
    )
    const classes = contentClasses()
    expect(maxHeightClasses(classes)).toEqual(["max-h-[85vh]"])
    expect(classes.filter((c) => c === "overflow-y-auto")).toHaveLength(1)
  })

  it("overflow-hidden を渡すと既定の overflow-y-auto は外れる（中身のスクロールを子側に置く形）", () => {
    act(() =>
      root.render(
        <Dialog open>
          <DialogContent className="overflow-hidden">
            <DialogTitle>t</DialogTitle>
          </DialogContent>
        </Dialog>
      )
    )
    const classes = contentClasses()
    expect(classes).toContain("overflow-hidden")
    expect(classes).not.toContain("overflow-y-auto")
    expect(maxHeightClasses(classes)).toEqual([DEFAULT_CAP])
  })

  it("max-h-[none] を渡すと上限そのものが外れる（JSDoc に書いた外し方）", () => {
    act(() =>
      root.render(
        <Dialog open>
          <DialogContent className="max-h-[none]">
            <DialogTitle>t</DialogTitle>
          </DialogContent>
        </Dialog>
      )
    )
    expect(maxHeightClasses(contentClasses())).toEqual(["max-h-[none]"])
  })

  it("h-[100dvh] だけでは上限が残る（全画面化は position=\"fullscreen\" を使う。JSDoc の注意書きの根拠）", () => {
    act(() =>
      root.render(
        <Dialog open>
          <DialogContent className="h-[100dvh]">
            <DialogTitle>t</DialogTitle>
          </DialogContent>
        </Dialog>
      )
    )
    const classes = contentClasses()
    expect(classes).toContain("h-[100dvh]")
    expect(maxHeightClasses(classes)).toEqual([DEFAULT_CAP])
  })

  it.each([
    ["mobile-full", "max-h-[min(90dvh,44rem)]"],
    ["mobile-page", "max-h-[min(90dvh,44rem)]"],
    ["mobile-form", "max-h-[min(85dvh,40rem)]"],
    ["desktop-floating", "max-h-[min(86dvh,42rem)]"],
  ] as const)(
    "ResponsiveOverlayFrame preset=%s のデスクトップ中央は自前の上限と overflow-hidden のまま",
    (preset, cap) => {
      stubViewport(1280)
      act(() =>
        root.render(
          <ResponsiveDialog open onOpenChange={() => {}} breakpoint="md">
            <ResponsiveOverlayFrame preset={preset} desktopPosition="center" description="d">
              <SheetTitle>t</SheetTitle>
            </ResponsiveOverlayFrame>
          </ResponsiveDialog>
        )
      )
      const classes = contentClasses()
      expect(maxHeightClasses(classes)).toEqual([cap])
      expect(classes).toContain("overflow-hidden")
      // 面と内側の両方がスクロール領域になる二重スクロールを起こさない
      expect(classes).not.toContain("overflow-y-auto")
    }
  )

  it("ResponsiveOverlayFrame side=float のデスクトップ中央は自前の上限のまま", () => {
    stubViewport(1280)
    act(() =>
      root.render(
        <ResponsiveDialog open onOpenChange={() => {}} breakpoint="md">
          <ResponsiveOverlayFrame side="float" description="d">
            <SheetTitle>t</SheetTitle>
          </ResponsiveOverlayFrame>
        </ResponsiveDialog>
      )
    )
    const classes = contentClasses()
    expect(maxHeightClasses(classes)).toEqual(["max-h-[min(85dvh,46rem)]"])
    expect(classes.filter((c) => c === "overflow-y-auto")).toHaveLength(1)
  })

  it("ResponsiveOverlayFrame preset=plain のデスクトップ中央は自前の上限のまま", () => {
    stubViewport(1280)
    act(() =>
      root.render(
        <ResponsiveDialog open onOpenChange={() => {}} breakpoint="md">
          <ResponsiveOverlayFrame preset="plain" description="d">
            <SheetTitle>t</SheetTitle>
          </ResponsiveOverlayFrame>
        </ResponsiveDialog>
      )
    )
    const classes = contentClasses()
    expect(maxHeightClasses(classes)).toEqual(["max-h-[min(90dvh,46rem)]"])
    expect(classes.filter((c) => c === "overflow-y-auto")).toHaveLength(1)
  })
})
