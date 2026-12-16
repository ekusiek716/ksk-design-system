/**
 * @vitest-environment jsdom
 *
 * テストの共通の道具（__tests__/helpers/）の契約。
 * 道具そのものが壊れると、使っている全テストが「通る」か「別の理由で落ちる」ので、
 * 後始末（次のテストに残らない）と、偽物の振る舞い（change の通知・観測の trigger・設定の評価）を固定する。
 * 各 describe の「前のテストの後始末」を見る it は、同じ describe の直前の it に依存する（vitest は書いた順に実行）。
 */
import * as React from "react"
import { describe, expect, it, vi } from "vitest"
import {
  advance,
  fixTime,
  matchesDisplayQuery,
  mount,
  stubDisplayPreferences,
  stubDomApis,
  stubMatchMedia,
} from "./helpers"

function useMedia(query: string) {
  const [matches, setMatches] = React.useState(() => window.matchMedia(query).matches)
  React.useEffect(() => {
    const mql = window.matchMedia(query)
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches)
    mql.addEventListener("change", onChange)
    // 外す時に matchMedia がまだ生きている（偽物の後始末より先に部品が外れる）ことを、例外で確かめる
    return () => {
      window.matchMedia(query).removeEventListener("change", onChange)
    }
  }, [query])
  return matches
}

function Probe({ query }: { query: string }) {
  return <p data-testid="probe">{String(useMedia(query))}</p>
}

describe("mount", () => {
  let first: HTMLElement | undefined

  it("部品を描き、再描画できる", () => {
    const view = mount(<p>one</p>)
    first = view.host
    expect(document.body.contains(view.host)).toBe(true)
    expect(view.host.textContent).toBe("one")
    view.render(<p>two</p>)
    expect(view.host.textContent).toBe("two")
  })

  it("前のテストで出した host は、自動で外されている", () => {
    expect(first).toBeDefined()
    expect(document.body.contains(first!)).toBe(false)
    expect(document.body.children).toHaveLength(0)
  })

  it("unmount は何回呼んでもよく、container を指定して差し込める", () => {
    const parent = document.createElement("section")
    document.body.appendChild(parent)
    const view = mount(<p>in</p>, { container: parent })
    expect(parent.contains(view.host)).toBe(true)
    view.unmount()
    view.unmount()
    expect(parent.children).toHaveLength(0)
    parent.remove()
  })
})

