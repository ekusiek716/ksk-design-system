/**
 * @vitest-environment jsdom
 *
 * AppHeader の nav 項目と Footer のリンク項目の render スロット（next/link 等）に
 * 渡す props。
 *
 * - AppHeader: render を使うと、DS が描く <a> / <button> に付く現在地
 *   （aria-current="page" / data-active）が届かず、pawly の PC 用 nav では
 *   今いるページが読み上げに伝わらなかった。SidebarNav の render と同じく、
 *   現在地の 2 つを props で渡す。onClick は従来どおり渡す（#938 と整合）。
 * - Footer: render を渡した項目では onClick が呼ばれなかった（props に無い）。
 *   AppHeader / SidebarNav の render と同じく onClick を渡す。
 *
 * どちらも省略できる項目の追加なので、props の一部だけを使う既存の render は
 * 型でも DOM でも従来どおり（下の「既存の render」ケース）。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AppHeader } from "../src/components/patterns/app-header"
import { Footer } from "../src/components/patterns/footer"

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

function renderHeader(items: React.ComponentProps<typeof AppHeader>["nav"]) {
  act(() => root.render(<AppHeader layout="logo" logo={<span>Logo</span>} nav={items} />))
}

function link(label: string): HTMLElement {
  const el = Array.from(container.querySelectorAll<HTMLElement>("a, button")).find(
    (a) => a.textContent === label,
  )
  expect(el, `「${label}」が見つからない`).toBeDefined()
  return el!
}

/** next/link の代わり。受け取った props をそのまま <a> へ転送する */
function RouterLink(props: React.ComponentProps<"a">) {
  return <a data-router="" {...props} />
}

