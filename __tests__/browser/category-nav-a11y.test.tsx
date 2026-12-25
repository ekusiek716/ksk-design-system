import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { CategoryNav } from "@/components/patterns/category-nav"
import "@/index.css"

/**
 * Web の CategoryNav の選択中の伝え方と名前の欄を実ブラウザで固定する（issue #1042）。
 *
 * これまでは isSelected を色（背景・枠・文字）だけで示し、読み上げには選択中が伝わらなかった
 * （aria-current / aria-pressed なし）。名前の欄は幅 56px + line-clamp-2 で、2 行に収まらない名前は
 * 3 行目以降が消えていた。項目ごとの読み上げ名（件数を足す用途）・列の名前を渡す口も無かった。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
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

// 1px の透明な画像（読み込みを待たない）
const PX = "data:image/gif;base64,R0lGODlhAQABAAAAACw="

function items() {
  return container!.querySelectorAll<HTMLElement>('[data-slot="category-nav"] > a, [data-slot="category-nav"] > button')
}

describe("CategoryNav: 選択中を読み上げに伝える（#1042）", () => {
  it("ボタンの項目: 選択中は aria-pressed=true、選択していない項目は false", async () => {
    await mount(
      <CategoryNav
        items={[
          { name: "すべて", imageUrl: PX, onClick: () => {}, isSelected: false },
          { name: "かご", imageUrl: PX, onClick: () => {}, isSelected: true },
        ]}
      />,
    )
    const [all, basket] = items()
    expect(all.getAttribute("aria-pressed")).toBe("false")
    expect(basket.getAttribute("aria-pressed")).toBe("true")
  })

  it("選んだ項目にだけ isSelected を渡す書き方（JSDoc の使用例）でも、省いた項目は aria-pressed=false になる", async () => {
    // 同じ列の中で「押されたトグル」と「ただのボタン」が混ざって読まれないようにする
    await mount(
      <CategoryNav
        items={[
          { name: "バースデー", imageUrl: PX, isSelected: true, onClick: () => {} },
          { name: "記念日", imageUrl: PX, onClick: () => {} },
        ]}
      />,
    )
    const [birthday, anniversary] = items()
    expect(birthday.getAttribute("aria-pressed")).toBe("true")
    expect(anniversary.getAttribute("aria-pressed")).toBe("false")
  })

  it("どの項目にも isSelected を渡さない列（単なる操作の並び）には aria-pressed を付けない（従来どおり）", async () => {
    await mount(
      <CategoryNav
        items={[
          { name: "すべて", imageUrl: PX, onClick: () => {} },
          { name: "かご", imageUrl: PX, onClick: () => {} },
        ]}
      />,
    )
    for (const el of items()) expect(el.hasAttribute("aria-pressed")).toBe(false)
  })

  it("リンクの項目: 選択中は aria-current=page、選択していない項目には付けない", async () => {
    await mount(
      <CategoryNav
        items={[
          { name: "すべて", imageUrl: PX, href: "/c/all" },
          { name: "かご", imageUrl: PX, href: "/c/basket", isSelected: true },
        ]}
      />,
    )
    const [all, basket] = items()
    expect(all.hasAttribute("aria-current")).toBe(false)
    expect(basket.getAttribute("aria-current")).toBe("page")
    expect(basket.hasAttribute("aria-pressed")).toBe(false)
  })

  it("リンクとボタンが混ざる列: リンクの isSelected はボタンの aria-pressed に関わらない", async () => {
    // リンクの列に置いた「もっと見る」ボタンを「押されていないトグル」と読ませない
    await mount(
      <CategoryNav
        items={[
          { name: "すべて", imageUrl: PX, href: "/c/all", isSelected: false },
          { name: "かご", imageUrl: PX, href: "/c/basket", isSelected: true },
          { name: "もっと見る", imageUrl: PX, onClick: () => {} },
        ]}
      />,
    )
    const [all, basket, more] = items()
    expect(all.tagName).toBe("A")
    expect(all.hasAttribute("aria-current")).toBe(false)
    expect(basket.getAttribute("aria-current")).toBe("page")
    expect(more.tagName).toBe("BUTTON")
    expect(more.hasAttribute("aria-pressed")).toBe(false)
  })

  it("リンクとボタンが混ざる列: ボタンの項目に isSelected があれば、ボタンにだけ aria-pressed が付く", async () => {
    await mount(
      <CategoryNav
        items={[
          { name: "すべて", imageUrl: PX, href: "/c/all" },
          { name: "かご", imageUrl: PX, onClick: () => {}, isSelected: true },
          { name: "棚", imageUrl: PX, onClick: () => {} },
        ]}
      />,
    )
    const [all, basket, shelf] = items()
    expect(all.hasAttribute("aria-pressed")).toBe(false)
    expect(all.hasAttribute("aria-current")).toBe(false)
    expect(basket.getAttribute("aria-pressed")).toBe("true")
    expect(shelf.getAttribute("aria-pressed")).toBe("false")
  })

  it("項目ごとの読み上げ名（件数つき）と、列の名前を渡せる", async () => {
    await mount(
      <CategoryNav
        aria-label="カテゴリ"
        items={[{ name: "かご", imageUrl: PX, onClick: () => {}, ariaLabel: "かご、17 点" }]}
      />,
    )
    const nav = container!.querySelector<HTMLElement>('[data-slot="category-nav"]')!
    expect(nav.getAttribute("role")).toBe("group")
    expect(nav.getAttribute("aria-label")).toBe("カテゴリ")
    expect(items()[0].getAttribute("aria-label")).toBe("かご、17 点")
  })

  it("見出しの id を aria-labelledby で渡すと、列が group になってその見出しで名前が付く", async () => {
    await mount(
      <div>
        <h2 id="cat-heading">カテゴリ</h2>
        <CategoryNav aria-labelledby="cat-heading" items={[{ name: "かご", imageUrl: PX, onClick: () => {} }]} />
      </div>,
    )
    const nav = container!.querySelector<HTMLElement>('[data-slot="category-nav"]')!
    expect(nav.getAttribute("role")).toBe("group")
    expect(nav.getAttribute("aria-labelledby")).toBe("cat-heading")
    expect(nav.hasAttribute("aria-label")).toBe(false)
  })

  it("列の名前を渡さないときは role も aria-label も付けない（従来どおり）", async () => {
    await mount(<CategoryNav items={[{ name: "かご", imageUrl: PX, onClick: () => {} }]} />)
    const nav = container!.querySelector<HTMLElement>('[data-slot="category-nav"]')!
    expect(nav.hasAttribute("role")).toBe(false)
    expect(nav.hasAttribute("aria-label")).toBe(false)
    expect(items()[0].hasAttribute("aria-label")).toBe(false)
  })
})

describe("CategoryNav: 名前を切らない（#1042）", () => {
  it("2 行に収まらない名前も全文が見える（縦に切れない）", async () => {
    await mount(
      <CategoryNav
        items={[
          { name: "カラーボックス・収納棚", imageUrl: PX, href: "/c/box" },
          { name: "かご", imageUrl: PX, onClick: () => {} },
        ]}
      />,
    )
    const label = Array.from(container!.querySelectorAll<HTMLElement>("span")).find((s) => s.textContent === "カラーボックス・収納棚")!
    // 前提: この名前は 56px の幅で 3 行以上になる（2 行に収まると、旧実装でも通る空のテストになる）
    const lineHeight = Number.parseFloat(getComputedStyle(label).lineHeight)
    expect(label.scrollHeight).toBeGreaterThan(2 * lineHeight + 1)
    expect(label.scrollHeight).toBeLessThanOrEqual(label.clientHeight + 1)
    expect(getComputedStyle(label).webkitLineClamp === "none" || getComputedStyle(label).webkitLineClamp === "").toBe(true)
  })

  it("区切りの無い長い英単語も項目の幅からはみ出さない", async () => {
    await mount(<CategoryNav items={[{ name: "Accessories", imageUrl: PX, onClick: () => {} }]} />)
    const label = Array.from(container!.querySelectorAll<HTMLElement>("span")).find((s) => s.textContent === "Accessories")!
    // 幅の中で語を折る指定があること（語が 56px に収まる書体でも、指定が外れたら気付けるように）
    expect(getComputedStyle(label).overflowWrap).toBe("break-word")
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth + 1)
  })

  it("短い名前の項目の幅・高さは従来と同じ（名前の欄 56px・1 行）", async () => {
    await mount(<CategoryNav items={[{ name: "かご", imageUrl: PX, onClick: () => {} }]} />)
    const label = Array.from(container!.querySelectorAll<HTMLElement>("span")).find((s) => s.textContent === "かご")!
    expect(label.getBoundingClientRect().width).toBe(56)
    const lineHeight = Number.parseFloat(getComputedStyle(label).lineHeight)
    expect(label.getBoundingClientRect().height).toBeLessThanOrEqual(lineHeight + 0.5)
  })
})
