/**
 * @vitest-environment jsdom
 *
 * native StatusActionBadge の表示だけのバッジ（asStatus・onPress なし）が、呼び出し側の
 * 読み上げ用の props（accessibilityLabel など）を捨てていた。
 *
 * 押せるバッジ（Pressable）は `...rest` を渡しているが、表示だけの分岐の View には渡して
 * いなかった。資格アプリのホーム画面は
 *   <StatusActionBadge asStatus label={`${streak}`} accessibilityLabel={`連続学習 ${streak} 日`} />
 * のように見た目の文字（数字だけ）と別に読み上げ名を渡しているが、それが捨てられ、
 * 読み上げは「5」だけになっていた（Web ビルドでは aria-label="5"）。
 *
 * また View に accessible が無く、iOS は accessible でない View の accessibilityLabel を
 * 読まない（子の文字を 1 つずつ読む）。名前を渡しても iOS では効かないため、表示だけの
 * バッジも 1 つの要素（accessible）にして名前で読む。名前の既定は label（件数があれば
 * 「label 件数」。今まで iOS で子として読まれていた件数を落とさない）。
 *
 * react-native は react-native-web に差し替えて実物の DOM で確かめる。react-native-web は
 * accessible を DOM に出さないため、View に渡った accessible を data 属性に写して確かめる。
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
  const actual = await vi.importActual<Record<string, unknown>>("react-native-web")
  const RNWView = actual.View as React.ElementType
  // accessible を data-accessible に写す（"unset" = 指定なし）
  const View = ReactModule.forwardRef<unknown, Record<string, unknown>>(function View(props, ref) {
    const dataSet = {
      ...((props.dataSet as Record<string, string> | undefined) ?? {}),
      accessible: props.accessible === undefined ? "unset" : String(props.accessible),
    }
    return ReactModule.createElement(RNWView, { ...props, ref, dataSet })
  })
  return { ...actual, View }
})

import { StatusActionBadge } from "../src/native/components/StatusActionBadge"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let container: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
})

function render(node: React.ReactElement) {
  act(() => {
    root.render(<ThemeProvider>{node}</ThemeProvider>)
  })
  return container.querySelector<HTMLElement>('[role="status"]')!
}

describe("native StatusActionBadge（表示だけ）の読み上げ", () => {
  it("呼び出し側の accessibilityLabel で読まれる（資格アプリの連続学習の日数）", () => {
    const badge = render(
      <StatusActionBadge asStatus state="warning" label="5" accessibilityLabel="連続学習 5 日" />
    )
    expect(badge.getAttribute("aria-label")).toBe("連続学習 5 日")
  })

  it("onPress を渡さない（asStatus なし）表示だけのバッジでも accessibilityLabel が効く", () => {
    const badge = render(<StatusActionBadge state="success" label="Lv.3" accessibilityLabel="レベル 3" />)
    expect(badge.getAttribute("aria-label")).toBe("レベル 3")
  })

  it("1 つの要素として読む（iOS は accessible でない View の名前を読まない）", () => {
    const badge = render(<StatusActionBadge asStatus label="同期済み" />)
    expect(badge.getAttribute("data-accessible")).toBe("true")
  })

  it("名前の既定は label。件数があれば件数も読む（1 つの要素にしても件数を落とさない）", () => {
    expect(render(<StatusActionBadge asStatus label="同期済み" />).getAttribute("aria-label")).toBe("同期済み")
    expect(render(<StatusActionBadge asStatus label="未同期" count={3} />).getAttribute("aria-label")).toBe("未同期 3")
    expect(render(<StatusActionBadge asStatus label="未同期" count={150} />).getAttribute("aria-label")).toBe("未同期 99+")
  })

  it("accessibilityLabel={undefined} を明示しても既定の名前は消えない", () => {
    const badge = render(<StatusActionBadge asStatus label="同期済み" accessibilityLabel={undefined} />)
    expect(badge.getAttribute("aria-label")).toBe("同期済み")
  })

  it("testID・accessibilityHint も表示だけのバッジに届く", () => {
    const badge = render(
      <StatusActionBadge asStatus label="5" testID="streak-badge" accessibilityHint="毎日 1 問で増えます" />
    )
    expect(badge.getAttribute("data-testid")).toBe("streak-badge")
  })

  it("比較: 押せるバッジは従来どおり呼び出し側の accessibilityLabel で読まれる", () => {
    act(() => {
      root.render(
        <ThemeProvider>
          <StatusActionBadge label="未同期" count={2} onPress={() => {}} accessibilityLabel="未同期 2 件・再試行" />
        </ThemeProvider>
      )
    })
    const button = container.querySelector<HTMLElement>('[role="button"]')!
    expect(button.getAttribute("aria-label")).toBe("未同期 2 件・再試行")
  })
})
