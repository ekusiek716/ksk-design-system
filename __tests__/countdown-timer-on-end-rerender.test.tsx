/**
 * @vitest-environment jsdom
 *
 * Web の CountdownTimer は、終了を通知する effect の依存配列に呼び出し側の `onEnd` を持っていた
 * （#812 と同じ型の取りこぼし）。その場の関数で渡すと、終了後に親が再描画するたび
 * `onEnd` がもう一度呼ばれる。`onEnd` の中で再取得や state の更新をする使い方だと、
 * 呼び出しが止まらなくなる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CountdownTimer } from "../src/components/ui/countdown-timer"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 0, 10, 12, 0, 0))
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

/** `every` ms ごとに自分を再描画する親。子にはその回の tick を渡す。 */
function Ticker({ every, children }: { every: number; children: (tick: number) => React.ReactNode }) {
  const [tick, setTick] = React.useState(0)
  React.useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), every)
    return () => clearInterval(id)
  }, [every])
  return <>{children(tick)}</>
}

function render(node: React.ReactNode) {
  act(() => root.render(node))
}

/** act は抜けるときにまとめて描画するので、親の再描画が毎回反映されるよう 10ms ずつ進める。 */
function advance(ms: number) {
  for (let left = ms; left > 0; left -= 10) {
    act(() => {
      vi.advanceTimersByTime(Math.min(10, left))
    })
  }
}

const state = () => host.querySelector('[data-slot="countdown-timer"]')?.getAttribute("data-state")

describe("CountdownTimer（Web）: 終了の通知は 1 回だけ（#812 の取りこぼし）", () => {
  it("秒まで表示: その場の onEnd を渡したまま親が再描画し続けても、終了時に 1 回だけ呼ばれる", () => {
    const calls: number[] = []
    const targetDate = new Date(Date.now() + 3000)
    render(
      <Ticker every={250}>
        {(tick) => <CountdownTimer targetDate={targetDate} onEnd={() => calls.push(tick)} />}
      </Ticker>,
    )
    advance(2900)
    expect(calls).toEqual([])
    expect(state()).toBe("active")
    advance(100)
    expect(state()).toBe("ended")
    expect(calls).toHaveLength(1)
    advance(3000)
    expect(calls).toHaveLength(1)
  })

  it("秒まで表示: 同じ時刻の Date を毎回作り直して渡しても、終了の通知は 1 回だけ", () => {
    const calls: number[] = []
    const targetMs = Date.now() + 3000
    render(
      <Ticker every={250}>
        {(tick) => <CountdownTimer targetDate={new Date(targetMs)} onEnd={() => calls.push(tick)} />}
      </Ticker>,
    )
    advance(6000)
    expect(calls).toHaveLength(1)
  })

  it("秒まで表示: すでに過ぎた日時でも、通知は最初の 1 回だけ", () => {
    const calls: number[] = []
    const targetDate = new Date(Date.now() - 1000)
    render(
      <Ticker every={250}>
        {(tick) => <CountdownTimer targetDate={targetDate} onEnd={() => calls.push(tick)} />}
      </Ticker>,
    )
    expect(calls).toEqual([0])
    advance(3000)
    expect(calls).toEqual([0])
  })

  it("日だけ表示: 終了後に親が再描画し続けても、通知は最初の 1 回だけ", () => {
    const calls: number[] = []
    const yesterday = new Date(2026, 0, 9, 12, 0, 0)
    render(
      <Ticker every={250}>
        {(tick) => (
          <CountdownTimer granularity="day" targetDate={yesterday} onEnd={() => calls.push(tick)} />
        )}
      </Ticker>,
    )
    expect(state()).toBe("ended")
    expect(calls).toEqual([0])
    advance(3000)
    expect(calls).toEqual([0])
  })

  it("日だけ表示: 終了済みのまま別の過ぎた日へ変えたら、もう一度通知する（直す前と同じ）", () => {
    const calls: number[] = []
    render(
      <CountdownTimer granularity="day" targetDate={new Date(2026, 0, 9)} onEnd={() => calls.push(1)} />,
    )
    expect(calls).toEqual([1])
    // 同じ日時を作り直しただけでは通知しない
    render(
      <CountdownTimer granularity="day" targetDate={new Date(2026, 0, 9)} onEnd={() => calls.push(2)} />,
    )
    expect(calls).toEqual([1])
    render(
      <CountdownTimer granularity="day" targetDate={new Date(2026, 0, 8)} onEnd={() => calls.push(3)} />,
    )
    expect(calls).toEqual([1, 3])
  })

  it("targetDate が変わったら、新しい期限でもう一度通知する", () => {
    const calls: number[] = []
    const first = new Date(Date.now() + 2000)
    const second = new Date(Date.now() + 6000)
    render(<CountdownTimer targetDate={first} onEnd={() => calls.push(1)} />)
    advance(2000)
    expect(calls).toEqual([1])
    render(<CountdownTimer targetDate={second} onEnd={() => calls.push(2)} />)
    advance(4000)
    expect(calls).toEqual([1, 2])
  })
})

