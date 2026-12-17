/**
 * @vitest-environment jsdom
 *
 * native の Toast を払って消す・消える向き・動きのトークン（docs/motion-feel.md）。
 * 通知は上から下りてくるので、入ってきた向き（上）へ払って消し、消えるときも上へ帰る。
 *
 * react-native は react-native-web に差し替え、PanResponder に渡された処理を直接呼ぶ。
 * Animated.spring / timing は呼ばれた値を記録し、その場で行き先へ置いて終わる。
 * onLayout は react-native-web が DOM の要素に付ける __reactLayoutHandler を直接呼んで高さを渡す。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("react-native", async () => {
  const ReactModule = await import("react")
  const actual = await vi.importActual<Record<string, unknown>>("react-native-web")
  function Pressable({
    children,
    onPress,
    accessibilityLabel,
  }: {
    children?: React.ReactNode
    onPress?: () => void
    accessibilityLabel?: string
  }) {
    return ReactModule.createElement("button", { type: "button", "aria-label": accessibilityLabel, onClick: onPress }, children)
  }
  return { ...actual, Pressable }
})

import {
  AccessibilityInfo,
  Animated,
  PanResponder,
  type PanResponderCallbacks,
  type PanResponderGestureState,
} from "react-native"
import { ToastOutlet, ToastProvider, toast } from "../src/native/components/Toast"
import { HapticsProvider, type HapticKind } from "../src/native/components/Haptics"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { scales } from "../src/tokens/native"

type SpringCall = { toValue: number; velocity?: number; stiffness: number; damping: number }
type TimingCall = { toValue: number; duration: number }

let host: HTMLDivElement
let root: Root
let configs: PanResponderCallbacks[]
let springs: SpringCall[]
let timings: TimingCall[]
let setValues: number[]

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  configs = []
  springs = []
  timings = []
  setValues = []
  const create = PanResponder.create.bind(PanResponder)
  vi.spyOn(PanResponder, "create").mockImplementation((config) => {
    configs.push(config)
    return create(config)
  })
  const setValue = Animated.Value.prototype.setValue
  vi.spyOn(Animated.Value.prototype, "setValue").mockImplementation(function (this: Animated.Value, v: number) {
    setValues.push(v)
    return setValue.call(this, v)
  })
  const fake = (calls: unknown[]) => (value: unknown, config: unknown) => {
    const c = config as { toValue: number }
    calls.push(c)
    return {
      start: (cb?: (r: { finished: boolean }) => void) => {
        setValue.call(value as Animated.Value, c.toValue)
        cb?.({ finished: true })
      },
      stop: () => {},
      reset: () => {},
    } as unknown as Animated.CompositeAnimation
  }
  vi.spyOn(Animated, "spring").mockImplementation(fake(springs) as typeof Animated.spring)
  vi.spyOn(Animated, "timing").mockImplementation(fake(timings) as typeof Animated.timing)
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

const HEIGHT = 60

function render(onHaptic?: (kind: HapticKind) => void, { outlet = false } = {}) {
  act(() =>
    root.render(
      <ThemeProvider>
        <HapticsProvider onHaptic={onHaptic}>
          <ToastProvider>
            {outlet ? <ToastOutlet /> : <></>}
          </ToastProvider>
        </HapticsProvider>
      </ThemeProvider>,
    ),
  )
  act(() => {
    toast("保存しました", { duration: 0 })
  })
  // 通知の高さを渡す（onLayout）
  const node = [...host.querySelectorAll<HTMLElement>("*")].find(
    (el) => typeof (el as unknown as { __reactLayoutHandler?: unknown }).__reactLayoutHandler === "function",
  ) as unknown as { __reactLayoutHandler: (e: unknown) => void }
  act(() => node.__reactLayoutHandler({ nativeEvent: { layout: { x: 0, y: 0, width: 300, height: HEIGHT } } }))
}

const pan = () => configs[configs.length - 1]
const ev = (timestamp: number) => ({ nativeEvent: { timestamp } }) as never
const g = (dy: number) => ({ dx: 0, dy }) as PanResponderGestureState

function gesture(points: Array<[number, number]>, releaseAt: number) {
  const [t0, dy0] = points[0]
  act(() => pan().onPanResponderGrant?.(ev(t0), g(dy0)))
  for (const [t, dy] of points.slice(1)) act(() => pan().onPanResponderMove?.(ev(t), g(dy)))
  act(() => pan().onPanResponderRelease?.(ev(releaseAt), g(points[points.length - 1][1])))
}

const shown = () => host.textContent?.includes("保存しました") ?? false

describe("native Toast の払って消す・消える向き", () => {
  it("入場の時間とばねはトークン（直書きの 180ms ではない）", () => {
    render()
    expect(timings[0]).toMatchObject({ toValue: 1, duration: scales.motion.duration.base })
    expect(springs[0]).toMatchObject({ toValue: 0, stiffness: scales.motion.spring.standard.stiffness })
  })

  it("縦に動かしたときだけ払う操作として掴む（横・小さな揺れは掴まない）", () => {
    render()
    const should = pan().onMoveShouldSetPanResponder!
    expect(should({} as never, { dx: 0, dy: -6 } as PanResponderGestureState)).toBe(false)
    expect(should({} as never, { dx: 30, dy: -12 } as PanResponderGestureState)).toBe(false)
    expect(should({} as never, { dx: 2, dy: -12 } as PanResponderGestureState)).toBe(true)
  })

  it("上（入ってきた向き）へ短く速く払うと、上へ帰って消え、触覚（light）を出す", () => {
    const onHaptic = vi.fn()
    render(onHaptic)
    springs.length = 0
    gesture([[0, -9], [8, -15], [16, -21], [24, -27]], 26)
    expect(onHaptic.mock.calls).toEqual([["light"]])
    const exit = springs[springs.length - 1]
    expect(exit.toValue).toBe(-HEIGHT)
    expect(exit.velocity).toBeLessThan(-300)
    expect(shown()).toBe(false)
  })

  it("同じ距離でも、止めてから離すと、ばねで元の位置へ戻る", () => {
    const onHaptic = vi.fn()
    render(onHaptic)
    springs.length = 0
    gesture([[0, -9], [200, -15], [400, -21], [600, -27]], 800)
    expect(springs[springs.length - 1]).toMatchObject({ toValue: 0, velocity: 0 })
    expect(onHaptic).not.toHaveBeenCalled()
    expect(shown()).toBe(true)
  })

  it("掴んでいる間は指に 1:1、下（入ってきた向きの逆）へは粘る", () => {
    render()
    act(() => pan().onPanResponderGrant?.(ev(0), g(-9)))
    setValues = []
    act(() => pan().onPanResponderMove?.(ev(100), g(-29)))
    expect(setValues[setValues.length - 1]).toBe(-20)
    act(() => pan().onPanResponderMove?.(ev(200), g(31)))
    const down = setValues[setValues.length - 1]
    expect(down).toBeGreaterThan(0)
    expect(down).toBeLessThan(40)
  })

  it("× で消すと、上へ帰ってから外れる", () => {
    render()
    springs.length = 0
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="閉じる"]')!.click())
    expect(springs[springs.length - 1]).toMatchObject({ toValue: -HEIGHT, velocity: 0 })
    expect(shown()).toBe(false)
  })

  it("出口（ToastOutlet）に描いた最後の 1 件も、上へ帰る動きのあとに外れる（0 件で出口ごと外さない）", () => {
    render(undefined, { outlet: true })
    springs.length = 0
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="閉じる"]')!.click())
    expect(springs[springs.length - 1]).toMatchObject({ toValue: -HEIGHT, velocity: 0 })
    expect(shown()).toBe(false)
  })

  it("視差効果を減らす設定のときは、位置を動かさず crossfade の時間で消える", async () => {
    vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true)
    render()
    await act(async () => {
      await Promise.resolve()
    })
    springs.length = 0
    timings.length = 0
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="閉じる"]')!.click())
    expect(springs).toEqual([])
    expect(timings[timings.length - 1]).toMatchObject({ toValue: 0, duration: scales.motion.duration.crossfade })
    expect(shown()).toBe(false)
  })
})
