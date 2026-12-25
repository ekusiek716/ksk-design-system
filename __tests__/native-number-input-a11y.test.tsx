/**
 * @vitest-environment jsdom
 *
 * native の NumberInput の「−」「＋」が、読み上げ（VoiceOver / TalkBack）で「ボタン」と伝わらず、
 * 名前も押せない状態も持たなかった。数の欄に名前を付ける口も無く、PawCam の設定の「1時間あたりの上限」が
 * 何の数か分からなかった（issue #1021）。
 *
 * −／＋ は役割（button）・名前（既定「減らす」「増やす」。Web と同じ語）・押せない状態を部品が既定で持ち、
 * 呼び出し側は `decrementLabel` / `incrementLabel` で名前を、`accessibilityLabel` で数の欄の名前を渡せる。
 * 何も渡さないとき、数の欄の props と見た目（style）は従来と同じ。
 *
 * react-native の host を差し替えて、RN が受け取る props を確かめる（native-number-input-draft.test.tsx と同じ形）。
 * 限界: iOS / Android の実機の読み上げはここでは再現しない。
 */
import * as React from "react"
import { act } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount, type Mounted } from "./helpers"

type HostProps = Record<string, unknown> & { children?: React.ReactNode }
const hosts = vi.hoisted(() => ({ records: [] as { host: string; props: HostProps }[] }))
vi.mock("react-native", async () => {
  const R = await import("react")
  const host = (name: string) => ({ children, ...props }: HostProps) => {
    hosts.records.push({ host: name, props })
    return R.createElement(R.Fragment, null, typeof children === "function" ? null : children)
  }
  return {
    View: host("View"),
    Text: host("Text"),
    Pressable: host("Pressable"),
    TextInput: host("TextInput"),
    useWindowDimensions: () => ({ width: 402, height: 874, scale: 3, fontScale: 1 }),
  }
})

import { NumberInput } from "../src/native/components/NumberInput"
import { QuantitySelector } from "../src/native/components/QuantitySelector"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let view: Mounted

beforeEach(() => {
  // 描く先・act の環境・後始末は helpers の mount に任せる（テストの後で自動で外す）
  view = mount()
})

function render(node: React.ReactNode) {
  hosts.records = []
  view.render(<ThemeProvider>{node}</ThemeProvider>)
}

/** 最後に描かれた ± ボタン（0: −, 1: ＋）と数の欄 */
const buttons = () => hosts.records.filter((r) => r.host === "Pressable").slice(-2).map((r) => r.props)
const field = () => [...hosts.records].reverse().find((r) => r.host === "TextInput")!.props

