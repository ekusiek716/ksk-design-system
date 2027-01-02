/**
 * @vitest-environment jsdom
 *
 * issue #1094: react-native-web（Expo web・Storybook）の本物の Modal で、Sheet・Dialog の
 * onOpenComplete / onCloseComplete が届くことを確かめる（RN の Modal を偽物にしない）。
 *
 * react-native-web 0.21 の Modal（exports/Modal/ModalAnimation.js）の決まり:
 * - animationType="none"（Sheet）: onShow は visible が true になった commit の中、onDismiss は閉じた次の commit
 * - animationType="fade"（Dialog）: onShow・onDismiss は、それぞれ出る・消える CSS アニメーションの animationend
 *   （jsdom は CSS アニメーションを動かさないので、テストから animationend を出す）
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import { Dialog } from "../src/native/components/Dialog"
import { Sheet } from "../src/native/components/Sheet"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let host: HTMLDivElement
let root: Root
let events: string[]

const spies = () => ({
  onOpenComplete: (e: { shown: boolean }) => events.push(e.shown ? "open" : "open(fallback)"),
  onCloseComplete: () => events.push("close"),
})

function render(node: React.ReactNode) {
  act(() => root.render(<ThemeProvider>{node}</ThemeProvider>))
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

/** react-native-web の Modal が document.body に足した描画先の、出入りのアニメーションを持つ要素 */
function animatedModalElement(): HTMLElement {
  const portal = [...document.body.children].find((el) => el !== host) as HTMLElement | undefined
  const el = portal?.firstElementChild as HTMLElement | null | undefined
  if (!el) throw new Error("Modal の描画先が見つからない")
  return el
}

function endAnimation() {
  act(() => {
    animatedModalElement().dispatchEvent(new Event("animationend", { bubbles: true }))
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: 375 })
  Object.defineProperty(document.documentElement, "clientHeight", { configurable: true, value: 812 })
  events = []
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

describe.each([
  ["Sheet", undefined],
  ["Sheet snapPoints", [0.5, 0.9]],
] as const)("%s（animationType none）", (_name, snapPoints) => {
  it("開いたらその場で開き終わり（onShow あり）、閉じたら次の描画で閉じ終わり（上限を待たない）", () => {
    const sheet = (open: boolean) => (
      <Sheet open={open} onClose={() => {}} title="詳細" snapPoints={snapPoints ? [...snapPoints] : undefined} {...spies()} />
    )
    render(sheet(true))
    expect(events).toEqual(["open"])
    render(sheet(false))
    expect(events).toEqual(["open", "close"])
    advance(10_000)
    expect(events).toEqual(["open", "close"])
  })
})

describe("Dialog（animationType fade）", () => {
  const dialog = (open: boolean) => <Dialog open={open} onClose={() => {}} title="確認" {...spies()} />

  it("出る動きの終わり（onShow）で開き終わり、消える動きの終わり（onDismiss）で閉じ終わり", () => {
    render(dialog(true))
    expect(events).toEqual([])
    endAnimation()
    expect(events).toEqual(["open"])
    render(dialog(false))
    expect(events).toEqual(["open"])
    endAnimation()
    expect(events).toEqual(["open", "close"])
    advance(10_000)
    expect(events).toEqual(["open", "close"])
  })

  it("動きの終わりの知らせが来なければ、上限（開く 1 秒・閉じる 1 秒）で 1 回ずつ", () => {
    render(dialog(true))
    advance(999)
    expect(events).toEqual([])
    advance(1)
    expect(events).toEqual(["open(fallback)"])
    render(dialog(false))
    advance(999)
    expect(events).toEqual(["open(fallback)"])
    advance(1)
    expect(events).toEqual(["open(fallback)", "close"])
  })
})
