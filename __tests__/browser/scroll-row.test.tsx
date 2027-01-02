import { afterEach, describe, expect, it } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { cdp, page, userEvent } from "vitest/browser"
import { ScrollRow, ScrollRowItem } from "@/components/patterns/scroll-row"
import "@/index.css"

/**
 * ScrollRow（issue #1076）の寸法・スナップ・フォーカスの輪郭を実ブラウザで固定する。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  await cdp().send("Emulation.setEmulatedMedia", { features: [] })
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
})

async function mount(
  props: Partial<React.ComponentProps<typeof ScrollRow>> = {},
  {
    width = 400,
    count = 6,
    itemClassName,
    content,
    extra,
  }: { width?: number; count?: number; itemClassName?: string; content?: React.ReactNode; extra?: React.ReactNode } = {},
) {
  await page.viewport(Math.max(600, width + 60), 800)
  container = document.createElement("div")
  container.style.width = `${width}px`
  // 列が画面の左端に無い・親が縦の flex という、実際の画面に近い置き方にする
  container.style.cssText += "; margin-left: 50px; display: flex; flex-direction: column"
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(
      <ScrollRow aria-label="列" itemWidth="50%" {...props}>
        {Array.from({ length: count }, (_, i) => (
          <ScrollRowItem key={i} className={itemClassName}>
            {content ?? <div style={{ height: 80 }}>カード {i + 1}</div>}
          </ScrollRowItem>
        ))}
        {extra}
      </ScrollRow>,
    )
  })
  const row = container.querySelector<HTMLUListElement>("ul")!
  const left = (index: number) =>
    row.children[index].getBoundingClientRect().left - row.getBoundingClientRect().left
  return { row, left }
}

/**
 * このブラウザが hover できる端末として動いているか。
 * 手元の macOS の chromium は当たるが、CI（Linux・ヘッドレス）の chromium はポインタの機器が無く当たらない
 * （起動時の --blink-settings でも変えられなかった）。どちらでも同じ結果になるよう、下の 2 つで吸収する。
 */
const canHover = () => window.matchMedia("(hover: hover)").matches

/**
 * 送りボタンは hover できる端末にだけ出る（`hidden [@media(hover:hover)]:inline-flex`）。
 * ボタンの位置を測るテストは、hover できない環境でも測れるよう、その環境でだけ display を出す。
 * 出し分けそのものは「hover できる端末だけに見える」で確かめる。
 */
function showArrowsForMeasuring() {
  if (canHover()) return
  const style = document.createElement("style")
  style.textContent = '[data-slot="scroll-row"] > button { display: inline-flex !important }'
  container!.appendChild(style)
}

/** 位置が 5 フレーム続けて変わらなくなるまで待つ */
async function settle(row: HTMLElement) {
  let previous = NaN
  for (let still = 0; still < 5; ) {
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    })
    still = row.scrollLeft === previous ? still + 1 : 0
    previous = row.scrollLeft
  }
}

describe("ScrollRow の寸法", () => {
  it("% の幅は左右の余白を除いた幅に対する割合で、間隔は 12px", async () => {
    const { row, left } = await mount()
    expect(row.children[0].getBoundingClientRect().width).toBe((400 - 32) / 2)
    expect(left(0)).toBe(16)
    expect(left(1) - left(0)).toBe(184 + 12)
  })

  it.each([
    ["none", 0],
    ["tight", 16],
    ["default", 24],
    ["fluid", 24], // 600px の 4vw
  ] as const)("gutter=%s は左右の余白・末尾の余白・スナップ位置が %dpx でそろう", async (gutter, px) => {
    const { row, left } = await mount({ gutter, snap: "mandatory" })
    expect(left(0)).toBe(px)
    row.scrollLeft = left(2) - px + 20
    await settle(row)
    expect(left(2)).toBeCloseTo(px, 0)

    row.scrollLeft = row.scrollWidth
    await settle(row)
    const end = row.getBoundingClientRect().right - row.lastElementChild!.getBoundingClientRect().right
    expect(end).toBeCloseTo(px, 0)
  })

  it.each([["sm", 8], ["lg", 16]] as const)("gap=%s は %dpx", async (gap, px) => {
    const { left } = await mount({ gap, itemWidth: 160 })
    expect(left(1) - left(0)).toBe(160 + px)
  })

  it("ScrollRowItem の className の幅が itemWidth より優先される", async () => {
    const { row } = await mount({ itemWidth: 160 }, { itemClassName: "w-[75%]" })
    expect(row.children[0].getBoundingClientRect().width).toBe((400 - 32) * 0.75)
  })

  it("snap の 3 つの値と、スクロールバー・overscroll の指定が効く", async () => {
    const { row } = await mount()
    const style = getComputedStyle(row)
    expect(style.scrollSnapType).toBe("x")
    expect(style.overscrollBehaviorX).toBe("contain")
    expect(style.scrollbarWidth).toBe("none")
    act(() => root!.unmount())
    container!.remove()
    expect(getComputedStyle((await mount({ snap: "mandatory" })).row).scrollSnapType).toBe("x mandatory")
    act(() => root!.unmount())
    container!.remove()
    expect(getComputedStyle((await mount({ snap: "none" })).row).scrollSnapType).toBe("none")
  })
})

