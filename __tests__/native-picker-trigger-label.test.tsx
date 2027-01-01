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
  sheets: [] as Record<string, unknown>[],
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
// 選ぶ画面（Sheet）は Modal / Animated を使うため描かない代用品にする（見出しの title だけ控える）。中身の部品も描かない
vi.mock("../src/native/components/Sheet", () => ({
  Sheet: (props: Record<string, unknown>) => {
    captured.sheets.push(props)
    return null
  },
}))
vi.mock("../src/native/components/Input", () => ({ Input: () => null }))
vi.mock("../src/native/components/Calendar", () => ({ Calendar: () => null }))
vi.mock("../src/native/components/Button", () => ({ Button: () => null }))
vi.mock("../src/native/components/Checkbox", () => ({ Checkbox: () => null }))

import { DatePicker } from "../src/native/components/DatePicker"
import { DateTimePicker } from "../src/native/components/DateTimePicker"
import { MultiSelect } from "../src/native/components/MultiSelect"
import { TimePicker } from "../src/native/components/TimePicker"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

beforeEach(() => {
  captured.pressables = []
  captured.sheets = []
})

function render(node: React.ReactElement) {
  captured.pressables = []
  captured.sheets = []
  renderToStaticMarkup(<ThemeProvider>{node}</ThemeProvider>)
}

type A11yProps = {
  accessibilityLabel?: string
  accessibilityValue?: { text?: string }
  accessibilityRole?: string
}

/**
 * iOS（VoiceOver）の読み上げの形: 名前（accessibilityLabel）→ 値（accessibilityValue.text）→ 役割（button なら「ボタン」）。
 * RN は accessibilityValue.text を UIAccessibility の accessibilityValue に入れ、VoiceOver は名前の後に読む。
 */
function spokenIOS(p: A11yProps) {
  return [p.accessibilityLabel, p.accessibilityValue?.text, p.accessibilityRole === "button" ? "ボタン" : undefined]
    .filter(Boolean)
    .join("、")
}

/**
 * Android（TalkBack）に渡る contentDescription の形。RN 0.86 の BaseViewManager.updateViewContentDescription と同じく、
 * 名前と accessibilityValue.text を「, 」でつなぐ（役割の「ボタン」は TalkBack が className から足すので含めない）。
 */
