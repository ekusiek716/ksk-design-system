/**
 * @vitest-environment jsdom
 *
 * MenuDrawer を開いたまま画面を回したり幅を広げたりすると、メニューのボタンが消えてもドロワーが
 * 開いたまま残り、背景のスクロールを塞ぐ。`closeAbove` で、この幅以上になったら自動で閉じる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { MenuDrawer, type MenuDrawerProps } from "../src/components/patterns/menu-drawer"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const SECTIONS = [{ items: [{ label: "ダッシュボード", href: "#dash" }] }]

let container: HTMLDivElement
let root: Root
const original = window.matchMedia
/** いまの画面幅（px）。matchMedia の `(min-width: Npx)` をこの値で判定する */
let width = 400
const listeners = new Map<string, Set<() => void>>()
const queriesAsked: string[] = []

function installMatchMedia() {
  window.matchMedia = ((query: string) => {
    queriesAsked.push(query)
    const set = listeners.get(query) ?? new Set<() => void>()
    listeners.set(query, set)
    return {
      get matches() {
        const m = /\(min-width:\s*(\d+)px\)/.exec(query)
        return m ? width >= Number(m[1]) : false
      },
      media: query,
      onchange: null,
      addEventListener: (_: string, cb: () => void) => set.add(cb),
      removeEventListener: (_: string, cb: () => void) => set.delete(cb),
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }
  }) as unknown as typeof window.matchMedia
}

/** 画面幅を変えて、監視している全リスナーへ change を流す */
function resizeTo(next: number) {
  width = next
  act(() => {
    listeners.forEach((set) => set.forEach((cb) => cb()))
  })
}
const listenerCount = () => Array.from(listeners.values()).reduce((n, set) => n + set.size, 0)

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  width = 400
  listeners.clear()
  queriesAsked.length = 0
  installMatchMedia()
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  document.body.innerHTML = ""
  window.matchMedia = original
})

/** 親が open を持つ、ごく普通の使い方 */
function Host(props: Partial<MenuDrawerProps> & { onCloseSpy?: () => void; initiallyOpen?: boolean }) {
  const { onCloseSpy, initiallyOpen = true, ...rest } = props
  const [open, setOpen] = React.useState(initiallyOpen)
  return (
    <>
      <button type="button" data-open onClick={() => setOpen(true)}>開く</button>
      <MenuDrawer
        open={open}
        onClose={() => {
          onCloseSpy?.()
          setOpen(false)
        }}
        sections={SECTIONS}
        {...rest}
      />
    </>
  )
}

const drawer = () => document.querySelector<HTMLElement>('[data-slot="sheet-content"]')
const scrollLocked = () => document.body.hasAttribute("data-scroll-locked")

describe("MenuDrawer — 開いたまま幅が広がったとき", () => {
  it("【再現】closeAbove を指定しないと、PC 幅に広がっても開いたまま背景のスクロールを塞ぐ", () => {
    act(() => root.render(<Host />))
    expect(drawer()).not.toBeNull()
    expect(scrollLocked()).toBe(true)
    resizeTo(1280)
    expect(drawer()).not.toBeNull()
    expect(scrollLocked()).toBe(true)
    // 幅を一切見ていない
    expect(queriesAsked).toHaveLength(0)
  })

  it("closeAbove=\"md\" なら、768px 以上になった時点で閉じ、スクロールの固定も外れる", () => {
    const onCloseSpy = vi.fn()
    act(() => root.render(<Host closeAbove="md" onCloseSpy={onCloseSpy} />))
    expect(drawer()).not.toBeNull()
    expect(queriesAsked).toContain("(min-width: 768px)")
    resizeTo(700)
    expect(drawer()).not.toBeNull()
    resizeTo(768)
    expect(onCloseSpy).toHaveBeenCalledTimes(1)
    expect(drawer()).toBeNull()
    expect(scrollLocked()).toBe(false)
  })

  it("sm / lg / xl は Tailwind と同じ境界（640 / 1024 / 1280px）", () => {
    for (const [name, px] of [["sm", 640], ["lg", 1024], ["xl", 1280]] as const) {
      act(() => root.unmount())
      root = createRoot(container)
      queriesAsked.length = 0
      width = px - 1
      act(() => root.render(<Host closeAbove={name} />))
      expect(queriesAsked).toContain(`(min-width: ${px}px)`)
      expect(drawer()).not.toBeNull()
      resizeTo(px)
      expect(drawer()).toBeNull()
    }
  })

  it("数値は px の境界になる", () => {
    act(() => root.render(<Host closeAbove={900} />))
    expect(queriesAsked).toContain("(min-width: 900px)")
    resizeTo(899)
    expect(drawer()).not.toBeNull()
    resizeTo(900)
    expect(drawer()).toBeNull()
  })

  it("開いた時点で既にその幅以上なら、すぐ閉じる（onClose を呼ぶ）", () => {
    width = 1280
    const onCloseSpy = vi.fn()
    act(() => root.render(<Host closeAbove="lg" onCloseSpy={onCloseSpy} />))
    expect(onCloseSpy).toHaveBeenCalledTimes(1)
    expect(drawer()).toBeNull()
  })

  it("閉じている間は幅を見ない。閉じたら監視も外し、開き直すとまた見る", () => {
    act(() => root.render(<Host closeAbove="md" initiallyOpen={false} />))
    expect(queriesAsked).toHaveLength(0)
    expect(listenerCount()).toBe(0)
    act(() => document.querySelector<HTMLButtonElement>("[data-open]")!.click())
    expect(listenerCount()).toBe(1)
    resizeTo(1000)
    expect(drawer()).toBeNull()
    expect(listenerCount()).toBe(0)
    // 開き直す（いまは PC 幅なのでまた閉じる）。狭くなってからなら開いたまま
    width = 400
    act(() => document.querySelector<HTMLButtonElement>("[data-open]")!.click())
    expect(drawer()).not.toBeNull()
    expect(listenerCount()).toBe(1)
  })

  it("アンマウントで監視を外す", () => {
    act(() => root.render(<Host closeAbove="md" />))
    expect(listenerCount()).toBe(1)
    act(() => root.unmount())
    expect(listenerCount()).toBe(0)
    root = createRoot(container)
  })

  it("onClose が毎回新しい関数でも、監視を張り直さない", () => {
    function Churn() {
      const [open, setOpen] = React.useState(true)
      const [, force] = React.useState(0)
      return (
        <>
          <button type="button" data-force onClick={() => force((n) => n + 1)}>再描画</button>
          <MenuDrawer open={open} onClose={() => setOpen(false)} sections={SECTIONS} closeAbove="md" />
        </>
      )
    }
    act(() => root.render(<Churn />))
    const asked = queriesAsked.length
    act(() => document.querySelector<HTMLButtonElement>("[data-force]")!.click())
    act(() => document.querySelector<HTMLButtonElement>("[data-force]")!.click())
    expect(queriesAsked).toHaveLength(asked)
    expect(listenerCount()).toBe(1)
  })

  it("matchMedia が無い環境（古い WebView・SSR）では何もしない", () => {
    // @ts-expect-error 無い環境を再現する
    window.matchMedia = undefined
    act(() => root.render(<Host closeAbove="md" />))
    expect(drawer()).not.toBeNull()
  })

  it("SSR（renderToString）では matchMedia に触れない", () => {
    const spy = vi.fn(window.matchMedia)
    window.matchMedia = spy as unknown as typeof window.matchMedia
    renderToStaticMarkup(<MenuDrawer open onClose={() => {}} sections={SECTIONS} closeAbove="md" />)
    expect(spy).not.toHaveBeenCalled()
  })
})
