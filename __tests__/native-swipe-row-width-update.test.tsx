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

/** 最後に作られたドラッグの処理で、左へ dx だけ動かしたときに行が置かれる位置。 */
function dragTo(dx: number): number {
  const config = configs[configs.length - 1]
  setValues = []
  const gesture = { dx } as PanResponderGestureState
  act(() => config.onPanResponderMove?.({} as never, gesture))
  return setValues[setValues.length - 1]
}

describe("SwipeRow（native）: アクションの数・幅が後から変わっても開く幅が追従する", () => {
  it("最初はアクションが無く、あとから 1 つ付いた行は、スワイプで 80 まで開く", () => {
    render([])
    render([deleteAction])
    expect(dragTo(-200)).toBe(-80)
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
    expect(dragTo(-200)).toBe(-120)
  })

  it("離したときの開閉の判定も、今の幅の半分で決める", () => {
    render([])
    render([deleteAction, { label: "アーカイブ", onPress: () => {} }])
    const config = configs[configs.length - 1]
    const spring = vi.mocked(Animated.spring)
    spring.mockClear()
    act(() => config.onPanResponderRelease?.({} as never, { dx: -100 } as PanResponderGestureState))
    expect(spring).toHaveBeenCalledTimes(1)
    expect((spring.mock.calls[0][1] as { toValue: number }).toValue).toBe(-160)
  })

  it("アクションが変わらない再描画では、従来どおり幅いっぱいまでで止まる", () => {
    render([deleteAction])
    render([deleteAction])
    expect(dragTo(-30)).toBe(-30)
    expect(dragTo(-200)).toBe(-80)
    expect(dragTo(20) + 0).toBe(0)
  })
})
