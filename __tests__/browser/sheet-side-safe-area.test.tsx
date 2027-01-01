import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { cdp, page } from "vitest/browser"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { SideDrawerFrame } from "@/components/patterns/side-drawer-frame"
import { KeyboardAwareSheetFooter } from "@/components/patterns/keyboard-aware-sheet-footer"
import { Button } from "@/components/ui/button"
import "@/index.css"

/**
 * #1075（見つけた側: belle-todo#930）: 左右から出る Sheet（side="left" / "right"）は safeArea（既定 true）を
 * 見ておらず、iPhone アプリで画面いっぱいに広げると、上端の中身が時計・電池の表示に、一番下の中身が
 * ホームバーに重なった（390 幅で名前 y=28〜60・閉じる y=24〜64。上の安全域 47px の中）。
 *
 * 確かめること:
 * 1. 安全域があるとき、上は 1.5rem + 上の安全域、下は 1.5rem + 下の安全域、出てくる側は max(1.5rem, 横の安全域)。
 * 2. 安全域 0（Web・PC）では従来の p-6（24px）のまま。
 * 3. padding={false} は安全域だけ。safeArea={false} は従来どおり。
 * 4. 使う側が同じ余白を className で足していても（belle-todo PR #931 の暫定）、余白は二重にならない。
 *
 * 安全域は CDP の Emulation.setSafeAreaInsetsOverride で env(safe-area-inset-*) を端末の値にする。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

type Insets = { top?: number; bottom?: number; left?: number; right?: number }
async function setSafeArea(insets: Insets) {
  await cdp().send("Emulation.setSafeAreaInsetsOverride" as never, { insets: { top: 0, bottom: 0, left: 0, right: 0, ...insets } } as never)
}

afterEach(async () => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  document.body.style.pointerEvents = ""
  await setSafeArea({})
})

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function mount(node: React.ReactElement, width: number, height: number, insets: Insets = {}) {
  await page.viewport(width, height)
  await setSafeArea(insets)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
  // 横から出る動きが終わってから測る
  await wait(700)
}

function content() {
  const el = document.querySelector<HTMLElement>("[data-slot=sheet-content]")
  if (!el) throw new Error("not found: sheet-content")
  return el
}

function padding(el: HTMLElement) {
  const s = getComputedStyle(el)
  return {
    top: Math.round(parseFloat(s.paddingTop)),
    bottom: Math.round(parseFloat(s.paddingBottom)),
    left: Math.round(parseFloat(s.paddingLeft)),
    right: Math.round(parseFloat(s.paddingRight)),
  }
}

function SideSheet({
  side,
  swipeToClose,
  className = "w-full",
  padding: pad,
  safeArea,
}: {
  side: "left" | "right"
  swipeToClose?: boolean
  className?: string
  padding?: boolean
  safeArea?: boolean
}) {
  return (
    <Sheet open>
      <SheetContent side={side} swipeToClose={swipeToClose} className={className} padding={pad} safeArea={safeArea} description="詳細">
        <SheetTitle>カップルの詳細</SheetTitle>
        <div style={{ height: 1200 }}>長い中身</div>
        <p data-testid="last">一番下の文字</p>
      </SheetContent>
    </Sheet>
  )
}

const IPHONE = { top: 47, bottom: 34 }

describe("左右の Sheet の安全域（iPhone 390×844・上 47・下 34）", () => {
  for (const side of ["right", "left"] as const) {
    for (const swipeToClose of [false, true]) {
      it(`side="${side}"${swipeToClose ? " swipeToClose" : ""}: 上は 24+47、下は 24+34。見出しが時計・電池の表示に重ならない`, async () => {
        await mount(<SideSheet side={side} swipeToClose={swipeToClose} className="w-full overflow-y-auto" />, 390, 844, IPHONE)
        const el = content()
        expect(padding(el)).toMatchObject({ top: 24 + 47, bottom: 24 + 34 })
        const title = document.querySelector("[data-slot=sheet-title]")!.getBoundingClientRect()
        expect(title.top).toBeGreaterThanOrEqual(47)
        // 一番下まで送ったとき、最後の文字がホームバー（下 34px）に入らない
        el.scrollTop = el.scrollHeight
        await wait(50)
        const last = document.querySelector("[data-testid=last]")!.getBoundingClientRect()
        expect(last.bottom).toBeLessThanOrEqual(844 - 34)
      })
    }
  }

  it('padding={false} は安全域だけ（上 47・下 34、横は 0）', async () => {
    await mount(<SideSheet side="left" padding={false} className="w-64" />, 390, 844, IPHONE)
    expect(padding(content())).toEqual({ top: 47, bottom: 34, left: 0, right: 0 })
  })

  it("safeArea={false} は従来どおり p-6（24px）", async () => {
    await mount(<SideSheet side="right" safeArea={false} />, 390, 844, IPHONE)
    expect(padding(content())).toEqual({ top: 24, bottom: 24, left: 24, right: 24 })
  })

  it("使う側が同じ余白を className で足していても二重にならない（belle-todo PR #931 の暫定の上書き）", async () => {
    await mount(
      <SideSheet
        side="right"
        className="w-full sm:max-w-md overflow-y-auto flex flex-col pt-[calc(1.5rem_+_var(--Safe-Area-Inset-Top,env(safe-area-inset-top,0px)))] pb-[calc(1.5rem_+_env(safe-area-inset-bottom,0px))]"
      />,
      390,
      844,
      IPHONE,
    )
    expect(padding(content())).toMatchObject({ top: 24 + 47, bottom: 24 + 34 })
  })

  it("使う側が p-4 を渡したときは、これまでどおり使う側の余白（16px）", async () => {
    await mount(<SideSheet side="left" className="w-72 p-4" />, 390, 844, IPHONE)
    expect(padding(content())).toEqual({ top: 16, bottom: 16, left: 16, right: 16 })
  })
})

describe("自分でホームバーの分を空けるフッターがあるときは、下を二重に空けない", () => {
  it("SideDrawerFrame（padding なし）+ KeyboardAwareSheetFooter: 枠の下は 0、フッターがホームバーの分（34）を持つ", async () => {
    await mount(
      <Sheet open>
        <SideDrawerFrame description="絞り込み">
          <SheetTitle>絞り込み</SheetTitle>
          <div className="flex-1 overflow-y-auto">中身</div>
          <KeyboardAwareSheetFooter>
            <Button>適用</Button>
          </KeyboardAwareSheetFooter>
        </SideDrawerFrame>
      </Sheet>,
      390,
      844,
      IPHONE,
    )
    expect(padding(content())).toMatchObject({ top: 47, bottom: 0 })
    const footer = document.querySelector<HTMLElement>("[data-slot=keyboard-aware-sheet-footer]")!
    expect(Math.round(parseFloat(getComputedStyle(footer).paddingBottom))).toBe(34)
    expect(Math.round(footer.getBoundingClientRect().bottom)).toBe(844)
  })

  it("padding ありの Sheet + KeyboardAwareSheetFooter: 枠の下は従来の 24 のまま", async () => {
    await mount(
      <Sheet open>
        <SheetContent side="right" className="w-full flex flex-col" description="d">
          <SheetTitle>詳細</SheetTitle>
          <KeyboardAwareSheetFooter>
            <Button>保存</Button>
          </KeyboardAwareSheetFooter>
        </SheetContent>
      </Sheet>,
      390,
      844,
      IPHONE,
    )
    expect(padding(content())).toMatchObject({ top: 24 + 47, bottom: 24 })
  })
})

describe("安全域 0（Web・PC）では変わらない", () => {
  for (const [w, h] of [[390, 844], [1280, 800]] as const) {
    for (const side of ["right", "left"] as const) {
      it(`${w}×${h} side="${side}": p-6（24px）のまま`, async () => {
        await mount(<SideSheet side={side} className="w-3/4" />, w, h)
        expect(padding(content())).toEqual({ top: 24, bottom: 24, left: 24, right: 24 })
      })
    }
  }
})

describe("横向き（844×390・左右 47・下 21）", () => {
  it('side="left": 出てくる側（左）は max(24, 47) = 47、反対側は 24', async () => {
    await mount(<SideSheet side="left" className="w-3/4" />, 844, 390, { left: 47, right: 47, bottom: 21 })
    expect(padding(content())).toEqual({ top: 24, bottom: 24 + 21, left: 47, right: 24 })
  })

  it('side="right" swipeToClose: 出てくる側（右）は 47、反対側は 24', async () => {
    await mount(<SideSheet side="right" swipeToClose className="w-3/4" />, 844, 390, { left: 47, right: 47, bottom: 21 })
    expect(padding(content())).toEqual({ top: 24, bottom: 24 + 21, left: 24, right: 47 })
  })
})
