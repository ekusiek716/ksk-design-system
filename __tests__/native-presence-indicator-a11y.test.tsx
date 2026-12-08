/**
 * @vitest-environment jsdom
 *
 * native PresenceIndicator の読み上げ。
 *
 * 外枠の View に `accessibilityLabel`（"名前: 補足"）と `accessibilityRole="text"` を付けていたが、
 * `accessible` が無かった。RN の View は既定で accessible=false なので、iOS の VoiceOver は外枠を
 * 1 つの要素として扱わず、ラベルも役割も使わずに中身を 1 つずつ読む。結果、Avatar のイニシャル
 * （"K" など）と補足だけが読まれ、**名前は一度も読まれなかった**。
 * Web 版（patterns/presence-indicator.tsx）は外枠 1 つを role="status" + aria-label で読ませる。
 *
 * また react-native-web では accessibilityRole="text" が role に写らない（null）ため、Web ビルドでは
 * role の無い div に aria-label だけが残る（axe の aria-prohibited-attr。StatusActionBadge と同じ）。
 *
 * react-native は react-native-web に差し替え、View だけ `accessible` を data 属性に写す薄い包みにして確かめる
 * （react-native-web は accessible を DOM に出さないため）。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.hoisted(() => {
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
})

vi.mock("react-native", async () => {
  const ReactModule = await import("react")
  const actual = await vi.importActual<Record<string, unknown> & { View: React.ComponentType<Record<string, unknown>> }>(
    "react-native-web",
  )
  const RNWView = actual.View
  const View = ReactModule.forwardRef<unknown, Record<string, unknown>>(function View({ accessible, ...props }, ref) {
    return ReactModule.createElement(RNWView, {
      ...props,
      ref,
      dataSet: { ...(props.dataSet as object | undefined), accessible: accessible === undefined ? "unset" : String(accessible) },
    })
  })
  return { ...actual, View }
})

import { PresenceIndicator } from "../src/native/components/PresenceIndicator"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function render(node: React.ReactElement) {
  act(() => {
    root.render(<ThemeProvider>{node}</ThemeProvider>)
  })
}

function labelled(): HTMLElement {
  const el = host.querySelector<HTMLElement>("[aria-label]")
  if (!el) throw new Error("aria-label の付いた要素が無い")
  return el
}

describe("native PresenceIndicator の読み上げ", () => {
  it("外枠を 1 つの読み上げ要素にまとめ（accessible）、名前と補足を 1 回で読ませる", () => {
    render(<PresenceIndicator name="けいすけ" statusText="編集中" />)
    const outer = labelled()
    expect(outer.getAttribute("aria-label")).toBe("けいすけ: 編集中")
    expect(outer.dataset.accessible).toBe("true")
  })

  it("statusText が無いときは名前と状態（オンライン / オフライン）を読ませる（色だけで状態を伝えない）", () => {
    render(<PresenceIndicator name="けいすけ" />)
    const outer = labelled()
    expect(outer.getAttribute("aria-label")).toBe("けいすけ: オンライン")
    expect(outer.dataset.accessible).toBe("true")
    render(<PresenceIndicator name="けいすけ" online={false} />)
    expect(labelled().getAttribute("aria-label")).toBe("けいすけ: オフライン")
  })

  it("statusText を渡したときは従来どおりそちらが勝つ（online / offline とも）", () => {
    render(<PresenceIndicator name="けいすけ" statusText="編集中" />)
    expect(labelled().getAttribute("aria-label")).toBe("けいすけ: 編集中")
    render(<PresenceIndicator name="けいすけ" statusText="3日前にログイン" online={false} />)
    expect(labelled().getAttribute("aria-label")).toBe("けいすけ: 3日前にログイン")
  })

  it('statusText="" は渡していないのと同じ（既定の状態の文言を読む）', () => {
    render(<PresenceIndicator name="けいすけ" statusText="" online={false} />)
    expect(labelled().getAttribute("aria-label")).toBe("けいすけ: オフライン")
  })

  it("状態の文言は画面に表示しない（読み上げ名にだけ入る）", () => {
    render(<PresenceIndicator name="けいすけ" />)
    expect(labelled().textContent).not.toContain("オンライン")
  })

  it("まとめても badgeLabel を落とさない（まとめる前は子として読まれていた）", () => {
    render(<PresenceIndicator name="けいすけ" statusText="編集中" badgeLabel="管理者" />)
    expect(labelled().getAttribute("aria-label")).toBe("けいすけ: 編集中, 管理者")
    render(<PresenceIndicator name="けいすけ" badgeLabel="管理者" />)
    expect(labelled().getAttribute("aria-label")).toBe("けいすけ: オンライン, 管理者")
  })

  it("Web ビルドでも aria-label を持つ要素に role がある（role の無い div に aria-label を付けない）", () => {
    render(<PresenceIndicator name="けいすけ" statusText="編集中" badgeLabel="オンライン" />)
    expect(labelled().getAttribute("role")).toBe("status")
  })
})
