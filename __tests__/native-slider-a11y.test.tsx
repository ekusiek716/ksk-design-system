/**
 * @vitest-environment jsdom
 *
 * native の Slider は、読み上げ（VoiceOver / TalkBack）に「調整できる部品」であることも、今の値も、
 * 何の値かという名前も伝えず、読み上げ中の上下スワイプで値を変えることもできなかった。名前を渡す口
 * （accessibilityLabel）も無かった（issue #1038。資格アプリは Slider を読み上げから隠して ± ボタンで回避中）。
 *
 * 外側の View が役割（adjustable）・値（min / max / now）・増減の操作（increment / decrement）・
 * 無効の状態を既定で持ち、呼び出し側は accessibilityLabel / accessibilityLabelledBy / accessibilityHint /
 * accessibilityValue を渡せる。増減は step ずつで、min・max で止まり、disabled のときは何もしない。
 *
 * react-native の host を差し替えて、RN が受け取る props を確かめる（native-slider-pointer-events.test.tsx と同じ形）。
 * 限界: iOS / Android の実機の読み上げはここでは再現しない。
 */
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Slider } from "../src/native/components/Slider"

type ViewProps = Record<string, unknown> & { children?: React.ReactNode }
const hosts = vi.hoisted(() => ({ views: [] as ViewProps[] }))
// 読み上げの値の既定は OS で変わる（iOS だけ text を足す。issue #1052）。既定は Android で確かめる
const platform = vi.hoisted(() => ({ OS: "android" as "ios" | "android" | "web" }))
vi.mock("react-native", async () => {
  const R = await import("react")
  return {
    View: (props: ViewProps) => {
      hosts.views.push(props)
      return R.createElement("div", null, props.children)
    },
    Platform: {
      get OS() {
        return platform.OS
      },
    },
  }
})
vi.mock("../src/native/theme/ThemeProvider", () => ({
  useTheme: () => ({
    theme: { surface: { tertiary: "#eee", primary: "#fff" }, brand: { primary: "#00f" } },
    scales: { borderRadius: { full: 9999 } },
  }),
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let cleanup: (() => void) | null = null
afterEach(() => {
  cleanup?.()
  cleanup = null
  hosts.views = []
  platform.OS = "android"
})

function mount(ui: React.ReactElement) {
  const host = document.createElement("div")
  document.body.append(host)
  const root = createRoot(host)
  act(() => root.render(ui))
  cleanup = () => {
    act(() => root.unmount())
    host.remove()
  }
}

/** 直近 1 回分の render の外側の View（外側 + 子 3 つの先頭） */
const outer = () => hosts.views.slice(-4)[0]

function act11y(name: "increment" | "decrement" | "activate") {
  const handler = outer().onAccessibilityAction as ((e: unknown) => void) | undefined
  expect(handler).toBeTypeOf("function")
  act(() => handler!({ nativeEvent: { actionName: name } }))
}

describe("native Slider: 読み上げの役割・値・操作を既定で持つ（#1038）", () => {
  it("役割 adjustable・値 {min, max, now}（Android は text なし）・増減の操作を持ち、1 つの読み上げ要素になる", () => {
    mount(<Slider value={30} min={0} max={100} step={10} />)
    const o = outer()
    expect(o.accessible).toBe(true)
    expect(o.accessibilityRole).toBe("adjustable")
    expect(o.accessibilityValue).toEqual({ min: 0, max: 100, now: 30 })
    expect(o.accessibilityActions).toEqual([{ name: "increment" }, { name: "decrement" }])
    expect(o.accessibilityState).toEqual({ disabled: false })
  })

  it("react-native-web 向けに aria-valuemin / max / now を併記する", () => {
    mount(<Slider value={30} min={0} max={100} step={10} />)
    const o = outer()
    expect(o["aria-valuemin"]).toBe(0)
    expect(o["aria-valuemax"]).toBe(100)
    expect(o["aria-valuenow"]).toBe(30)
    expect(o["aria-valuetext"]).toBeUndefined()
    expect(o["aria-disabled"]).toBeUndefined()
  })

  it("値が範囲の外なら、読み上げの now は端に寄せる（見た目のつまみと同じ）", () => {
    mount(<Slider value={130} min={0} max={100} />)
    expect(outer().accessibilityValue).toEqual({ min: 0, max: 100, now: 100 })
  })

  it("名前・見出しの nativeID・補足を渡せる", () => {
    mount(
      <Slider
        value={3}
        min={0}
        max={12}
        accessibilityLabel="電圧"
        accessibilityLabelledBy="voltage-heading"
        accessibilityHint="上下にスワイプして変える"
      />,
    )
    const o = outer()
    expect(o.accessibilityLabel).toBe("電圧")
    expect(o.accessibilityLabelledBy).toBe("voltage-heading")
    expect(o.accessibilityHint).toBe("上下にスワイプして変える")
  })

  it("accessibilityValue を渡すと既定に重ねる（単位付きの読み上げ）", () => {
    mount(<Slider value={3} min={0} max={12} accessibilityValue={{ text: "3 ボルト" }} />)
    const o = outer()
    expect(o.accessibilityValue).toEqual({ min: 0, max: 12, now: 3, text: "3 ボルト" })
    expect(o["aria-valuetext"]).toBe("3 ボルト")
  })

  it("disabled のときは無効の状態を伝える", () => {
    mount(<Slider value={30} disabled />)
    const o = outer()
    expect(o.accessibilityState).toEqual({ disabled: true })
    expect(o["aria-disabled"]).toBe(true)
  })
})

/**
 * iOS の RN（RCTViewComponentView.mm）は、text の無い accessibilityValue を「now ÷ (max − min)」の百分率で
 * 読む（min を引かない）。100〜300 の 200 は「100%」、80〜99 の 90 は「474%」になり、値と関係ない割合になる。
 * また min・max・now は整数で渡るので小数は切り捨てて読む（issue #1052）。
 * iOS だけ既定で text に今の値を入れて、数のまま読ませる。
 * Android は text があると RN が増減の後の値の通知を送らない（ReactAccessibilityDelegate.kt）ので、text を足さない。
 */
describe("native Slider: iOS では既定の読み上げの値を数のまま読ませる（#1052）", () => {
  it("min が 0 でなくても、今の値を text に入れる（百分率で読ませない）", () => {
    platform.OS = "ios"
    mount(<Slider value={200} min={100} max={300} />)
    const o = outer()
    expect(o.accessibilityValue).toEqual({ min: 100, max: 300, now: 200, text: "200" })
    expect(o["aria-valuetext"]).toBe("200")
  })

  it("min が 0 のときも割合ではなく今の値を読ませる", () => {
    platform.OS = "ios"
    mount(<Slider value={12} min={0} max={24} />)
    expect((outer().accessibilityValue as { text?: string }).text).toBe("12")
  })

  it("小数の値を切り捨てずに読ませる", () => {
    platform.OS = "ios"
    mount(<Slider value={0.5} min={0} max={1} step={0.1} />)
    expect((outer().accessibilityValue as { text?: string }).text).toBe("0.5")
  })

  it("範囲の外の値は、端に寄せた値を読ませる", () => {
    platform.OS = "ios"
    mount(<Slider value={330} min={100} max={300} />)
    expect(outer().accessibilityValue).toEqual({ min: 100, max: 300, now: 300, text: "300" })
  })

  it("呼び出し側の text が既定より優先される（単位付きの読み上げ）", () => {
    platform.OS = "ios"
    mount(<Slider value={200} min={100} max={300} accessibilityValue={{ text: "200 平方メートル" }} />)
    const o = outer()
    expect(o.accessibilityValue).toEqual({ min: 100, max: 300, now: 200, text: "200 平方メートル" })
    expect(o["aria-valuetext"]).toBe("200 平方メートル")
  })

  it("呼び出し側が now だけ渡したときは、その now を読ませる", () => {
    platform.OS = "ios"
    mount(<Slider value={200} min={100} max={300} accessibilityValue={{ now: 150 }} />)
    expect(outer().accessibilityValue).toEqual({ min: 100, max: 300, now: 150, text: "150" })
  })

  it("Android・Web では text を足さない（Android の値の変化の通知を止めない）", () => {
    for (const os of ["android", "web"] as const) {
      platform.OS = os
      mount(<Slider value={200} min={100} max={300} />)
      const o = outer()
      expect(o.accessibilityValue).toEqual({ min: 100, max: 300, now: 200 })
      expect(o["aria-valuetext"]).toBeUndefined()
      cleanup?.()
      cleanup = null
    }
  })
})

describe("native Slider: 読み上げの増減（#1038）", () => {
  it("increment / decrement で step ずつ onChange が呼ばれる", () => {
    const onChange = vi.fn()
    mount(<Slider value={30} min={0} max={100} step={10} onChange={onChange} />)
    act11y("increment")
    expect(onChange).toHaveBeenLastCalledWith(40)
    act11y("decrement")
    expect(onChange).toHaveBeenLastCalledWith(20)
  })

  it("max・min の端では止まり、onChange は呼ばれない", () => {
    const onChange = vi.fn()
    mount(<Slider value={100} min={0} max={100} step={10} onChange={onChange} />)
    act11y("increment")
    expect(onChange).not.toHaveBeenCalled()
    cleanup?.()
    mount(<Slider value={0} min={0} max={100} step={10} onChange={onChange} />)
    act11y("decrement")
    expect(onChange).not.toHaveBeenCalled()
  })

  it("端の手前では端までで止まる（step の格子に乗らない max）", () => {
    const onChange = vi.fn()
    mount(<Slider value={90} min={0} max={95} step={10} onChange={onChange} />)
    act11y("increment")
    expect(onChange).toHaveBeenLastCalledWith(95)
  })

  it("step の格子に乗る（min が step の倍数でない・小数の step）", () => {
    const onChange = vi.fn()
    mount(<Slider value={1} min={1} max={9} step={2} onChange={onChange} />)
    act11y("increment")
    expect(onChange).toHaveBeenLastCalledWith(3)
    cleanup?.()
    mount(<Slider value={0.2} min={0} max={1} step={0.1} onChange={onChange} />)
    act11y("increment")
    expect(onChange).toHaveBeenLastCalledWith(0.3)
  })

  it("格子から外れた値からは、押した向きの隣の格子点へ動く（格子点を飛ばさない）", () => {
    const onChange = vi.fn()
    mount(<Slider value={34} min={0} max={100} step={10} onChange={onChange} />)
    act11y("increment")
    expect(onChange).toHaveBeenLastCalledWith(40)
    act11y("decrement")
    expect(onChange).toHaveBeenLastCalledWith(30)
    cleanup?.()
    mount(<Slider value={36} min={0} max={100} step={10} onChange={onChange} />)
    act11y("increment")
    expect(onChange).toHaveBeenLastCalledWith(40)
    act11y("decrement")
    expect(onChange).toHaveBeenLastCalledWith(30)
  })

  it("小数の step の誤差で同じ値に留まらない（0.7 → 0.8 / 0.6）", () => {
    const onChange = vi.fn()
    mount(<Slider value={0.7} min={0} max={1} step={0.1} onChange={onChange} />)
    act11y("increment")
    expect(onChange).toHaveBeenLastCalledWith(0.8)
    act11y("decrement")
    expect(onChange).toHaveBeenLastCalledWith(0.6)
  })

  it("step が 0 のときは範囲の 1/10 ずつ動く", () => {
    const onChange = vi.fn()
    mount(<Slider value={50} min={0} max={200} step={0} onChange={onChange} />)
    act11y("increment")
    expect(onChange).toHaveBeenLastCalledWith(70)
  })

  it("disabled のときは何もしない", () => {
    const onChange = vi.fn()
    mount(<Slider value={30} min={0} max={100} step={10} disabled onChange={onChange} />)
    act11y("increment")
    act11y("decrement")
    expect(onChange).not.toHaveBeenCalled()
  })

  it("増減以外の操作は無視する", () => {
    const onChange = vi.fn()
    mount(<Slider value={30} onChange={onChange} />)
    act11y("activate")
    expect(onChange).not.toHaveBeenCalled()
  })
})
