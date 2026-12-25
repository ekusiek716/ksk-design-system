/**
 * @vitest-environment jsdom
 *
 * native の Alert は、出ても読み上げ（VoiceOver / TalkBack）に何も伝えず、使う側から指定を渡す口も
 * 無かった（issue #1022）。Web の Alert は role="alert" / "status" で読む。
 *
 * `live="assertive" | "polite"` を渡したときだけ、出たとき・文が変わったときに title と description の文を
 * 1 回読ませる（iOS / Android は AccessibilityInfo の announce、react-native-web は role）。
 * 渡さないときは従来どおり（読まない・role を付けない・見た目も同じ）。使う側の多くの画面が自前で
 * 読み上げているので、既定で読むと同じ文が 2 回読まれる（読み上げが今より悪くなる）ため。
 *
 * react-native は react-native-web に差し替え、AccessibilityInfo の 2 つの読み上げ関数だけを spy にする
 * （Toast の native-toast-announce.test.tsx と同じ形）。
 * 限界: iOS / Android の実機の読み上げ（割り込み・順番待ちの実際）はここでは再現しない。
 */
import * as React from "react"
import { act, StrictMode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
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
  const info: Record<string, unknown> = {}
  return { announce, announceWithOptions, info }
})

vi.mock("react-native", async () => {
  const actual = await vi.importActual<Record<string, unknown> & { AccessibilityInfo: object }>("react-native-web")
  Object.assign(a11y.info, actual.AccessibilityInfo, { announceForAccessibility: a11y.announce })
  return { ...actual, AccessibilityInfo: a11y.info }
})

import { Alert, type AlertProps } from "../src/native/components/Alert"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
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
})

const TITLE = "操作を完了できませんでした"
const ERROR = "表示名を保存できませんでした。もう一度お試しください。"

/** PawCam のホームと同じ形: 操作に失敗すると actionError を inline-warning の Alert で出す */
function Screen({ error, live }: { error: string | null; live?: AlertProps["live"] }) {
  return (
    <ThemeProvider>
      {error ? <Alert variant="inline-warning" title={TITLE} description={error} live={live} /> : null}
    </ThemeProvider>
  )
}

function render(node: React.ReactNode) {
  act(() => root.render(node))
}

/** Alert の外側の View（react-native-web の div） */
function outer() {
  const el = host.querySelector<HTMLElement>("div")
  if (!el) throw new Error("Alert not rendered")
  return el
}

const allCalls = () => [...a11y.announceWithOptions.mock.calls, ...a11y.announce.mock.calls]

