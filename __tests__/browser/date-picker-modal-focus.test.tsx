import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { userEvent, page } from "vitest/browser"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { DatePicker, DateRangePicker } from "@/components/ui/date-picker"
import { DateField } from "@/components/ui/date-field"
import { DateTimePicker } from "@/components/ui/date-time-picker"
import "@/index.css"

/**
 * #1028: Dialog・Sheet（modal）の中の DatePicker / DateField / DateTimePicker をキーボードで開くと、
 * 日付ではなく「前の月へ」にフォーカスが入り、Enter で前の月へ移ってしまっていた。
 *
 * react-day-picker は日のボタンへ useEffect で focus() する。カレンダーは body へ Portal されるので、
 * Popover の FocusScope が積まれる前のその瞬間、下の Dialog / Sheet の FocusScope（閉じ込め）が
 * 「外へ出た」と見てトリガーへ引き戻し、続く Popover の FocusScope が先頭の操作子（前の月へ）へ移していた。
 * 画面に直接置いたときは引き戻しが無いので、選択中の日（無ければ今日）に入る。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  document.body.style.pointerEvents = ""
})

async function mount(node: React.ReactElement) {
  await page.viewport(390, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const VALUE = new Date(2026, 11, 10)
const today = new Date()
const todayLabel = `${today.getMonth() + 1}月${today.getDate()}日`

type Where = "page" | "dialog" | "sheet"

function Place({ where, children }: { where: Where; children: React.ReactNode }) {
  if (where === "page") return <>{children}</>
  if (where === "dialog") {
    return (
      <Dialog open>
        <DialogContent>
          <DialogTitle>編集</DialogTitle>
          {children}
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Sheet open>
      <SheetContent side="bottom" swipeToClose>
        <SheetTitle>編集</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  )
}

/** トリガーにフォーカスを置いて Enter で開き、カレンダーが出るまで待つ */
async function openWithKeyboard(selector: string) {
  // Dialog / Sheet の入場と、開いた直後の自動フォーカスが落ち着くまで待つ
  await wait(450)
  const trigger = document.querySelector<HTMLElement>(selector)!
  trigger.focus()
  await userEvent.keyboard("{Enter}")
  await wait(300)
  return trigger
}

function activeLabel() {
  return document.activeElement?.getAttribute("aria-label") ?? ""
}

describe("#1028 キーボードで開いたとき、日付にフォーカスが入る", () => {
  for (const where of ["page", "dialog", "sheet"] as const) {
    it(`DatePicker・${where}・値あり: 選択中の日`, async () => {
      await mount(
        <Place where={where}>
          <DatePicker value={VALUE} onChange={() => {}} triggerLabel="期限" />
        </Place>
      )
      await openWithKeyboard("[data-slot='date-picker-trigger']")
      expect(activeLabel()).toContain("12月10日")
    })

    it(`DatePicker・${where}・値なし: 今日`, async () => {
      await mount(
        <Place where={where}>
          <DatePicker onChange={() => {}} triggerLabel="期限" />
        </Place>
      )
      await openWithKeyboard("[data-slot='date-picker-trigger']")
      expect(activeLabel()).toContain("今日")
      expect(activeLabel()).toContain(todayLabel)
    })
  }

  it("Dialog の中で、今日が min より前で選べないときは、最初の選べる日", async () => {
    const min = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3)
    await mount(
      <Place where="dialog">
        <DatePicker min={min} onChange={() => {}} triggerLabel="期限" />
      </Place>
    )
    await openWithKeyboard("[data-slot='date-picker-trigger']")
    expect(activeLabel()).toContain(`${min.getFullYear()}年${min.getMonth() + 1}月${min.getDate()}日`)
  })

  it("Dialog の中でマウスで開いたときも、選択中の日", async () => {
    await mount(
      <Place where="dialog">
        <DatePicker value={VALUE} onChange={() => {}} triggerLabel="期限" />
      </Place>
    )
    await wait(450)
    await userEvent.click(document.querySelector<HTMLElement>("[data-slot='date-picker-trigger']")!)
    await wait(300)
    expect(activeLabel()).toContain("12月10日")
  })

  it("DateRangePicker・Dialog・値なし: 今日", async () => {
    await mount(
      <Place where="dialog">
        <DateRangePicker onChange={() => {}} />
      </Place>
    )
    await openWithKeyboard("[data-slot='date-range-picker-trigger']")
    expect(activeLabel()).toContain("今日")
    expect(activeLabel()).toContain(todayLabel)
  })

  for (const where of ["dialog", "sheet"] as const) {
    it(`DateField・${where}: 選択中の日`, async () => {
      await mount(
        <Place where={where}>
          <DateField value="2026-12-10" onChange={() => {}} triggerLabel="期限" />
        </Place>
      )
      await openWithKeyboard("[data-slot='date-picker-trigger']")
      expect(activeLabel()).toContain("12月10日")
    })

    it(`DateTimePicker・${where}: 選択中の日`, async () => {
      await mount(
        <Place where={where}>
          <DateTimePicker value={VALUE} onChange={() => {}} />
        </Place>
      )
      await openWithKeyboard("[data-slot='date-picker-trigger']")
      expect(activeLabel()).toContain("12月10日")
    })

    it(`DateRangePicker・${where}: 開始日`, async () => {
      await mount(
        <Place where={where}>
          <DateRangePicker value={{ from: VALUE, to: new Date(2026, 11, 14) }} onChange={() => {}} />
        </Place>
      )
      await openWithKeyboard("[data-slot='date-range-picker-trigger']")
      expect(activeLabel()).toContain("12月10日")
    })
  }

  it("Dialog の中で開いてすぐ Enter を押すと、前の月へ移らず今日が選ばれる", async () => {
    const picked: Date[] = []
    await mount(
      <Place where="dialog">
        <DatePicker onChange={(d) => d && picked.push(d)} triggerLabel="期限" />
      </Place>
    )
    await openWithKeyboard("[data-slot='date-picker-trigger']")
    await userEvent.keyboard("{Enter}")
    await wait(300)
    expect(picked).toHaveLength(1)
    expect(picked[0].getDate()).toBe(today.getDate())
    expect(picked[0].getMonth()).toBe(today.getMonth())
  })
})

