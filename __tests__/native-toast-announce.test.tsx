/**
 * @vitest-environment jsdom
 *
 * native の通知（Toast）は、出したことがスクリーンリーダーに伝わっていなかった。
 *
 * 通知の View は `accessibilityRole="alert"` だが、RN の iOS は alert を UIAccessibilityTraitNone に、
 * Android は roleDescription（「警告」の読み）にしか写さない。どちらも「新しく出た View を自動で読む」
 * 仕組みではないので、VoiceOver / TalkBack の利用者は、通知が出て数秒で消えたことに気づけない。
 * Web 版は常設の `aria-live="polite"` の領域へ足すので読まれる。
 *
 * 通知を出した時点（Provider の show）で `AccessibilityInfo.announceForAccessibility` に本文を渡す。
 * 描き先（Provider 直下・Modal の中の出口）が変わって通知の View が付け直されても、もう一度は読まない。
 *
 * react-native は react-native-web に差し替え、AccessibilityInfo.announceForAccessibility だけを spy にする。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const a11y = vi.hoisted(() => {
  // react-native-web の AccessibilityInfo / Dimensions が読み込み時に参照する。
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
  return { announce: vi.fn() }
})

vi.mock("react-native", async () => {
  const actual = await vi.importActual<Record<string, unknown> & { AccessibilityInfo: object }>("react-native-web")
  return {
    ...actual,
    AccessibilityInfo: { ...actual.AccessibilityInfo, announceForAccessibility: a11y.announce },
  }
})

import { ToastProvider, toast, useToast } from "../src/native/components/Toast"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  a11y.announce.mockClear()
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

function render(node: React.ReactNode = null) {
  act(() =>
    root.render(
      <ThemeProvider>
        <ToastProvider>{node}</ToastProvider>
      </ThemeProvider>,
    ),
  )
}

describe("native Toast の読み上げ", () => {
  it("toast() で出した通知の本文を読み上げに渡す", () => {
    render()
    act(() => {
      toast.success("保存しました")
    })
    expect(host.textContent).toContain("保存しました")
    expect(a11y.announce).toHaveBeenCalledTimes(1)
    expect(a11y.announce).toHaveBeenCalledWith("保存しました")
  })

  it("description があればタイトルに続けて読む", () => {
    render()
    act(() => {
      toast.caution("保存に失敗しました", { description: "通信状態を確かめてください" })
    })
    expect(a11y.announce).toHaveBeenCalledTimes(1)
    const [text] = a11y.announce.mock.calls[0] as [string]
    expect(text).toContain("保存に失敗しました")
    expect(text).toContain("通信状態を確かめてください")
    expect(text.indexOf("保存に失敗しました")).toBeLessThan(text.indexOf("通信状態を確かめてください"))
  })

  it("useToast().show で出した通知も読む", () => {
    let show: ReturnType<typeof useToast>["show"] | null = null
    function Grab() {
      show = useToast().show
      return null
    }
    render(<Grab />)
    act(() => {
      show!({ title: "コピーしました" })
    })
    expect(a11y.announce).toHaveBeenCalledWith("コピーしました")
  })

  it("通知 1 件につき 1 回だけ読む（再描画や別の通知の追加で読み直さない）", () => {
    render(<span>A</span>)
    act(() => {
      toast("1 件目", { duration: 0 })
    })
    render(<span>B</span>)
    act(() => {
      toast("2 件目", { duration: 0 })
    })
    expect(a11y.announce.mock.calls).toEqual([["1 件目"], ["2 件目"]])
  })

  it("タイトルも説明も空なら読まない（空文字を読ませない）", () => {
    let show: ReturnType<typeof useToast>["show"] | null = null
    function Grab() {
      show = useToast().show
      return null
    }
    render(<Grab />)
    act(() => {
      show!({ title: "", description: "" })
    })
    expect(a11y.announce).not.toHaveBeenCalled()
  })
})
