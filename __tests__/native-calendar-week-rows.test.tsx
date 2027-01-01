// @vitest-environment jsdom
/**
 * native Calendar の 1 週が、どの幅でも 1 行に 7 日並ぶ（issue #1073）。
 *
 * 以前は 1 日の幅を `width: \`${100 / 7}%\`` にして、`flexWrap: "wrap"` の 1 つの箱に全部の日を並べ、
 * 折り返しで週を作っていた。iOS・Android の配置計算（Yoga）は単精度（float）で、`100 / 7` を単精度に
 * すると本当の 1/7 よりわずかに大きい。親の幅によっては 7 日の合計が親の幅を超え、7 日目（土曜）が
 * 次の行の日曜の列に落ちた（幅 390pt・左右の余白 21pt の iPhone 16e で、電工2種の受験日の
 * カレンダーがどの週も 6 日で折り返した）。Web（react-native-web）は倍精度なので出なかった。
 *
 * ここでは RN の host（View / Text / Pressable）を DOM の要素に差し替えて本物の Calendar を描き、
 * 描かれた style から Yoga の折り返しを単精度でまねて、親の幅 200〜500 の全部で 1 行に 7 日が
 * 入り、各日が自分の曜日の列に来ることを確かめる。Web の実寸（正方形・列の位置）は
 * `__tests__/browser/native-calendar-week-rows.test.tsx` が react-native-web で測る。
 */
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

type HostProps = Record<string, unknown> & {
  children?: React.ReactNode | ((state: { pressed: boolean }) => React.ReactNode)
  style?: unknown
}

function flattenStyle(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.filter(Boolean).reduce((acc, s) => ({ ...acc, ...flattenStyle(s) }), {})
  return (style as Record<string, unknown>) ?? {}
}

vi.mock("react-native", async () => {
  const R = await import("react")
  const host =
    (name: string) =>
    ({ children, style, accessibilityLabel, accessibilityRole }: HostProps) => {
      const resolved = typeof style === "function" ? style({ pressed: false }) : style
      return R.createElement(
        "div",
        {
          "data-host": name,
          "data-style": JSON.stringify(flattenStyle(resolved)),
          "data-label": typeof accessibilityLabel === "string" ? accessibilityLabel : undefined,
          "data-role": typeof accessibilityRole === "string" ? accessibilityRole : undefined,
        },
        typeof children === "function" ? children({ pressed: false }) : children,
      )
    }
  return { View: host("View"), Text: host("Text"), Pressable: host("Pressable") }
})
// 月送りのボタンは日の並びと関係ないので描かない（Pressable を日だけにする）
vi.mock("../src/native/components/IconButton", () => ({ IconButton: () => null }))

import { Calendar } from "../src/native/components/Calendar"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

afterEach(() => {
  document.body.innerHTML = ""
})

type Style = Record<string, unknown>
const styleOf = (el: Element): Style => JSON.parse(el.getAttribute("data-style") ?? "{}") as Style

function render(node: React.ReactElement) {
  document.body.innerHTML = renderToStaticMarkup(<ThemeProvider>{node}</ThemeProvider>)
}

/** 日のボタン（月送りは描かないので、Pressable は日だけ） */
const dayButtons = () => Array.from(document.querySelectorAll('[data-host="Pressable"]'))

