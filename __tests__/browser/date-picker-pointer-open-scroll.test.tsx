import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page, userEvent } from "vitest/browser"
import { DatePicker, DateRangePicker } from "@/components/ui/date-picker"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import "@/index.css"

/**
 * #1082: 吹き出しのカレンダー（DatePicker・DateField・DateTimePicker・DateRangePicker）が縦・横に入りきらず
 * 中で送る状態のとき、ポインタ（マウス・指）で開くと、WebKit（Safari 系）だけが開いた直後に日の並びを
 * 選んである日まで送っていた。送ると、曜日の行と月の頭の週が月の名前（sticky）の下に隠れる。
 * #1077（PR #1078）の決まりは「ポインタで開いたときは送らない（曜日の行と月の頭を見せたまま）」で、
 * Chromium はその見え方だった。
 *
 * 原因（確認済み）: react-day-picker の autoFocus の focus() は吹き出しが縮む前に呼ばれる。Chromium は focus() の
 * その場で送る（縮む前なので送る必要が無い）。WebKit は送りを次のレイアウトまで遅らせ、縮んだ後に送る。
 *
 * 決めたこと: 選んである日が下の週・右の列にあって、戻すと見えなくなるときも一番上・左へ戻す
 * （Chromium の今の見え方と #1078 の決まりに合わせる。選んである日は欄の文字で見えている）。
 * キーボードで開いたとき（フォーカスのある日が :focus-visible）は従来どおり、選んである日を見える所まで送る。
 *
 * Chromium では直す前から通る（Chromium の動きを変えていないことの確認を兼ねる）。WebKit では直す前は
 * 「ポインタで開く」の 9 件が落ちた（送った量 26〜191px）。WebKit で流すには `npm run test:browser:webkit`。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const html = document.documentElement
let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  document.body.style.pointerEvents = ""
  html.style.removeProperty("font-size")
  html.style.removeProperty("--Product-Type-Unit")
})

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 文字の大きさ（100 / 150 / 200%）と画面の大きさを当て、欄を左右 16px の余白の中・上端 y=top に描く */
async function mount(node: React.ReactElement, { width, height, scale = 100, top = 40 }: { width: number; height: number; scale?: number; top?: number }) {
  await page.viewport(width, height)
  if (scale !== 100) {
    html.style.setProperty("font-size", `${(16 * scale) / 100}px`)
    html.style.setProperty("--Product-Type-Unit", "0.0625rem")
  }
  container = document.createElement("div")
  container.style.cssText = `position:absolute;left:16px;top:${top}px;width:${width - 32}px`
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

async function openByPointer(selector = "[data-slot=date-picker-trigger]") {
  await userEvent.click(document.querySelector<HTMLElement>(selector)!)
  // 開く動き（zoom-in-95）が終わってから測る
  await wait(450)
  return document.querySelector<HTMLElement>("[data-slot=popover-content]")!
}

function parts(content: HTMLElement) {
  const calendar = content.querySelector<HTMLElement>("[data-slot=calendar]")!
  const months = (calendar.firstElementChild?.matches("nav") ? calendar.children[1] : calendar.firstElementChild) as HTMLElement
  const caption = calendar.querySelector<HTMLElement>("[role=status]")!.parentElement!
  const weekdays = calendar.querySelector<HTMLElement>("thead")!
  const selected = calendar.querySelector<HTMLElement>("[data-selected] button")!
  const firstDay = calendar.querySelector<HTMLElement>("[role=gridcell] button")!
  return { calendar, months, caption, weekdays, selected, firstDay }
}

/** 中心を押すとその要素に当たる（月の名前などの下に隠れていない） */
function expectHittable(el: Element, label: string) {
  const r = el.getBoundingClientRect()
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  expect(hit && (hit === el || el.contains(hit)), `${label} の中心が別の要素に隠れていない`).toBe(true)
}

/** 日の並びが一番上・左のまま。曜日の行が月の名前の下に隠れず、1 週目の最初の日が押せる */
function expectAtStart(content: HTMLElement) {
  const { months, caption, weekdays, firstDay } = parts(content)
  expect(months.scrollTop, "日の並びを縦に送っていない").toBe(0)
  expect(months.scrollLeft, "日の並びを横に送っていない").toBe(0)
  expect(weekdays.getBoundingClientRect().top, "曜日の行が月の名前の下に隠れていない").toBeGreaterThanOrEqual(caption.getBoundingClientRect().bottom - 0.5)
  expectHittable(firstDay, "1 週目の最初の日")
}

const LAST_ROW_SAT = new Date(2026, 4, 30) // 2026 年 5 月 30 日（土曜・右端の列・5 行目）
const LAST_ROW_SUN = new Date(2026, 4, 31) // 2026 年 5 月 31 日（日曜・左端の列・6 行目）
const FIRST_ROW_SAT = new Date(2026, 4, 2) // 2026 年 5 月 2 日（土曜・右端の列・1 行目）

describe("ポインタで開く: 中で送る状態でも、日の並びは一番上・左のまま（曜日の行と月の頭が見える）", () => {
  it("Issue の条件（幅 320×568・文字 200%・欄の上端 y=40・値は 5 行目の土曜）", async () => {
    await mount(<DatePicker value={LAST_ROW_SAT} onChange={() => {}} />, { width: 320, height: 568, scale: 200 })
    const content = await openByPointer()
    const { months, selected } = parts(content)
    expect(months.scrollHeight, "縦に入りきらない（中で送る状態）").toBeGreaterThan(months.clientHeight)
    expect(months.scrollWidth, "横にも入りきらない").toBeGreaterThan(months.clientWidth)
    expectAtStart(content)
    // 決めたこと: 選んである日が送る領域の下（見えない所）にあっても、送って見せない（Chromium と同じ）
    expect(selected.getBoundingClientRect().top).toBeGreaterThan(months.getBoundingClientRect().bottom - 0.5)
    // フォーカスは選んである日にある（キーボードを押せば、そこから移れる）
    expect(document.activeElement).toBe(selected)
  })

  for (const c of [
    { width: 320, height: 568, scale: 200, value: LAST_ROW_SUN, top: 40, label: "幅 320・文字 200%・6 行目の日曜" },
    { width: 320, height: 568, scale: 200, value: LAST_ROW_SUN, top: 448, label: "幅 320・文字 200%・6 行目の日曜・欄が下寄り（上に開く）" },
    { width: 320, height: 568, scale: 150, value: LAST_ROW_SUN, top: 40, label: "幅 320・文字 150%・6 行目の日曜" },
    // 文字 100% でも、画面の中ほどの欄（belle-todo#935 の位置）は上下どちらにも入りきらず中で送る
    { width: 320, height: 568, scale: 100, value: LAST_ROW_SUN, top: 286, label: "幅 320・文字 100%・6 行目の日曜・欄の上端 y=286" },
    { width: 375, height: 667, scale: 200, value: LAST_ROW_SUN, top: 40, label: "幅 375・文字 200%・6 行目の日曜" },
    { width: 1280, height: 800, scale: 200, value: LAST_ROW_SUN, top: 40, label: "PC 1280×800・文字 200%・6 行目の日曜" },
  ])
    it(c.label, async () => {
      await mount(<DatePicker value={c.value} onChange={() => {}} />, c)
      const content = await openByPointer()
      expect(parts(content).months.scrollHeight, "縦に入りきらない（中で送る状態）").toBeGreaterThan(parts(content).months.clientHeight)
      expectAtStart(content)
    })

  it("1 行目の右端の日（幅 320・文字 200%）: 横にも送らない", async () => {
    await mount(<DatePicker value={FIRST_ROW_SAT} onChange={() => {}} />, { width: 320, height: 568, scale: 200 })
    const content = await openByPointer()
    expect(parts(content).months.scrollWidth).toBeGreaterThan(parts(content).months.clientWidth)
    expectAtStart(content)
  })

  it("DateRangePicker（幅 320・文字 200%・2 か月が縦に並ぶ）", async () => {
    await mount(<DateRangePicker value={{ from: LAST_ROW_SAT }} onChange={() => {}} />, { width: 320, height: 568, scale: 200 })
    const content = await openByPointer("[data-slot=date-range-picker-trigger]")
    expectAtStart(content)
  })

  it("Dialog の中（幅 320・文字 200%・5 行目の土曜）: もともと送らなかった見え方のまま", async () => {
    await mount(
      <Dialog open>
        <DialogContent>
          <DialogTitle>編集</DialogTitle>
          <DatePicker value={LAST_ROW_SAT} onChange={() => {}} />
        </DialogContent>
      </Dialog>,
      { width: 320, height: 568, scale: 200 },
    )
    // Dialog の入場と、開いた直後の自動フォーカスが落ち着くまで待つ
    await wait(500)
    const content = await openByPointer()
    expect(parts(content).months.scrollHeight).toBeGreaterThan(parts(content).months.clientHeight)
    expectAtStart(content)
  })

  it("開いた後に利用者が送った位置は戻さない（一番下・右まで送ったまま）", async () => {
    await mount(<DatePicker value={LAST_ROW_SAT} onChange={() => {}} />, { width: 320, height: 568, scale: 200 })
    const content = await openByPointer()
    const { months } = parts(content)
    months.scrollTo({ top: months.scrollHeight, left: months.scrollWidth })
    await wait(200)
    expect(months.scrollTop).toBe(months.scrollHeight - months.clientHeight)
    expect(months.scrollLeft).toBe(months.scrollWidth - months.clientWidth)
    expectHittable(parts(content).selected, "選んである日")
  })
})

describe("キーボードで開く: 従来どおり、選んである日を月の名前の下から出して見せる", () => {
  it("幅 320・文字 200%・5 行目の土曜: 縦にも横にも送り、選んである日が押せる", async () => {
    await mount(<DatePicker value={LAST_ROW_SAT} onChange={() => {}} />, { width: 320, height: 568, scale: 200 })
    const trigger = document.querySelector<HTMLElement>("[data-slot=date-picker-trigger]")!
    trigger.focus()
    await userEvent.keyboard("{Enter}")
    await wait(450)
    const content = document.querySelector<HTMLElement>("[data-slot=popover-content]")!
    const { months, caption, selected } = parts(content)
    expect(document.activeElement).toBe(selected)
    expect(months.scrollTop).toBeGreaterThan(0)
    expect(months.scrollLeft).toBeGreaterThan(0)
    expect(selected.getBoundingClientRect().top).toBeGreaterThanOrEqual(caption.getBoundingClientRect().bottom - 0.5)
    expectHittable(selected, "選んである日")
  })
})