describe("native Alert: live を渡すと、操作の後に出た Alert が読み上げに伝わる（#1022）", () => {
  it('live="assertive": 出たときに title と description を 1 回、割り込みで読む・role="alert"', () => {
    render(<Screen error={null} live="assertive" />)
    expect(allCalls()).toHaveLength(0)
    render(<Screen error={ERROR} live="assertive" />)
    expect(a11y.announceWithOptions).toHaveBeenCalledTimes(1)
    expect(a11y.announceWithOptions).toHaveBeenCalledWith(`${TITLE} ${ERROR}`, { queue: false })
    expect(a11y.announce).not.toHaveBeenCalled()
    expect(outer().getAttribute("role")).toBe("alert")
  })

  it('live="polite": 今の読み上げの後に順番待ちで読む・role="status"', () => {
    render(<Screen error={null} live="polite" />)
    render(<Screen error={ERROR} live="polite" />)
    expect(a11y.announceWithOptions).toHaveBeenCalledTimes(1)
    expect(a11y.announceWithOptions).toHaveBeenCalledWith(`${TITLE} ${ERROR}`, { queue: true })
    expect(outer().getAttribute("role")).toBe("status")
  })

  it("出たまま親が描き直しても読み直さない。文が変わったら新しい文を読む", () => {
    render(<Screen error={ERROR} live="assertive" />)
    render(<Screen error={ERROR} live="assertive" />)
    expect(a11y.announceWithOptions).toHaveBeenCalledTimes(1)
    const next = "招待リンクを作れませんでした。"
    render(<Screen error={next} live="assertive" />)
    expect(a11y.announceWithOptions).toHaveBeenCalledTimes(2)
    expect(a11y.announceWithOptions).toHaveBeenLastCalledWith(`${TITLE} ${next}`, { queue: false })
  })

  it("文が A → B → A と変わったら、そのたびに読む", () => {
    const b = "招待リンクを作れませんでした。"
    render(<Screen error={ERROR} live="assertive" />)
    render(<Screen error={b} live="assertive" />)
    render(<Screen error={ERROR} live="assertive" />)
    expect(a11y.announceWithOptions.mock.calls.map((c) => c[0])).toEqual([
      `${TITLE} ${ERROR}`,
      `${TITLE} ${b}`,
      `${TITLE} ${ERROR}`,
    ])
  })

  it("出したまま文を消して（children だけ）、同じ文をもう一度出したら読む", () => {
    const view = (text: string | undefined) => (
      <ThemeProvider>
        <Alert tone="caution" title={text} live="assertive">
          <span>再試行</span>
        </Alert>
      </ThemeProvider>
    )
    render(view("共有できませんでした"))
    render(view(undefined))
    render(view("共有できませんでした"))
    expect(a11y.announceWithOptions).toHaveBeenCalledTimes(2)
  })

  it("live を後から渡すと、出ている文をその時点で読む", () => {
    render(<Screen error={ERROR} />)
    expect(allCalls()).toHaveLength(0)
    render(<Screen error={ERROR} live="assertive" />)
    expect(a11y.announceWithOptions).toHaveBeenCalledTimes(1)
  })

  it("消えてからもう一度出たら、同じ文でもまた読む", () => {
    render(<Screen error={ERROR} live="assertive" />)
    render(<Screen error={null} live="assertive" />)
    render(<Screen error={ERROR} live="assertive" />)
    expect(a11y.announceWithOptions).toHaveBeenCalledTimes(2)
  })

  it("StrictMode（開発時の effect の 2 回実行）でも 1 回だけ読む", () => {
    render(
      <StrictMode>
        <Screen error={ERROR} live="assertive" />
      </StrictMode>,
    )
    expect(a11y.announceWithOptions).toHaveBeenCalledTimes(1)
  })

  it("announceForAccessibilityWithOptions が無い環境では announceForAccessibility に倒す", () => {
    delete a11y.info.announceForAccessibilityWithOptions
    render(<Screen error={ERROR} live="assertive" />)
    expect(a11y.announce).toHaveBeenCalledTimes(1)
    expect(a11y.announce).toHaveBeenCalledWith(`${TITLE} ${ERROR}`)
  })

  it("title だけ・description だけでも、その文を読む。文が無い（children だけ）ときは読まない", () => {
    render(
      <ThemeProvider>
        <Alert tone="caution" title="共有できませんでした" live="assertive" />
      </ThemeProvider>,
    )
    expect(a11y.announceWithOptions).toHaveBeenLastCalledWith("共有できませんでした", { queue: false })
    act(() => root.unmount())
    root = createRoot(host)
    a11y.announceWithOptions.mockClear()
    render(
      <ThemeProvider>
        <Alert tone="caution" live="assertive">
          <span>中身</span>
        </Alert>
      </ThemeProvider>,
    )
    expect(allCalls()).toHaveLength(0)
  })
})

describe("native Alert: live を渡さないときは従来どおり（#1022）", () => {
  it.each([undefined, "off"] as const)("live=%s: 操作の後に出ても読まない・role を付けない", (live) => {
    render(<Screen error={null} live={live} />)
    render(<Screen error={ERROR} live={live} />)
    expect(allCalls()).toHaveLength(0)
    expect(outer().hasAttribute("role")).toBe(false)
  })

  it("見た目（描いた HTML）は live の有無で role 以外変わらない", () => {
    const plain = renderToStaticMarkup(<Screen error={ERROR} />)
    const withLive = renderToStaticMarkup(<Screen error={ERROR} live="assertive" />)
    expect(withLive.replace(' role="alert"', "")).toBe(plain)
    expect(renderToStaticMarkup(<Screen error={ERROR} live="off" />)).toBe(plain)
  })
})
