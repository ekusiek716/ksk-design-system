/**
 * @vitest-environment jsdom
 *
 * Web ProductCard（縦）の割引率のタグは `{discountPercent && <TagBadge />}` で出していた。
 * 割引率は Math.round で整数に丸めるので、元値と売値の差が 0.5% 未満（例: 1000 円 → 998 円）だと
 * 0 になる。React は数値の 0 を文字として描くため、画像の左下（タグの並び）に「0」が出ていた。
 * 割引が 1% 未満に丸まるときはタグを出さない。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { ProductCard } from "../src/components/patterns/commerce/product-card"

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

function render(ui: React.ReactElement) {
  act(() => root.render(ui))
}

/** 画像枠の中のタグの並び（割引率・tags を置く行） */
function tagRow(): HTMLElement {
  const row = container.querySelector<HTMLElement>('[data-slot="product-card-tags"]')
  if (!row) throw new Error("タグの並びが見つからない")
  return row
}

describe("ProductCard の割引率のタグ", () => {
  it("割引が 0% に丸まるとき、タグの並びに「0」を描かない", () => {
    render(<ProductCard name="商品" imageUrl="/a.png" price={998} originalPrice={1000} />)
    expect(tagRow().textContent).toBe("")
  })

  it("割引が 0% に丸まるとき、カード全体の文字にも数値の 0 だけの文字が混ざらない", () => {
    render(<ProductCard name="商品" imageUrl="/a.png" price={998} originalPrice={1000} />)
    const textNodes: string[] = []
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) textNodes.push(walker.currentNode.textContent ?? "")
    expect(textNodes).not.toContain("0")
  })

  it("割引が 1% 以上のときは「n%OFF」を出す（従来どおり）", () => {
    render(<ProductCard name="商品" imageUrl="/a.png" price={800} originalPrice={1000} />)
    expect(tagRow().textContent).toBe("20%OFF")
  })

  it("1% の割引は「1%OFF」、0.4% の割引はタグなし", () => {
    render(<ProductCard name="商品" imageUrl="/a.png" price={990} originalPrice={1000} />)
    expect(tagRow().textContent).toBe("1%OFF")
    render(<ProductCard name="商品" imageUrl="/a.png" price={996} originalPrice={1000} />)
    expect(tagRow().textContent).toBe("")
  })

  it("割引なし（元値なし・元値が売値以下）はタグを出さない", () => {
    render(<ProductCard name="商品" imageUrl="/a.png" price={1000} />)
    expect(tagRow().textContent).toBe("")
    render(<ProductCard name="商品" imageUrl="/a.png" price={1000} originalPrice={900} />)
    expect(tagRow().textContent).toBe("")
  })

  it("割引が 0% に丸まっても、渡した tags は出す", () => {
    render(
      <ProductCard name="商品" imageUrl="/a.png" price={998} originalPrice={1000} tags={[{ label: "送料無料" }]} />
    )
    expect(tagRow().textContent).toBe("送料無料")
  })
})
