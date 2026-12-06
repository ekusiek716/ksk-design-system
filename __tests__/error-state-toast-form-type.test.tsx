/**
 * @vitest-environment jsdom
 *
 * ErrorState の再試行ボタンと、Toast の操作ボタン・閉じるボタンを <form> の中に置くと、
 * 押したときにフォームを送信していた。
 *
 * 生の <button> に type が無く、HTML の既定（type="submit"）になっていた。
 * - ErrorState: 入力フォームの中で「読み込みに失敗しました → 再試行」を出すと、再試行を押すたびに
 *   フォームが送信される。入力欄で Enter を押すと（暗黙の送信）、再試行ボタンが押されたことになる
 * - Toast: 描画先（container）をフォームの中の要素にすると、「元に戻す」などの操作や閉じるボタンで
 *   フォームが送信される
 * DS の Button・SocialLoginButton（#905）・ChartControls（#915）は同じ理由で type="button" にしている。そろえる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ErrorState } from "../src/components/patterns/error-state"
import { Toaster, toast } from "../src/components/ui/toast"

let host: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  document.body.replaceChildren()
})

function render(node: React.ReactElement) {
  act(() => {
    root.render(node)
  })
}

describe("ErrorState をフォームの中に置いたとき", () => {
  it("再試行ボタンは type=\"button\" で、押してもフォームを送信せず onRetry だけが走る", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    const onRetry = vi.fn()
    render(
      <form onSubmit={onSubmit}>
        <input name="q" />
        <ErrorState onRetry={onRetry} />
      </form>,
    )
    const retry = host.querySelector<HTMLButtonElement>('[data-slot="error-state"] button, form button')!
    expect(retry.textContent).toBe("再試行")
    expect(retry.type).toBe("button")
    act(() => retry.click())
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("入力欄の Enter（暗黙の送信）で再試行ボタンが押されない", () => {
    render(
      <form onSubmit={(e) => e.preventDefault()}>
        <input name="q" />
        <ErrorState onRetry={() => {}} />
        <button type="submit">保存</button>
      </form>,
    )
    // 暗黙の送信は「フォームの既定のボタン（:default ＝ツリー順で最初の送信ボタン）」を押す。
    expect(host.querySelector("form button:default")?.textContent).toBe("保存")
  })
})

describe("Toast の描画先をフォームの中にしたとき", () => {
  function renderToasterInForm(onSubmit: (e: React.FormEvent) => void) {
    function App() {
      const [slot, setSlot] = React.useState<HTMLDivElement | null>(null)
      return (
        <form onSubmit={onSubmit}>
          <input name="q" />
          <div ref={setSlot} data-testid="toast-slot" />
          {slot && <Toaster container={slot} />}
        </form>
      )
    }
    render(<App />)
  }

  it("操作ボタンと閉じるボタンは type=\"button\" で、押してもフォームを送信しない", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    const onAction = vi.fn()
    renderToasterInForm(onSubmit)
    act(() => {
      toast("削除しました", { action: { label: "元に戻す", onClick: onAction }, duration: 60_000 })
    })
    const toastEl = host.querySelector<HTMLElement>('form [data-slot="toast"]')
    expect(toastEl).not.toBeNull()
    const action = toastEl!.querySelector<HTMLButtonElement>('[data-slot="toast-action"]')!
    const close = toastEl!.querySelector<HTMLButtonElement>('[data-slot="button"]')!
    expect(action.type).toBe("button")
    expect(close.type).toBe("button")

    act(() => action.click())
    expect(onAction).toHaveBeenCalledTimes(1)
    act(() => close.click())
    expect(onSubmit).not.toHaveBeenCalled()
    expect(host.querySelector('form [data-slot="toast"]')).toBeNull()
  })
})
