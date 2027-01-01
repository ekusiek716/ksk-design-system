import { afterEach, describe, expect, it } from "vitest"
import { createPortal } from "react-dom"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { cdp, page, userEvent } from "vitest/browser"
import { ScrollRow, ScrollRowItem } from "@/components/patterns/scroll-row"
import "@/index.css"

/**
 * ScrollRow（#1084）の続き（issue #1076 の依頼の「動き」）を実ブラウザ（chromium）で確かめる。
 *
 * 1. 置き換え元（aikoibito の `apps/web/components/CardRow.tsx` / `CardRow.module.css`、`origin/main@0e3f6ae`・
 *    2027-01-02 取得）を `ReferenceCardRow` にそのまま写し、MatchHome（16px・46%・proximity）と
 *    SceneBand（18px・mandatory・min(300px, …)）の使い方で、カードの位置・幅と列の高さが幅 320 / 390 / 768 / 1280 で
 *    一致することを測る（送りボタンは置き換え元と形が違うので比べない。違いは PR に書いた）。
 * 2. キーボード: Tab / Shift+Tab で一部しか見えていないカードへ進むと、全部見える所まで送る（Chrome は送らない）。
 *    「次へ」が末尾で消えるときのフォーカスは、見えている先頭のカードへ（列へ移すと次の Tab で先頭へ戻る）。
 *    Home / End。マウスで押したときは動かさない。
 * 3. 右から左の文: 「次へ」は左（読み進める側）に出て左へ送り、「前へ」は右に出る。
 * 4. 札 0 / 1 / 50 枚・文字 200%。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined
let style: HTMLStyleElement | undefined

afterEach(async () => {
  await cdp().send("Emulation.setEmulatedMedia", { features: [] })
  if (root) act(() => root!.unmount())
  container?.remove()
  style?.remove()
  document.documentElement.style.fontSize = ""
  root = undefined
  container = undefined
  style = undefined
})

async function mount(node: React.ReactElement, width = 390, height = 900) {
  await page.viewport(width, height)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
  await nextFrames(3)
}

async function nextFrames(count = 1) {
  for (let i = 0; i < count; i++) {
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    })
  }
}

async function reduceMotion() {
  await cdp().send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  })
}

/** 滑らかな送りが止まる（150ms の間 scrollLeft が変わらない）まで待つ。 */
async function waitForScrollEnd(node: HTMLElement) {
  let last = node.scrollLeft
  let stableSince = performance.now()
  const deadline = stableSince + 3000
  while (performance.now() < deadline) {
    await nextFrames(1)
    if (node.scrollLeft !== last) {
      last = node.scrollLeft
      stableSince = performance.now()
    } else if (performance.now() - stableSince >= 150) {
      return
    }
  }
}

/** カードの中身。置き換え元と ScrollRow で同じ要素（相手カードと同じ 176:220 の絵 + 名前）。 */
function cardBody(i: number) {
  return (
    <button
      type="button"
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 8,
        width: "100%",
        padding: 0,
        border: 0,
        background: "transparent",
        textAlign: "left",
      }}
    >
      <span style={{ display: "block", width: "100%", aspectRatio: "176 / 220" }} />
      <span>札{i + 1}</span>
    </button>
  )
}

function items(count: number) {
  return Array.from({ length: count }, (_, i) => <ScrollRowItem key={i}>{cardBody(i)}</ScrollRowItem>)
}

// ── 置き換え元（aikoibito CardRow）の写し ────────────────────────────────
const REFERENCE_CSS = `
.ref-wrap { --row-gutter: 16px; position: relative; }
.ref-row {
  display: flex; gap: 12px; margin: -4px 0; padding: 4px var(--row-gutter); list-style: none;
  overflow-x: auto; overscroll-behavior-x: contain; scroll-padding-inline: var(--row-gutter);
  scroll-snap-type: x proximity; scrollbar-width: none;
}
.ref-row::-webkit-scrollbar { display: none; }
.ref-row > li { flex: 0 0 46%; min-width: 0; scroll-snap-align: start; }
.ref-band .ref-row { --row-gutter: 18px; scroll-snap-type: x mandatory; }
.ref-band .ref-row > li { flex-basis: min(300px, (100% + 36px) * .56); }
`

