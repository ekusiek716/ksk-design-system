import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page, userEvent } from "vitest/browser"
import { Calendar } from "@/components/ui/calendar"
import { DatePicker, DateRangePicker } from "@/components/ui/date-picker"
import "@/index.css"

/**
 * #1080: 文字 200%（root 32px + 文字が root に追随）で、カレンダーの日のマスが w-9 = 72px に広がり、
 * カレンダーの幅が約 568px になって幅 320〜430 のスマホより広くなった。吹き出し（DatePicker など）を
 * 開いた直後は「次の月へ」と月の名前が画面の横の外にあった（#1078 の後は吹き出しの中を横に送れば押せた）。
 *
 * 確かめること:
 * 1. 幅 375 以上のスマホ（文字 200%）・幅 375 以上（文字 150%）: カレンダーが画面に収まり、横に送らずに
 *    月の名前と前後の月へが見えて押せる。日は 44px（タップ領域の下限）以上の正方形。
 * 2. 幅 320・文字 200%（日を 44px にしても 7 列が入らない）: 吹き出しは画面に収まり、月の名前と前後の月へは
 *    開いた直後から見えて押せる。日は 44px で止まり、日の並びだけを横に送れる。送れば土曜まで押せる。
 *    キーボードで開いて土曜にフォーカスがあるときは、横に送って見せる。
 * 3. 文字 100% と PC（1280）の文字 200% は、直す前と寸法・位置が同じ（値は直す前の main@9fbe7f5 で測った）。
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

/** 文字の大きさ（100 / 150 / 200%）と画面の大きさを当て、左右 16px の余白の中（幅 = 画面 − 32）に描く */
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

async function openPicker(selector = "[data-slot=date-picker-trigger]") {
  await userEvent.click(document.querySelector<HTMLElement>(selector)!)
  // 開く動き（zoom-in-95）が終わってから測る
  await wait(450)
  return document.querySelector<HTMLElement>("[data-slot=popover-content]")!
}

function parts(scope: Element) {
  const calendar = scope.querySelector<HTMLElement>("[data-slot=calendar]")!
  const nav = calendar.querySelectorAll<HTMLElement>("nav button")
  const caption = calendar.querySelector<HTMLElement>("[role=status]")!
  const days = Array.from(calendar.querySelectorAll<HTMLElement>("[role=gridcell] button"))
  const months = calendar.firstElementChild?.matches("nav")
    ? (calendar.children[1] as HTMLElement)
    : (calendar.firstElementChild as HTMLElement)
  return { calendar, prev: nav[0], next: nav[1], caption, days, months }
}

/** 画面の中にあり、中心を押すとその要素に当たる */
function expectVisibleAndHittable(el: Element, width: number, label = el.textContent ?? "") {
  const r = el.getBoundingClientRect()
  expect(r.left, `${label} の左端`).toBeGreaterThanOrEqual(-0.5)
  expect(r.right, `${label} の右端`).toBeLessThanOrEqual(width + 0.5)
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  expect(hit && (hit === el || el.contains(hit)), `${label} の中心が別の要素に隠れていない`).toBe(true)
}

/** 日が、送る領域（日の並び）の見えている範囲に丸ごと入っている（端で切れていない） */
function expectFullyInsideScroller(day: Element, scroller: HTMLElement) {
  const d = day.getBoundingClientRect()
  const s = scroller.getBoundingClientRect()
  const left = s.left + scroller.clientLeft
  const top = s.top + scroller.clientTop
  expect(d.left, `${day.textContent} の左端が送る領域の中`).toBeGreaterThanOrEqual(left - 0.5)
  expect(d.right, `${day.textContent} の右端が送る領域の中`).toBeLessThanOrEqual(left + scroller.clientWidth + 0.5)
  expect(d.top).toBeGreaterThanOrEqual(top - 0.5)
  expect(d.bottom).toBeLessThanOrEqual(top + scroller.clientHeight + 0.5)
}

function expectDaysAtLeast44Square(days: HTMLElement[]) {
  for (const d of days) {
    const r = d.getBoundingClientRect()
    expect(r.width, `日 ${d.textContent} の幅`).toBeGreaterThanOrEqual(44 - 0.01)
    expect(Math.abs(r.width - r.height), `日 ${d.textContent} が正方形（丸い選択の形）`).toBeLessThan(0.5)
  }
}

const VALUE = new Date(2026, 4, 30) // 2026 年 5 月 30 日（土曜・右端の列・最後の週）

