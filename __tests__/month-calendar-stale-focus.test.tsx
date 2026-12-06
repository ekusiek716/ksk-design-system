/** @vitest-environment jsdom */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { MonthCalendar } from "../src/components/patterns/month-calendar"

// MonthCalendar は矢印キー等で動かすとき「次の描画でセルへフォーカスする」印を立てる。
// ところが動けなかったとき（月の端で onMonthChange が無い・Home / End で同じ日）は印が残ったままになり、
// 後で外のボタン（「今日へ」等）で選択日が変わった瞬間に、押したボタンからカレンダーのセルへ
// フォーカスを奪っていた。

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function Harness() {
  const [selected, setSelected] = React.useState<string | undefined>(undefined)
  return (
    <>
      <button type="button" id="jump" onClick={() => setSelected("2026-10-16")}>
        16 日へ
      </button>
      <MonthCalendar month="2026-10" today="2026-10-31" events={[]} selectedDate={selected} onSelectDay={setSelected} />
    </>
  )
}

const cell = (d: string) => host.querySelector<HTMLElement>(`[data-date="${d}"]`)!
const key = (el: HTMLElement, k: string) =>
  act(() => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }))
  })

function clickJump() {
  const jump = host.querySelector<HTMLButtonElement>("#jump")!
  act(() => jump.focus())
  act(() => jump.click())
  return jump
}