type Usage = "match-home" | "scene-band"

function Pair({ usage }: { usage: Usage }) {
  const scene = usage === "scene-band"
  return (
    <div>
      <section className={scene ? "ref-band" : undefined}>
        <div className="ref-wrap" data-testid="reference">
          <ul className="ref-row" aria-label="置き換え元">
            {Array.from({ length: 8 }, (_, i) => (
              <li key={i}>{cardBody(i)}</li>
            ))}
          </ul>
        </div>
      </section>
      <div data-testid="ds">
        {scene ? (
          <ScrollRow
            aria-label="ScrollRow"
            snap="mandatory"
            contentClassName="px-[18px] scroll-px-[18px]"
            itemWidth="min(300px, (100% + 36px) * .56)"
          >
            {items(8)}
          </ScrollRow>
        ) : (
          <ScrollRow aria-label="ScrollRow" itemWidth="46%">
            {items(8)}
          </ScrollRow>
        )}
      </div>
    </div>
  )
}

function layout(wrapper: HTMLElement) {
  const list = wrapper.querySelector("ul")!
  const base = wrapper.getBoundingClientRect()
  const rel = (r: DOMRect) => ({ x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height })
  const computed = getComputedStyle(list)
  const item = getComputedStyle(list.firstElementChild!)
  return {
    wrapper: { w: base.width, h: base.height },
    list: rel(list.getBoundingClientRect()),
    scrollWidth: list.scrollWidth,
    items: Array.from(list.children).map((li) => rel(li.getBoundingClientRect())),
    styles: [
      computed.scrollbarWidth,
      computed.scrollSnapType,
      computed.scrollPaddingLeft,
      computed.scrollPaddingRight,
      computed.overscrollBehaviorX,
      item.scrollSnapAlign,
      item.flexShrink,
    ].join(" / "),
  }
}

function expectClose(actual: unknown, expected: unknown, path = "") {
  if (typeof expected === "number") {
    expect(Math.abs((actual as number) - expected), `${path}: ${actual} vs ${expected}`).toBeLessThanOrEqual(0.5)
    return
  }
  if (typeof expected === "string") {
    expect(actual, path).toBe(expected)
    return
  }
  for (const key of Object.keys(expected as object)) {
    expectClose((actual as Record<string, unknown>)[key], (expected as Record<string, unknown>)[key], `${path}.${key}`)
  }
}

describe("ScrollRow は置き換え元（aikoibito CardRow）と同じ寸法になる", () => {
  for (const usage of ["match-home", "scene-band"] as const) {
    for (const width of [320, 390, 768, 1280]) {
      it(`${usage}・幅 ${width}: カードの位置・幅・列の高さ・スクロールの設定が同じ`, async () => {
        style = document.createElement("style")
        style.textContent = REFERENCE_CSS
        document.head.appendChild(style)
        await mount(<Pair usage={usage} />, width)
        const reference = container!.querySelector<HTMLElement>('[data-testid="reference"]')!
        const ds = container!.querySelector<HTMLElement>('[data-testid="ds"] [data-slot="scroll-row"]')!
        expectClose(layout(ds), layout(reference))
        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
      })
    }
  }
})

function Row({ count, dir, snap }: { count: number; dir?: "rtl"; snap?: "mandatory" }) {
  return (
    <div dir={dir}>
      <button type="button">前のボタン</button>
      <ScrollRow aria-label="列" itemWidth="46%" snap={snap}>
        {items(count)}
      </ScrollRow>
      <button type="button">後のボタン</button>
    </div>
  )
}

function rowNodes() {
  const frame = container!.querySelector<HTMLElement>('[data-slot="scroll-row"]')!
  const list = frame.querySelector<HTMLUListElement>("ul")!
  const next = () => frame.querySelector<HTMLButtonElement>('button[aria-label="次へ"]')
  const previous = () => frame.querySelector<HTMLButtonElement>('button[aria-label="前へ"]')
  return { frame, list, next, previous }
}