describe("native NumberInput: − / ＋ は役割・名前・押せない状態を既定で持つ（#1021）", () => {
  it("何も渡さないとき: 役割 button・名前「減らす」「増やす」・押せる", () => {
    render(<NumberInput value={3} min={1} max={12} onChange={() => {}} />)
    const [dec, inc] = buttons()
    expect(dec).toMatchObject({ accessibilityRole: "button", accessibilityLabel: "減らす", accessibilityState: { disabled: false }, disabled: false })
    expect(inc).toMatchObject({ accessibilityRole: "button", accessibilityLabel: "増やす", accessibilityState: { disabled: false }, disabled: false })
    // Web ビルド（react-native-web）向けの aria-disabled は押せないときだけ
    expect(dec["aria-disabled"]).toBeUndefined()
    expect(inc["aria-disabled"]).toBeUndefined()
  })

  it("最小値では − が、最大値では ＋ が「押せない」と伝わる（PawCam の上限 1〜12）", () => {
    render(<NumberInput value={1} min={1} max={12} onChange={() => {}} />)
    let [dec, inc] = buttons()
    expect(dec).toMatchObject({ disabled: true, accessibilityState: { disabled: true }, "aria-disabled": true })
    expect(inc).toMatchObject({ disabled: false, accessibilityState: { disabled: false } })

    render(<NumberInput value={12} min={1} max={12} onChange={() => {}} />)
    ;[dec, inc] = buttons()
    expect(dec).toMatchObject({ disabled: false, accessibilityState: { disabled: false } })
    expect(inc).toMatchObject({ disabled: true, accessibilityState: { disabled: true }, "aria-disabled": true })
  })

  it("disabled の部品は − / ＋ とも押せないと伝わる", () => {
    render(<NumberInput value={3} min={1} max={12} disabled onChange={() => {}} />)
    for (const b of buttons()) expect(b).toMatchObject({ disabled: true, accessibilityState: { disabled: true } })
  })

  it("打ちかけの値が境界に達したら、確定前でも押せないと伝わる（押せる・押せないと同じ基準）", () => {
    render(<NumberInput value={5} min={1} max={12} onChange={() => {}} />)
    act(() => (field().onChangeText as (t: string) => void)("12"))
    const [, inc] = buttons()
    expect(inc).toMatchObject({ disabled: true, accessibilityState: { disabled: true } })
  })

  it("呼び出し側は decrementLabel / incrementLabel で名前を変えられる（Web と同じ名前の props）", () => {
    render(<NumberInput value={3} decrementLabel="上限を減らす" incrementLabel="上限を増やす" onChange={() => {}} />)
    const [dec, inc] = buttons()
    expect(dec.accessibilityLabel).toBe("上限を減らす")
    expect(inc.accessibilityLabel).toBe("上限を増やす")
  })
})

describe("native NumberInput: 数の欄に名前を付けられる（#1021）", () => {
  it("accessibilityLabel を渡すと数の欄（TextInput）に届く", () => {
    render(<NumberInput value={3} min={1} max={12} accessibilityLabel="1時間あたりの上限" onChange={() => {}} />)
    expect(field().accessibilityLabel).toBe("1時間あたりの上限")
  })

  it("何も渡さないとき、数の欄の props は従来と同じ（名前を付けない）", () => {
    render(<NumberInput value={3} min={1} max={12} onChange={() => {}} />)
    // 読み上げ系の props に値が入っていない（undefined のキーは RN が受け取らないのと同じ）
    const a11yProps = Object.entries(field()).filter(
      ([k, v]) => (k.startsWith("accessibility") || k.startsWith("aria-")) && v !== undefined,
    )
    expect(a11yProps).toEqual([])
  })

  it("QuantitySelector（中身は NumberInput）にも同じ口が通る", () => {
    render(<QuantitySelector value={2} max={9} accessibilityLabel="数量" incrementLabel="数量を増やす" onChange={() => {}} />)
    expect(field().accessibilityLabel).toBe("数量")
    const [dec, inc] = buttons()
    expect(dec).toMatchObject({ accessibilityRole: "button", accessibilityLabel: "減らす" })
    expect(inc.accessibilityLabel).toBe("数量を増やす")
  })
})

describe("native NumberInput: 見た目は変わらない（#1021）", () => {
  it("− / ＋ と数の欄の style は、a11y の props を足しても同じ", () => {
    render(<NumberInput value={3} min={1} max={12} onChange={() => {}} />)
    const [dec, inc] = buttons()
    const resolve = (s: unknown) => (typeof s === "function" ? (s as (p: { pressed: boolean }) => unknown)({ pressed: false }) : s)
    expect(resolve(dec.style)).toMatchObject({ width: 40, height: 44, alignItems: "center", justifyContent: "center" })
    expect(resolve(inc.style)).toMatchObject({ width: 40, height: 44, alignItems: "center", justifyContent: "center" })
    const fieldStyle = Object.assign({}, ...(field().style as Record<string, unknown>[]))
    expect(fieldStyle).toMatchObject({ width: 56, textAlign: "center", paddingVertical: 0, borderLeftWidth: 1, borderRightWidth: 1 })
  })
})