describe("ScrollRow の送りボタン", () => {
  const press = async (row: HTMLElement, name: string) => {
    const button = container!.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!
    await act(async () => button.click())
    await settle(row)
  }

  it.each(["proximity", "mandatory", "none"] as const)(
    "snap=%s: 右端で切れていたカードが先頭に来て、前へで左のカードが全体表示になる",
    async (snap) => {
      const { row, left } = await mount({ snap, itemWidth: 160 }, { width: 640, count: 12 })
      // 押す前: 4 枚目は 160px のうち 108px だけ見えている
      expect(left(3)).toBe(532)
      await press(row, "次へ")
      expect(left(3)).toBeCloseTo(16, 0)
      expect(left(2) + 160).toBeLessThan(16)

      await press(row, "次へ")
      expect(left(6)).toBeCloseTo(16, 0)
      await press(row, "前へ")
      expect(left(3)).toBeCloseTo(16, 0)
      expect(left(5)).toBeGreaterThanOrEqual(0)
      expect(left(5) + 160).toBeLessThanOrEqual(640)
      await press(row, "前へ")
      expect(row.scrollLeft).toBe(0)
    },
  )

  it.each([
    ["hidden 属性", <ScrollRowItem key="extra" hidden>非表示</ScrollRowItem>],
    ["display: none の class", <ScrollRowItem key="extra" className="hidden">非表示</ScrollRowItem>],
  ])("描画されないカード（%s）があっても、送る先は変わらない", async (_, extra) => {
    const { row, left } = await mount({ snap: "none", itemWidth: 160 }, { width: 640, count: 12, extra })
    row.scrollLeft = 1032
    await settle(row)
    await press(row, "前へ")
    expect(row.scrollLeft).toBe(516)
    expect(left(5)).toBeGreaterThanOrEqual(0)
    await press(row, "次へ")
    expect(row.scrollLeft).toBe(1032)
  })

  it.each(["", "mt-8", "-mx-4", "max-w-64 mx-auto"])(
    'className="%s" を付けても、ボタンは列の縦中央・端から 8px にある',
    async (className) => {
      const { row } = await mount({ className, itemWidth: 160, snap: "none" })
      showArrowsForMeasuring()
      row.scrollLeft = 100
      await settle(row)
      const box = row.getBoundingClientRect()
      const previous = container!.querySelector('button[aria-label="前へ"]')!.getBoundingClientRect()
      const next = container!.querySelector('button[aria-label="次へ"]')!.getBoundingClientRect()
      expect(previous.left - box.left).toBe(8)
      expect(box.right - next.right).toBe(8)
      for (const button of [previous, next]) {
        expect(button.top + button.height / 2).toBeCloseTo(box.top + box.height / 2, 0)
      }
      const width = { "-mx-4": 432, "max-w-64 mx-auto": 256 }[className] ?? 400
      expect(box.width).toBe(width)
    },
  )

  it('className="hidden" で列もボタンも消える', async () => {
    await mount({ className: "hidden" })
    expect(container!.getBoundingClientRect().height).toBe(0)
    for (const element of container!.querySelectorAll("*")) expect(element.getClientRects()).toHaveLength(0)
  })

  it.each([
    ["proximity", 700],
    ["mandatory", 700],
    ["none", 700],
    ["proximity", 390],
    ["mandatory", 390],
    ["none", 390],
  ] as const)(
    "snap=%s: 表示幅（余白を除いて 368px）より広い %dpx のカードでも、次へで末尾・前へで先頭まで着く",
    async (snap, itemWidth) => {
      const { row } = await mount({ snap, itemWidth }, { count: 3, itemClassName: "max-w-none" })
      for (const [name, end] of [["次へ", row.scrollWidth - row.clientWidth], ["前へ", 0]] as const) {
        for (let presses = 0; container!.querySelector(`button[aria-label="${name}"]`); presses++) {
          expect(presses).toBeLessThan(15)
          const before = row.scrollLeft
          await press(row, name)
          expect(Math.sign(row.scrollLeft - before)).toBe(name === "次へ" ? 1 : -1)
        }
        expect(Math.abs(row.scrollLeft - end)).toBeLessThanOrEqual(1)
      }
    },
    20_000,
  )

  it("hover できる端末だけに見える", async () => {
    await mount()
    const next = () => container!.querySelector('button[aria-label="次へ"]')!
    // hover できる環境（手元の macOS など）では、まず見えていることを確かめる。
    // hover できない環境（CI の Linux）は初めから hover: none なので、下の「見えない」側だけを確かめる
    if (canHover()) expect(getComputedStyle(next()).display).not.toBe("none")
    // setEmulatedMedia は hover を切り替えられないので、タッチ端末の模擬で hover: none にする
    await cdp().send("Emulation.setTouchEmulationEnabled", { enabled: true })
    try {
      await expect.poll(() => window.matchMedia("(hover: hover)").matches).toBe(false)
      expect(getComputedStyle(next()).display).toBe("none")
    } finally {
      await cdp().send("Emulation.setTouchEmulationEnabled", { enabled: false })
    }
  })
})

