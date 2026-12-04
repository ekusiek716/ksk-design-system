/**
 * @vitest-environment jsdom
 *
 * native CountdownTimer は、1 秒ごとの更新を張る effect の依存配列に呼び出し側の
 * `onComplete` を持っていた（#812 で Celebration などは直したが、ここは取り残されていた）。
 * その場の関数で渡すと、
 * - 親が 1 秒より短い間隔で再描画し続ける間、更新が巻き戻って残り時間が止まり、完了も通知されない
 * - 完了後に親が再描画するたび、1 秒後にもう一度 `onComplete` が呼ばれる
 *   （`onComplete` の中で state を更新する使い方だと、1 秒ごとに呼ばれ続ける）
 * react-native を react-native-web に差し替えて描画して確かめる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import { CountdownTimer } from "../src/native/components/CountdownTimer"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"))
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
  act(() => root.render(<ThemeProvider>{node}</ThemeProvider>))
}

/** act は抜けるときにまとめて描画するので、親の再描画が毎回反映されるよう 10ms ずつ進める。 */
function advance(ms: number) {
  for (let left = ms; left > 0; left -= 10) {
    act(() => {
      vi.advanceTimersByTime(Math.min(10, left))
    })
  }
}

describe("CountdownTimer（native）: 親の再描画で更新が巻き戻らない（#812 の取りこぼし）", () => {
  it("その場の onComplete を渡したまま 250ms ごとに再描画しても、残り時間が進み、期限で 1 回だけ呼ばれる", () => {
    const calls: number[] = []
    const target = Date.now() + 3000
    render(
      <Ticker every={250}>
        {(tick) => <CountdownTimer target={target} onComplete={() => calls.push(tick)} />}
      </Ticker>,
    )
    expect(host.textContent).toBe("00時間00分03秒")
    advance(2000)
    expect(host.textContent).toBe("00時間00分01秒")
    expect(calls).toEqual([])
    advance(1000)
    expect(host.textContent).toBe("00時間00分00秒")
    expect(calls).toHaveLength(1)
    advance(5000)
    expect(calls).toHaveLength(1)
  })

  it("onComplete の中で親の state を更新しても、完了の通知は 1 回だけ", () => {
    let completed = 0
    function Parent() {
      const [count, setCount] = React.useState(0)
      const [target] = React.useState(() => Date.now() + 3000)
      return (
        <>
          <CountdownTimer
            target={target}
            onComplete={() => {
              completed += 1
              setCount((c) => c + 1)
            }}
          />
          <span data-testid="count">{count}</span>
        </>
      )
    }
    render(<Parent />)
    advance(3000)
    expect(completed).toBe(1)
    advance(5000)
    expect(completed).toBe(1)
    expect(host.querySelector('[data-testid="count"]')?.textContent).toBe("1")
  })

  it("target が変わったら、新しい期限でもう一度通知する", () => {
    const calls: number[] = []
    const first = Date.now() + 2000
    const second = Date.now() + 6000
    render(<CountdownTimer target={first} onComplete={() => calls.push(1)} />)
    advance(2000)
    expect(calls).toEqual([1])
    render(<CountdownTimer target={second} onComplete={() => calls.push(2)} />)
    advance(3000)
    expect(calls).toEqual([1])
    advance(1000)
    expect(calls).toEqual([1, 2])
  })
})