describe("幅 375 以上のスマホ: 文字を大きくしても画面に収まる", () => {
  const cases = [
    { width: 375, height: 667, scale: 200 },
    { width: 390, height: 844, scale: 200 },
    { width: 430, height: 932, scale: 200 },
    { width: 375, height: 667, scale: 150 },
    { width: 390, height: 844, scale: 150 },
  ]
  for (const c of cases) {
    it(`DatePicker ${c.width}×${c.height}・文字 ${c.scale}%: 横に送らずに月の名前と前後の月へが押せ、日は 44px 以上`, async () => {
      await mount(<DatePicker value={VALUE} onChange={() => {}} />, c)
      const content = await openPicker()
      expect(content.scrollWidth, "吹き出しは横に送らない").toBeLessThanOrEqual(content.clientWidth)
      const { calendar, prev, next, caption, days, months } = parts(content)
      expect(months.scrollWidth, "日の並びも横に送らない").toBeLessThanOrEqual(months.clientWidth)
      expect(calendar.getBoundingClientRect().right).toBeLessThanOrEqual(c.width + 0.5)
      expectVisibleAndHittable(prev, c.width, "前の月へ")
      expectVisibleAndHittable(next, c.width, "次の月へ")
      expectVisibleAndHittable(caption, c.width)
      expectDaysAtLeast44Square(days)
      // 土曜（右端の列）も画面の中で押せる
      expectVisibleAndHittable(days.find((d) => d.textContent === "30")!, c.width)
    })
  }

  it("DateRangePicker 390×844・文字 200%: 横に送らずに前後の月へが押せる", async () => {
    await mount(<DateRangePicker value={{ from: VALUE }} onChange={() => {}} />, { width: 390, height: 844, scale: 200 })
    const content = await openPicker("[data-slot=date-range-picker-trigger]")
    expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth)
    const { prev, next, days, months } = parts(content)
    expect(months.scrollWidth).toBeLessThanOrEqual(months.clientWidth)
    expectVisibleAndHittable(prev, 390, "前の月へ")
    expectVisibleAndHittable(next, 390, "次の月へ")
    expectDaysAtLeast44Square(days)
  })

  it("画面に置いた Calendar 430×932・文字 200%: 親の幅に収まり、前後の月へが押せる", async () => {
    await mount(<Calendar mode="single" selected={VALUE} defaultMonth={VALUE} />, { width: 430, height: 932, scale: 200 })
    const { calendar, prev, next, caption, days } = parts(container!)
    expect(calendar.getBoundingClientRect().right).toBeLessThanOrEqual(container!.getBoundingClientRect().right + 0.5)
    expect(Math.max(...days.map((d) => d.getBoundingClientRect().right))).toBeLessThanOrEqual(430 - 16)
    expectVisibleAndHittable(prev, 430, "前の月へ")
    expectVisibleAndHittable(next, 430, "次の月へ")
    expectVisibleAndHittable(caption, 430)
    expectDaysAtLeast44Square(days)
    expect(html.scrollWidth, "ページが横に送られない").toBeLessThanOrEqual(html.clientWidth)
  })
})