describe("#1028 今の動きを変えない場合", () => {
  it("Dialog の中で Esc を押すとカレンダーだけ閉じ、日付の欄へ戻る（Dialog は開いたまま）", async () => {
    await mount(
      <Place where="dialog">
        <DatePicker value={VALUE} onChange={() => {}} triggerLabel="期限" />
      </Place>
    )
    const trigger = await openWithKeyboard("[data-slot='date-picker-trigger']")
    expect(activeLabel()).toContain("12月10日")
    await userEvent.keyboard("{Escape}")
    for (let i = 0; i < 40 && document.querySelector("[role='grid']"); i++) await wait(25)
    await wait(100)
    expect(document.querySelector("[role='grid']")).toBeNull()
    expect(document.querySelector("[data-slot='dialog-content']")).not.toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it("Sheet の中でキーボードで日を選ぶと、カレンダーが閉じて日付の欄へ戻る", async () => {
    const picked: Date[] = []
    await mount(
      <Place where="sheet">
        <DatePicker value={VALUE} onChange={(d) => d && picked.push(d)} triggerLabel="期限" />
      </Place>
    )
    const trigger = await openWithKeyboard("[data-slot='date-picker-trigger']")
    await userEvent.keyboard("{ArrowRight}")
    await wait(50)
    expect(activeLabel()).toContain("12月11日")
    await userEvent.keyboard("{Enter}")
    for (let i = 0; i < 40 && document.querySelector("[role='grid']"); i++) await wait(25)
    await wait(100)
    expect(picked.map((d) => d.getDate())).toEqual([11])
    expect(document.activeElement).toBe(trigger)
  })

  it("シートの上に重ねたシートの中でも、選択中の日に入り、Esc でその日付の欄へ戻る", async () => {
    await mount(
      <>
        <Sheet open>
          <SheetContent side="bottom">
            <SheetTitle>タスク</SheetTitle>
            <button type="button">下のシートのボタン</button>
          </SheetContent>
        </Sheet>
        <Sheet open>
          <SheetContent side="bottom">
            <SheetTitle>期限の編集</SheetTitle>
            <DatePicker value={VALUE} onChange={() => {}} triggerLabel="期限" />
          </SheetContent>
        </Sheet>
      </>
    )
    const trigger = await openWithKeyboard("[data-slot='date-picker-trigger']")
    expect(activeLabel()).toContain("12月10日")
    await userEvent.keyboard("{Escape}")
    for (let i = 0; i < 40 && document.querySelector("[role='grid']"); i++) await wait(25)
    await wait(100)
    expect(document.querySelectorAll("[role='dialog']")).toHaveLength(2)
    expect(document.activeElement).toBe(trigger)
  })

  it("Dialog の中でマウスで日を選んだ後は、従来どおりカレンダーの中にフォーカスを残さない", async () => {
    const picked: Date[] = []
    await mount(
      <Place where="dialog">
        <DatePicker value={VALUE} onChange={(d) => d && picked.push(d)} triggerLabel="期限" />
      </Place>
    )
    await wait(450)
    await userEvent.click(document.querySelector<HTMLElement>("[data-slot='date-picker-trigger']")!)
    await wait(300)
    const day = document.querySelector<HTMLElement>("[data-day='2026-12-12'] > button")!
    await userEvent.click(day)
    for (let i = 0; i < 40 && document.querySelector("[role='grid']"); i++) await wait(25)
    await wait(100)
    expect(picked.map((d) => d.getDate())).toEqual([12])
    expect(document.querySelector("[role='grid']")).toBeNull()
    expect(day.isConnected).toBe(false)
  })
})
