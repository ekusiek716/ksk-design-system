/**
 * @vitest-environment jsdom
 *
 * BreadcrumbEllipsis（パンくずの「…」）の読み上げ名が、実際に読み上げられる。
 *
 * 以前は外側の span に aria-hidden を付けていたため、中の sr-only の文言
 * （KskLabels の `breadcrumbEllipsis`、既定「その他」、`label` prop で上書き可）まで
 * 読み上げから消えていた。`label` prop は書いても何も起きず、「…」をメニューのボタン
 * （DropdownMenuTrigger 等）に入れたときはボタンの名前も空になった。
 * 隠すのは飾りの点（svg）だけにする（PaginationEllipsis #889 と同じ）。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { computeAccessibleName, isInaccessible } from "dom-accessibility-api"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "../src/components/ui/breadcrumb"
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
  const el = host.querySelector<HTMLElement>('[data-slot="breadcrumb-ellipsis"]')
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
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="#home">ホーム</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>{ellipsisNode}</BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbLink href="#docs">ドキュメント</BreadcrumbLink>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}

describe("BreadcrumbEllipsis の読み上げ", () => {
  it("既定の文言（その他）が読み上げに届く", () => {
    render(tree(<BreadcrumbEllipsis />))
    expect(isInaccessible(ellipsis())).toBe(false)
    expect(readableText(ellipsis())).toBe("その他")
  })

  it("label prop で上書きした文言が読み上げに届く", () => {
    render(tree(<BreadcrumbEllipsis label="途中の階層" />))
    expect(readableText(ellipsis())).toBe("途中の階層")
  })

  it("KskLabelsProvider の locale に従う", () => {
    render(<KskLabelsProvider locale="en">{tree(<BreadcrumbEllipsis />)}</KskLabelsProvider>)
    expect(readableText(ellipsis())).toBe("More")
  })

  it("メニューを開くボタンの中に置くと、その文言がボタンの名前になる", () => {
    render(
      tree(
        <button type="button">
          <BreadcrumbEllipsis label="途中の階層を表示" />
        </button>,
      ),
    )
    expect(computeAccessibleName(host.querySelector("button")!)).toBe("途中の階層を表示")
  })

  it("飾りの点（svg）は読み上げから隠したまま", () => {
    render(tree(<BreadcrumbEllipsis />))
    const svg = ellipsis().querySelector("svg")!
    expect(isInaccessible(svg)).toBe(true)
  })

  it("呼び出し側が aria-hidden を渡せば、従来どおり全体を隠せる", () => {
    render(tree(<BreadcrumbEllipsis aria-hidden />))
    expect(isInaccessible(ellipsis())).toBe(true)
  })

  it("区切りの記号は読み上げから隠したまま、リンクの名前は変わらない", () => {
    render(tree(<BreadcrumbEllipsis />))
    for (const sep of host.querySelectorAll('[data-slot="breadcrumb-separator"]')) {
      expect(isInaccessible(sep)).toBe(true)
    }
    const links = Array.from(host.querySelectorAll("a"))
    expect(links.map((a) => computeAccessibleName(a))).toEqual(["ホーム", "ドキュメント"])
  })
})