describe("幅 320・文字 200%: 日を 44px にしても 7 列が入らない", () => {
  const SIZE = { width: 320, height: 568, scale: 200 }

  it("開いた直後から月の名前と前後の月へが見えて押せ、日は 44px で止まる。日の並びだけを横に送れる", async () => {
    await mount(<DatePicker value={VALUE} onChange={() => {}} />, SIZE)
    const content = await openPicker()
    expect(content.getBoundingClientRect().right).toBeLessThanOrEqual(320 + 0.5)
    expect(content.scrollWidth, "吹き出し全体は横に送らない").toBeLessThanOrEqual(content.clientWidth)
    const { prev, next, caption, days, months } = parts(content)
    expectVisibleAndHittable(prev, 320, "前の月へ")
    expectVisibleAndHittable(next, 320, "次の月へ")
    expectVisibleAndHittable(caption, 320)
    for (const d of days) expect(Math.round(d.getBoundingClientRect().width)).toBe(44)
    expectDaysAtLeast44Square(days)
    expect(months.scrollWidth, "日の並びは横に送れる").toBeGreaterThan(months.clientWidth)

    // 右端まで送ると土曜（1 週目の 7 つ目）が押せ、前後の月へは動かない。
    // 縦は一番上に戻す（WebKit は開いたときの focus() で選択中の日の行まで縦に送るため、横の確かめと分ける）
    const navBefore = next.getBoundingClientRect().left
    months.scrollTo({ left: months.scrollWidth, top: 0 })
    await wait(50)
    expect(months.scrollLeft).toBeGreaterThan(0)
    expectVisibleAndHittable(days[6], 320, "1 週目の土曜")
    expectFullyInsideScroller(days[6], months)
    expectVisibleAndHittable(next, 320, "次の月へ")
    expect(next.getBoundingClientRect().left).toBe(navBefore)
  })

  it("開いた直後に「次の月へ」を押すと月が変わる", async () => {
    await mount(<DatePicker value={VALUE} onChange={() => {}} />, SIZE)
    const content = await openPicker()
    const before = parts(content).caption.textContent
    await userEvent.click(parts(content).next)
    await wait(50)
    expect(parts(content).caption.textContent).not.toBe(before)
  })

  it("キーボード: Enter で開くと、右端の列（土曜）の選択中の日が横にも見える所まで送られる。矢印で移っても見える", async () => {
    await mount(<DatePicker value={VALUE} onChange={() => {}} />, SIZE)
    const trigger = document.querySelector<HTMLElement>("[data-slot=date-picker-trigger]")!
    trigger.focus()
    await userEvent.keyboard("{Enter}")
    await wait(450)
    expect(document.activeElement?.textContent).toBe("30")
    const content = document.querySelector<HTMLElement>("[data-slot=popover-content]")!
    const { months, next } = parts(content)
    expectVisibleAndHittable(document.activeElement!, 320)
    expectFullyInsideScroller(document.activeElement!, months)
    expectVisibleAndHittable(next, 320, "次の月へ")
    // 日曜（左端の列）へ 1 日ずつ移っても、毎回、日が切れずに見える
    for (let i = 0; i < 6; i++) {
      await userEvent.keyboard("{ArrowLeft}")
      await wait(30)
      expectFullyInsideScroller(document.activeElement!, months)
    }
    expect(document.activeElement?.textContent).toBe("24")
    expectVisibleAndHittable(document.activeElement!, 320)
    await userEvent.keyboard("{Escape}")
    await wait(300)
    expect(document.activeElement).toBe(trigger)
  })

  it("画面に置いた Calendar: 月の名前と前後の月へは親の幅の中に見え、日は 44px で止まる（入りきらない列は親からはみ出す）", async () => {
    await mount(<Calendar mode="single" selected={VALUE} defaultMonth={VALUE} />, SIZE)
    const { calendar, prev, next, caption, days } = parts(container!)
    expect(calendar.getBoundingClientRect().right).toBeLessThanOrEqual(container!.getBoundingClientRect().right + 0.5)
    expectVisibleAndHittable(prev, 320, "前の月へ")
    expectVisibleAndHittable(next, 320, "次の月へ")
    expectVisibleAndHittable(caption, 320)
    for (const d of days) expect(Math.round(d.getBoundingClientRect().width)).toBe(44)
  })

  it("文字 150% も同じ: 吹き出しは横に送らず、月の名前と前後の月へが押せ、日は 44px で日の並びだけを横に送れる", async () => {
    await mount(<DatePicker value={VALUE} onChange={() => {}} />, { ...SIZE, scale: 150 })
    const content = await openPicker()
    expect(content.scrollWidth).toBeLessThanOrEqual(content.clientWidth)
    const { prev, next, caption, days, months } = parts(content)
    expectVisibleAndHittable(prev, 320, "前の月へ")
    expectVisibleAndHittable(next, 320, "次の月へ")
    expectVisibleAndHittable(caption, 320)
    for (const d of days) expect(Math.round(d.getBoundingClientRect().width)).toBe(44)
    expect(months.scrollWidth).toBeGreaterThan(months.clientWidth)
  })
})

describe("showWeekNumber（週番号の列が先頭に 1 つ増える）", () => {
  /** 各行（曜日の行・週の行）のセルが 1 行に並んでいる（7 列の grid で土曜が次の行へ落ちない） */
  function expectEachRowOnOneLine(calendar: HTMLElement) {
    const rows = Array.from(calendar.querySelectorAll("tr"))
    expect(rows.length).toBeGreaterThan(1)
    for (const tr of rows) {
      const cells = Array.from(tr.children)
      expect(cells.length, "週番号 + 7 日").toBe(8)
      const tops = new Set(cells.map((c) => Math.round(c.getBoundingClientRect().top)))
      expect(tops.size, "1 行に並ぶ").toBe(1)
    }
  }

  it("文字 100%・幅 320（親 288 より広い）: 従来どおり親で縮まず、日は 36px、前後の月へはカレンダーの端のまま", async () => {
    await mount(<Calendar mode="single" showWeekNumber selected={VALUE} defaultMonth={VALUE} />, { width: 320, height: 568 })
    const { calendar, next, days } = parts(container!)
    expectEachRowOnOneLine(calendar)
    const c = calendar.getBoundingClientRect()
    // 直す前（main@9fbe7f5）は週番号の幅（書体で変わる）+ 36 × 7 + 余白 32 で、親（288）より広かった
    expect(c.width).toBeGreaterThan(288)
    expect(c.right - next.getBoundingClientRect().right).toBe(4)
    for (const d of days) expect(d.getBoundingClientRect().width).toBe(36)
  })

  it("文字 200%・幅 390: 日は 44px 以上に縮んで 1 行に並び、前後の月へが画面の中", async () => {
    await mount(<Calendar mode="single" showWeekNumber selected={VALUE} defaultMonth={VALUE} />, { width: 390, height: 844, scale: 200 })
    const { calendar, prev, next, days } = parts(container!)
    expectEachRowOnOneLine(calendar)
    expectDaysAtLeast44Square(days)
    expectVisibleAndHittable(prev, 390, "前の月へ")
    expectVisibleAndHittable(next, 390, "次の月へ")
  })
})

