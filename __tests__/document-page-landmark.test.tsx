/**
 * @vitest-environment jsdom
 *
 * DocumentPage のランドマーク切り替え。
 * MarketingShell / AppShell / AdminShell / MobileAppShell などの <main> の中に置くと
 * main が入れ子になり、ランドマークの移動（「本文へ移動」）が壊れる。
 * Screen の landmark と同じ名前・同じ値の切り替えで、本文の目印を作らずに描けること、
 * 既定（何も渡さない）は従来どおり <main> であることを固定する。
 */
import * as React from "react"
import { act } from "react"
import { createRoot } from "react-dom/client"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { DocumentPage } from "../src/components/patterns/document-page"

const render = (ui: React.ReactElement) => {
  const host = document.createElement("div")
  host.innerHTML = renderToStaticMarkup(ui)
  return host
}

describe("DocumentPage 既定は従来どおり <main>", () => {
  it("landmark を渡さないと main で描く（data-slot・クラス・props の受け渡しも従来どおり）", () => {
    const host = render(
      <DocumentPage title="プライバシーポリシー" lastUpdated="2026年7月7日" id="doc" aria-label="文書">
        本文
      </DocumentPage>,
    )
    const root = host.firstElementChild as HTMLElement
    expect(root.tagName).toBe("MAIN")
    expect(root.dataset.slot).toBe("document-page")
    expect(root.id).toBe("doc")
    expect(root.getAttribute("aria-label")).toBe("文書")
    expect(root.className).toContain("max-w-2xl")
    expect(root.querySelector("h1")?.textContent).toBe("プライバシーポリシー")
  })

  it('landmark="main" は既定と同じ DOM', () => {
    const a = renderToStaticMarkup(<DocumentPage title="t">本文</DocumentPage>)
    const b = renderToStaticMarkup(<DocumentPage title="t" landmark="main">本文</DocumentPage>)
    expect(b).toBe(a)
  })
})

describe('landmark="none"（他の <main> の中に置くとき）', () => {
  it("本文の目印を作らない div で描く（main も role も無い）", () => {
    const host = render(<DocumentPage title="利用規約" landmark="none">本文</DocumentPage>)
    const root = host.firstElementChild as HTMLElement
    expect(root.tagName).toBe("DIV")
    expect(root.hasAttribute("role")).toBe(false)
    expect(host.querySelector("main")).toBeNull()
    expect(host.querySelector('[role="main"]')).toBeNull()
    // 見た目・中身は main のときと同じ
    expect(root.dataset.slot).toBe("document-page")
    expect(root.className).toContain("max-w-2xl")
    expect(root.querySelector("h1")?.textContent).toBe("利用規約")
  })

  it("シェルの <main> の中に置いても main は 1 つだけ", () => {
    const host = render(
      <main>
        <DocumentPage title="利用規約" landmark="none">本文</DocumentPage>
      </main>,
    )
    expect(host.querySelectorAll("main")).toHaveLength(1)
  })

  it("className・id などの props はそのまま渡る", () => {
    const host = render(
      <DocumentPage title="t" landmark="none" className="extra" id="doc">本文</DocumentPage>,
    )
    const root = host.firstElementChild as HTMLElement
    expect(root.className).toContain("extra")
    expect(root.id).toBe("doc")
  })

  it("ref は外枠の div に届く", () => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    const container = document.createElement("div")
    document.body.appendChild(container)
    const root = createRoot(container)
    const ref = React.createRef<HTMLElement>()
    act(() => {
      root.render(<DocumentPage title="t" landmark="none" ref={ref}>本文</DocumentPage>)
    })
    expect(ref.current?.tagName).toBe("DIV")
    expect(ref.current?.dataset.slot).toBe("document-page")
    act(() => root.unmount())
    container.remove()
  })
})
