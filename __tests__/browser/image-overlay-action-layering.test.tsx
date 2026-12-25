import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { AppHeader } from "@/components/patterns/app-header"
import { ChipFilterBar } from "@/components/patterns/chip-filter-bar"
import { Chip } from "@/components/patterns/chip"
import { ImageOverlayAction } from "@/components/patterns/image-overlay-action"
import "@/index.css"

/**
 * ImageOverlayAction の重なり順を実ブラウザで固定する（issue #1037）。
 *
 * 部品が z に `--Z-Nav`（40 = アプリシェルの固定ヘッダーと同じ段）を使っていたため、
 * 写真付きの一覧を貼り付くヘッダー・絞り込みの帯の下へスクロールすると、
 * お気に入りのボタンだけがヘッダー・帯の上に浮き、そこを押すとお気に入りが切り替わった。
 * DESIGN.md の Layering 表どおり、画像上の操作は `--Z-Raised`（10）に置く。
 *
 * 押し間違いは「その位置で一番上にある要素」で決まるので、elementFromPoint で確かめる。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  window.scrollTo(0, 0)
})

async function mount(node: React.ReactElement) {
  await page.viewport(390, 700)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
}

function Card({ i }: { i: number }) {
  return (
    <div className="relative h-48 w-full bg-[var(--Surface-Tertiary)]">
      {/* 写真の代わり。pawly の物件カードと同じく、写真と札は z を持たない */}
      <div aria-hidden="true" className="absolute inset-0 bg-[var(--Surface-Secondary)]" />
      <span className="absolute left-2 top-2 typo-label-xs text-[var(--Text-High-Emphasis)]">札 {i}</span>
      <ImageOverlayAction
        placement="top-right"
        aria-label={`お気に入り ${i}`}
        icon={<span>♥</span>}
        onClick={() => {}}
      />
    </div>
  )
}

function ListPage() {
  return (
    <div className="bg-[var(--Surface-Primary)]">
      <AppHeader layout="logo" sticky logo={<span>Logo</span>} nav={[{ label: "ガイド", href: "/g" }]} />
      <ChipFilterBar sticky stickyOffset={56}>
        <Chip>すべて</Chip>
        <Chip>ペット可</Chip>
      </ChipFilterBar>
      <div className="flex flex-col gap-4 p-4">
        {Array.from({ length: 12 }, (_, i) => (
          <Card key={i} i={i} />
        ))}
      </div>
    </div>
  )
}

function centerOf(el: Element) {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

/** ボタンの中心が、貼り付いた要素の縦の真ん中に来るまでスクロールする */
async function scrollButtonUnder(button: HTMLElement, sticky: HTMLElement) {
  const b = centerOf(button)
  const s = centerOf(sticky)
  window.scrollTo(0, window.scrollY + (b.y - s.y))
  await nextFrame()
  // ボタンが本当に貼り付いた要素の下に入ったこと（素通り防止）
  const sr = sticky.getBoundingClientRect()
  const by = centerOf(button).y
  expect(by).toBeGreaterThan(sr.top)
  expect(by).toBeLessThan(sr.bottom)
}

describe("ImageOverlayAction の重なり順（issue #1037）", () => {
  it("段は DESIGN.md の画像上の操作の段（--Z-Raised）", async () => {
    await mount(<Card i={0} />)
    const button = container!.querySelector<HTMLElement>('[data-slot="image-overlay-action"]')!
    const raised = getComputedStyle(document.documentElement).getPropertyValue("--Z-Raised").trim()
    expect(raised).not.toBe("")
    expect(getComputedStyle(button).zIndex).toBe(raised)
  })

  it("貼り付いたヘッダーの下に入ったボタンが、ヘッダーより前に出ない", async () => {
    await mount(<ListPage />)
    const header = container!.querySelector<HTMLElement>('[data-slot="app-header"]')!
    const button = container!.querySelector<HTMLElement>('[aria-label="お気に入り 2"]')!
    await scrollButtonUnder(button, header)
    const { x, y } = centerOf(button)
    expect(header.contains(document.elementFromPoint(x, y))).toBe(true)
  })

  it("貼り付いた絞り込みの帯（ChipFilterBar）の下に入ったボタンが、帯より前に出ない", async () => {
    await mount(<ListPage />)
    const bar = container!.querySelector<HTMLElement>('[data-slot="chip-filter-bar"]')!
    const button = container!.querySelector<HTMLElement>('[aria-label="お気に入り 3"]')!
    // 先にスクロールして帯を貼り付かせる
    window.scrollTo(0, 400)
    await nextFrame()
    await scrollButtonUnder(button, bar)
    const { x, y } = centerOf(button)
    expect(bar.contains(document.elementFromPoint(x, y))).toBe(true)
  })

  it("写真・札（z なし）の上では、ボタンが一番上にあり押せる", async () => {
    await mount(<ListPage />)
    const button = container!.querySelector<HTMLElement>('[aria-label="お気に入り 0"]')!
    const { x, y } = centerOf(button)
    expect(button.contains(document.elementFromPoint(x, y))).toBe(true)
  })
})