/** 要素が列の見えている範囲（左右 1px の誤差）に収まっているか。 */
function fullyVisibleIn(list: HTMLElement, el: Element) {
  const box = list.getBoundingClientRect()
  const rect = el.getBoundingClientRect()
  return rect.left >= box.left - 1 && rect.right <= box.right + 1
}

function focusedItem() {
  return (document.activeElement as HTMLElement | null)?.closest("li") ?? null
}

describe("ScrollRow のキーボード", () => {
  for (const variant of ["ltr", "mandatory", "rtl"] as const) {
    it(`${variant}: Tab / Shift+Tab で一部しか見えていないカードへ進むと、そのカードが全部見える所まで送る`, async () => {
      await mount(
        <Row count={8} dir={variant === "rtl" ? "rtl" : undefined} snap={variant === "mandatory" ? "mandatory" : undefined} />
      )
      const { list } = rowNodes()
      container!.querySelector<HTMLButtonElement>("button")!.focus()
      for (let i = 0; i < 8; i++) {
        await userEvent.tab()
        await waitForScrollEnd(list)
        const item = focusedItem()
        expect(item, `tab ${i + 1}`).not.toBeNull()
        expect(fullyVisibleIn(list, item!), `tab ${i + 1}`).toBe(true)
      }
      for (let i = 0; i < 7; i++) {
        await userEvent.tab({ shift: true })
        await waitForScrollEnd(list)
        const item = focusedItem()
        if (!item) continue // 「前へ」ボタン
        expect(fullyVisibleIn(list, item), `shift+tab ${i + 1}`).toBe(true)
      }
    })
  }

  it("マウスで一部だけ見えているカードを押しても、押している間に列は動かない", async () => {
    await mount(<Row count={8} />)
    const { list } = rowNodes()
    const third = list.children[2].querySelector("button")!
    expect(fullyVisibleIn(list, third)).toBe(false)
    const box = third.getBoundingClientRect()
    const listBox = list.getBoundingClientRect()
    // CDP の座標は一番外のページが基準。テストはその中の iframe で動くので、iframe の位置と縮尺を足す
    const frame = window.frameElement?.getBoundingClientRect()
    const scale = frame ? frame.width / window.innerWidth : 1
    const x = (frame?.left ?? 0) + ((box.left + Math.min(listBox.right, box.right)) / 2) * scale
    const y = (frame?.top ?? 0) + (box.top + 20) * scale
    await cdp().send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 })
    await nextFrames(3)
    expect(document.activeElement).toBe(third)
    expect(list.scrollLeft).toBe(0)
    await cdp().send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 })
    await nextFrames(3)
    expect(list.scrollLeft).toBe(0)
  })

  it("キーボードで「次へ」を押して末尾で消えると、フォーカスは見えている先頭のカードへ移り、次の Tab で先頭へ戻らない", async () => {
    await mount(<Row count={5} />)
    const { list, next } = rowNodes()
    next()!.focus()
    for (let i = 0; i < 6 && next(); i++) {
      await userEvent.keyboard("{Enter}")
      await waitForScrollEnd(list)
      await nextFrames(2)
    }
    expect(next()).toBeNull()
    const item = focusedItem()
    expect(item).not.toBeNull()
    expect(fullyVisibleIn(list, item!)).toBe(true)
    const previousItem = item!.previousElementSibling
    if (previousItem) expect(fullyVisibleIn(list, previousItem)).toBe(false)
    const atEnd = list.scrollLeft
    await userEvent.tab()
    await waitForScrollEnd(list)
    expect(Math.abs(list.scrollLeft - atEnd)).toBeLessThanOrEqual(1)
  })

  it("カードの中で End / Home を押すと、末尾 / 先頭のカードへフォーカスが移り、列もそこまで送る", async () => {
    await mount(<Row count={50} />)
    const { list, next } = rowNodes()
    list.querySelector<HTMLButtonElement>("li button")!.focus()
    await userEvent.keyboard("{End}")
    await waitForScrollEnd(list)
    await nextFrames(2)
    expect(list.lastElementChild!.contains(document.activeElement)).toBe(true)
    expect(fullyVisibleIn(list, list.lastElementChild!)).toBe(true)
    expect(next()).toBeNull()
    await userEvent.keyboard("{Home}")
    await waitForScrollEnd(list)
    await nextFrames(2)
    expect(list.firstElementChild!.contains(document.activeElement)).toBe(true)
    expect(list.scrollLeft).toBeLessThanOrEqual(1)
  })

  it("押せる物の無い列にフォーカスがあるとき、End / Home で端まで送る", async () => {
    await reduceMotion()
    await mount(
      <div>
        <ScrollRow aria-label="列" itemWidth={200}>
          {Array.from({ length: 6 }, (_, i) => (
            <ScrollRowItem key={i}>
              <div style={{ height: 80 }}>お知らせ {i + 1}</div>
            </ScrollRowItem>
          ))}
        </ScrollRow>
      </div>
    )
    const { list } = rowNodes()
    expect(list.tabIndex).toBe(0)
    list.focus()
    await userEvent.keyboard("{End}")
    await nextFrames(2)
    expect(Math.abs(list.scrollLeft - (list.scrollWidth - list.clientWidth))).toBeLessThanOrEqual(1)
    await userEvent.keyboard("{Home}")
    await nextFrames(2)
    expect(list.scrollLeft).toBe(0)
  })

  it("カードの中の入力欄では Home / End を横取りしない", async () => {
    await mount(
      <ScrollRow aria-label="列" itemWidth="46%">
        {Array.from({ length: 6 }, (_, i) => (
          <ScrollRowItem key={i}>
            <input aria-label={`入力 ${i + 1}`} defaultValue="あいうえお" />
          </ScrollRowItem>
        ))}
      </ScrollRow>
    )
    const input = container!.querySelector<HTMLInputElement>("input")!
    input.focus()
    input.setSelectionRange(0, 0)
    await userEvent.keyboard("{End}")
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(input.value.length)
  })
})

