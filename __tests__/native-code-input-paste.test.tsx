/**
 * @vitest-environment jsdom
 *
 * native CodeInput に区切り入りのコード（"123-456" / "123 456" / "ABCD-EFGH"）を貼り付けると、
 * 最後の桁が欠けていた。
 *
 * TextInput に `maxLength: length` を渡しており、iOS / Android / ブラウザ（react-native-web は
 * `maxlength` 属性になる）は onChangeText より先に入力を length 文字で切る。"123-456"（7 文字）は
 * "123-45" になり、区切りを除くと 5 桁しか残らない（Chromium の `<input maxlength="6">` で
 * 実際に "123-45" へ切られることを確かめた）。
 * Web の CodeInput は同じ理由で maxLength を付けず、sanitize 後の slice で長さを揃えている
 * （src/components/ui/code-input.tsx）。native も同じにする。
 *
 * react-native はモックしているので OS / ブラウザが切る処理そのものは再現しない。修正前に落ちるのは
 * 「maxLength を渡さない」ことを見る 1 件で、貼り付けの各ケースは「切られなければ揃う」ことを固定する。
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
    Platform: { OS: "ios", select: (o: Record<string, unknown>) => o.ios ?? o.default },
    useWindowDimensions: () => ({ width: 402, height: 874, scale: 3, fontScale: 1 }),
  }
})

import { CodeInput } from "../src/native/components/CodeInput"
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

/** 最後に描かれた TextInput の props */
const input = () => [...hosts.records].reverse().find((r) => r.host === "TextInput")!.props
const type = (text: string) => act(() => (input().onChangeText as (t: string) => void)(text))

function render(node: React.ReactElement) {
  act(() => root.render(<ThemeProvider>{node}</ThemeProvider>))
}

describe.each(["cells", "single"] as const)("native CodeInput（variant=%s）の貼り付け", (variant) => {
  it("TextInput に maxLength を渡さない（区切り入りの貼り付けを OS / ブラウザが先に切らない）", () => {
    render(<CodeInput length={6} variant={variant} />)
    expect(input().maxLength).toBeUndefined()
  })

  it.each(["123-456", "123 456", " 123456 "])("%j を貼ると 6 桁そろって onComplete が呼ばれる", (pasted) => {
    const onChange = vi.fn()
    const onComplete = vi.fn()
    render(<CodeInput length={6} variant={variant} onChange={onChange} onComplete={onComplete} />)
    type(pasted)
    expect(onChange).toHaveBeenLastCalledWith("123456")
    expect(onComplete).toHaveBeenCalledWith("123456")
    expect(input().value).toBe("123456")
  })

  it("英数字の区切り入りも欠けない", () => {
    const onComplete = vi.fn()
    render(<CodeInput length={8} variant={variant} pattern="alphanumeric" uppercase onComplete={onComplete} />)
    type("abcd-efgh")
    expect(onComplete).toHaveBeenCalledWith("ABCDEFGH")
  })

  it("桁がそろった後に打ち足しても値は length 桁のまま・通知もしない", () => {
    const onChange = vi.fn()
    const onComplete = vi.fn()
    render(<CodeInput length={6} variant={variant} defaultValue="123456" onChange={onChange} onComplete={onComplete} />)
    type("1234567")
    expect(onChange).not.toHaveBeenCalled()
    expect(onComplete).not.toHaveBeenCalled()
    expect(input().value).toBe("123456")
  })

  it("桁がそろった後、途中に打っても末尾を押し出さない（別のコードで onComplete し直さない）", () => {
    const onChange = vi.fn()
    const onComplete = vi.fn()
    render(<CodeInput length={6} variant={variant} defaultValue="123456" onChange={onChange} onComplete={onComplete} />)
    // カーソルが 1 文字目の後ろにある状態で 9 を打った
    type("1923456")
    expect(onChange).not.toHaveBeenCalled()
    expect(onComplete).not.toHaveBeenCalled()
    expect(input().value).toBe("123456")
  })

  it("桁がそろった後でも、全選択して区切り入りで貼り直せる", () => {
    const onComplete = vi.fn()
    render(<CodeInput length={6} variant={variant} defaultValue="123456" onComplete={onComplete} />)
    type("987-654")
    expect(onComplete).toHaveBeenCalledWith("987654")
  })
})
