/**
 * @vitest-environment jsdom
 *
 * ChartControls を <form> の中に置くと、粒度・期間・比較のボタンを押したときにフォームを送信していた。
 *
 * 生の <button> に type が無く、HTML の既定（type="submit"）になっていた。絞り込みフォーム
 * （日付・部署の選択と並べる等）の中に置くと、
 * - 粒度・期間のチップや「前期比較」を押すたびにフォームが送信される（画面の再読み込み・検索の実行）
 * - フォームの入力欄で Enter を押すと（暗黙の送信）、最初の送信ボタン＝「時間」のチップが押されたことになり、
 *   onGranularityChange("hour") が走る
 * DS の Button と SocialLoginButton（#905）は同じ理由で type="button" にしている。そろえる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ChartControls } from "../src/components/patterns/admin/chart-controls"

let container: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
})

function render(node: React.ReactElement) {
  act(() => {
    root.render(node)
  })
}

function renderAll(onSubmit: (e: React.FormEvent) => void, handlers: Partial<React.ComponentProps<typeof ChartControls>> = {}) {
  render(
    <form onSubmit={onSubmit}>
      <input name="q" />
      <ChartControls
        onGranularityChange={() => {}}
        onPeriodChange={() => {}}
        onComparisonChange={() => {}}
        onCustomPeriod={() => {}}
        {...handlers}
      />
    </form>
  )
}

const chartButtons = () =>
  Array.from(container.querySelectorAll<HTMLButtonElement>('[data-slot="chart-controls"] button'))

describe("ChartControls をフォームの中に置いたとき", () => {
  it("粒度・期間・比較のボタンはすべて type=\"button\"", () => {
    renderAll((e) => e.preventDefault())
    const buttons = chartButtons()
    // 粒度 4 + 期間 5 + 比較 1
    expect(buttons).toHaveLength(10)
    for (const b of buttons) expect(b.type, b.textContent ?? "").toBe("button")
  })

  it("どのボタンを押してもフォームを送信せず、それぞれの onChange だけが走る", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    const onGranularityChange = vi.fn()
    const onPeriodChange = vi.fn()
    const onComparisonChange = vi.fn()
    const onCustomPeriod = vi.fn()
    renderAll(onSubmit, { onGranularityChange, onPeriodChange, onComparisonChange, onCustomPeriod })
    act(() => {
      for (const b of chartButtons()) b.click()
    })
    expect(onSubmit).not.toHaveBeenCalled()
    expect(onGranularityChange).toHaveBeenCalledTimes(4)
    expect(onPeriodChange).toHaveBeenCalledTimes(4)
    expect(onCustomPeriod).toHaveBeenCalledTimes(1)
    expect(onComparisonChange).toHaveBeenCalledTimes(1)
  })

  it("入力欄の Enter（暗黙の送信）で ChartControls のボタンが押されない", () => {
    render(
      <form onSubmit={(e) => e.preventDefault()}>
        <input name="q" />
        <ChartControls onGranularityChange={() => {}} onPeriodChange={() => {}} onComparisonChange={() => {}} />
        <button type="submit">検索</button>
      </form>
    )
    // 暗黙の送信は「フォームの既定のボタン（:default ＝ツリー順で最初の送信ボタン）」を押す。
    const defaultButton = container.querySelector("form button:default")
    expect(defaultButton?.textContent).toBe("検索")
  })
})