describe("文字 100% と PC の文字 200% は直す前と同じ（main@9fbe7f5 の実測値）", () => {
  const rect = (el: Element) => {
    const r = el.getBoundingClientRect()
    return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 100) / 100)
  }

  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [1280, 800],
  ] as const) {
    it(`画面に置いた Calendar ${width}×${height}・文字 100%: 幅 284・日 36px・前後の月へ・月の名前の位置が同じ`, async () => {
      await mount(<Calendar mode="single" selected={VALUE} defaultMonth={VALUE} />, { width, height })
      const { calendar, prev, next, caption, days } = parts(container!)
      // 高さ 363・縦の位置は typo トークン（曜日・月の名前の line-height）に依存する。トークンを変えたら測り直す
      expect(rect(calendar)).toEqual([16, 40, 284, 363])
      expect(rect(prev)).toEqual([20, 56, 28, 28])
      expect(rect(next)).toEqual([268, 56, 28, 28])
      // 月の名前の幅は書体で変わるので、中央（カレンダーの中央 16 + 284/2 = 158）と高さの位置で比べる
      const c = caption.getBoundingClientRect()
      expect(Math.abs(c.left + c.width / 2 - 158)).toBeLessThan(0.5)
      expect(c.top).toBe(65.5)
      expect(rect(days[0])).toEqual([32, 131, 36, 36])
      expect(rect(days.at(-1)!)).toEqual([248, 351, 36, 36])
    })
  }

  it("mode を渡さない表示だけの Calendar と、月の外を隠した 6 週固定の Calendar（文字 100%）: 日の枠は従来の h-9 w-9 と同じ 36px", async () => {
    // 中にボタンが無い枠（表示だけの日・隠れた日）も、ボタンのある日と同じ正方形のまま（行が潰れない）
    await mount(
      <div>
        <Calendar defaultMonth={VALUE} />
        <Calendar mode="single" showOutsideDays={false} fixedWeeks defaultMonth={new Date(2026, 1, 1)} />
      </div>,
      { width: 390, height: 844 },
    )
    const cells = Array.from(container!.querySelectorAll("[role=gridcell]"))
    expect(cells.length).toBe(42 + 42)
    for (const c of cells) expect(rect(c).slice(2)).toEqual([36, 36])
  })

  it("DatePicker 320×568・文字 100%: 吹き出しの幅 286・日 36px", async () => {
    await mount(<DatePicker value={VALUE} onChange={() => {}} />, { width: 320, height: 568 })
    const content = await openPicker()
    const { calendar, days } = parts(content)
    expect(Math.round(content.getBoundingClientRect().width)).toBe(286)
    expect(Math.round(calendar.getBoundingClientRect().width)).toBe(284)
    for (const d of days) expect(rect(d).slice(2)).toEqual([36, 36])
  })

  it("DateRangePicker PC 1280×800・文字 100%: 2 か月が横に並び、カレンダーの幅 552（36 × 7 × 2 + 間 16 + 余白 32）", async () => {
    await mount(<DateRangePicker value={{ from: VALUE }} onChange={() => {}} />, { width: 1280, height: 800 })
    const content = await openPicker("[data-slot=date-range-picker-trigger]")
    const calendar = content.querySelector("[data-slot=calendar]")!
    expect(rect(calendar)[2]).toBe(552)
    const captions = Array.from(calendar.querySelectorAll("[role=status]")).map((c) => c.getBoundingClientRect().top)
    expect(captions.length).toBe(2)
    expect(captions[0]).toBe(captions[1])
    for (const d of calendar.querySelectorAll("[role=gridcell] button")) expect(rect(d).slice(2)).toEqual([36, 36])
  })

  it("PC 1280×800・文字 200%: 日は従来どおり 72px、カレンダーの幅 568", async () => {
    await mount(<DatePicker value={VALUE} onChange={() => {}} />, { width: 1280, height: 800, scale: 200 })
    const content = await openPicker()
    const { calendar, days } = parts(content)
    expect(Math.round(calendar.getBoundingClientRect().width)).toBe(568)
    for (const d of days) expect(rect(d).slice(2)).toEqual([72, 72])
  })
})
