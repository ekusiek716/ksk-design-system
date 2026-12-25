/**
 * issue #1033: native の Combobox・Select は、読み上げで使う「この欄の名前」を渡す口が無かった。
 * 開くボタンの読み上げ名は選んだ項目（無ければ placeholder）だけで、VoiceOver / TalkBack では何の欄か
 * 分からない（ぴたDIY の「下に置く家具」は「IKEA ○○（IKEA・高さ 77cm）、ボタン」とだけ読まれる）。
 * Combobox の選択画面の見出しも常に「選択」だった。
 * DatePicker・MultiSelect は #426 で accessibilityLabel を足してある。
 *
 * RN の host だけを差し替え、本物の Combobox / Select を動かして RN が受け取る props を確かめる。
 * - accessibilityLabel を渡したら、開くボタンの名前はそれ。今の値（選んだ項目、無ければ placeholder）は
 *   accessibilityValue.text で別に伝える（iOS は名前の後に値を読み、Android の RN は名前と値を「, 」で
 *   つないで contentDescription にする。RN 0.86 の BaseViewManager.updateViewContentDescription）
 * - 渡さなければ従来どおり（名前は選んだ項目か placeholder、accessibilityValue は付けない）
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
// Sheet は Modal / Animated を使うため、props を控えて中身は描かない代用品にする
vi.mock("../src/native/components/Sheet", () => ({
  Sheet: (props: Record<string, unknown>) => {
    captured.sheets.push(props)
    return null
  },
}))
vi.mock("../src/native/components/Input", () => ({ Input: () => null }))

import { Combobox } from "../src/native/components/Combobox"
import { Select } from "../src/native/components/Select"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

const options = [
  { value: "ikea-alex", label: "IKEA ALEX（IKEA・高さ 70cm）" },
  { value: "muji-box", label: "無印 スタッキングシェルフ（無印良品・高さ 81.5cm）" },
]

beforeEach(() => {
  captured.pressables = []
  captured.sheets = []
})

function render(node: React.ReactElement) {
  renderToStaticMarkup(<ThemeProvider>{node}</ThemeProvider>)
}

/** 開くボタン（role=button の Pressable）。選択肢の行は role=radio */
function trigger() {
  const found = captured.pressables.filter((p) => p.accessibilityRole === "button")
  expect(found).toHaveLength(1)
  return found[0]
}

describe("native Combobox: 欄の名前（#1033）", () => {
  it("accessibilityLabel を渡すと、開くボタンの名前は欄の名前、選んだ項目は値として伝える", () => {
    render(<Combobox options={options} value="ikea-alex" placeholder="家具を選ぶ" accessibilityLabel="下に置く家具" />)
    expect(trigger().accessibilityLabel).toBe("下に置く家具")
    expect(trigger().accessibilityValue).toEqual({ text: "IKEA ALEX（IKEA・高さ 70cm）" })
  })

  it("accessibilityLabel を渡して未選択なら、値は placeholder", () => {
    render(<Combobox options={options} placeholder="家具を選ぶ" accessibilityLabel="下に置く家具" />)
    expect(trigger().accessibilityLabel).toBe("下に置く家具")
    expect(trigger().accessibilityValue).toEqual({ text: "家具を選ぶ" })
  })

  it("渡さなければ従来どおり（名前は選んだ項目か placeholder、値は付けない）", () => {
    render(<Combobox options={options} value="muji-box" />)
    expect(trigger().accessibilityLabel).toBe("無印 スタッキングシェルフ（無印良品・高さ 81.5cm）")
    expect(trigger().accessibilityValue).toBeUndefined()
    captured.pressables = []
    render(<Combobox options={options} placeholder="家具を選ぶ" />)
    expect(trigger().accessibilityLabel).toBe("家具を選ぶ")
    expect(trigger().accessibilityValue).toBeUndefined()
  })

  it("title で選択画面の見出しを渡せる。渡さなければ従来どおり「選択」", () => {
    render(<Combobox options={options} title="下に置く家具を選ぶ" />)
    expect(captured.sheets.at(-1)?.title).toBe("下に置く家具を選ぶ")
    render(<Combobox options={options} />)
    expect(captured.sheets.at(-1)?.title).toBe("選択")
  })
})

describe("native Select: 欄の名前（#1033）", () => {
  it("accessibilityLabel を渡すと、開くボタンの名前は欄の名前、選んだ項目は値として伝える", () => {
    render(<Select options={options} value="muji-box" accessibilityLabel="下に置く家具" />)
    expect(trigger().accessibilityLabel).toBe("下に置く家具")
    expect(trigger().accessibilityValue).toEqual({ text: "無印 スタッキングシェルフ（無印良品・高さ 81.5cm）" })
  })

  it("accessibilityLabel を渡して未選択なら、値は placeholder", () => {
    render(<Select options={options} placeholder="家具を選ぶ" accessibilityLabel="下に置く家具" />)
    expect(trigger().accessibilityValue).toEqual({ text: "家具を選ぶ" })
  })

  it("渡さなければ従来どおり（名前は選んだ項目か placeholder、値は付けない）", () => {
    render(<Select options={options} value="ikea-alex" />)
    expect(trigger().accessibilityLabel).toBe("IKEA ALEX（IKEA・高さ 70cm）")
    expect(trigger().accessibilityValue).toBeUndefined()
    captured.pressables = []
    render(<Select options={options} />)
    expect(trigger().accessibilityLabel).toBe("選択")
    expect(trigger().accessibilityValue).toBeUndefined()
  })
})
