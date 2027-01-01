// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import * as React from "react"
import { mount } from "./helpers"
import { Sheet, SheetContent } from "@/components/ui/sheet"

/**
 * #1075: SheetContent side="left" / "right"（swipeToClose の版も）の safe-area の余白を、クラス文字列の
 * contract として固定する（jsdom は env() を計算しない。実寸は __tests__/browser/sheet-side-safe-area.test.tsx）。
 */

function contentClass(node: React.ReactElement) {
  mount(<Sheet open>{node}</Sheet>)
  const el = document.querySelector<HTMLElement>('[data-slot="sheet-content"]')
  expect(el).not.toBeNull()
  return { className: el!.className, safeArea: el!.getAttribute("data-safe-area") }
}

const TOP = "pt-[calc(1.5rem_+_var(--Safe-Area-Inset-Top,env(safe-area-inset-top,0px)))]"
const BOTTOM = "pb-[calc(1.5rem_+_var(--ksk-sheet-bottom-inset,env(safe-area-inset-bottom,0px)))]"
// belle-todo PR #931 の暫定の上書き（使う側が足している下の余白）
const CONSUMER_BOTTOM = "pb-[calc(1.5rem_+_env(safe-area-inset-bottom,0px))]"

describe("左右の Sheet の safe-area の余白（#1075）", () => {
  for (const swipeToClose of [false, true]) {
    const label = swipeToClose ? "swipeToClose" : "通常"
    it(`${label} side="right": 上・下・右（出てくる側）に safe-area を足し、p-6 は残さない`, () => {
      const { className, safeArea } = contentClass(
        <SheetContent side="right" swipeToClose={swipeToClose} description="d">中身</SheetContent>
      )
      expect(safeArea).toBe("true")
      expect(className).toContain(TOP)
      expect(className).toContain(BOTTOM)
      expect(className).toContain("pr-[max(1.5rem,env(safe-area-inset-right,0px))]")
      expect(className).toContain("pl-6")
      expect(className.split(/\s+/)).not.toContain("p-6")
    })

    it(`${label} side="left": 左（出てくる側）に safe-area を足す`, () => {
      const { className } = contentClass(
        <SheetContent side="left" swipeToClose={swipeToClose} description="d">中身</SheetContent>
      )
      expect(className).toContain("pl-[max(1.5rem,env(safe-area-inset-left,0px))]")
      expect(className).toContain("pr-6")
      expect(className).toContain(TOP)
    })

    it(`${label} safeArea={false}: 従来どおり p-6 だけ`, () => {
      const { className, safeArea } = contentClass(
        <SheetContent side="right" swipeToClose={swipeToClose} safeArea={false} description="d">中身</SheetContent>
      )
      expect(safeArea).toBe("false")
      expect(className.split(/\s+/)).toContain("p-6")
      expect(className).not.toContain("safe-area-inset")
    })
  }

  it('padding={false}: safe-area だけ（1.5rem は足さない）', () => {
    const { className } = contentClass(
      <SheetContent side="left" padding={false} description="d">中身</SheetContent>
    )
    expect(className).toContain("pt-[var(--Safe-Area-Inset-Top,env(safe-area-inset-top,0px))]")
    expect(className).toContain("pb-[var(--ksk-sheet-bottom-inset,env(safe-area-inset-bottom,0px))]")
    expect(className).toContain("pl-[env(safe-area-inset-left,0px)]")
    expect(className).not.toContain("1.5rem")
  })

  it("使う側の p-4 は後勝ちで、DS の safe-area の余白を残さない（これまでどおり使う側の余白）", () => {
    const { className } = contentClass(
      <SheetContent side="left" className="w-72 p-4" description="d">中身</SheetContent>
    )
    expect(className.split(/\s+/)).toContain("p-4")
    expect(className).not.toContain("safe-area-inset")
  })

  it("使う側が pt / pb を足していても（belle-todo PR #931）、pt・pb のクラスは使う側の 1 つずつ（二重にならない）", () => {
    const { className } = contentClass(
      <SheetContent side="right" className={`w-full ${TOP} ${CONSUMER_BOTTOM}`} description="d">中身</SheetContent>
    )
    const tokens = className.split(/\s+/)
    expect(tokens.filter((t) => t.startsWith("pt-"))).toEqual([TOP])
    expect(tokens.filter((t) => t.startsWith("pb-"))).toEqual([CONSUMER_BOTTOM])
  })

  it("自分でホームバーの分を空けるフッター（KeyboardAwareSheetFooter・StickyActionBar）を置くと、下の safe-area を 0 にする口を持つ", () => {
    const { className } = contentClass(<SheetContent side="right" description="d">中身</SheetContent>)
    expect(className).toContain("has-[[data-slot=keyboard-aware-sheet-footer]]:[--ksk-sheet-bottom-inset:0px]")
    expect(className).toContain("has-[[data-slot=sticky-action-bar]]:[--ksk-sheet-bottom-inset:0px]")
  })
})
