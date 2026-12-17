/**
 * @vitest-environment jsdom
 *
 * native SwipeRow はドラッグの処理（PanResponder）を最初の描画で 1 回だけ作り、
 * 開く幅（`rightActions.length * actionWidth`）もそのとき値で閉じ込めていた。
 * そのため、
 * - 最初はアクションが無く（読み込み中・権限の確定前など）、あとから「削除」が付いた行は、
 *   開く幅が 0 のままでスワイプしても開かない
 * - 逆にアクションが無くなった行は、空の帯がスワイプで出てしまう
 * - `actionWidth` を後から変えても、開く幅が古いまま
 * react-native を react-native-web に差し替え、PanResponder に渡された処理を直接呼んで確かめる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import { Animated, PanResponder, type PanResponderCallbacks, type PanResponderGestureState } from "react-native"
import { SwipeRow, type SwipeAction } from "../src/native/components/SwipeRow"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { rubberBandClamp } from "../src/lib/motion"

let host: HTMLDivElement
let root: Root
let configs: PanResponderCallbacks[]
let setValues: number[]

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  configs = []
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
  vi.spyOn(Animated, "spring").mockImplementation(
    () => ({ start: () => {}, stop: () => {}, reset: () => {} }) as unknown as Animated.CompositeAnimation,
  )
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

const deleteAction: SwipeAction = { label: "削除", onPress: () => {} }

function render(rightActions: SwipeAction[], actionWidth?: number) {
  act(() =>
    root.render(
      <ThemeProvider>
        <SwipeRow rightActions={rightActions} actionWidth={actionWidth}>
          <></>
        </SwipeRow>
      </ThemeProvider>,
    ),
  )
}

/** 最後に作られたドラッグの処理で、行を掴む（今の位置から付いてくる）。 */
function grab() {
  const config = configs[configs.length - 1]
  act(() => config.onPanResponderGrant?.({ nativeEvent: { timestamp: 0 } } as never, { dx: 0, dy: 0 } as PanResponderGestureState))
}

/** 掴んだまま、掴んだ所から左へ dx だけ動かしたときに行が置かれる位置。 */
function moveTo(dx: number): number {
  const config = configs[configs.length - 1]
  setValues = []
  const gesture = { dx } as PanResponderGestureState
  act(() => config.onPanResponderMove?.({ nativeEvent: { timestamp: 500 } } as never, gesture))
  return setValues[setValues.length - 1]
}

/** 閉じた行を掴んで dx まで動かす */
function dragTo(dx: number): number {
  grab()
  return moveTo(dx)
}

/** 開く幅 width の行を raw まで引いたときの位置（開く側の端を越えた分は粘る） */
const pulled = (raw: number, width: number) => rubberBandClamp(raw, -width, 0, width)

describe("SwipeRow（native）: アクションの数・幅が後から変わっても開く幅が追従する", () => {
  it("最初はアクションが無く、あとから 1 つ付いた行は、スワイプで 80 まで開く", () => {
    render([])
    render([deleteAction])
    expect(dragTo(-80)).toBe(-80)
    expect(moveTo(-200)).toBeCloseTo(pulled(-200, 80))
  })

  it("アクションが無くなった行は、スワイプしても開かない", () => {
    render([deleteAction])
    render([])
    expect(dragTo(-200) + 0).toBe(0)
  })

  it("開いたまま開く幅が変わったら閉じる（空の帯を残さない）", () => {
    render([deleteAction])
    dragTo(-80)
    setValues = []
    render([])
    expect(setValues).toEqual([0])
  })

  it("幅が変わらない再描画では閉じない", () => {
    render([deleteAction])
    dragTo(-80)
    setValues = []
    render([{ ...deleteAction }])
    expect(setValues).toEqual([])
  })

  it("actionWidth を後から変えると、その幅まで開く", () => {
    render([deleteAction], 80)
    render([deleteAction], 120)
    expect(dragTo(-120)).toBe(-120)
    expect(moveTo(-200)).toBeCloseTo(pulled(-200, 120))
  })

  it("離したときの開閉の判定も、今の幅の半分で決める", () => {
    render([])
    render([deleteAction, { label: "アーカイブ", onPress: () => {} }])
    const config = configs[configs.length - 1]
    const spring = vi.mocked(Animated.spring)
    spring.mockClear()
    dragTo(-100)
    // 止めてから離す（速度 0）: 位置 -100 は幅 160 の半分を越えているので開く
    act(() => config.onPanResponderRelease?.({ nativeEvent: { timestamp: 2000 } } as never, { dx: -100 } as PanResponderGestureState))
    expect(spring).toHaveBeenCalledTimes(1)
    expect((spring.mock.calls[0][1] as { toValue: number }).toValue).toBe(-160)
  })

  it("アクションが変わらない再描画では、幅を越えた分だけ粘る（壁で止めない）", () => {
    render([deleteAction])
    render([deleteAction])
    expect(dragTo(-30)).toBe(-30)
    const beyond = moveTo(-200)
    expect(beyond).toBeCloseTo(pulled(-200, 80))
    expect(beyond).toBeLessThan(-80)
    expect(beyond).toBeGreaterThan(-160)
    const back = moveTo(20)
    expect(back).toBeCloseTo(pulled(20, 80))
    expect(back).toBeGreaterThan(0)
    expect(back).toBeLessThan(20)
  })
})