describe("ScrollRow のキーボードとフォーカスの輪郭", () => {
  it("押せるものが無い列は Tab で止まり、右矢印で送れる", async () => {
    const { row } = await mount({ showArrows: false })
    await userEvent.tab()
    expect(document.activeElement).toBe(row)
    await userEvent.keyboard("{ArrowRight}")
    await settle(row)
    expect(row.scrollLeft).toBeGreaterThan(0)
  })

  const invisible = (className: string) => <button className={className}>操作</button>

  it.each([
    ["visibility: hidden のボタンだけ", invisible("invisible"), 0],
    ["inert の中のボタンだけ", <div key="i" inert>{invisible("")}</div>, 0],
    ["contenteditable=false だけ", <div key="f" contentEditable={false}>文</div>, 0],
    ["見えるボタンがある", invisible(""), -1],
    ["編集領域がある", <div key="e" contentEditable suppressContentEditableWarning>文</div>, -1],
  ])("%s の列は、ul の tabIndex が正しい", async (_, content, tabIndex) => {
    const { row } = await mount({ showArrows: false }, { content })
    expect(row.tabIndex).toBe(tabIndex)
    // 実際の Tab の停止先とも一致する（列自身か、カードの中か）
    await userEvent.tab()
    expect(document.activeElement === row).toBe(tabIndex === 0)
    expect(row.contains(document.activeElement)).toBe(true)
  })

  it.each(["", "transition-[visibility] duration-[var(--Motion-Duration-Base)]"])(
    "hover の間だけ見えるボタンは、hover 中に調べ直しても離れれば列が Tab で止まる（%s）",
    async (transition) => {
      const { row } = await mount(
        { showArrows: false },
        // Tailwind の group-hover: は @media (hover: hover) の中に出力され、hover できない環境（CI の Linux）では
        // 効かない。同じ「カードに hover している間だけ見える」を、環境によらない :hover の指定で作る
        { itemClassName: "group", content: invisible(`invisible [.group:hover_&]:visible ${transition}`) },
      )
      expect(row.tabIndex).toBe(0)
      await userEvent.hover(row.children[0])
      await expect.poll(() => getComputedStyle(row.querySelector("button")!).visibility).toBe("visible")
      await act(async () => row.children[0].setAttribute("class", `${row.children[0].className} x`))
      expect(row.tabIndex).toBe(-1)
      await act(async () => userEvent.unhover(row.children[0]))
      await expect.poll(() => row.tabIndex).toBe(0)
    },
  )

  it.each(["none", "active"])("forced-colors: %s で、列の内側に輪郭が出る", async (value) => {
    await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value }] })
    const { row } = await mount({ showArrows: false })
    await userEvent.tab()
    expect(document.activeElement).toBe(row)
    const style = getComputedStyle(row)
    expect(style.outlineStyle).toBe("solid")
    expect(style.outlineWidth).toBe("3px")
    expect(style.outlineOffset).toBe("-3px")
  })
})
