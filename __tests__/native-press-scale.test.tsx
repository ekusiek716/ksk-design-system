/**
 * @vitest-environment jsdom
 */
import React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { Button } from "../src/native/components/Button"
import { IconButton } from "../src/native/components/IconButton"
import { Card } from "../src/native/components/Card"
import { scales } from "../src/tokens/native"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

/**
 * native の押下の縮み率が、Web の共通クラス ksk-press-*（src/styles/press.css）と同じ値で当たること。
 * 値の正本は src/styles/motion.css の --Motion-Press-Scale-*（scales.motion.pressScale に写る）。
 * OS の「視差効果を減らす」が有効なときは縮まない。その購読は部品の全体で 1 つだけ。
 */
type HostProps = Record<string, unknown> & { children?: unknown; style?: unknown }
type Style = Record<string, unknown>
const state = vi.hoisted(() => ({
  reduceMotion: false,
  queries: 0,
  subscriptions: 0,
  /** 描かれた Pressable ごとの「押下状態 → 解決済みスタイル」 */
  pressables: [] as Array<(pressed: boolean) => Record<string, unknown>>,
}))

vi.mock("react-native", async () => {
  const R = await import("react")
  const flat = (style: unknown): Record<string, unknown> =>
    Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : (style as Record<string, unknown>) || {}
  const plain = () => ({ children }: HostProps) => R.createElement(R.Fragment, null, children as React.ReactNode)
  const Pressable = ({ children, style }: HostProps) => {
    const resolve = (pressed: boolean) => flat(typeof style === "function" ? style({ pressed }) : style)
    state.pressables.push(resolve)
    const kids = typeof children === "function" ? children({ pressed: false }) : children
    return R.createElement(R.Fragment, null, kids as React.ReactNode)
  }
  return {
    View: plain(), Text: plain(), ActivityIndicator: plain(), Pressable,
    useColorScheme: () => "light",
    useWindowDimensions: () => ({ width: 402, height: 874, scale: 3, fontScale: 1 }),
    StyleSheet: { create: <T,>(s: T) => s, flatten: flat, hairlineWidth: 1 },
    Platform: { OS: "ios", select: (o: Record<string, unknown>) => o.ios ?? o.default },
    AccessibilityInfo: {
      isReduceMotionEnabled: () => {
        state.queries += 1
        return Promise.resolve(state.reduceMotion)
      },
      addEventListener: () => {
        state.subscriptions += 1
        return { remove: () => { state.subscriptions -= 1 } }
      },
    },
  }
})

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  state.reduceMotion = false
  state.queries = 0
  state.subscriptions = 0
  state.pressables = []
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

/** 描いて、OS 設定の問い合わせ（非同期）が返って描き直されるまで待つ */
const render = async (node: React.ReactNode) => {
  await act(async () => {
    root.render(<ThemeProvider>{node}</ThemeProvider>)
  })
}

/** 各 Pressable の最後の描画での、押下状態ごとのスタイル */
const styles = (pressed: boolean): Style[] => {
  // 描き直しで同じ Pressable が複数回記録されるので、部品の数（末尾から数える）だけ取る
  return state.pressables.map((resolve) => resolve(pressed))
}
const scaleOf = (style: Style) => (style.transform as Array<{ scale?: number }> | undefined)?.find((t) => "scale" in t)?.scale
const lastScale = (pressed: boolean) => scaleOf(styles(pressed).at(-1)!)

describe("native の押下の縮み率は Web の ksk-press-* と同じ値", () => {
  it("scales.motion.pressScale は motion.css の 3 段（strong 0.94 / medium 0.97 / weak 0.98）", () => {
    expect(scales.motion.pressScale).toEqual({ strong: 0.94, medium: 0.97, weak: 0.98 })
    const css = readFileSync("src/styles/press.css", "utf8")
    expect(css).toMatch(/\.ksk-press-strong\s*\{\s*--ksk-press-scale:\s*var\(--Motion-Press-Scale-Strong, 0\.94\)/)
    expect(css).toMatch(/\.ksk-press-medium\s*\{\s*--ksk-press-scale:\s*var\(--Motion-Press-Scale-Medium, 0\.97\)/)
    expect(css).toMatch(/\.ksk-press-weak\s*\{\s*--ksk-press-scale:\s*var\(--Motion-Press-Scale-Weak, 0\.98\)/)
  })

  it("Button: 押すと medium（0.97）、離すと 1", async () => {
    await render(<Button>保存</Button>)
    expect(lastScale(false)).toBe(1)
    expect(lastScale(true)).toBe(0.97)
  })

  it("Button: disabled は沈まない", async () => {
    await render(<Button disabled>保存</Button>)
    expect(lastScale(true)).toBe(1)
  })

  it("Button: raised は下辺を沈める translateY が押下の表現なので、縮小を重ねない", async () => {
    await render(<Button elevation="raised">保存</Button>)
    const t = styles(true).at(-1)!.transform as Array<Record<string, number>>
    expect(t.some((x) => "scale" in x)).toBe(false)
    expect(t.some((x) => "translateY" in x)).toBe(true)
  })

  it("Button: glass は他のボタンと同じ medium（内側のぼかし面だけが縮む）", async () => {
    await render(<Button variant="glass">始める</Button>)
    // 外側の Pressable は縮めない（内側の GlassView が縮む。native-button-glass-container-style.test.tsx）
    expect(lastScale(true)).toBeUndefined()
  })

  it("IconButton: 押すと strong（0.94）", async () => {
    await render(<IconButton accessibilityLabel="追加" icon={null} />)
    expect(lastScale(true)).toBe(0.94)
  })

  it("Card（押せるもの）: 押すと weak（0.98）。選択中は縮めない（従来どおり）", async () => {
    await render(<Card onPress={() => {}}>本文</Card>)
    expect(lastScale(true)).toBe(0.98)
    act(() => root.unmount())
    root = createRoot(host)
    state.pressables = []
    await render(<Card onPress={() => {}} selected>本文</Card>)
    expect(lastScale(true)).toBeUndefined()
  })

  it("視差効果を減らす設定では、どれも縮まない", async () => {
    state.reduceMotion = true
    await render(
      <>
        <Button>保存</Button>
        <IconButton accessibilityLabel="追加" icon={null} />
        <Card onPress={() => {}}>本文</Card>
      </>,
    )
    // 設定の取得後の描き直しで、3 つとも scale 1
    const last3 = styles(true).slice(-3).map(scaleOf)
    expect(last3).toEqual([1, 1, 1])
  })

  it("OS 設定の購読は部品の数に関係なく 1 つで、全部が外れたら止める", async () => {
    await render(
      <>
        {Array.from({ length: 30 }, (_, i) => (
          <Button key={i}>保存</Button>
        ))}
        <IconButton accessibilityLabel="追加" icon={null} />
        <Card onPress={() => {}}>本文</Card>
      </>,
    )
    expect(state.subscriptions).toBe(1)
    expect(state.queries).toBe(1)
    act(() => root.unmount())
    expect(state.subscriptions).toBe(0)
    root = createRoot(host)
  })
})
