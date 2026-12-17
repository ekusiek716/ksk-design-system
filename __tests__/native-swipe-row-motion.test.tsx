/**
 * @vitest-environment jsdom
 *
 * native SwipeRow の「投げる・途中で掴む・端で粘る・触覚・視差効果を減らす」。
 * react-native を react-native-web に差し替え、PanResponder に渡された処理を直接呼ぶ。
 *
 * 以前の不具合: 開いた行を掴むと、指の移動量 g.dx だけで位置を置いていたため、
 * 開いた位置（-80）から閉じた位置（0 付近）へ跳んでいた。
 */
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { mount, type Mounted } from "./helpers"

vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import {
  AccessibilityInfo,
  Animated,
  PanResponder,
  type PanResponderCallbacks,
  type PanResponderGestureState,
} from "react-native"
import { SwipeRow, type SwipeAction } from "../src/native/components/SwipeRow"
import { HapticsProvider, type HapticKind } from "../src/native/components/Haptics"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { scales } from "../src/tokens/native"

let view: Mounted
let configs: PanResponderCallbacks[]
let setValues: number[]
let springs: Array<{ toValue: number; velocity: number; stiffness: number; damping: number }>

beforeEach(() => {
  configs = []
  setValues = []
  springs = []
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
  // ばねは呼ばれた値だけ記録し、値はその場で行き先へ置く（着地した後の状態を作る）
  vi.spyOn(Animated, "spring").mockImplementation((value, config) => {
    const c = config as unknown as { toValue: number; velocity: number; stiffness: number; damping: number }
    springs.push(c)
    return {
      start: (cb?: (r: { finished: boolean }) => void) => {
        ;(value as Animated.Value).setValue(c.toValue)
        cb?.({ finished: true })
      },
      stop: () => {},
      reset: () => {},
    } as unknown as Animated.CompositeAnimation
  })
  view = mount()
})

afterEach(() => {
  vi.restoreAllMocks()
})

const deleteAction: SwipeAction = { label: "削除", onPress: () => {} }

function render(onHaptic?: (kind: HapticKind) => void) {
  act(() =>
    view.root.render(
      <ThemeProvider>
        <HapticsProvider onHaptic={onHaptic}>
          <SwipeRow rightActions={[deleteAction]}>
            <></>
          </SwipeRow>
        </HapticsProvider>
      </ThemeProvider>,
    ),
  )
}

const config = () => configs[configs.length - 1]
const ev = (timestamp: number) => ({ nativeEvent: { timestamp } }) as never
const g = (dx: number) => ({ dx, dy: 0 }) as PanResponderGestureState

/** 掴んで、[時刻, dx] の点を順に動かし、時刻 releaseAt で離す */
function gesture(points: Array<[number, number]>, releaseAt: number) {
  const [t0, dx0] = points[0]
  act(() => config().onPanResponderGrant?.(ev(t0), g(dx0)))
  for (const [t, dx] of points.slice(1)) act(() => config().onPanResponderMove?.(ev(t), g(dx)))
  const last = points[points.length - 1][1]
  act(() => config().onPanResponderRelease?.(ev(releaseAt), g(last)))
}

const lastSpring = () => springs[springs.length - 1]

describe("SwipeRow（native）の動き", () => {
  it("短く速く払うと開く。初速（px/秒）を渡す", () => {
    render()
    gesture([[0, -9], [8, -15], [16, -21], [24, -27], [32, -33]], 34)
    expect(lastSpring().toValue).toBe(-80)
    // 約 -750px/秒（px/ms の vx をそのまま渡すと 1000 分の 1 になる）
    expect(lastSpring().velocity).toBeLessThan(-500)
    // 勢いのある着地は momentum のばね
    expect(lastSpring().stiffness).toBeCloseTo(scales.motion.spring.momentum.stiffness)

    gesture([[1000, 9], [1200, 15], [1400, 21], [1600, 33]], 1800)
    // 開いた行から +24px（ゆっくり）: 半分を越えないので開いたまま
    expect(lastSpring().toValue).toBe(-80)

  })

  it("止めてから離すと、同じ距離でも閉じたまま（初速 0・standard のばね）", () => {
    render()
    gesture([[0, -9], [200, -15], [400, -21], [600, -33]], 800)
    expect(lastSpring().toValue + 0).toBe(0)
    expect(lastSpring().velocity).toBe(0)
    expect(lastSpring().stiffness).toBeCloseTo(scales.motion.spring.standard.stiffness)
  })

  it("開いた行を掴んでも跳ばない（その位置から指に付いてくる）", () => {
    render()
    gesture([[0, -9], [100, -100]], 400)
    expect(lastSpring().toValue).toBe(-80)
    setValues = []
    // 開いた行を右へ掴む: 掴んだ時点の dx（+9）からの差だけ動く
    act(() => config().onPanResponderGrant?.(ev(1000), g(9)))
    act(() => config().onPanResponderMove?.(ev(1010), g(19)))
    expect(setValues[setValues.length - 1]).toBe(-70)
    act(() => config().onPanResponderMove?.(ev(1020), g(29)))
    expect(setValues[setValues.length - 1]).toBe(-60)
  })

  it("端を越えた位置で掴み直して左へ動かすと、左へ動く（もう一度抵抗が掛かって右へ跳ばない）", () => {
    render()
    act(() => config().onPanResponderGrant?.(ev(0), g(-9)))
    act(() => config().onPanResponderMove?.(ev(100), g(-200)))
    const beyond = setValues[setValues.length - 1]
    expect(beyond).toBeLessThan(-80)
    // 離さずに別の指で掴み直したのと同じ: 新しい Grant から（値は見えている位置）
    act(() => config().onPanResponderGrant?.(ev(1000), g(-9)))
    act(() => config().onPanResponderMove?.(ev(1010), g(-21)))
    expect(setValues[setValues.length - 1]).toBeLessThan(beyond)
  })

  it("開閉の状態が変わったときだけ触覚（light）を出す", () => {
    const onHaptic = vi.fn()
    render(onHaptic)
    gesture([[0, -9], [100, -100]], 400)
    expect(onHaptic.mock.calls).toEqual([["light"]])
    gesture([[1000, 9], [1100, 12]], 1400)
    expect(onHaptic).toHaveBeenCalledTimes(1)
    gesture([[2000, 9], [2100, 100]], 2400)
    expect(onHaptic.mock.calls).toEqual([["light"], ["light"]])
  })

  it("視差効果を減らす設定のときは、離したら行き先へ置く（ばねを使わない）", async () => {
    vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true)
    render()
    await act(async () => {
      await Promise.resolve()
    })
    springs = []
    setValues = []
    gesture([[0, -9], [100, -60]], 400)
    expect(springs).toEqual([])
    expect(setValues[setValues.length - 1]).toBe(-80)
  })
})
