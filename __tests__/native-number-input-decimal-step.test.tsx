/**
 * @vitest-environment jsdom
 *
 * issue #1059: native の NumberInput も、小数の刻み（step 0.5・0.1）で ± を押すと JS の小数の計算の
 * 誤差（0.2 + 0.1 = 0.30000000000000004）がそのまま onChange と欄に出ていた。
 * 増減した結果だけを、起点の値と刻みの小数の桁数で丸める。上限・下限・整数の刻みの動きは変えない。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type HostProps = Record<string, unknown> & { children?: React.ReactNode }
const hosts = vi.hoisted(() => ({ records: [] as { host: string; props: HostProps }[] }))
vi.mock("react-native", async () => {
  const R = await import("react")
  const host = (name: string) => ({ children, ...props }: HostProps) => {
    hosts.records.push({ host: name, props })
    return R.createElement(R.Fragment, null, children)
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
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let container: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  hosts.records = []
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

/** 最後に描かれた TextInput の props（最新の表示値とハンドラ） */
const input = () => [...hosts.records].reverse().find((r) => r.host === "TextInput")!.props
/** 最後に描かれた ± ボタン（0: −, 1: ＋） */
const buttons = () => hosts.records.filter((r) => r.host === "Pressable").slice(-2).map((r) => r.props)
const call = (fn: unknown, ...args: unknown[]) => act(() => (fn as (...a: unknown[]) => void)?.(...args))
const pressInc = () => call(buttons()[1].onPress)
const pressDec = () => call(buttons()[0].onPress)

function Controlled({ initial, onChange, ...rest }: { initial: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  const [v, setV] = React.useState(initial)
  return (
    <NumberInput
      value={v}
      onChange={(n) => {
        onChange(n)
        setV(n)
      }}
      {...rest}
    />
  )
}

function render(props: { initial: number; min?: number; max?: number; step?: number }) {
  const onChange = vi.fn()
  act(() => root.render(<ThemeProvider><Controlled onChange={onChange} {...props} /></ThemeProvider>))
  return onChange
}

describe("native NumberInput: 小数の刻みの増減に誤差を出さない (#1059)", () => {
  it("step 0.1 で 0 から ＋ を 3 回押すと 0.3（0.30000000000000004 にしない）", () => {
    const onChange = render({ initial: 0, step: 0.1 })
    pressInc()
    pressInc()
    pressInc()
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([0.1, 0.2, 0.3])
    expect(input().value).toBe("0.3")
  })

  it("step 0.5 で 1.4 から − を押すと 0.9（0.8999999999999999 にしない）", () => {
    const onChange = render({ initial: 1.4, step: 0.5 })
    pressDec()
    expect(onChange).toHaveBeenLastCalledWith(0.9)
    expect(input().value).toBe("0.9")
  })

  it("打ちかけの値（2）から ＋（step 0.1）で 2.1", () => {
    const onChange = render({ initial: 0, step: 0.1 })
    call(input().onChangeText, "2")
    pressInc()
    expect(onChange).toHaveBeenLastCalledWith(2.1)
  })

  it("上限・下限で止まるときは上限・下限の値そのもの（刻みの桁で丸めない）", () => {
    const up = render({ initial: 1, step: 0.5, max: 1.234 })
    pressInc()
    expect(up).toHaveBeenLastCalledWith(1.234)
    act(() => root.render(<></>))
    const down = render({ initial: 0.5, step: 0.5, min: 0.123 })
    pressDec()
    expect(down).toHaveBeenLastCalledWith(0.123)
  })

  it("整数の刻み（既定 step=1）の増減は変わらない", () => {
    const onChange = render({ initial: 3 })
    pressInc()
    expect(onChange).toHaveBeenLastCalledWith(4)
    pressDec()
    pressDec()
    expect(onChange).toHaveBeenLastCalledWith(2)
  })
})