/** 「2027年2月6日 土曜日」→ Date */
function dateOfLabel(label: string): Date {
  const m = /(\d+)年(\d+)月(\d+)日/.exec(label)
  if (!m) throw new Error(`読み上げの名前から日付を読めない: ${label}`)
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

/**
 * 日のセル（Pressable の親）と空きのセルを並べている箱（1 つの折り返しの箱、または週ごとの行）。
 * 文書の順に返す。
 */
function lineContainers(): Element[] {
  const containers: Element[] = []
  for (const button of dayButtons()) {
    const cell = button.parentElement!
    const container = cell.parentElement!
    if (!containers.includes(container)) containers.push(container)
  }
  return containers
}

// ---- Yoga（RN 0.86 の ReactCommon/yoga）の折り返しを単精度でまねる ----
const f = Math.fround

/** StyleLength::resolve の Percent: `value * referenceLength * 0.01f`（左から順に float に丸める） */
function resolvePercent(percent: number, ref: number): number {
  return f(f(f(percent) * f(ref)) * f(0.01))
}

function horizontalPaddingAndBorder(style: Style): number {
  const num = (v: unknown) => (typeof v === "number" ? v : 0)
  const keys = ["paddingLeft", "paddingRight", "paddingStart", "paddingEnd", "borderLeftWidth", "borderRightWidth"]
  const found = keys.filter((k) => k in style)
  if (found.length > 0) throw new Error(`このまねでは扱わない style: ${found.join(", ")}`)
  const padding = num(style.paddingHorizontal ?? style.padding)
  return padding * 2 + num(style.borderWidth) * 2
}

/** 折り返しの判定に使う 1 つの子の主軸の大きさ（computeFlexBasisForChild の幅が決まっている場合） */
function flexBasis(style: Style, ref: number): number {
  const width = style.width
  if (typeof width === "string" && width.endsWith("%")) {
    return Math.max(resolvePercent(Number.parseFloat(width), ref), horizontalPaddingAndBorder(style))
  }
  if (typeof width === "number") return width
  throw new Error(`折り返しの箱の子の幅が分からない: ${JSON.stringify(style)}`)
}

/**
 * 1 つの箱に並ぶ子を、親の幅 ref の行に分ける。
 * 折り返さない箱（`flexWrap` なし）は全部が 1 行。
 * 折り返す箱は calculateFlexLine と同じく `sizeConsumed + flexBasis > availableInnerMainDim` で次の行へ送る。
 */
function layoutLines(container: Element, ref: number): Element[][] {
  const style = styleOf(container)
  expect(style.flexDirection).toBe("row")
  const children = Array.from(container.children)
  if (style.flexWrap !== "wrap") return [children]
  if (style.gap !== undefined || style.columnGap !== undefined) throw new Error("このまねでは gap を扱わない")
  const lines: Element[][] = []
  let line: Element[] = []
  let consumed = 0
  for (const child of children) {
    const basis = flexBasis(styleOf(child), ref)
    if (f(consumed + basis) > f(ref) && line.length > 0) {
      lines.push(line)
      line = []
      consumed = 0
    }
    consumed = f(consumed + basis)
    line.push(child)
  }
  if (line.length > 0) lines.push(line)
  return lines
}

/** 幅 ref のとき画面に出る行（文書の順）。各行は日のセル・空きのセルの並び */
function visualRows(ref: number): Element[][] {
  return lineContainers().flatMap((container) => layoutLines(container, ref))
}

const WIDTHS = Array.from({ length: 301 }, (_, i) => 200 + i)

// 2027-02: 1 日が月曜（先頭に空き 1・末尾に空き 6・5 週）。受付が iPhone 16e で見た月
// 2027-01: 1 日が金曜（6 週）。2026-02: 1 日が日曜・28 日（ちょうど 4 週・空きなし）
const MONTHS: [string, Date][] = [
  ["2027-02", new Date(2027, 1, 1)],
  ["2027-01", new Date(2027, 0, 1)],
  ["2026-02", new Date(2026, 1, 1)],
]

// exam-kit の InlineExamCalendar と同じく、枠と余白を消して画面の余白の内側いっぱいに置く
const EXAM_KIT_STYLE = { backgroundColor: "transparent", borderWidth: 0, padding: 0 }

describe("native Calendar の週の行（#1073）", () => {
  it.each(MONTHS)("親の幅 200〜500 の全部で、1 行に 7 日が入り、各日が自分の曜日の列に来る（%s）", (_, month) => {
    render(<Calendar defaultMonth={month} today={new Date(2027, 0, 1)} style={EXAM_KIT_STYLE} />)
    const days = dayButtons().length
    expect(days).toBeGreaterThanOrEqual(28)

    /** 7 日でない行がある幅、または曜日と違う列に出る日がある幅 */
    const brokenWidths: number[] = []
    for (const width of WIDTHS) {
      const rows = visualRows(width)
      const broken = rows.some(
        (row) =>
          row.length !== 7 ||
          row.some((cell, column) => {
            const button = cell.querySelector('[data-host="Pressable"]')
            return button !== null && dateOfLabel(button.getAttribute("data-label") ?? "").getDay() !== column
          }),
      )
      if (broken) brokenWidths.push(width)
    }
    // 以前の作り（100/7 % + 折り返し）では 38 通り（202〜251・292〜495 の 7 おき。
    // 348 = 390pt − 余白 21×2、362 = 402 − 20×2、390 = 430 − 20×2、327 = 375 − 24×2 を含む）で 6 日になっていた
    expect(brokenWidths).toEqual([])
  })

  it("日は 1 週ごとの行に並べ、行は折り返さず、1 日は割合の幅でなく flex: 1 で 7 等分する", () => {
    render(<Calendar defaultMonth={new Date(2027, 1, 1)} today={new Date(2027, 0, 1)} />)
    const rows = lineContainers()
    // 2027-02 は 5 週
    expect(rows).toHaveLength(5)
    for (const row of rows) {
      const style = styleOf(row)
      expect(style.flexDirection).toBe("row")
      expect(style.flexWrap).toBeUndefined()
      expect(row.children).toHaveLength(7)
      for (const cell of Array.from(row.children)) {
        // 割合の幅を使わない・正方形は変えない。空きのセルも日のセルと同じ余白にする
        // （Yoga は flex の基準の大きさを左右の余白より小さくしないので、余白が違うと空きのある週だけ列がずれる）
        expect(styleOf(cell)).toEqual({ flex: 1, aspectRatio: 1, padding: 2 })
      }
    }
  })

  it("日のセルの器（余白 2・押せる面が器いっぱい）と、読み上げの順・名前は変えない", () => {
    render(<Calendar defaultMonth={new Date(2027, 1, 1)} today={new Date(2027, 0, 1)} />)
    const buttons = dayButtons()
    expect(buttons).toHaveLength(28)
    // 文書の順（読み上げの順）は 1 日から順
    expect(buttons.map((b) => b.getAttribute("data-label"))).toEqual(
      Array.from({ length: 28 }, (_, i) => {
        const d = new Date(2027, 1, i + 1)
        return `2027年2月${i + 1}日 ${["日", "月", "火", "水", "木", "金", "土"][d.getDay()]}曜日`
      }),
    )
    for (const button of buttons) {
      expect(button.getAttribute("data-role")).toBe("button")
      expect(styleOf(button.parentElement!).padding).toBe(2)
      expect(styleOf(button).flex).toBe(1)
    }
    // 空きのセルは押せる要素を持たない（2027-02 は先頭 1・末尾 6）
    const blanks = lineContainers()
      .flatMap((row) => Array.from(row.children))
      .filter((cell) => !cell.querySelector('[data-host="Pressable"]'))
    expect(blanks).toHaveLength(7)
  })

  it("dayStyle は従来どおり日の押せる面の style の最後に合成される", () => {
    render(
      <Calendar
        defaultMonth={new Date(2027, 1, 1)}
        today={new Date(2027, 0, 1)}
        dayStyle={(info) => (info.weekday === 6 ? { borderRadius: 4, borderWidth: 2 } : null)}
      />,
    )
    const saturday = dayButtons().find((b) => b.getAttribute("data-label") === "2027年2月6日 土曜日")!
    expect(styleOf(saturday)).toMatchObject({ borderRadius: 4, borderWidth: 2, flex: 1 })
    const monday = dayButtons().find((b) => b.getAttribute("data-label") === "2027年2月1日 月曜日")!
    expect(styleOf(monday).borderRadius).not.toBe(4)
  })
})
