/**
 * @vitest-environment jsdom
 *
 * PaginationEllipsis（「…」）の読み上げ名が、実際に読み上げられる。
 *
 * 以前は外側の span に aria-hidden を付けていたため、中の sr-only の文言
 * （KskLabels の `paginationEllipsis`、既定「その他のページ」、`label` prop で上書き可）まで
 * 読み上げから消えていた。`label` prop は書いても何も起きなかった。
 * 隠すのは飾りの点（svg）だけにする。native の Pagination は「…」を「その他のページ」と読む
 * （native-button-tabs-a11y.test.tsx）。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { computeAccessibleName, isInaccessible } from "dom-accessibility-api"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
} from "../src/components/ui/pagination"
import { KskLabelsProvider } from "../src/components/ui/ksk-labels"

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

function render(node: React.ReactElement) {
  act(() => root.render(node))
}

function ellipsis(): HTMLElement {
  const el = host.querySelector<HTMLElement>('[data-slot="pagination-ellipsis"]')
  if (!el) throw new Error("ellipsis not found")
  return el
}

/** 読み上げに届く文字だけをつなぐ（aria-hidden の中は除く） */
function readableText(el: Element): string {
  const parts: string[] = []
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.parentElement && !isInaccessible(node.parentElement)) parts.push(node.textContent ?? "")
      return
    }
    node.childNodes.forEach(walk)
  }
  walk(el)
  return parts.join("").trim()
}

function tree(ellipsisNode: React.ReactNode) {
  return (
    <Pagination>
      <PaginationContent>
        <PaginationItem>
          <PaginationLink href="#1">1</PaginationLink>
        </PaginationItem>
        <PaginationItem>{ellipsisNode}</PaginationItem>
        <PaginationItem>
          <PaginationLink href="#9">9</PaginationLink>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  )
}

describe("PaginationEllipsis の読み上げ", () => {
  it("既定の文言（その他のページ）が読み上げに届く", () => {
    render(tree(<PaginationEllipsis />))
    expect(isInaccessible(ellipsis())).toBe(false)
    expect(readableText(ellipsis())).toBe("その他のページ")
  })

  it("label prop で上書きした文言が読み上げに届く", () => {
    render(tree(<PaginationEllipsis label="2〜8 ページ" />))
    expect(readableText(ellipsis())).toBe("2〜8 ページ")
  })

  it("KskLabelsProvider の locale に従う", () => {
    render(<KskLabelsProvider locale="en">{tree(<PaginationEllipsis />)}</KskLabelsProvider>)
    expect(readableText(ellipsis())).toBe("More pages")
  })

  it("飾りの点（svg）は読み上げから隠したまま", () => {
    render(tree(<PaginationEllipsis />))
    const svg = ellipsis().querySelector("svg")!
    expect(isInaccessible(svg)).toBe(true)
  })

  it("呼び出し側が aria-hidden を渡せば、従来どおり全体を隠せる", () => {
    render(tree(<PaginationEllipsis aria-hidden />))
    expect(isInaccessible(ellipsis())).toBe(true)
  })

  it("ページのリンクの名前は変わらない", () => {
    render(tree(<PaginationEllipsis />))
    const links = Array.from(host.querySelectorAll("a"))
    expect(links.map((a) => computeAccessibleName(a))).toEqual(["1", "9"])
  })
})
