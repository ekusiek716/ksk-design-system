/**
 * @vitest-environment jsdom
 *
 * AppHeader（layout="logo"）の PC 用 inline nav で、href の無い項目（onClick だけ）。
 *
 * href の無い <a> はリンクではなく、Tab で止まらず Enter でも押せない（読み上げにも
 * 押せる要素と伝わらない）。onClick だけの項目は、Footer・SidebarNav と同じく
 * <button type="button"> で描く。href のある項目と render スロットは従来どおり。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AppHeader } from "../src/components/patterns/app-header"

let container: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

function renderNav(items: React.ComponentProps<typeof AppHeader>["nav"]) {
  act(() => root.render(<AppHeader layout="logo" logo={<span>Logo</span>} nav={items} />))
}

function navItem(label: string): HTMLElement {
  const el = Array.from(container.querySelectorAll<HTMLElement>("nav > *")).find(
    (e) => e.textContent === label,
  )
  expect(el, `nav の「${label}」が見つからない`).toBeDefined()
  return el!
}

describe("AppHeader の nav の onClick だけの項目", () => {
  it("href が無い項目は <button type=\"button\"> で描き、キーボードで届く", () => {
    renderNav([{ label: "お知らせ", onClick: () => {} }])
    const el = navItem("お知らせ")
    expect(el.tagName).toBe("BUTTON")
    expect(el.getAttribute("type")).toBe("button")
    expect(el.hasAttribute("href")).toBe(false)
  })

  it("href が空文字の項目も、省略と同じく <button> で描く", () => {
    renderNav([{ label: "お知らせ", href: "", onClick: () => {} }])
    expect(navItem("お知らせ").tagName).toBe("BUTTON")
  })

  it("押すと onClick が呼ばれる", () => {
    const onClick = vi.fn()
    renderNav([{ label: "お知らせ", onClick }])
    act(() => navItem("お知らせ").click())
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("現在地・見た目のクラスは <a> と同じものを付ける", () => {
    renderNav([
      { label: "お知らせ", onClick: () => {}, isActive: true },
      { label: "ガイド", href: "/guide" },
    ])
    const button = navItem("お知らせ")
    expect(button.getAttribute("aria-current")).toBe("page")
    expect(button.getAttribute("data-active")).toBe("true")
    expect(button.className).toContain("typo-label-md")
    expect(button.className).toContain("text-[var(--Brand-Primary)]")
  })

  it("href のある項目は従来どおり <a href>", () => {
    const onClick = vi.fn()
    renderNav([{ label: "ガイド", href: "/guide", onClick }])
    const el = navItem("ガイド")
    expect(el.tagName).toBe("A")
    expect(el.getAttribute("href")).toBe("/guide")
  })

  it("render スロットは href が無くても従来どおり render の戻り値を描く", () => {
    renderNav([
      {
        label: "お知らせ",
        onClick: () => {},
        render: (p) => (
          <span role="link" tabIndex={0} data-custom="1" className={p.className}>
            {p.children}
          </span>
        ),
      },
    ])
    const el = navItem("お知らせ")
    expect(el.tagName).toBe("SPAN")
    expect(el.getAttribute("data-custom")).toBe("1")
  })
})
