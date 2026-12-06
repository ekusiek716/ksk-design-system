/**
 * @vitest-environment jsdom
 *
 * SkipLink の移動先がフォーカスできない要素（tabindex の無い <div> / <main> など）のとき、
 * 押してもフォーカスが本文へ移らなかった。
 *
 * SkipLink は押すと既定のリンク移動（#id へのジャンプ）を preventDefault で止め、代わりに
 * target.focus() を呼ぶ。ところが tabindex の無い div / main は focus() を受け付けないので、
 * フォーカスはスキップリンクに残ったまま（次の Tab はヘッダーのナビへ進む）になっていた。
 * 既定のリンク移動なら「次の Tab の出発点」は移動先へ移るので、DS の処理がかえって
 * スキップを壊していた。ninshin-todo は `<div id="main-content">` を移動先にしている。
 *
 * 直し方: 移動先がフォーカスできないときだけ tabindex="-1" を付けてからフォーカスし、
 * フォーカスが外れたら付けた tabindex を外す（AppShell などの main は元から tabIndex=-1）。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SkipLink } from "../src/components/ui/skip-link"

let host: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  })
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  document.body.replaceChildren()
})

function render(node: React.ReactElement) {
  act(() => root.render(node))
}

const link = () => host.querySelector<HTMLAnchorElement>('[data-slot="skip-link"]')!

describe("SkipLink の移動先がフォーカスできない要素のとき", () => {
  it("tabindex の無い div でも、押すとフォーカスが移動先へ移る", () => {
    render(
      <>
        <SkipLink targetId="main-content" />
        <nav><a href="/a">ナビ</a></nav>
        <div id="main-content">本文</div>
      </>,
    )
    const target = document.getElementById("main-content")!
    act(() => {
      link().focus()
      link().click()
    })
    expect(document.activeElement).toBe(target)
    expect(target.getAttribute("tabindex")).toBe("-1")
  })

  it("フォーカスが外れたら、DS が付けた tabindex を外す", () => {
    render(
      <>
        <SkipLink targetId="main-content" />
        <div id="main-content">本文</div>
        <button type="button">次</button>
      </>,
    )
    const target = document.getElementById("main-content")!
    act(() => link().click())
    expect(document.activeElement).toBe(target)
    act(() => host.querySelector("button")!.focus())
    expect(target.hasAttribute("tabindex")).toBe(false)
  })

  it("ウィンドウの切り替えで blur だけが届いても（フォーカスは移動先のまま）、tabindex を外さない", () => {
    render(
      <>
        <SkipLink targetId="main-content" />
        <div id="main-content">本文</div>
        <button type="button">次</button>
      </>,
    )
    const target = document.getElementById("main-content")!
    act(() => link().click())
    act(() => {
      target.dispatchEvent(new FocusEvent("blur"))
    })
    expect(document.activeElement).toBe(target)
    expect(target.getAttribute("tabindex")).toBe("-1")
    // その後、実際にフォーカスが外れたら外す
    act(() => host.querySelector("button")!.focus())
    expect(target.hasAttribute("tabindex")).toBe(false)
  })

  it("移動先へのフォーカスに失敗したとき（非表示・inert 等）は、付けた tabindex を残さない", () => {
    render(
      <>
        <SkipLink targetId="main-content" />
        <div id="main-content" hidden>本文</div>
      </>,
    )
    const target = document.getElementById("main-content")!
    const focusSpy = vi.spyOn(target, "focus").mockImplementation(() => {})
    act(() => link().click())
    expect(focusSpy).toHaveBeenCalled()
    expect(target.hasAttribute("tabindex")).toBe(false)
  })

  it("元から tabIndex を持つ移動先は、そのまま使い tabindex を書き換えない", () => {
    render(
      <>
        <SkipLink targetId="main" />
        <main id="main" tabIndex={-1}>本文</main>
        <button type="button">次</button>
      </>,
    )
    const target = document.getElementById("main")!
    act(() => link().click())
    expect(document.activeElement).toBe(target)
    act(() => host.querySelector("button")!.focus())
    expect(target.getAttribute("tabindex")).toBe("-1")
  })

  it("もともとフォーカスできる要素（input など）には、そのままフォーカスし tabindex を付けない", () => {
    render(
      <>
        <SkipLink targetId="search" />
        <input id="search" aria-label="検索" />
      </>,
    )
    const target = document.getElementById("search")!
    act(() => link().click())
    expect(document.activeElement).toBe(target)
    expect(target.hasAttribute("tabindex")).toBe(false)
  })
})