function androidContentDescription(p: A11yProps) {
  return [p.accessibilityLabel, p.accessibilityValue?.text].filter((s) => s != null).join(", ")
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

describe("native TimePicker: 欄の名前を渡せる（#1045 の残り）", () => {
  it("accessibilityLabel を渡すと、名前は欄の名前、選んだ時刻は値として伝える（iOS・Android の形）", () => {
    render(<TimePicker value={{ hour: 9, minute: 5 }} accessibilityLabel="開始時刻" />)
    const p = trigger() as A11yProps
    expect(p.accessibilityRole).toBe("button")
    expect(p.accessibilityLabel).toBe("開始時刻")
    expect(p.accessibilityValue).toEqual({ text: "09:05" })
    expect(spokenIOS(p)).toBe("開始時刻、09:05、ボタン")
    expect(androidContentDescription(p)).toBe("開始時刻, 09:05")
  })

  it("accessibilityLabel を渡して未選択なら、値は placeholder", () => {
    render(<TimePicker placeholder="開始時刻を選ぶ" accessibilityLabel="開始時刻" />)
    const p = trigger() as A11yProps
    expect(p.accessibilityLabel).toBe("開始時刻")
    expect(p.accessibilityValue).toEqual({ text: "開始時刻を選ぶ" })
    expect(spokenIOS(p)).toBe("開始時刻、開始時刻を選ぶ、ボタン")
  })

  it("渡さなければ従来どおり（名前は表示中の時刻、値は付けない）", () => {
    render(<TimePicker value={{ hour: 9, minute: 5 }} />)
    const p = trigger() as A11yProps
    expect(p.accessibilityLabel).toBe("09:05")
    expect(p.accessibilityValue).toBeUndefined()
    expect(spokenIOS(p)).toBe("09:05、ボタン")
    expect(androidContentDescription(p)).toBe("09:05")
  })
})

describe("native DatePicker・MultiSelect: 名前＋値の読み上げの形（iOS・Android）", () => {
  it("DatePicker に名前を渡すと「受験日、2027/04/18、ボタン」（Android は「受験日, 2027/04/18」）", () => {
    render(<DatePicker value={examDate} accessibilityLabel="受験日" />)
    const p = trigger() as A11yProps
    expect(spokenIOS(p)).toBe("受験日、2027/04/18、ボタン")
    expect(androidContentDescription(p)).toBe("受験日, 2027/04/18")
  })

  it("MultiSelect に名前を渡すと「勉強する時間帯、2件選択中、ボタン」", () => {
    render(<MultiSelect options={tags} values={["morning", "night"]} accessibilityLabel="勉強する時間帯" />)
    const p = trigger() as A11yProps
    expect(spokenIOS(p)).toBe("勉強する時間帯、2件選択中、ボタン")
    expect(androidContentDescription(p)).toBe("勉強する時間帯, 2件選択中")
  })
})

describe("native DateTimePicker: 日付側・時刻側に名前を渡せる（#1045 の残り）", () => {
  const value = new Date(2027, 3, 18, 9, 0)

  it("dateTriggerLabel / timeTriggerLabel を渡すと、それぞれの開くボタンが名前＋値で読まれる", () => {
    render(<DateTimePicker value={value} dateTriggerLabel="開始日" timeTriggerLabel="開始時刻" />)
    expect(captured.pressables).toHaveLength(2)
    const [date, time] = captured.pressables as A11yProps[]
    expect(date.accessibilityRole).toBe("button")
    expect(date.accessibilityLabel).toBe("開始日")
    expect(date.accessibilityValue).toEqual({ text: "4月18日（日）" })
    expect(spokenIOS(date)).toBe("開始日、4月18日（日）、ボタン")
    expect(androidContentDescription(date)).toBe("開始日, 4月18日（日）")
    expect(time.accessibilityRole).toBe("button")
    expect(time.accessibilityLabel).toBe("開始時刻")
    expect(time.accessibilityValue).toEqual({ text: "09:00" })
    expect(spokenIOS(time)).toBe("開始時刻、09:00、ボタン")
    expect(androidContentDescription(time)).toBe("開始時刻, 09:00")
  })

  it("日付が未選択（時刻側は押せない）でも、名前と placeholder の値で読まれる", () => {
    render(<DateTimePicker dateTriggerLabel="開始日" timeTriggerLabel="開始時刻" />)
    const [date, time] = captured.pressables as Array<A11yProps & { disabled?: boolean }>
    expect(date.accessibilityLabel).toBe("開始日")
    expect(date.accessibilityValue).toEqual({ text: "日付を選択" })
    expect(time.accessibilityLabel).toBe("開始時刻")
    expect(time.accessibilityValue).toEqual({ text: "時刻を選択" })
    expect(time.disabled).toBe(true)
  })

  it("片方だけ渡したら、渡した側だけ名前＋値になり、もう片方は従来どおり", () => {
    render(<DateTimePicker value={value} dateTriggerLabel="開始日" />)
    const [date, time] = captured.pressables as A11yProps[]
    expect(date.accessibilityLabel).toBe("開始日")
    expect(date.accessibilityValue).toEqual({ text: "4月18日（日）" })
    expect(time.accessibilityLabel).toBe("09:00")
    expect(time.accessibilityValue).toBeUndefined()
  })

  it("渡さなければ従来どおり（名前は表示中の日付・時刻、値は付けない）", () => {
    render(<DateTimePicker value={value} />)
    const [date, time] = captured.pressables as A11yProps[]
    expect(date.accessibilityLabel).toBe("4月18日（日）")
    expect(date.accessibilityValue).toBeUndefined()
    expect(time.accessibilityLabel).toBe("09:00")
    expect(time.accessibilityValue).toBeUndefined()
  })
})

describe("native の選ぶ画面の見出し（title）: Combobox の #1036 と同じく変えられる", () => {
  it("TimePicker: 既定は「時刻を選択」、title で変えられる", () => {
    render(<TimePicker />)
    expect(captured.sheets.at(-1)?.title).toBe("時刻を選択")
    render(<TimePicker title="開始時刻" />)
    expect(captured.sheets.at(-1)?.title).toBe("開始時刻")
  })

  it("DatePicker: 既定は「日付を選択」、title で変えられる", () => {
    render(<DatePicker />)
    expect(captured.sheets.at(-1)?.title).toBe("日付を選択")
    render(<DatePicker title="受験日" />)
    expect(captured.sheets.at(-1)?.title).toBe("受験日")
  })

  it("MultiSelect: 既定は「複数選択」、title で変えられる", () => {
    render(<MultiSelect options={tags} />)
    expect(captured.sheets.at(-1)?.title).toBe("複数選択")
    render(<MultiSelect options={tags} title="勉強する時間帯" />)
    expect(captured.sheets.at(-1)?.title).toBe("勉強する時間帯")
  })
})
