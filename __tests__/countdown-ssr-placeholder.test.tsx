/**
 * @vitest-environment jsdom
 *
 * CountdownTimer / CountdownHero の hydration 対応（#956）。
 *
 * 残り時間・残り日数は「いまの時刻」と「ブラウザの時刻帯」で決まり、サーバーとブラウザで同じにできない。
 * そのため、サーバー描画と hydration の最初の描画は数字を「--」にし、マウント後に実際の値へ切り替える。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CountdownTimer } from "../src/components/ui/countdown-timer"
import { CountdownHero } from "../src/components/patterns/countdown-hero"

const NOW = new Date(2027, 0, 2, 0, 30, 0)
let host: HTMLDivElement
let root: Root | undefined

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] })
  vi.setSystemTime(NOW)
  host = document.createElement("div")
  document.body.appendChild(host)
})
afterEach(() => {
  if (root) act(() => root!.unmount())
  root = undefined
  host.remove()
  vi.useRealTimers()
})

const inHours = (n: number) => new Date(NOW.getTime() + n * 3600_000)
const inDays = (n: number) => new Date(NOW.getTime() + n * 86400_000)

describe("サーバー描画（最初の描画）は数字を出さない", () => {
  it("CountdownTimer（秒）: 「--」で、読み上げに時刻を含めない", () => {
    const html = renderToString(<CountdownTimer targetDate={inHours(3)} />)
    expect(html).toContain('data-state="active"')
    expect(html.match(/--/g)?.length).toBeGreaterThanOrEqual(3)
    expect(html).not.toMatch(/\d{2}<\/span><span class="typo-body-xs/)
    expect(html).toContain('aria-label="残り"')
  })

  it("CountdownTimer: すでに終了した期限でも、最初の描画は「終了」を決めない（時刻で変わるため）", () => {
    const html = renderToString(<CountdownTimer targetDate={inHours(-1)} />)
    expect(html).toContain('data-state="active"')
    expect(html).toContain("--")
  })

  it("CountdownTimer（日）・CountdownHero: 「--」", () => {
    expect(renderToString(<CountdownTimer granularity="day" targetDate={inDays(3)} />)).toContain("--")
    const hero = renderToString(<CountdownHero targetDate={inDays(3)} />)
    expect(hero).toContain("--")
    expect(hero).toContain('data-state="active"')
  })
})

describe("ブラウザで描くと実際の値が出る", () => {
  it("createRoot（hydration なし）は最初の描画から実際の値", () => {
    root = createRoot(host)
    act(() => root!.render(<CountdownTimer targetDate={inHours(3)} />))
    const text = host.textContent ?? ""
    expect(text).not.toContain("--")
    expect(text).toContain("03")
  })

  it("hydration 後に「--」が実際の値へ切り替わり、不一致の警告・エラーは出ない", async () => {
    const element = (
      <>
        <CountdownTimer targetDate={inHours(3)} />
        <CountdownTimer granularity="day" targetDate={inDays(3)} />
        <CountdownHero targetDate={inDays(3)} />
      </>
    )
    host.innerHTML = renderToString(element)
    expect(host.textContent).toContain("--")
    const errors: string[] = []
    const spy = vi.spyOn(console, "error").mockImplementation((...args) => { errors.push(String(args[0])) })
    // サーバーの描画より少し後にブラウザが hydrate する
    vi.setSystemTime(new Date(NOW.getTime() + 2000))
    await act(async () => {
      root = hydrateRoot(host, element, { onRecoverableError: (e) => errors.push(String((e as Error).message)) })
    })
    spy.mockRestore()
    expect(errors).toEqual([])
    expect(host.textContent).not.toContain("--")
    expect(host.querySelector('[data-slot="countdown-hero"]')?.textContent).toContain("3")
  })
})
