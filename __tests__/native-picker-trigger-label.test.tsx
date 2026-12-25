/**
 * issue #1045: native の選ぶ欄の開くボタンが、読み上げに「何の欄か（名前）」と「今の値」をそろえて伝えていなかった。
 *
 * - DatePicker・MultiSelect は #426 で名前の口（accessibilityLabel）があるが、渡すと名前が値を上書きし、
 *   選んだ日付・件数が読まれなくなっていた。#1033（Combobox・Select）と同じく、名前を渡したら今の値は
 *   accessibilityValue.text で別に伝える（iOS は名前の後に値を読み、Android の RN は名前と値を「, 」で
 *   つないで contentDescription にする）。渡さなければ従来どおり（名前は表示中の文字、値は付けない）。
 * - TimePicker の開くボタンは役割も名前も無く、子の文字（「09:00」と「🕐」）がそのまま読まれ、ボタンとも
 *   伝わらなかった。DatePicker と同じく、ボタンとして表示中の文字（時刻、未選択なら placeholder）で読ませる。
 *
 * RN の host だけを差し替え、本物の部品を動かして RN が受け取る props を確かめる
 * （__tests__/native-combobox-select-label.test.tsx と同じ形）。
 */
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

const captured = vi.hoisted(() => ({
  pressables: [] as Record<string, unknown>[],
}))
vi.mock("react-native", async () => {
  const R = await import("react")
  const host = ({ children }: { children?: React.ReactNode }) => R.createElement(R.Fragment, null, children)
  return {
    View: host,
    Text: host,
    ScrollView: host,
    TextInput: host,
    Pressable: (props: Record<string, unknown> & { children?: React.ReactNode }) => {
      captured.pressables.push(props)
      return R.createElement(R.Fragment, null, typeof props.children === "function" ? null : props.children)
    },
    FlatList: () => null,
    useWindowDimensions: () => ({ width: 402, height: 874, scale: 3, fontScale: 1 }),
  }
})
// 選ぶ画面（Sheet）は Modal / Animated を使うため描かない代用品にする。中身の部品も描かない
vi.mock("../src/native/components/Sheet", () => ({ Sheet: () => null }))
vi.mock("../src/native/components/Input", () => ({ Input: () => null }))
vi.mock("../src/native/components/Calendar", () => ({ Calendar: () => null }))
vi.mock("../src/native/components/Button", () => ({ Button: () => null }))
vi.mock("../src/native/components/Checkbox", () => ({ Checkbox: () => null }))

import { DatePicker } from "../src/native/components/DatePicker"
import { MultiSelect } from "../src/native/components/MultiSelect"
import { TimePicker } from "../src/native/components/TimePicker"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

beforeEach(() => {
  captured.pressables = []
})

function render(node: React.ReactElement) {
  captured.pressables = []
  renderToStaticMarkup(<ThemeProvider>{node}</ThemeProvider>)
}

/** 開くボタン（Sheet は描かないので、Pressable はこれ 1 つだけ） */
function trigger() {
  expect(captured.pressables).toHaveLength(1)
  return captured.pressables[0]
}

const examDate = new Date(2027, 3, 18)

describe("native DatePicker: 名前を渡しても値が読まれる（#1045）", () => {
  it("accessibilityLabel を渡すと、名前は欄の名前、選んだ日付は値として伝える", () => {
    render(<DatePicker value={examDate} accessibilityLabel="受験日" />)
    expect(trigger().accessibilityRole).toBe("button")
    expect(trigger().accessibilityLabel).toBe("受験日")
    expect(trigger().accessibilityValue).toEqual({ text: "2027/04/18" })
  })

  it("formatter を渡していれば、値はその表示のとおり", () => {
    render(<DatePicker value={examDate} accessibilityLabel="受験日" formatter={(d) => `${d.getMonth() + 1}月${d.getDate()}日`} />)
    expect(trigger().accessibilityValue).toEqual({ text: "4月18日" })
  })

  it("accessibilityLabel を渡して未選択なら、値は placeholder", () => {
    render(<DatePicker placeholder="受験日を選ぶ" accessibilityLabel="受験日" />)
    expect(trigger().accessibilityLabel).toBe("受験日")
    expect(trigger().accessibilityValue).toEqual({ text: "受験日を選ぶ" })
  })

  it("渡さなければ従来どおり（名前は選んだ日付か placeholder、値は付けない）", () => {
    render(<DatePicker value={examDate} />)
    expect(trigger().accessibilityLabel).toBe("2027/04/18")
    expect(trigger().accessibilityValue).toBeUndefined()
    render(<DatePicker />)
    expect(trigger().accessibilityLabel).toBe("日付を選択")
    expect(trigger().accessibilityValue).toBeUndefined()
  })
})

const tags = [
  { value: "morning", label: "朝" },
  { value: "noon", label: "昼" },
  { value: "night", label: "夜" },
]

describe("native MultiSelect: 名前を渡しても値が読まれる（#1045）", () => {
  it("accessibilityLabel を渡すと、名前は欄の名前、選んだ件数は値として伝える", () => {
    render(<MultiSelect options={tags} values={["morning", "night"]} accessibilityLabel="勉強する時間帯" />)
    expect(trigger().accessibilityRole).toBe("button")
    expect(trigger().accessibilityLabel).toBe("勉強する時間帯")
    expect(trigger().accessibilityValue).toEqual({ text: "2件選択中" })
  })

  it("1 件だけなら、値はその項目", () => {
    render(<MultiSelect options={tags} values={["noon"]} accessibilityLabel="勉強する時間帯" />)
    expect(trigger().accessibilityValue).toEqual({ text: "昼" })
  })

  it("accessibilityLabel を渡して未選択なら、値は placeholder", () => {
    render(<MultiSelect options={tags} placeholder="時間帯を選ぶ" accessibilityLabel="勉強する時間帯" />)
    expect(trigger().accessibilityValue).toEqual({ text: "時間帯を選ぶ" })
  })

  it("渡さなければ従来どおり（名前は表示中のまとめ、値は付けない）", () => {
    render(<MultiSelect options={tags} values={["morning", "night"]} />)
    expect(trigger().accessibilityLabel).toBe("2件選択中")
    expect(trigger().accessibilityValue).toBeUndefined()
    render(<MultiSelect options={tags} />)
    expect(trigger().accessibilityLabel).toBe("選択してください")
    expect(trigger().accessibilityValue).toBeUndefined()
  })
})

describe("native TimePicker: 開くボタンを、ボタンとして表示中の時刻で読ませる（#1045）", () => {
  it("選んだ時刻があれば、ボタンの名前はその時刻（「🕐」は読ませない）", () => {
    render(<TimePicker value={{ hour: 9, minute: 5 }} />)
    expect(trigger().accessibilityRole).toBe("button")
    expect(trigger().accessibilityLabel).toBe("09:05")
  })

  it("未選択なら placeholder", () => {
    render(<TimePicker placeholder="開始時刻を選ぶ" />)
    expect(trigger().accessibilityRole).toBe("button")
    expect(trigger().accessibilityLabel).toBe("開始時刻を選ぶ")
    render(<TimePicker />)
    expect(trigger().accessibilityLabel).toBe("時刻を選択")
  })
})