describe("ScrollRow の Home / End を横取りしない所", () => {
  it("カードから開いた列の外（portal）で押した Home / End は横取りしない", async () => {
    await mount(
      <ScrollRow aria-label="列" itemWidth="46%">
        {Array.from({ length: 6 }, (_, i) => (
          <ScrollRowItem key={i}>
            {cardBody(i)}
            {i === 2 && createPortal(<button type="button">吹き出しの中</button>, document.body)}
          </ScrollRowItem>
        ))}
      </ScrollRow>
    )
    const outside = Array.from(document.body.querySelectorAll("button")).find((b) => b.textContent === "吹き出しの中")!
    outside.focus()
    let prevented: boolean | undefined
    const record = (event: KeyboardEvent) => {
      prevented = event.defaultPrevented
    }
    window.addEventListener("keydown", record)
    await userEvent.keyboard("{Home}")
    window.removeEventListener("keydown", record)
    expect(document.activeElement).toBe(outside)
    expect(prevented).toBe(false)
  })

  it("カードの中のタブ（role=tablist）・入力欄の Home では横取りしない", async () => {
    await mount(
      <ScrollRow aria-label="列" itemWidth="46%">
        {Array.from({ length: 6 }, (_, i) => (
          <ScrollRowItem key={i}>
            <div role="tablist" aria-label={`タブ ${i + 1}`}>
              <button type="button" role="tab" aria-selected="true">
                一覧 {i + 1}
              </button>
            </div>
            <input aria-label={`入力 ${i + 1}`} defaultValue="あいうえお" />
          </ScrollRowItem>
        ))}
      </ScrollRow>
    )
    const { list } = rowNodes()
    const tab = list.children[3].querySelector<HTMLButtonElement>('[role="tab"]')!
    tab.focus()
    await userEvent.keyboard("{Home}")
    expect(document.activeElement).toBe(tab)
    const input = list.children[3].querySelector<HTMLInputElement>("input")!
    input.focus()
    input.setSelectionRange(3, 3)
    await userEvent.keyboard("{Home}")
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(0)
  })
})

