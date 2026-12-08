/**
 * @vitest-environment jsdom
 *
 * AppHeader（layout="logo"）の PC 用 inline nav の現在地。
 *
 * `isActive` は文字色（Brand-Primary）と data-active だけで示されていて、
 * 読み上げには現在地が伝わらなかった。SidebarNav / BottomTabBar /
 * Breadcrumb と同じく、DS が描く <a> には aria-current="page" を付ける。
 *
 * render スロット（next/link 等）の経路にも、aria-current / data-active を
 * props で渡す（SidebarNav と同じ形）。詳細は app-header-footer-render-props.test.tsx。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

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

function navLink(label: string): HTMLAnchorElement {
  const el = Array.from(container.querySelectorAll<HTMLAnchorElement>("nav a")).find(
    (a) => a.textContent === label,
  )
  expect(el, `nav の「${label}」が見つからない`).toBeDefined()
  return el!
}

describe("AppHeader の nav の現在地", () => {
  it('isActive の項目に aria-current="page" が付く', () => {
    renderNav([
      { label: "ガイド", href: "/guide", isActive: true },
      { label: "プロフィール", href: "/profile" },
    ])
    expect(navLink("ガイド").getAttribute("aria-current")).toBe("page")
  })

  it("isActive でない項目には aria-current を付けない", () => {
    renderNav([
      { label: "ガイド", href: "/guide", isActive: true },
      { label: "プロフィール", href: "/profile", isActive: false },
      { label: "設定", href: "/settings" },
    ])
    expect(navLink("プロフィール").hasAttribute("aria-current")).toBe(false)
    expect(navLink("設定").hasAttribute("aria-current")).toBe(false)
  })

  it("現在地の data-active と文字色は従来どおり", () => {
    renderNav([{ label: "ガイド", href: "/guide", isActive: true }])
    const link = navLink("ガイド")
    expect(link.getAttribute("data-active")).toBe("true")
    expect(link.className).toContain("text-[var(--Brand-Primary)]")
  })

  it("render スロットの経路にも、現在地（aria-current / data-active）を props で渡す", () => {
    const received: Array<Record<string, unknown>> = []
    renderNav([
      {
        label: "ガイド",
        href: "/guide",
        isActive: true,
        render: (p) => {
          received.push(p as Record<string, unknown>)
          return (
            <a href={p.href} className={p.className}>
              {p.children}
            </a>
          )
        },
      },
    ])
    expect(Object.keys(received[0]).sort()).toEqual(
      ["aria-current", "children", "className", "data-active", "href", "onClick"],
    )
    expect(received[0]["aria-current"]).toBe("page")
    expect(received[0]["data-active"]).toBe(true)
  })
})
