import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { cdp, page, userEvent } from "vitest/browser"
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover"
import { DatePicker, DateRangePicker } from "@/components/ui/date-picker"
import { DateField } from "@/components/ui/date-field"
import { Combobox } from "@/components/ui/combobox"
import { MultiSelect } from "@/components/ui/multi-select"
import { TimePicker } from "@/components/ui/time-picker"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { PortalContainerProvider } from "@/components/ui/portal-container"
import "@/index.css"

/**
 * #1077（見つけた側: belle-todo#935）: 吹き出し（PopoverContent）が高さの上限と安全域のよけ方を持たず、
 * 幅 320・高さ 568 のスマホで、画面の中ほどより下の日付の欄のカレンダーが画面の上へはみ出し、
 * 月の名前と「前の月へ」「次の月へ」が時計・電池の表示の下に入るか画面の外へ出て押せなかった。
 *
 * 確かめること:
 * 1. 吹き出しが、上の安全域と下のホームバーを除いた範囲に収まる（中で縦に送れる）。
 * 2. カレンダーは中で送っても、月の名前と「前の月へ」「次の月へ」が見えて押せる。
 * 3. 安全域 0（Web・PC）・入りきる位置では、吹き出しの位置と大きさが変わらない。
 *
 * 安全域は CDP の Emulation.setSafeAreaInsetsOverride で env(safe-area-inset-*) を端末の値にする。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

async function setSafeArea(top: number, bottom: number) {
  // vitest の型には無い CDP コマンドなので never で通す
  await cdp().send("Emulation.setSafeAreaInsetsOverride" as never, { insets: { top, bottom } } as never)
}

afterEach(async () => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  document.body.style.pointerEvents = ""
  await setSafeArea(0, 0)
})

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 欄の上端を y=top に置いて描く（左右 16px の余白・幅 288px は belle-todo の詳細画面と同じ） */
async function mountAt(
  node: React.ReactElement,
  { width, height, top, safeTop = 0, safeBottom = 0 }: { width: number; height: number; top: number; safeTop?: number; safeBottom?: number },
) {
  await page.viewport(width, height)
  await setSafeArea(safeTop, safeBottom)
  container = document.createElement("div")
  container.style.cssText = `position:absolute;left:16px;top:${top}px;width:${Math.min(288, width - 32)}px`
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

async function open(selector: string) {
  const trigger = document.querySelector<HTMLElement>(selector)
  if (!trigger) throw new Error(`not found: ${selector}`)
  await userEvent.click(trigger)
  // 開く動き（zoom-in-95）が終わってから測る
  await wait(450)
}

function content(slot = "popover-content") {
  const el = document.querySelector<HTMLElement>(`[data-slot=${slot}]`)
  if (!el) throw new Error(`not found: [data-slot=${slot}]`)
  return el
}

/** 要素が [上の安全域, 画面の高さ − 下の安全域] の中にあり、中心を押すとその要素に当たる */
function expectVisibleAndHittable(el: Element, { height, safeTop, safeBottom }: { height: number; safeTop: number; safeBottom: number }) {
  const r = el.getBoundingClientRect()
  expect(r.top, `${el.textContent} の上端`).toBeGreaterThanOrEqual(safeTop - 0.5)
  expect(r.bottom, `${el.textContent} の下端`).toBeLessThanOrEqual(height - safeBottom + 0.5)
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  expect(hit && (hit === el || el.contains(hit)), `${el.textContent} の中心が別の要素に隠れていない`).toBe(true)
}

function expectInsideSafeArea(el: Element, { height, safeTop, safeBottom }: { height: number; safeTop: number; safeBottom: number }) {
  const r = el.getBoundingClientRect()
  expect(r.top).toBeGreaterThanOrEqual(safeTop - 0.5)
  expect(r.bottom).toBeLessThanOrEqual(height - safeBottom + 0.5)
}

function calendarParts() {
  const c = content()
  const buttons = c.querySelectorAll("nav button")
  const caption = c.querySelector("[role=status]")
  if (buttons.length !== 2 || !caption) throw new Error("カレンダーの見出し・月送りが見つからない")
  return { prev: buttons[0], next: buttons[1], caption }
}

/** 吹き出しの中で縦に送れる要素（無ければ null） */
function scroller(el: HTMLElement): HTMLElement | null {
  const all = [el, ...Array.from(el.querySelectorAll<HTMLElement>("*"))]
  return all.find((n) => n.scrollHeight > n.clientHeight + 1 && getComputedStyle(n).overflowY !== "visible") ?? null
}

const VALUE = new Date(2026, 4, 30) // 5 月 30 日（最後の週の行）

describe("DatePicker: 幅 320・高さ 568 の画面の下寄りの欄", () => {
  const APP = { width: 320, height: 568, safeTop: 20, safeBottom: 34 }
  // belle-todo#935 の実測位置（衣装「プリンセスライン」・衣装「Aライン」・式場の見学日）
  for (const top of [369, 353, 286]) {
    it(`アプリ（安全域 上 20・下 34）・欄の上端 y=${top}: カレンダーが安全域の中に収まり、月の名前と前後の月へが押せる`, async () => {
      await mountAt(<DatePicker value={VALUE} onChange={() => {}} />, { ...APP, top })
      await open("[data-slot=date-picker-trigger]")
      expectInsideSafeArea(content(), APP)
      const { prev, next, caption } = calendarParts()
      expectVisibleAndHittable(prev, APP)
      expectVisibleAndHittable(next, APP)
      expectVisibleAndHittable(caption, APP)
    })
  }

  it("中で一番下まで送っても、月の名前と前後の月へが見えて押せる。最後の週も見える", async () => {
    await mountAt(<DatePicker value={VALUE} onChange={() => {}} />, { ...APP, top: 286 })
    await open("[data-slot=date-picker-trigger]")
    const s = scroller(content())
    expect(s, "入りきらないので中で送れる").not.toBeNull()
    const at = () => ({ caption: calendarParts().caption.getBoundingClientRect().top, prev: calendarParts().prev.getBoundingClientRect().top })
    const before = at()
    s!.scrollTop = s!.scrollHeight
    await wait(50)
    expect(s!.scrollTop).toBeGreaterThan(0)
    const { prev, next, caption } = calendarParts()
    expectVisibleAndHittable(prev, APP)
    expectVisibleAndHittable(next, APP)
    expectVisibleAndHittable(caption, APP)
    // 月の名前と前後の月へは、送っても同じ位置に残る（一緒に動かない・ずれない）
    expect(at()).toEqual(before)
    const last = Array.from(content().querySelectorAll("[role=gridcell] button")).at(-1)!
    expectVisibleAndHittable(last, APP)
  })

  it("前の月へを押すと月が変わる（押せる）", async () => {
    await mountAt(<DatePicker value={VALUE} onChange={() => {}} />, { ...APP, top: 286 })
    await open("[data-slot=date-picker-trigger]")
    const before = calendarParts().caption.textContent
    await userEvent.click(calendarParts().prev)
    await wait(50)
    expect(calendarParts().caption.textContent).not.toBe(before)
  })

  it("Web（安全域 0）・欄の上端 y=343: カレンダーが画面の上へはみ出さない", async () => {
    const WEB = { width: 320, height: 568, safeTop: 0, safeBottom: 0 }
    await mountAt(<DatePicker value={VALUE} onChange={() => {}} />, { ...WEB, top: 343 })
    await open("[data-slot=date-picker-trigger]")
    expectInsideSafeArea(content(), WEB)
    const { prev, next, caption } = calendarParts()
    expectVisibleAndHittable(prev, WEB)
    expectVisibleAndHittable(next, WEB)
    expectVisibleAndHittable(caption, WEB)
  })

  it("DateField も同じ（DatePicker を使う）", async () => {
    await mountAt(<DateField triggerLabel="見学日" value="2026-05-30" onChange={() => {}} />, { ...APP, top: 286 })
    await open("[data-slot=date-picker-trigger]")
    expectInsideSafeArea(content(), APP)
    expectVisibleAndHittable(calendarParts().prev, APP)
  })

  it("キーボード: Enter で開いて矢印で日を移り、Esc で閉じると欄へフォーカスが戻る", async () => {
    await mountAt(<DatePicker value={VALUE} onChange={() => {}} />, { ...APP, top: 286 })
    const trigger = document.querySelector<HTMLElement>("[data-slot=date-picker-trigger]")!
    trigger.focus()
    await userEvent.keyboard("{Enter}")
    await wait(450)
    expect(document.activeElement?.closest("[data-slot=popover-content]")).not.toBeNull()
    // 開いた直後のフォーカスは選択中の日（5 月 30 日・最後の週）。縮んだ吹き出しの中でも見えるところまで送られる
    expect(document.activeElement?.textContent).toBe("30")
    expectVisibleAndHittable(document.activeElement!, APP)
    expectVisibleAndHittable(calendarParts().caption, APP)
    const first = document.activeElement
    await userEvent.keyboard("{ArrowUp}")
    await wait(50)
    expect(document.activeElement).not.toBe(first)
    expect(document.activeElement?.closest("[data-slot=popover-content]")).not.toBeNull()
    // 送られた位置でも、フォーカスのある日が見えている
    expectVisibleAndHittable(document.activeElement!, APP)
    await userEvent.keyboard("{Escape}")
    await wait(300)
    expect(document.activeElement).toBe(trigger)
  })

  it("フォーカスのある日を送って月の名前の下へ通しても、月の名前の上には出ない", async () => {
    await mountAt(<DatePicker value={new Date(2026, 4, 5)} onChange={() => {}} />, { ...APP, top: 286 })
    const trigger = document.querySelector<HTMLElement>("[data-slot=date-picker-trigger]")!
    trigger.focus()
    await userEvent.keyboard("{Enter}")
    await wait(450)
    const day = document.activeElement as HTMLElement
    expect(day.textContent).toBe("5")
    const s = scroller(content())!
    const caption = calendarParts().caption.parentElement!
    // フォーカスのある日の中心を、月の名前の中心の高さまで送る
    const d = day.getBoundingClientRect()
    const c = caption.getBoundingClientRect()
    s.scrollTop += d.top + d.height / 2 - (c.top + c.height / 2)
    await wait(50)
    const x = d.left + d.width / 2
    const y = c.top + c.height / 2
    const hit = document.elementFromPoint(x, y)
    expect(hit && caption.contains(hit), "月の名前の面が上に来る").toBe(true)
  })
})

describe("開閉の動き", () => {
  it("閉じるときも閉じる動き（fade-out / zoom-out）が出てから外れる（Portal が中身の要素を受け取れている）", async () => {
    await mountAt(
      <Popover>
        <PopoverTrigger data-testid="t">開く</PopoverTrigger>
        <PopoverContent>中身</PopoverContent>
      </Popover>,
      { width: 390, height: 844, top: 200 },
    )
    await open("[data-testid=t]")
    await userEvent.keyboard("{Escape}")
    // 閉じる動きの間は data-state=closed のまま残る（Portal の Presence が要素を見失うと即座に外れる）
    expect(document.querySelector("[data-slot=popover-content][data-state=closed]")).not.toBeNull()
    await wait(400)
    expect(document.querySelector("[data-slot=popover-content]")).toBeNull()
  })
})

describe("入りきる位置・PC では変わらない", () => {
  it("幅 390・高さ 844・欄の上端 y=546（上に開いて入りきる）: 中で送らず、欄の 4px 上に下端がそろう", async () => {
    await mountAt(<DatePicker value={VALUE} onChange={() => {}} />, { width: 390, height: 844, top: 546, safeTop: 47, safeBottom: 34 })
    await open("[data-slot=date-picker-trigger]")
    expect(scroller(content())).toBeNull()
    const trigger = document.querySelector("[data-slot=date-picker-trigger]")!.getBoundingClientRect()
    const c = content().getBoundingClientRect()
    expect(Math.round(trigger.top - c.bottom)).toBe(4)
  })

  it("PC（1280×800）・欄の上端 y=200: 下に開き、中で送らない", async () => {
    await mountAt(<DatePicker value={VALUE} onChange={() => {}} />, { width: 1280, height: 800, top: 200 })
    await open("[data-slot=date-picker-trigger]")
    expect(scroller(content())).toBeNull()
    const trigger = document.querySelector("[data-slot=date-picker-trigger]")!.getBoundingClientRect()
    const c = content().getBoundingClientRect()
    expect(Math.round(c.top - trigger.bottom)).toBe(4)
  })
})

describe("ほかの吹き出しも安全域の中に収まる（幅 320・高さ 568・安全域 上 20・下 34）", () => {
  const APP = { width: 320, height: 568, safeTop: 20, safeBottom: 34 }

  it("Popover（背の高い中身）", async () => {
    await mountAt(
      <Popover>
        <PopoverTrigger data-testid="t">開く</PopoverTrigger>
        <PopoverContent>
          <div style={{ height: 700 }}>背の高い中身</div>
        </PopoverContent>
      </Popover>,
      { ...APP, top: 300 },
    )
    await open("[data-testid=t]")
    expectInsideSafeArea(content(), APP)
    expect(scroller(content())).not.toBeNull()
  })

  it("DateRangePicker（2 か月が縦に並ぶ）", async () => {
    await mountAt(<DateRangePicker value={{ from: VALUE }} onChange={() => {}} />, { ...APP, top: 300 })
    await open("[data-slot=date-range-picker-trigger]")
    expectInsideSafeArea(content(), APP)
    const s = scroller(content())
    expect(s).not.toBeNull()
    s!.scrollTop = s!.scrollHeight
    await wait(50)
    const nav = content().querySelectorAll("nav button")
    expectVisibleAndHittable(nav[0], APP)
    expectVisibleAndHittable(nav[1], APP)
  })

  it("TimePicker", async () => {
    await mountAt(<TimePicker value="09:00" onChange={() => {}} />, { ...APP, top: 20 })
    await open("[data-slot=time-picker-trigger]")
    expectInsideSafeArea(content(), APP)
  })

  it("Combobox: 検索欄は送られず見えたまま、一覧が縮む", async () => {
    const options = Array.from({ length: 30 }, (_, i) => ({ value: `v${i}`, label: `項目 ${i}` }))
    await mountAt(<Combobox options={options} placeholder="選ぶ" />, { ...APP, top: 240 })
    await open("button")
    expectInsideSafeArea(content(), APP)
    const input = content().querySelector("input")!
    expectVisibleAndHittable(input, APP)
  })

  it("MultiSelect: 検索欄は見えたまま、吹き出しが安全域の中", async () => {
    const options = Array.from({ length: 30 }, (_, i) => ({ value: `v${i}`, label: `項目 ${i}` }))
    await mountAt(<MultiSelect options={options} placeholder="選ぶ" />, { ...APP, top: 240 })
    await open("button")
    expectInsideSafeArea(content(), APP)
    const input = content().querySelector("input")!
    expectVisibleAndHittable(input, APP)
  })

  it("DropdownMenu", async () => {
    await mountAt(
      <DropdownMenu>
        <DropdownMenuTrigger data-testid="t">メニュー</DropdownMenuTrigger>
        <DropdownMenuContent>
          {Array.from({ length: 20 }, (_, i) => (
            <DropdownMenuItem key={i}>項目 {i}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>,
      { ...APP, top: 260 },
    )
    await userEvent.click(document.querySelector<HTMLElement>("[data-testid=t]")!)
    await wait(450)
    expectInsideSafeArea(content("dropdown-menu-content"), APP)
  })

  it("Select", async () => {
    await mountAt(
      <Select defaultValue="v0">
        <SelectTrigger data-testid="t" aria-label="並び順"><SelectValue /></SelectTrigger>
        <SelectContent>
          {Array.from({ length: 20 }, (_, i) => (
            <SelectItem key={i} value={`v${i}`}>項目 {i}</SelectItem>
          ))}
        </SelectContent>
      </Select>,
      { ...APP, top: 260 },
    )
    await userEvent.click(document.querySelector<HTMLElement>("[data-testid=t]")!)
    await wait(450)
    expectInsideSafeArea(content("select-content"), APP)
  })
})

describe("測る場所・Select の開閉", () => {
  it("PortalContainerProvider の中で --Safe-Area-Inset-Top を上書きしていれば、その値をよける", async () => {
    const portal = document.createElement("div")
    portal.style.setProperty("--Safe-Area-Inset-Top", "40px")
    document.body.appendChild(portal)
    try {
      await mountAt(
        <PortalContainerProvider container={portal}>
          <DatePicker value={VALUE} onChange={() => {}} />
        </PortalContainerProvider>,
        { width: 320, height: 568, top: 286 },
      )
      await open("[data-slot=date-picker-trigger]")
      expect(portal.querySelector("[data-slot=popover-content]")).not.toBeNull()
      expectInsideSafeArea(content(), { height: 568, safeTop: 40, safeBottom: 0 })
    } finally {
      if (root) act(() => root!.unmount())
      root = undefined
      portal.remove()
    }
  })

  const items = Array.from({ length: 5 }, (_, i) => (
    <SelectItem key={i} value={`v${i}`}>項目 {i}</SelectItem>
  ))

  it("Select（非制御）: 押すと開き、Esc で閉じる。onOpenChange は true → false で呼ばれる", async () => {
    const calls: boolean[] = []
    await mountAt(
      <Select defaultValue="v0" onOpenChange={(o) => calls.push(o)}>
        <SelectTrigger data-testid="t" aria-label="並び順"><SelectValue /></SelectTrigger>
        <SelectContent>{items}</SelectContent>
      </Select>,
      { width: 390, height: 844, top: 200 },
    )
    await userEvent.click(document.querySelector<HTMLElement>("[data-testid=t]")!)
    await wait(300)
    expect(document.querySelector("[data-slot=select-content]")).not.toBeNull()
    await userEvent.keyboard("{Escape}")
    await wait(300)
    expect(document.querySelector("[data-slot=select-content]")).toBeNull()
    expect(calls).toEqual([true, false])
  })

  it("Select（制御）: open={false} のままなら押しても開かず、onOpenChange(true) だけ呼ばれる", async () => {
    const calls: boolean[] = []
    await mountAt(
      <Select open={false} defaultValue="v0" onOpenChange={(o) => calls.push(o)}>
        <SelectTrigger data-testid="t" aria-label="並び順"><SelectValue /></SelectTrigger>
        <SelectContent>{items}</SelectContent>
      </Select>,
      { width: 390, height: 844, top: 200 },
    )
    await userEvent.click(document.querySelector<HTMLElement>("[data-testid=t]")!)
    await wait(300)
    expect(document.querySelector("[data-slot=select-content]")).toBeNull()
    expect(calls).toEqual([true])
  })

  it("Select（defaultOpen）: 最初から開いている", async () => {
    await mountAt(
      <Select defaultOpen defaultValue="v0">
        <SelectTrigger aria-label="並び順"><SelectValue /></SelectTrigger>
        <SelectContent>{items}</SelectContent>
      </Select>,
      { width: 390, height: 844, top: 200 },
    )
    await wait(300)
    expect(document.querySelector("[data-slot=select-content]")).not.toBeNull()
  })
})