describe("ScrollRow の右から左の文", () => {
  it("「次へ」は左に出て左へ送り、末尾で消える。「前へ」は右に出て戻す", async () => {
    await reduceMotion()
    await mount(<Row count={6} dir="rtl" />)
    const { frame, list, next, previous } = rowNodes()
    expect(previous()).toBeNull()
    const button = next()!
    expect(button).not.toBeNull()
    const frameBox = frame.getBoundingClientRect()
    const buttonBox = button.getBoundingClientRect()
    // 「次へ」は左端（読み進める側）
    expect(buttonBox.left - frameBox.left).toBeLessThan(frameBox.right - buttonBox.right)
    // 1 枚目は右端（余白 16px）に並ぶ
    const first = list.firstElementChild!.getBoundingClientRect()
    expect(Math.round(frameBox.right - first.right)).toBe(16)
    for (let i = 0; i < 6 && next(); i++) {
      const before = list.scrollLeft
      await act(async () => next()!.click())
      await nextFrames(3)
      expect(list.scrollLeft, `press ${i + 1}`).toBeLessThan(before)
      expect(previous()).not.toBeNull()
    }
    expect(next()).toBeNull()
    expect(Math.abs(Math.abs(list.scrollLeft) - (list.scrollWidth - list.clientWidth))).toBeLessThanOrEqual(2)
    const back = previous()!
    const backBox = back.getBoundingClientRect()
    expect(frameBox.right - backBox.right).toBeLessThan(backBox.left - frameBox.left)
    for (let i = 0; i < 6 && previous(); i++) {
      const before = list.scrollLeft
      await act(async () => previous()!.click())
      await nextFrames(3)
      expect(list.scrollLeft, `back ${i + 1}`).toBeGreaterThan(before)
    }
    expect(previous()).toBeNull()
    expect(list.scrollLeft).toBe(0)
  })

  it("押せる物の無い列にフォーカスがあるとき、End で左端（末尾）まで送り、Home で戻す", async () => {
    await reduceMotion()
    await mount(
      <div dir="rtl">
        <ScrollRow aria-label="列" itemWidth={200}>
          {Array.from({ length: 6 }, (_, i) => (
            <ScrollRowItem key={i}>
              <div style={{ height: 80 }}>お知らせ {i + 1}</div>
            </ScrollRowItem>
          ))}
        </ScrollRow>
      </div>
    )
    const { list } = rowNodes()
    list.focus()
    await userEvent.keyboard("{End}")
    await nextFrames(2)
    expect(Math.abs(list.scrollLeft + (list.scrollWidth - list.clientWidth))).toBeLessThanOrEqual(1)
    await userEvent.keyboard("{Home}")
    await nextFrames(2)
    expect(list.scrollLeft).toBe(0)
  })

  it("「次へ」で送ると、送る前に一部しか見えていなかったカードの先頭が、右の余白の位置にそろう", async () => {
    await reduceMotion()
    await mount(<Row count={6} dir="rtl" />)
    const { frame, list, next } = rowNodes()
    const frameBox = frame.getBoundingClientRect()
    const cut = Array.from(list.children).find((li) => !fullyVisibleIn(list, li))!
    await act(async () => next()!.click())
    await nextFrames(3)
    expect(Math.round(frameBox.right - cut.getBoundingClientRect().right)).toBe(16)
  })
})

describe("ScrollRow の札の数と文字の大きさ", () => {
  it("札 0 枚・1 枚では送りボタンを出さず、列は Tab で止まらない", async () => {
    await mount(<Row count={0} />)
    expect(rowNodes().next()).toBeNull()
    expect(rowNodes().list.tabIndex).toBe(-1)
    await act(async () => root!.render(<Row count={1} />))
    await nextFrames(3)
    expect(rowNodes().next()).toBeNull()
    expect(rowNodes().list.tabIndex).toBe(-1)
  })

  it("文字 200%（root 32px）の幅 390 でも、ページは横にはみ出さず、「次へ」で送れる", async () => {
    document.documentElement.style.fontSize = "200%"
    await reduceMotion()
    await mount(<Row count={8} />, 390)
    const { list, next } = rowNodes()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(390)
    const content = list.clientWidth - 2 * parseFloat(getComputedStyle(list).paddingLeft)
    const item = list.firstElementChild!.getBoundingClientRect()
    expect(Math.abs(item.width - content * 0.46)).toBeLessThanOrEqual(0.5)
    await act(async () => next()!.click())
    await nextFrames(3)
    expect(list.scrollLeft).toBeGreaterThan(0)
  })
})
