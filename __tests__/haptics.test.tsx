/**
 * @vitest-environment jsdom
 *
 * 触覚の差し込み口（Web）。Provider → configureHaptics → navigator.vibrate の順に使い、
 * null で止められ、利用側の関数が投げても部品の操作は止まらないこと。Button の `haptic` もこの口を通る。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Button } from "../src/components/ui/button"
import {
  configureHaptics,
  HAPTIC_VIBRATE_PATTERNS,
  HapticsProvider,
  triggerHaptic,
  useHaptic,
  type HapticHandler,
} from "../src/lib/haptics"
import * as publicApi from "../src/index"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: Root
let vibrate: ReturnType<typeof vi.fn>

beforeEach(() => {
  vibrate = vi.fn()
  Object.defineProperty(navigator, "vibrate", { configurable: true, writable: true, value: vibrate })
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  configureHaptics({ onHaptic: undefined })
})

const probe: { fire: HapticHandler } = { fire: () => {} }
function Probe() {
  const haptic = useHaptic()
  React.useEffect(() => {
    probe.fire = haptic
  }, [haptic])
  return null
}
const fire: HapticHandler = (kind) => probe.fire(kind)

function render(ui: React.ReactNode) {
  act(() => root.render(ui))
}

describe("触覚の差し込み口（Web）", () => {
  it("何も渡さなければ navigator.vibrate（従来の動き）", () => {
    render(<Probe />)
    fire("light")
    expect(vibrate).toHaveBeenCalledWith(HAPTIC_VIBRATE_PATTERNS.light)
  })

  it("Provider の関数が configureHaptics より優先され、vibrate は呼ばない", () => {
    const fromConfig = vi.fn()
    const fromProvider = vi.fn()
    configureHaptics({ onHaptic: fromConfig })
    render(
      <HapticsProvider onHaptic={fromProvider}>
        <Probe />
      </HapticsProvider>,
    )
    fire("selection")
    expect(fromProvider).toHaveBeenCalledWith("selection")
    expect(fromConfig).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
  })

  it("Provider が無ければ configureHaptics の関数を使う（React の外の triggerHaptic も同じ）", () => {
    const fromConfig = vi.fn()
    configureHaptics({ onHaptic: fromConfig })
    render(<Probe />)
    fire("success")
    triggerHaptic("error")
    expect(fromConfig.mock.calls).toEqual([["success"], ["error"]])
    expect(vibrate).not.toHaveBeenCalled()
  })

  it("onHaptic={null} の内側では何も出さない（既定の vibrate も止める）", () => {
    render(
      <HapticsProvider onHaptic={null}>
        <Probe />
      </HapticsProvider>,
    )
    fire("heavy")
    expect(vibrate).not.toHaveBeenCalled()
  })

  it("内側の Provider が onHaptic を省略したら、外側の関数をそのまま使う", () => {
    const outer = vi.fn()
    render(
      <HapticsProvider onHaptic={outer}>
        <HapticsProvider>
          <Probe />
        </HapticsProvider>
      </HapticsProvider>,
    )
    fire("medium")
    expect(outer).toHaveBeenCalledWith("medium")
  })

  it("利用側の関数が投げても握りつぶす（部品の操作を止めない）", () => {
    const onClick = vi.fn()
    render(
      <HapticsProvider
        onHaptic={() => {
          throw new Error("native module missing")
        }}
      >
        <Button haptic="light" onClick={onClick}>
          送信
        </Button>
      </HapticsProvider>,
    )
    act(() => host.querySelector("button")!.click())
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("Button の haptic は Provider の関数を呼ぶ（iPhone 等で vibrate の代わりに鳴らせる）", () => {
    const onHaptic = vi.fn()
    render(
      <HapticsProvider onHaptic={onHaptic}>
        <Button haptic="medium">送信</Button>
        <Button haptic="success">完了</Button>
      </HapticsProvider>,
    )
    const [a, b] = host.querySelectorAll("button")
    act(() => a.click())
    act(() => b.click())
    expect(onHaptic.mock.calls).toEqual([["medium"], ["success"]])
    expect(vibrate).not.toHaveBeenCalled()
  })

  it("disabled の Button は触覚も出さない", () => {
    const onHaptic = vi.fn()
    render(
      <HapticsProvider onHaptic={onHaptic}>
        <Button haptic="medium" aria-disabled>
          送信
        </Button>
      </HapticsProvider>,
    )
    act(() => host.querySelector("button")!.click())
    expect(onHaptic).not.toHaveBeenCalled()
  })

  it("公開の入口から同じものを出している", () => {
    expect(publicApi.HapticsProvider).toBe(HapticsProvider)
    expect(publicApi.useHaptic).toBe(useHaptic)
    expect(publicApi.configureHaptics).toBe(configureHaptics)
    expect(publicApi.triggerHaptic).toBe(triggerHaptic)
  })
})
