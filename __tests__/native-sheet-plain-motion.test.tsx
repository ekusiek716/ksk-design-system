/**
 * @vitest-environment jsdom
 *
 * native Sheet（snapPoints なし＝plain。ResponsiveDialog・DatePicker 等のスマホ幅）の入場。
 * - 既定: 下からばね standard（scales.motion.spring.standard）で入る（以前は Animated.timing 220ms）。
 * - 視差効果を減らす設定: 位置を動かさず、不透明度だけを Crossfade（150ms）で上げる。
 * - どちらも、入場が終わったら animated 値に頼らず固定値で描く（#588: iOS の Modal 内で
 *   Animated.View の最終値が見た目に反映されず、パネルが画面外・透明のまま残ったことがある）。
 *
 * react-native を react-native-web に差し替え、実物の Animated（JS driver）を偽のタイマーで動かす。
 */
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { advance, fixTime, mount, type Mounted } from "./helpers"

vi.hoisted(() => {
  vi.stubEnv("NODE_ENV", "development")
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, get: () => 375 })
  Object.defineProperty(document.documentElement, "clientHeight", { configurable: true, get: () => 812 })
  // jsdom には matchMedia が無く、react-native-web は「視差効果を減らす」を有効と返してしまう。設定オフとして与える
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
vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import { AccessibilityInfo, Animated } from "react-native"
import { Sheet } from "../src/native/components/Sheet"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { scales } from "../src/tokens/native"

const TITLE = "日付を選ぶ"
let view: Mounted
let springs: Array<{ stiffness: number }>

beforeEach(() => {
  springs = []
  const spring = Animated.spring
  vi.spyOn(Animated, "spring").mockImplementation((value, config) => {
    springs.push(config as unknown as { stiffness: number })
    return spring(value, config)
  })
  const warn = console.warn
  vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes("useNativeDriver")) return
    warn(...args)
  })
  fixTime()
  view = mount()
})

afterEach(() => {
  vi.restoreAllMocks()
})

const sheet = (open: boolean) => (
  <ThemeProvider>
    <Sheet open={open} onClose={() => {}} title={TITLE}>
      {null}
    </Sheet>
  </ThemeProvider>
)

async function open() {
  await act(async () => view.render(sheet(false)))
  await act(async () => view.render(sheet(true)))
}

function panel(): HTMLElement {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let node: Node | null
  while ((node = walker.nextNode())) if (node.nodeValue?.includes(TITLE)) break
  let el = node?.parentElement ?? null
  while (el && !el.style.transform) el = el.parentElement
  if (!el) throw new Error("パネルが見つからない")
  return el
}

const y = () => Number(/translateY\((-?[\d.e-]+)px\)/.exec(panel().style.transform)?.[1])
const opacity = () => Number(panel().style.opacity || "1")

describe("native Sheet（plain）の入場", () => {
  it("下からばね standard で入り、止まったら固定の translate 0（#588）", async () => {
    await open()
    expect(springs).toHaveLength(1)
    expect(springs[0].stiffness).toBeCloseTo(scales.motion.spring.standard.stiffness)
    advance(100)
    expect(y()).toBeGreaterThan(0)
    expect(y()).toBeLessThan(812)
    advance(900)
    expect(y()).toBe(0)
    expect(opacity()).toBe(1)
  })

  it("視差効果を減らす設定では、位置を動かさず Crossfade で不透明度だけを上げる", async () => {
    vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true)
    await open()
    expect(springs).toHaveLength(0)
    expect(y()).toBe(0)
    advance(50)
    expect(opacity()).toBeGreaterThan(0)
    expect(opacity()).toBeLessThan(1)
    expect(y()).toBe(0)
    advance(scales.motion.duration.crossfade + 100)
    expect(opacity()).toBe(1)
    expect(y()).toBe(0)
  })

  it("入場の途中で視差効果を減らす設定が有効になったら、ばねを止めて最終位置に置く", async () => {
    let changed: ((enabled: boolean) => void) | undefined
    const add = AccessibilityInfo.addEventListener.bind(AccessibilityInfo)
    vi.spyOn(AccessibilityInfo, "addEventListener").mockImplementation(((name: string, handler: (enabled: boolean) => void) => {
      if (name === "reduceMotionChanged") changed = handler
      return add(name as never, handler as never) ?? { remove: () => {} }
    }) as never)
    await open()
    advance(60)
    expect(y()).toBeGreaterThan(0)
    act(() => changed?.(true))
    expect(y()).toBe(0)
    expect(opacity()).toBe(1)
  })
})