describe("CountdownTimer（Web）: 終了の後に先の期限を渡し直したら、カウントに戻る（#995）", () => {
  it("読み込み前の仮の日時（いま）→ 本当の期限（1 時間後）", () => {
    render(<CountdownTimer targetDate={new Date(Date.now())} />)
    expect(state()).toBe("ended")
    render(<CountdownTimer targetDate={new Date(Date.now() + 60 * 60 * 1000)} />)
    // 渡し直した直後の描画から終了表示を出さない（effect を待たない）
    expect(state()).toBe("active")
    advance(2000)
    expect(state()).toBe("active")
    expect(host.textContent).not.toContain("受付終了")
  })

  it("カウントが終わった後、次の期限へ変えるとカウントに戻り、その期限でまた終了する", () => {
    const calls: number[] = []
    render(<CountdownTimer targetDate={new Date(Date.now() + 2000)} onEnd={() => calls.push(1)} />)
    advance(2000)
    expect(state()).toBe("ended")
    expect(calls).toEqual([1])
    const next = new Date(Date.now() + 6000)
    render(<CountdownTimer targetDate={next} onEnd={() => calls.push(2)} />)
    advance(1000)
    expect(state()).toBe("active")
    advance(5000)
    expect(state()).toBe("ended")
    expect(calls).toEqual([1, 2])
  })

  it("分・時の粒度でも戻る", () => {
    for (const granularity of ["minute", "hour"] as const) {
      render(<CountdownTimer granularity={granularity} targetDate={new Date(Date.now() - 1000)} />)
      expect(state()).toBe("ended")
      render(<CountdownTimer granularity={granularity} targetDate={new Date(Date.now() + 2 * 60 * 60 * 1000)} />)
      expect(state()).toBe("active")
      advance(1000)
      expect(state()).toBe("active")
    }
  })

  it("不正な Date（getTime() が NaN）を渡しても描画が止まらなくならない", () => {
    render(<CountdownTimer targetDate={new Date(Date.now() + 5000)} />)
    expect(() => render(<CountdownTimer targetDate={new Date("invalid")} />)).not.toThrow()
    expect(() => render(<CountdownTimer targetDate={new Date("invalid")} />)).not.toThrow()
    advance(1000)
    expect(host.querySelector('[data-slot="countdown-timer"]')).not.toBeNull()
  })

  it("過ぎた期限を別の過ぎた期限へ変えても終了のまま", () => {
    render(<CountdownTimer targetDate={new Date(Date.now() - 1000)} />)
    expect(state()).toBe("ended")
    render(<CountdownTimer targetDate={new Date(Date.now() - 5000)} />)
    expect(state()).toBe("ended")
    advance(1000)
    expect(state()).toBe("ended")
  })
})
