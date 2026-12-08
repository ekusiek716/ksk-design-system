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
 * 通知を出した時点（Provider の show）で本文を読み上げに渡す。読み上げ中の音声を遮らないよう
 * `announceForAccessibilityWithOptions(…, { queue: true })` を使い、それが無い環境（react-native-web）では
 * `announceForAccessibility` に倒す。描き先（Provider 直下・出口）が変わって通知の View が付け直されても、
 * もう一度は読まない。
 *
 * react-native は react-native-web に差し替え、AccessibilityInfo の 2 つの読み上げ関数だけを spy にする。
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
  const announce = vi.fn()
  const announceWithOptions = vi.fn()
  // テストごとに announceForAccessibilityWithOptions の有無を切り替えるため、同じ参照を部品に渡す
  const info: Record<string, unknown> = {}
  return { announce, announceWithOptions, info }
})

vi.mock("react-native", async () => {
  const actual = await vi.importActual<Record<string, unknown> & { AccessibilityInfo: object }>("react-native-web")
  Object.assign(a11y.info, actual.AccessibilityInfo, { announceForAccessibility: a11y.announce })
  return { ...actual, AccessibilityInfo: a11y.info }
})

import { ToastOutlet, ToastProvider, toast, useToast } from "../src/native/components/Toast"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { getToastOutletStackForTest } from "../src/native/toast-outlet-stack"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  a11y.announce.mockClear()
  a11y.announceWithOptions.mockClear()
  a11y.info.announceForAccessibilityWithOptions = a11y.announceWithOptions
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

/** 読み上げに渡した本文（順番どおり）。queue 付きで呼んだことも確かめる。 */
function announced(): string[] {
  for (const call of a11y.announceWithOptions.mock.calls) expect(call[1]).toEqual({ queue: true })
  expect(a11y.announce).not.toHaveBeenCalled()
  return a11y.announceWithOptions.mock.calls.map((call) => call[0] as string)
}

describe("native Toast の読み上げ", () => {
  it("toast() で出した通知の本文を読み上げに渡す", () => {
    render()
    act(() => {
      toast.success("保存しました")
    })
    expect(host.textContent).toContain("保存しました")
    expect(announced()).toEqual(["保存しました"])
  })

  it("description があればタイトルに続けて読む", () => {
    render()
    act(() => {
      toast.caution("保存に失敗しました", { description: "通信状態を確かめてください" })
    })
    const texts = announced()
    expect(texts).toHaveLength(1)
    const [text] = texts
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
    expect(announced()).toEqual(["コピーしました"])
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
    expect(announced()).toEqual(["1 件目", "2 件目"])
  })

  it("表示中に描き先が出口へ移り、また Provider 直下へ戻っても読み直さない", () => {
    render(null)
    act(() => {
      toast("同期しました", { duration: 0 })
    })
    // 出口をマウントすると通知の View は出口の中に付け直され、外すと Provider 直下に戻る
    render(<ToastOutlet />)
    // 出口が登録され、通知がそちらへ移ったこと（移動が起きないまま通るのを防ぐ）
    expect(getToastOutletStackForTest()).toHaveLength(1)
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1)
    render(null)
    expect(getToastOutletStackForTest()).toHaveLength(0)
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1)
    expect(announced()).toEqual(["同期しました"])
  })

  it("announceForAccessibilityWithOptions が無い環境（react-native-web）では announceForAccessibility に倒す", () => {
    delete a11y.info.announceForAccessibilityWithOptions
    render()
    act(() => {
      toast("保存しました")
    })
    expect(a11y.announce.mock.calls).toEqual([["保存しました"]])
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
    expect(a11y.announceWithOptions).not.toHaveBeenCalled()
  })
})