describe("MonthCalendar: 動けなかったキー操作の後に、外のボタンからフォーカスを奪わない", () => {
  it("月の端で動けなかった矢印キーの後", () => {
    act(() => root.render(<Harness />))
    act(() => cell("2026-10-31").focus())
    key(cell("2026-10-31"), "ArrowRight") // onMonthChange が無いので止まる
    expect(document.activeElement).toBe(cell("2026-10-31"))
    const jump = clickJump()
    expect(cell("2026-10-16").getAttribute("aria-selected")).toBe("true")
    expect(document.activeElement).toBe(jump)
  })

  it("同じ日のままの Home の後", () => {
    act(() => root.render(<Harness />))
    act(() => cell("2026-10-31").focus())
    key(cell("2026-10-31"), "ArrowUp") // 24 日（土）
    key(cell("2026-10-24"), "Home") // 18 日（日）
    key(cell("2026-10-18"), "Home") // 18 日のまま
    expect(document.activeElement).toBe(cell("2026-10-18"))
    const jump = clickJump()
    expect(document.activeElement).toBe(jump)
  })

  it("キーで動いたときは、これまでどおりセルへフォーカスが移る", () => {
    act(() => root.render(<Harness />))
    act(() => cell("2026-10-31").focus())
    key(cell("2026-10-31"), "ArrowLeft")
    expect(document.activeElement).toBe(cell("2026-10-30"))
  })

  it.each([
    ["すぐ", false],
    ["後から（非同期）", true],
  ])("月の端から出て親が月を%s変えたときは、新しい月の日へフォーカスが移る", async (_label, deferred) => {
    function Paged() {
      const [month, setMonth] = React.useState("2026-10")
      const [tick, setTick] = React.useState(0)
      return (
        <>
          <span data-tick={tick} />
          <MonthCalendar
            month={month}
            // 今日（既定のタブストップ）を 16 日にし、31 日から出た直後の描画でタブストップが 16 日へ戻るようにする
            today="2026-10-16"
            events={[]}
            onMonthChange={(m) => {
              const next = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`
              if (deferred) {
                // 途中に別の再描画を挟んでから月を変える
                setTick((t) => t + 1)
                setTimeout(() => setMonth(next), 0)
              } else setMonth(next)
            }}
          />
        </>
      )
    }
    act(() => root.render(<Paged />))
    act(() => cell("2026-10-16").focus())
    key(cell("2026-10-16"), "ArrowDown") // 23
    key(cell("2026-10-23"), "ArrowDown") // 30
    key(cell("2026-10-30"), "ArrowRight") // 31
    expect(document.activeElement).toBe(cell("2026-10-31"))
    key(cell("2026-10-31"), "ArrowRight")
    if (deferred) {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 5))
      })
    }
    expect(document.activeElement).toBe(cell("2026-11-01"))
  })

  it.each(["month", "week"] as const)(
    "%s 表示: 親が月と同時に選択日を別の日へ変えても、フォーカスを body へ落とさず選択日のセルへ移す",
    (view) => {
      function Jump() {
        const [month, setMonth] = React.useState("2026-10")
        const [selected, setSelected] = React.useState<string | undefined>(undefined)
        return (
          <MonthCalendar
            view={view}
            month={month}
            today="2026-10-31"
            events={[]}
            selectedDate={selected}
            onMonthChange={() => {
              setMonth("2026-11")
              setSelected(view === "week" ? "2026-11-10" : "2026-11-05")
            }}
          />
        )
      }
      act(() => root.render(<Jump />))
      act(() => cell("2026-10-31").focus())
      key(cell("2026-10-31"), "ArrowRight")
      expect(document.activeElement).toBe(cell(view === "week" ? "2026-11-10" : "2026-11-05"))
    },
  )

  it("PageDown で親がすぐ月を変えると、翌月の同じ日へ移る", () => {
    function Paged() {
      const [month, setMonth] = React.useState("2026-10")
      return (
        <MonthCalendar
          month={month}
          today="2026-10-31"
          events={[]}
          onMonthChange={(m) => setMonth(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}`)}
        />
      )
    }
    act(() => root.render(<Paged />))
    act(() => cell("2026-10-31").focus())
    key(cell("2026-10-31"), "PageDown")
    expect(document.activeElement).toBe(cell("2026-11-30"))
  })

  it.each([
    ["31 日（＝今日）", "2026-10-31"],
    ["30 日", "2026-10-30"],
  ])(
    "親が onMonthChange を無視した後、外のボタンで月を変えてもボタンからフォーカスを奪わない（起点: %s）",
    (_label, start) => {
      function Ignore() {
        const [month, setMonth] = React.useState("2026-10")
        const [selected, setSelected] = React.useState<string | undefined>(undefined)
        return (
          <>
            <button
              type="button"
              id="next"
              onClick={() => {
                setMonth("2026-11")
                setSelected("2026-11-01")
              }}
            >
              次の月
            </button>
            <MonthCalendar
              month={month}
              today="2026-10-31"
              events={[]}
              selectedDate={selected}
              onMonthChange={() => {}}
            />
          </>
        )
      }
      act(() => root.render(<Ignore />))
      act(() => cell(start).focus())
      if (start === "2026-10-30") key(cell(start), "ArrowRight")
      key(cell("2026-10-31"), "ArrowRight") // 月の端。親は無視する
      const next = host.querySelector<HTMLButtonElement>("#next")!
      act(() => next.focus())
      act(() => next.click())
      expect(cell("2026-11-01").getAttribute("aria-selected")).toBe("true")
      expect(document.activeElement).toBe(next)
    },
  )

  it.each([
    ["今日 = 31 日", "2026-10-31"],
    ["今日 = 16 日（無視したキー操作でタブストップが戻る）", "2026-10-16"],
  ])(
    "Safari のように外のボタンを押してもフォーカスが body になる環境でも、無視された後の予約で奪わない（%s）",
    (_label, today) => {
      function Ignore() {
        const [month, setMonth] = React.useState("2026-10")
        const [selected, setSelected] = React.useState<string | undefined>(undefined)
        return (
          <>
            <button type="button" id="next" onClick={() => { setMonth("2026-11"); setSelected("2026-11-01") }}>
              次の月
            </button>
            <MonthCalendar month={month} today={today} events={[]} selectedDate={selected} onSelectDay={setSelected} onMonthChange={() => {}} />
          </>
        )
      }
      act(() => root.render(<Ignore />))
      act(() => cell("2026-10-31").focus())
      key(cell("2026-10-31"), "ArrowRight") // 月の端。親は無視する
      // マウスで外を押す: Safari はボタンにフォーカスを渡さず、セルのフォーカスが外れて body になる
      act(() => (document.activeElement as HTMLElement).blur())
      expect(document.activeElement).toBe(document.body)
      act(() => host.querySelector<HTMLButtonElement>("#next")!.click())
      expect(cell("2026-11-01").getAttribute("aria-selected")).toBe("true")
      expect(document.activeElement).toBe(document.body)
    },
  )

  it("無視された後にマウスで別のセルを押しても、grid の中の移動では予約を捨てず、外へ離れたら捨てる", () => {
    function Ignore() {
      const [month, setMonth] = React.useState("2026-10")
      const [selected, setSelected] = React.useState<string | undefined>(undefined)
      return (
        <>
          <button type="button" id="today" onClick={() => { setMonth("2026-11"); setSelected("2026-11-20") }}>
            今日へ
          </button>
          <MonthCalendar month={month} today="2026-10-31" events={[]} selectedDate={selected} onSelectDay={setSelected} onMonthChange={() => {}} />
        </>
      )
    }
    act(() => root.render(<Ignore />))
    act(() => cell("2026-10-31").focus())
    key(cell("2026-10-31"), "ArrowRight")
    act(() => cell("2026-10-20").focus())
    act(() => cell("2026-10-20").click())
    expect(document.activeElement).toBe(cell("2026-10-20"))
    act(() => (document.activeElement as HTMLElement).blur())
    act(() => host.querySelector<HTMLButtonElement>("#today")!.click())
    expect(document.activeElement).toBe(document.body)
  })
})

