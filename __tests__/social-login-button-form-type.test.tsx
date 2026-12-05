/**
 * @vitest-environment jsdom
 *
 * SocialLoginButton を <form> の中に置くと、押したときにフォームを送信していた。
 *
 * 生の <button> に type が無く、HTML の既定（type="submit"）になっていた。メールアドレスの
 * ログインフォームの中に「Google で続ける」を並べると、
 * - 押すとソーシャルログインと同時にメールのフォームも送信される
 * - メール欄で Enter を押すと（暗黙の送信）、フォームの最初の送信ボタン＝ソーシャルログインの
 *   ボタンが押されたことになり、onClick（OAuth の開始）が走る
 * DS の Button は同じ理由で既定を type="button" にしている。SocialLoginButton もそろえる。
 * 明示した type="submit" はそのまま使う。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SocialLoginButton } from "../src/components/ui/social-login-button"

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

describe("SocialLoginButton をフォームの中に置いたとき", () => {
  it("既定は type=\"button\"（押してもフォームを送信しない）", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    const onClick = vi.fn()
    render(
      <form onSubmit={onSubmit}>
        <input name="email" />
        <SocialLoginButton provider="google" onClick={onClick} />
      </form>
    )
    const button = container.querySelector<HTMLButtonElement>('[data-slot="social-login-button"]')!
    expect(button.type).toBe("button")
    act(() => {
      button.click()
    })
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("メール欄の Enter（暗黙の送信）でソーシャルログインのボタンが押されない", () => {
    const onClick = vi.fn()
    render(
      <form onSubmit={(e) => e.preventDefault()}>
        <input name="email" />
        <SocialLoginButton provider="apple" onClick={onClick} />
        <button type="submit">メールで続ける</button>
      </form>
    )
    // 暗黙の送信は「フォームの既定のボタン（:default ＝ツリー順で最初の送信ボタン）」を押す。
    // ソーシャルログインのボタンが既定のボタンになっていないことを確かめる。
    const defaultButton = container.querySelector("form button:default")
    expect(defaultButton?.textContent).toBe("メールで続ける")
    expect(onClick).not.toHaveBeenCalled()
  })

  it("明示した type=\"submit\" はそのまま使う", () => {
    render(<SocialLoginButton provider="google" type="submit" />)
    const button = container.querySelector<HTMLButtonElement>('[data-slot="social-login-button"]')!
    expect(button.type).toBe("submit")
  })
})
