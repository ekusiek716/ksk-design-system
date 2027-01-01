import { afterEach, describe, expect, it } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { Calendar } from "@/native/components/Calendar"
import { ThemeProvider } from "@/native/theme/ThemeProvider"

/**
 * native Calendar の Web（react-native-web）の見え方（issue #1073）。
 *
 * #1073 で、日の並びを「1 日 100/7 % + 1 つの箱で折り返し」から「1 週ごとの行 + flex: 1」に変えた。
 * iOS・Android の単精度の計算で 7 日目が次の行に落ちる不具合の直しで、Web は倍精度なので元から
 * 出ていない。ここでは Web の見え方が変わらないこと（1 日は親の幅の 1/7 の正方形・各日が自分の
 * 曜日の列・見出しの曜日と列がそろう・押せる面は器から 2px 内側）を実寸で固定する。
 * 直す前と後を幅 200〜500px・3 つの月・既定と枠なしの全部で比べ、日のボタンと器の位置・大きさの差は
 * 最大 0.08px（Chromium の 1/64px の丸めが週の行ごとに付く分）だった。許す差は 0.5px にしてある。
 * 単精度の折り返しの再現は `__tests__/native-calendar-week-rows.test.tsx`。
 *
 * react-native は react-native-web に差し替えて描く（vitest.forced-colors.config.ts の alias）。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
})

function mount(node: React.ReactNode, width: number) {
  container = document.createElement("div")
  container.style.cssText = `width:${width}px`
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<ThemeProvider>{node}</ThemeProvider>))
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"]

function dayButtons(): { date: Date; el: HTMLElement }[] {
  return Array.from(container!.querySelectorAll<HTMLElement>('[role="button"][aria-label*="年"]')).map((el) => {
    const m = /(\d+)年(\d+)月(\d+)日/.exec(el.getAttribute("aria-label") ?? "")
    if (!m) throw new Error("日のボタンの名前を読めない")
    return { date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), el }
  })
}

/** 見出しの曜日の文字（日〜土）の中心の x */
function weekdayHeaderCenters(): number[] {
  const texts = Array.from(container!.querySelectorAll<HTMLElement>("div")).filter(
    (el) => el.children.length === 0 && WEEKDAYS.includes(el.textContent ?? ""),
  )
  expect(texts.map((t) => t.textContent)).toEqual(WEEKDAYS)
  return texts.map((t) => {
    const r = t.getBoundingClientRect()
    return r.left + r.width / 2
  })
}

// exam-kit の InlineExamCalendar と同じく、枠と余白を消して画面の余白の内側いっぱいに置く
const EXAM_KIT_STYLE = { backgroundColor: "transparent", borderWidth: 0, padding: 0 }

describe("native Calendar（Web）の週の行（#1073）", () => {
  // 348 = 幅 390pt − 余白 21×2（iPhone 16e で 6 日に折り返した幅）
  it.each([320, 327, 348, 362, 390])("親の幅 %spx: 1 日は幅の 1/7 の正方形で、各日が自分の曜日の列に来る", (width) => {
    mount(<Calendar defaultMonth={new Date(2027, 1, 1)} today={new Date(2027, 0, 1)} style={EXAM_KIT_STYLE} />, width)
    const gridLeft = container!.getBoundingClientRect().left
    const cellWidth = width / 7
    const days = dayButtons()
    expect(days).toHaveLength(28)
    const headers = weekdayHeaderCenters()
    const firstTop = days[0].el.parentElement!.getBoundingClientRect().top

    for (const { date, el } of days) {
      const cell = el.parentElement!.getBoundingClientRect()
      const column = date.getDay()
      const week = Math.floor((date.getDate() - 1 + new Date(2027, 1, 1).getDay()) / 7)
      expect(cell.width).toBeCloseTo(cellWidth, 0)
      expect(cell.height).toBeCloseTo(cellWidth, 0)
      expect(cell.left - gridLeft).toBeCloseTo(column * cellWidth, 0)
      expect(cell.top - firstTop).toBeCloseTo(week * cellWidth, 0)
      // 見出しの曜日と列がそろう
      expect(cell.left + cell.width / 2).toBeCloseTo(headers[column], 0)
      // 押せる面は器から 2px 内側（padding: 2）
      const button = el.getBoundingClientRect()
      expect(button.left - cell.left).toBeCloseTo(2, 0)
      expect(cell.right - button.right).toBeCloseTo(2, 0)
      expect(button.top - cell.top).toBeCloseTo(2, 0)
      expect(cell.bottom - button.bottom).toBeCloseTo(2, 0)
    }
  })

  it("既定の枠・余白のときも、7 列の正方形で並ぶ（6 週の月）", () => {
    mount(<Calendar defaultMonth={new Date(2027, 0, 1)} today={new Date(2027, 0, 1)} />, 348)
    const days = dayButtons()
    expect(days).toHaveLength(31)
    const first = days[0].el.parentElement!.getBoundingClientRect()
    const cellWidth = first.width
    const headers = weekdayHeaderCenters()
    for (const { date, el } of days) {
      const cell = el.parentElement!.getBoundingClientRect()
      expect(cell.width).toBeCloseTo(cellWidth, 0)
      expect(cell.height).toBeCloseTo(cellWidth, 0)
      expect(cell.left + cell.width / 2).toBeCloseTo(headers[date.getDay()], 0)
    }
    // 2027-01 は 1 日が金曜で 6 週
    const last = days[30].el.parentElement!.getBoundingClientRect()
    expect(last.top - first.top).toBeCloseTo(5 * cellWidth, 0)
  })
})
