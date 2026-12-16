import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { Button } from "../src/native/components/Button"
import { IconButton } from "../src/native/components/IconButton"
import { Card } from "../src/native/components/Card"
import { scales } from "../src/tokens/native"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

/**
 * native の押下の縮み率が、Web の共通クラス ksk-press-*（src/styles/press.css）と同じ値で当たること。
 * 値の正本は src/styles/motion.css の --Motion-Press-Scale-*（scales.motion.pressScale に写る）。
 * OS の「視差効果を減らす」が有効なときは縮まない。
 */
type HostProps = Record<string, unknown> & { children?: unknown; style?: unknown }
const state = vi.hoisted(() => ({
  pressed: false,
  reduceMotion: false,
  records: [] as { host: string; style: Record<string, unknown> }[],
}))

vi.mock("react-native", async () => {
  const R = await import("react")
  const flat = (style: unknown): Record<string, unknown> =>
    Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : (style as Record<string, unknown>) || {}
  const host = (name: string) => ({ children, style }: HostProps) => {
    const resolved = typeof style === "function" ? style({ pressed: state.pressed }) : style
    state.records.push({ host: name, style: flat(resolved) })
    const kids = typeof children === "function" ? children({ pressed: state.pressed }) : children
    return R.createElement(R.Fragment, null, kids as React.ReactNode)
  }
  return {
    View: host("View"), Text: host("Text"), Pressable: host("Pressable"), ActivityIndicator: host("ActivityIndicator"),
    useColorScheme: () => "light",
    useWindowDimensions: () => ({ width: 402, height: 874, scale: 3, fontScale: 1 }),
    StyleSheet: { create: <T,>(s: T) => s, flatten: flat, hairlineWidth: 1 },
    Platform: { OS: "ios", select: (o: Record<string, unknown>) => o.ios ?? o.default },
  }
})
vi.mock("../src/native/components/use-reduce-motion", () => ({
  useReduceMotionState: () => ({ reduceMotion: state.reduceMotion, resolved: true }),
  useReduceMotion: () => state.reduceMotion,
}))

beforeEach(() => {
  state.records = []
  state.pressed = false
  state.reduceMotion = false
})

const render = (node: React.ReactNode) => renderToStaticMarkup(<ThemeProvider>{node}</ThemeProvider>)
const pressable = () => state.records.find((r) => r.host === "Pressable")!
const scaleOf = (style: Record<string, unknown>) =>
  (style.transform as Array<{ scale?: number }> | undefined)?.find((t) => "scale" in t)?.scale

describe("native の押下の縮み率は Web の ksk-press-* と同じ値", () => {
  it("scales.motion.pressScale は motion.css の 3 段（strong 0.94 / medium 0.97 / weak 0.98）", () => {
    expect(scales.motion.pressScale).toEqual({ strong: 0.94, medium: 0.97, weak: 0.98 })
    const css = readFileSync("src/styles/press.css", "utf8")
    expect(css).toMatch(/\.ksk-press-strong\s*\{\s*--ksk-press-scale:\s*var\(--Motion-Press-Scale-Strong, 0\.94\)/)
    expect(css).toMatch(/\.ksk-press-medium\s*\{\s*--ksk-press-scale:\s*var\(--Motion-Press-Scale-Medium, 0\.97\)/)
    expect(css).toMatch(/\.ksk-press-weak\s*\{\s*--ksk-press-scale:\s*var\(--Motion-Press-Scale-Weak, 0\.98\)/)
  })

  it("Button: 押すと medium（0.97）、離すと 1", () => {
    render(<Button>保存</Button>)
    expect(scaleOf(pressable().style)).toBe(1)
    state.records = []
    state.pressed = true
    render(<Button>保存</Button>)
    expect(scaleOf(pressable().style)).toBe(0.97)
  })

  it("Button: disabled は沈まない", () => {
    state.pressed = true
    render(<Button disabled>保存</Button>)
    expect(scaleOf(pressable().style)).toBe(1)
  })

  it("Button: raised は下辺を沈める translateY が押下の表現なので、縮小を重ねない", () => {
    state.pressed = true
    render(<Button elevation="raised">保存</Button>)
    const t = pressable().style.transform as Array<Record<string, number>>
    expect(t.some((x) => "scale" in x)).toBe(false)
    expect(t.some((x) => "translateY" in x)).toBe(true)
  })

  it("IconButton: 押すと strong（0.94）", () => {
    state.pressed = true
    render(<IconButton accessibilityLabel="追加" icon={null} />)
    expect(scaleOf(pressable().style)).toBe(0.94)
  })

  it("Card（押せるもの）: 押すと weak（0.98）", () => {
    state.pressed = true
    render(<Card onPress={() => {}}>本文</Card>)
    expect(scaleOf(pressable().style)).toBe(0.98)
  })

  it("視差効果を減らす設定では、どれも縮まない", () => {
    state.reduceMotion = true
    state.pressed = true
    render(
      <>
        <Button>保存</Button>
        <IconButton accessibilityLabel="追加" icon={null} />
        <Card onPress={() => {}}>本文</Card>
      </>,
    )
    const scales_ = state.records.filter((r) => r.host === "Pressable").map((r) => scaleOf(r.style))
    expect(scales_).toEqual([1, 1, 1])
  })
})
