/**
 * @vitest-environment jsdom
 *
 * Chip は `href` を渡すと `<a>` で描く。この分岐だけ、呼び出し側の props
 * （`onClick`・`aria-label`・`aria-current`・`data-*` など）を要素へ渡していなかった。
 * 型は受け付けるのに黙って捨てるので、
 * - 押したときの計測や、画面遷移を自前で行う `onClick`（SPA のルーター）が呼ばれない
 * - 読み上げ用の名前（`aria-label`）や現在地（`aria-current`）が付かない
 * `<button>` で描くときは渡しているので、`href` を足しただけで動きが変わっていた。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { Chip } from "../src/components/patterns/chip"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function render(node: React.ReactNode) {
  act(() => root.render(node))
}

/** 押す。jsdom は画面遷移を実装していないので、リンクを押すテストは onClick の中で preventDefault する。 */
function click(el: Element) {
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
  })
}

describe("Chip（href あり）: 呼び出し側の props をリンクへ渡す", () => {
  it("onClick が呼ばれる", () => {
    const calls: string[] = []
    render(
      <Chip
        href="/search?q=react"
        onClick={(e) => {
          e.preventDefault()
          calls.push(e.currentTarget.tagName)
        }}
      >
        React
      </Chip>,
    )
    const link = host.querySelector("a")!
    expect(link.getAttribute("href")).toBe("/search?q=react")
    click(link)
    expect(calls).toEqual(["A"])
  })

  it("aria-label・aria-current・data-* が付く", () => {
    render(
      <Chip href="/tags/react" aria-label="React の記事を見る" aria-current="page" data-testid="tag-react">
        React
      </Chip>,
    )
    const link = host.querySelector("a")!
    expect(link.getAttribute("aria-label")).toBe("React の記事を見る")
    expect(link.getAttribute("aria-current")).toBe("page")
    expect(link.getAttribute("data-testid")).toBe("tag-react")
  })

  it("削除できるチップ（removable）でも、本体のリンクへ onClick と aria-label を渡す", () => {
    const calls: string[] = []
    const removed: string[] = []
    render(
      <Chip
        href="/tags/react"
        removable
        onRemove={() => removed.push("react")}
        aria-label="React の記事を見る"
        onClick={(e) => {
          e.preventDefault()
          calls.push("click")
        }}
      >
        React
      </Chip>,
    )
    const link = host.querySelector("a")!
    expect(link.getAttribute("aria-label")).toBe("React の記事を見る")
    // 外側の枠（span）ではなく、押せる本体に付く
    expect(host.querySelector('[data-slot="chip"]')!.hasAttribute("aria-label")).toBe(false)
    click(link)
    expect(calls).toEqual(["click"])
    // × は本体の onClick を呼ばない
    click(host.querySelector('[data-slot="chip-remove"]')!)
    expect(removed).toEqual(["react"])
    expect(calls).toEqual(["click"])
  })

  it("ref はリンクの要素を指す", () => {
    const ref = React.createRef<HTMLButtonElement>()
    render(
      <Chip href="/tags/react" ref={ref}>
        React
      </Chip>,
    )
    expect(ref.current).toBe(host.querySelector("a"))
  })

  it("disabled のときは href があってもリンクにせず、押せないボタンで描く（遷移も onClick も起きない）", () => {
    const calls: string[] = []
    render(
      <Chip href="/tags/react" disabled onClick={() => calls.push("click")}>
        React
      </Chip>,
    )
    expect(host.querySelector("a")).toBeNull()
    const button = host.querySelector("button")!
    expect(button.disabled).toBe(true)
    click(button)
    expect(calls).toEqual([])
  })

  it("disabled のときは、削除できるチップ（removable）の本体もリンクにしない", () => {
    render(
      <Chip href="/tags/react" disabled removable>
        React
      </Chip>,
    )
    expect(host.querySelector("a")).toBeNull()
    const buttons = host.querySelectorAll("button")
    expect(buttons).toHaveLength(2)
    for (const button of buttons) expect(button.disabled).toBe(true)
  })

  it("ボタン専用の属性（type・name・value・form 系）はリンクへ付けない", () => {
    render(
      <Chip href="/tags/react" type="submit" name="tag" value="react" formAction="/submit">
        React
      </Chip>,
    )
    const link = host.querySelector("a")!
    expect(link.hasAttribute("type")).toBe(false)
    expect(link.hasAttribute("name")).toBe(false)
    expect(link.hasAttribute("value")).toBe(false)
    expect(link.hasAttribute("formaction")).toBe(false)
  })

  it("href なしの <button> は従来どおり props を受け取る", () => {
    const calls: string[] = []
    render(
      <Chip aria-label="React で絞り込む" onClick={() => calls.push("click")}>
        React
      </Chip>,
    )
    const button = host.querySelector("button")!
    expect(button.getAttribute("aria-label")).toBe("React で絞り込む")
    click(button)
    expect(calls).toEqual(["click"])
  })
})