describe("stubMatchMedia", () => {
  it("クエリごとの真偽を返し、set で結果が変わると change を購読している部品へ届く", () => {
    const mq = stubMatchMedia({ "(min-width: 768px)": true })
    const view = mount(<Probe query="(min-width: 768px)" />)
    expect(view.host.textContent).toBe("true")
    mq.set({ "(min-width: 768px)": false })
    expect(view.host.textContent).toBe("false")
    expect(mq.mock).toHaveBeenCalledWith("(min-width: 768px)")
  })

  it("載っていないクエリは false。結果が変わらない set は通知しない", () => {
    const mq = stubMatchMedia({})
    const view = mount(<Probe query="(x)" />)
    expect(view.host.textContent).toBe("false")
    const listener = vi.fn()
    window.matchMedia("(x)").addEventListener("change", listener)
    mq.set({})
    expect(listener).not.toHaveBeenCalled()
    mq.set(true)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it("前のテストの差し替えは残らない（jsdom には matchMedia が無い）", () => {
    expect(typeof window.matchMedia).toBe("undefined")
  })
})

describe("表示設定", () => {
  it("設定を評価する（and・, ・px の幅・未知の feature は不一致）", () => {
    expect(matchesDisplayQuery("(prefers-reduced-motion: reduce)", { reducedMotion: true })).toBe(true)
    expect(matchesDisplayQuery("(prefers-reduced-motion: reduce)")).toBe(false)
    expect(matchesDisplayQuery("(prefers-reduced-motion: no-preference)")).toBe(true)
    expect(matchesDisplayQuery("(prefers-color-scheme: dark)", { dark: true })).toBe(true)
    expect(matchesDisplayQuery("(forced-colors: active)", { forcedColors: true })).toBe(true)
    expect(matchesDisplayQuery("(prefers-contrast: more)", { contrast: "more" })).toBe(true)
    expect(matchesDisplayQuery("(hover: hover) and (pointer: fine)")).toBe(true)
    expect(matchesDisplayQuery("(hover: hover) and (pointer: coarse)", { pointer: "coarse" })).toBe(true)
    expect(matchesDisplayQuery("(hover: hover) and (pointer: coarse)")).toBe(false)
    expect(matchesDisplayQuery("(min-width: 768px)", { viewportWidth: 767 })).toBe(false)
    expect(matchesDisplayQuery("(min-width: 768px) and (max-width: 1024px)", { viewportWidth: 800 })).toBe(true)
    expect(matchesDisplayQuery("(max-width: 500px), (forced-colors: active)", { forcedColors: true })).toBe(true)
    expect(matchesDisplayQuery("screen")).toBe(true)
    expect(matchesDisplayQuery("only screen and (min-width: 48rem)", { viewportWidth: 768 })).toBe(true)
    expect(matchesDisplayQuery("(min-width: 48rem)", { viewportWidth: 767 })).toBe(false)
    expect(matchesDisplayQuery("(width >= 768px)", { viewportWidth: 768 })).toBe(true)
    expect(matchesDisplayQuery("(width < 600px)", { viewportWidth: 768 })).toBe(false)
    expect(matchesDisplayQuery("(prefers-reduced-motion)", { reducedMotion: true })).toBe(true)
  })

  it("読めないクエリは false にせず throw する（違う分岐を通ったテストが通らないように）", () => {
    expect(() => matchesDisplayQuery("(some-future-feature: yes)")).toThrow("未対応")
    expect(() => matchesDisplayQuery("not (hover: hover)")).toThrow("`not`")
    expect(() => matchesDisplayQuery("(min-width: 30em) and (min-resolution: 2dppx)")).toThrow("min-resolution")
    expect(() => matchesDisplayQuery("(min-width: 10vw)")).toThrow("px / rem / em")
  })

  it("set は一部だけ変え、読んでいる部品へ通知する", () => {
    const prefs = stubDisplayPreferences({ reducedMotion: true })
    const view = mount(<Probe query="(prefers-reduced-motion: reduce)" />)
    expect(view.host.textContent).toBe("true")
    prefs.set({ dark: true })
    expect(prefs.get()).toMatchObject({ reducedMotion: true, dark: true })
    expect(view.host.textContent).toBe("true")
    prefs.set({ reducedMotion: false })
    expect(view.host.textContent).toBe("false")
  })
})

describe("stubDomApis", () => {
  it("ResizeObserver は観測中の要素へだけ通知し、disconnect で外れる", () => {
    const { resize } = stubDomApis()
    const callback = vi.fn()
    const target = document.createElement("div")
    const observer = new ResizeObserver(callback)
    observer.observe(target)
    expect(resize.observed()).toEqual([target])
    resize.trigger(target, { width: 320, height: 40 })
    expect(callback).toHaveBeenCalledTimes(1)
    expect(callback.mock.calls[0][0][0].contentRect).toMatchObject({ width: 320, height: 40 })
    observer.disconnect()
    resize.trigger()
    expect(callback).toHaveBeenCalledTimes(1)
  })

  it("callback の第 2 引数は observer 本体（実物と同じ）。観測していない要素への trigger は失敗にする", () => {
    const { resize } = stubDomApis()
    let received: ResizeObserver | undefined
    const observer = new ResizeObserver((_entries, self) => {
      received = self
      self.disconnect()
    })
    const target = document.createElement("div")
    observer.observe(target)
    resize.trigger(target, { width: 10 })
    expect(received).toBe(observer)
    expect(resize.observed()).toEqual([])
    expect(() => resize.trigger(target)).toThrow("observe() されていません")
  })

  it("stubDomApis の matchMedia は、実物と同じく light・動き可の表示設定になる", () => {
    stubDomApis()
    expect(window.matchMedia("(prefers-reduced-motion: no-preference)").matches).toBe(true)
    expect(window.matchMedia("(prefers-color-scheme: light)").matches).toBe(true)
    expect(window.matchMedia("(prefers-color-scheme: dark)").matches).toBe(false)
  })

  it("IntersectionObserver の既定は交差している。scrollIntoView は呼び出しを記録する", () => {
    const { intersection, scrollIntoView } = stubDomApis()
    const callback = vi.fn()
    const target = document.createElement("div")
    new IntersectionObserver(callback).observe(target)
    intersection.trigger(target, { isIntersecting: false })
    expect(callback.mock.calls[0][0][0]).toMatchObject({ isIntersecting: false, intersectionRatio: 0 })
    target.scrollIntoView({ block: "nearest" })
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" })
  })

  it("前のテストの差し替えは残らない", () => {
    expect(typeof globalThis.ResizeObserver).toBe("undefined")
    expect(typeof globalThis.IntersectionObserver).toBe("undefined")
    expect(Element.prototype.scrollIntoView).toBeUndefined()
    expect(Element.prototype.hasPointerCapture).toBeUndefined()
  })
})

describe("時刻", () => {
  it("fixTime は現在時刻を固定し、advance は時計を進める", () => {
    fixTime("2026-12-17T03:00:00.000Z")
    expect(new Date().toISOString()).toBe("2026-12-17T03:00:00.000Z")
    const seen: number[] = []
    const id = setInterval(() => seen.push(Date.now()), 100)
    advance(250)
    clearInterval(id)
    expect(seen).toHaveLength(2)
    expect(new Date().toISOString()).toBe("2026-12-17T03:00:00.250Z")
  })

  it("前のテストの偽の時計は残らない", () => {
    expect(vi.isFakeTimers()).toBe(false)
  })

  it("step が 0 以下だと、止まらなくなる前に失敗にする", () => {
    fixTime()
    expect(() => advance(100, 0)).toThrow("step")
  })
})

describe("後始末の順序", () => {
  it("部品を外すとき（cleanup）には、偽の matchMedia と偽の時計がまだ生きている", () => {
    const seen: string[] = []
    fixTime()
    stubMatchMedia(true)
    function Probe() {
      React.useEffect(
        () => () => {
          seen.push(`matchMedia=${typeof window.matchMedia} fake=${vi.isFakeTimers()}`)
          ;(globalThis as { __seen?: string[] }).__seen = seen
        },
        [],
      )
      return null
    }
    mount(<Probe />)
  })

  it("（上の cleanup の結果）外す時点では両方とも生きていた", () => {
    expect((globalThis as { __seen?: string[] }).__seen).toEqual(["matchMedia=function fake=true"])
  })
})
