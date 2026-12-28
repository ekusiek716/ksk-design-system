import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { Footer, type FooterLinkGroup } from "@/components/patterns/footer"
import "@/index.css"

/**
 * Footer のリンクのまとまり（linkGroups）の列の数が、画面の幅で切り替わることを実ブラウザで固定する（issue #1050）。
 *
 * これまでは列の数を style 属性の `repeat(min(グループ数, 4), …)` で決めていて、スマホでも 4 列のままだった。
 * Pawly（4 グループ）の本番で、幅 375px で 1 列が約 58px、320px で約 44px しかなく、
 * 「プライバシーポリシー」が「プライ／バシー／ポリシ／ー」のように言葉の途中で 3〜4 行に折れていた。
 *
 * 決まり: 768px（md）未満は 2 列（1 グループなら 1 列）、768px 以上はグループ数（最大 4）の列。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined
let style: HTMLStyleElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  style?.remove()
  root = undefined
  container = undefined
  style = undefined
})

async function mount(node: React.ReactElement, width: number) {
  await page.viewport(width, 900)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

// Pawly のフッター（ekusiek716/pawly の components/shared/footer.tsx）と同じ長さの項目名
const GROUPS: FooterLinkGroup[] = [
  {
    title: "機能",
    links: [
      { label: "条件を決めて探す", href: "#" },
      { label: "周辺環境チェック", href: "#" },
      { label: "ペットプロフィール", href: "#" },
      { label: "引越しチェックリスト", href: "#" },
    ],
  },
  {
    title: "エリアから探す",
    links: [
      { label: "世田谷区", href: "#" },
      { label: "すべてのエリア", href: "#" },
    ],
  },
  {
    title: "ペット条件から探す",
    links: [
      { label: "大型犬可", href: "#" },
      { label: "すべてのペット条件", href: "#" },
    ],
  },
  {
    title: "ご利用ガイド",
    links: [
      { label: "利用規約", href: "#" },
      { label: "プライバシーポリシー", href: "#" },
      { label: "広告掲載ポリシー", href: "#" },
    ],
  },
  {
    title: "会社",
    links: [
      { label: "会社概要", href: "#" },
      { label: "採用情報", href: "#" },
    ],
  },
]

function gridOf() {
  const footer = document.querySelector<HTMLElement>("[data-slot='footer']")!
  // Pawly の暫定の上書き（`[data-slot="footer"] > div > .grid`）が当たる形のまま
  const grid = footer.querySelector<HTMLElement>(":scope > div > .grid")
  expect(grid, "リンクのまとまりの格子が footer > div > .grid にある").not.toBeNull()
  return grid!
}

function columnCount(grid: HTMLElement) {
  return getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length
}

function lineCount(el: HTMLElement) {
  const lh = parseFloat(getComputedStyle(el).lineHeight)
  return Math.round(el.getBoundingClientRect().height / lh)
}

/** 項目名の行の数の最大（3 行以上は言葉の途中で折れている） */
function maxLinkLines(grid: HTMLElement) {
  let worst = 0
  grid.querySelectorAll<HTMLElement>("li > a").forEach((a) => {
    worst = Math.max(worst, lineCount(a))
  })
  return worst
}

// [グループ数, 768px 未満の列, 768px 以上の列]
const EXPECTED: Array<[number, number, number]> = [
  [1, 1, 1],
  [2, 2, 2],
  [3, 2, 3],
  [4, 2, 4],
  [5, 2, 4],
]
// 767 / 768 は md（48rem）の境目
const WIDTHS = [320, 375, 767, 768, 1280]

describe("Footer: リンクのまとまりの列の数を画面の幅で切り替える（issue #1050）", () => {
  for (const [count, narrow, wide] of EXPECTED) {
    for (const width of WIDTHS) {
      const expected = width < 768 ? narrow : wide
      it(`${count} グループ・幅 ${width}px で ${expected} 列になり、項目名が 3 行以上に折れない`, async () => {
        await mount(<Footer linkGroups={GROUPS.slice(0, count)} copyright="© 2026" />, width)
        const grid = gridOf()
        expect(columnCount(grid)).toBe(expected)
        expect(maxLinkLines(grid)).toBeLessThanOrEqual(2)
      })
    }
  }

  it("幅 375px の 4 グループでは、項目名がすべて 1 行に収まる", async () => {
    await mount(<Footer linkGroups={GROUPS.slice(0, 4)} />, 375)
    expect(maxLinkLines(gridOf())).toBe(1)
  })

  it("列の数を style 属性で決めない", async () => {
    await mount(<Footer linkGroups={GROUPS.slice(0, 4)} />, 1280)
    expect(gridOf().style.gridTemplateColumns).toBe("")
  })

  it("使う側の CSS で !important なしに列の数を上書きできる（data-slot=footer-link-groups）", async () => {
    style = document.createElement("style")
    style.textContent = `[data-slot="footer-link-groups"] { grid-template-columns: repeat(3, minmax(0, 1fr)); }`
    document.head.appendChild(style)
    await mount(<Footer linkGroups={GROUPS.slice(0, 4)} />, 1280)
    expect(columnCount(gridOf())).toBe(3)
  })

  describe("Pawly の暫定の上書き（768px 未満だけ 2 列・!important）を入れたままでも崩れない", () => {
    const PAWLY_OVERRIDE = `@media (width < 48rem) {
  [data-slot="footer"] > div > .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
  }
}`
    for (const [width, expected] of [
      [320, 2],
      [375, 2],
      [767, 2],
      [768, 4],
      [1280, 4],
    ] as const) {
      it(`4 グループ・幅 ${width}px で ${expected} 列`, async () => {
        style = document.createElement("style")
        style.textContent = PAWLY_OVERRIDE
        document.head.appendChild(style)
        await mount(<Footer linkGroups={GROUPS.slice(0, 4)} />, width)
        const grid = gridOf()
        expect(columnCount(grid)).toBe(expected)
        expect(maxLinkLines(grid)).toBeLessThanOrEqual(2)
      })
    }
  })
})