describe("AppHeader の nav の render に渡す props", () => {
  it('isActive の項目には aria-current="page" と data-active が渡る', () => {
    const received: Array<Record<string, unknown>> = []
    renderHeader([
      {
        label: "ガイド",
        href: "/guide",
        isActive: true,
        render: (p) => {
          received.push(p)
          return <RouterLink {...p} />
        },
      },
    ])
    expect(received[0]["aria-current"]).toBe("page")
    expect(received[0]["data-active"]).toBe(true)
    // そのまま転送すれば、DS が描く <a> と同じ属性になる
    const el = link("ガイド")
    expect(el.getAttribute("data-router")).toBe("")
    expect(el.getAttribute("aria-current")).toBe("page")
    expect(el.getAttribute("data-active")).toBe("true")
    expect(el.className).toContain("text-[var(--Brand-Primary)]")
  })

  it("isActive でない項目には aria-current / data-active を渡さない", () => {
    const received: Array<Record<string, unknown>> = []
    renderHeader([
      { label: "ガイド", href: "/guide", isActive: true, render: (p) => <RouterLink {...p} /> },
      {
        label: "プロフィール",
        href: "/profile",
        isActive: false,
        render: (p) => {
          received.push(p)
          return <RouterLink {...p} />
        },
      },
      { label: "設定", href: "/settings", render: (p) => <RouterLink {...p} /> },
    ])
    expect(received[0]["aria-current"]).toBeUndefined()
    expect(received[0]["data-active"]).toBeUndefined()
    for (const label of ["プロフィール", "設定"]) {
      expect(link(label).hasAttribute("aria-current")).toBe(false)
      expect(link(label).hasAttribute("data-active")).toBe(false)
    }
  })

  it("onClick が渡り、render の要素を押すと呼ばれる", () => {
    const onClick = vi.fn()
    renderHeader([
      // 押下で jsdom が未実装のページ遷移を試みないよう、ハッシュの href にする
      { label: "ガイド", href: "#guide", onClick, render: (p) => <RouterLink {...p} /> },
    ])
    act(() => link("ガイド").click())
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("渡す props は SidebarNav と同じ名前（href / className / children / onClick / aria-current / data-active）", () => {
    const received: Array<Record<string, unknown>> = []
    renderHeader([
      {
        label: "ガイド",
        href: "/guide",
        isActive: true,
        onClick: () => {},
        render: (p) => {
          received.push(p)
          return <RouterLink {...p} />
        },
      },
    ])
    expect(Object.keys(received[0]).sort()).toEqual(
      ["aria-current", "children", "className", "data-active", "href", "onClick"].sort(),
    )
  })

  it("既存の render（href / className / children だけを使う）は従来どおりの DOM になる", () => {
    renderHeader([
      {
        label: "ガイド",
        href: "/guide",
        isActive: true,
        render: (p) => (
          <a href={p.href} className={p.className}>
            {p.children}
          </a>
        ),
      },
    ])
    const el = link("ガイド")
    expect(el.getAttribute("href")).toBe("/guide")
    expect(el.className).toContain("text-[var(--Brand-Primary)]")
    expect(el.hasAttribute("aria-current")).toBe(false)
    expect(el.hasAttribute("data-active")).toBe(false)
  })

  it("render を使わない項目は従来どおり DS が <a> / <button> を描き、現在地を付ける", () => {
    renderHeader([
      { label: "ガイド", href: "/guide", isActive: true },
      { label: "設定", onClick: () => {} },
    ])
    expect(link("ガイド").tagName).toBe("A")
    expect(link("ガイド").getAttribute("aria-current")).toBe("page")
    expect(link("ガイド").getAttribute("data-active")).toBe("true")
    expect(link("設定").tagName).toBe("BUTTON")
    expect(link("設定").hasAttribute("aria-current")).toBe(false)
  })
})

describe("Footer のリンクの render に渡す props", () => {
  it("onClick が渡り、render の要素を押すと呼ばれる", () => {
    const onClick = vi.fn()
    const received: Array<Record<string, unknown>> = []
    act(() =>
      root.render(
        <Footer
          linkGroups={[
            {
              title: "サービス",
              links: [
                {
                  label: "よくある質問",
                  href: "#faq",
                  onClick,
                  render: (p) => {
                    received.push(p)
                    return <RouterLink {...p} />
                  },
                },
              ],
            },
          ]}
        />,
      ),
    )
    expect(typeof received[0].onClick).toBe("function")
    act(() => link("よくある質問").click())
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("onClick の無い項目（SNS リンク含む）には onClick を渡さない", () => {
    const received: Array<Record<string, unknown>> = []
    const capture = (p: Record<string, unknown> & { children: React.ReactNode }) => {
      received.push(p)
      return <RouterLink {...(p as React.ComponentProps<"a">)} />
    }
    act(() =>
      root.render(
        <Footer
          linkGroups={[{ title: "サービス", links: [{ label: "会社概要", href: "/about", render: capture }] }]}
          socialLinks={[{ label: "X", href: "https://x.com/", icon: <span>x</span>, render: capture }]}
        />,
      ),
    )
    expect(received).toHaveLength(2)
    for (const p of received) expect(p.onClick).toBeUndefined()
  })

  it("既存の render（href / className / children / aria-label だけを使う）は従来どおりの DOM になる", () => {
    const onClick = vi.fn()
    act(() =>
      root.render(
        <Footer
          linkGroups={[
            {
              title: "サービス",
              links: [
                {
                  label: "よくある質問",
                  href: "#faq",
                  onClick,
                  render: (p) => (
                    <a href={p.href} className={p.className} aria-label={p["aria-label"]}>
                      {p.children}
                    </a>
                  ),
                },
              ],
            },
          ]}
        />,
      ),
    )
    const el = link("よくある質問")
    expect(el.getAttribute("href")).toBe("#faq")
    expect(el.className).not.toBe("")
    // onClick を転送しない render では、従来どおり呼ばれない（DS が勝手に付け足さない）
    act(() => el.click())
    expect(onClick).not.toHaveBeenCalled()
  })
})
