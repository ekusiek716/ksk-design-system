// @vitest-environment jsdom
/**
 * ScrollRow（issue #1076）: 端の判定・送りボタンの出し分け・末尾でのフォーカス移動・
 * 動きを減らす設定・読み上げ名・ref の合成・Tab の停止。
 * 実際の寸法・スナップ・hover の出し分け・輪郭は __tests__/browser/scroll-row.test.tsx と story の play で確かめる。
 */
import * as React from "react"
import { act } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, onTestFinished, vi } from "vitest"
import * as PublicApi from "../src/index"
import { ScrollRow, ScrollRowItem } from "../src/components/patterns/scroll-row"
import { KskLabelsProvider } from "../src/components/ui/ksk-labels"
import { flush, mount, stubDisplayPreferences, stubDomApis } from "./helpers"

const VIEW = 300

// 1 つのテストで何度 giveLayout しても、差し替え前の関数を呼ぶ
const realGetComputedStyle = window.getComputedStyle.bind(window)

interface Layout {
  view?: number
  card?: number
  gap?: number
  inset?: number
}

/** jsdom はレイアウトしないので、同じ幅のカードが並ぶ列として寸法を持たせる（既定は 1 枚 200px・余白なし）。 */
function giveLayout(row: HTMLElement, { view = VIEW, card = 200, gap = 0, inset = 0 }: Layout = {}) {
  const define = (key: string, get: () => number) => Object.defineProperty(row, key, { configurable: true, get })
  const start = (index: number) => inset + index * (card + gap)
  define("clientWidth", () => view)
  define("scrollWidth", () => Math.max(view, start(row.children.length) - gap + inset))
  // 列は画面の左から 50px の位置にある（列との相対位置で計算していることを確かめるため）
  const rect = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const index = Array.from(row.children).indexOf(this)
    return index < 0 ? new DOMRect(50, 0, view, 80) : new DOMRect(50 + start(index) - row.scrollLeft, 0, card, 80)
  })
  onTestFinished(() => rect.mockRestore())
  const rects = vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
    return [this.getBoundingClientRect()] as unknown as DOMRectList
  })
  onTestFinished(() => rects.mockRestore())
  const computed = vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) => {
    const style = realGetComputedStyle(element, pseudo)
    if (element !== row) return style
    return Object.assign(Object.create(style), {
      direction: "ltr",
      scrollPaddingLeft: `${inset}px`,
      scrollPaddingRight: `${inset}px`,
    })
  })
  onTestFinished(() => computed.mockRestore())
  const scroll = vi.fn()
  row.scrollTo = scroll as unknown as typeof row.scrollTo
  return scroll
}

function scrollTo(row: HTMLElement, left: number) {
  act(() => {
    row.scrollLeft = left
    row.dispatchEvent(new Event("scroll"))
  })
}

const items = (count: number, content: React.ReactNode = "カード") =>
  Array.from({ length: count }, (_, i) => <ScrollRowItem key={i}>{content}</ScrollRowItem>)

function setup(
  children: React.ReactNode = items(4),
  props: { showArrows?: boolean; tabIndex?: number } = {},
  layout?: Layout,
) {
  const { resize } = stubDomApis()
  const element = (next: React.ReactNode, nextProps = props) => (
    <ScrollRow aria-label="おすすめ" {...nextProps}>
      {next}
    </ScrollRow>
  )
  const view = mount(element(children))
  const row = view.host.querySelector<HTMLElement>('[data-slot="scroll-row-content"]')!
  const scroll = giveLayout(row, layout)
  resize.trigger(row)
  return {
    view,
    row,
    resize,
    scroll,
    rerender: (next: React.ReactNode, nextProps = props) => view.render(element(next, nextProps)),
    button: (name: string) => view.host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`),
  }
}

describe("ScrollRow の端の判定と送りボタン", () => {
  it("送れる方向が残っているときだけ、その向きのボタンを出す", () => {
    const { row, button } = setup()
    expect(button("前へ")).toBeNull()
    expect(button("次へ")).not.toBeNull()

    scrollTo(row, 200)
    expect(button("前へ")).not.toBeNull()
    expect(button("次へ")).not.toBeNull()

    scrollTo(row, 500)
    expect(button("前へ")).not.toBeNull()
    expect(button("次へ")).toBeNull()
  })

  it("はみ出さない列と showArrows={false} ではボタンを出さない", () => {
    expect(setup(items(1)).view.host.querySelector("button")).toBeNull()
    expect(setup(items(4), { showArrows: false }).view.host.querySelector("button")).toBeNull()
  })

  it("子が増減すると判定し直し、増えた子も大きさの観測に加える", async () => {
    const { row, resize, rerender, button } = setup(items(1))
    expect(button("次へ")).toBeNull()

    rerender(items(4))
    await flush()
    expect(button("次へ")).not.toBeNull()
    expect(resize.observed()).toEqual(expect.arrayContaining([row, ...Array.from(row.children)]))

    rerender(items(1))
    await flush()
    expect(button("次へ")).toBeNull()
  })

  it("ScrollRow を再描画しない子の増加も拾う", async () => {
    let add = () => {}
    function Growing() {
      const [count, setCount] = React.useState(1)
      add = () => setCount(4)
      return <>{items(count)}</>
    }
    const { button } = setup(<Growing />)
    expect(button("次へ")).toBeNull()
    await act(async () => add())
    expect(button("次へ")).not.toBeNull()
  })

  it("次へ: まだ全体が見えていない最初のカードを、余白の内側の先頭へ送る", () => {
    // 4 枚目（532〜692px）が右端の 640px で切れている
    const { row, scroll, button } = setup(items(12), {}, { view: 640, card: 160, gap: 12, inset: 16 })
    act(() => button("次へ")!.click())
    expect(scroll).toHaveBeenLastCalledWith({ left: 3 * 172, behavior: "smooth" })

    // 1px 以内のはみ出しは全体が見えている扱い（4 枚目の右端が 641px）
    scrollTo(row, 51)
    act(() => button("次へ")!.click())
    expect(scroll).toHaveBeenLastCalledWith({ left: 4 * 172, behavior: "smooth" })
  })

  it("次へ: 隠れているのが末尾の余白だけなら末尾まで送る", () => {
    const { row, scroll, button } = setup(items(4), {}, { view: 300, card: 200, inset: 16 })
    scrollTo(row, 832 - 300 - 10)
    act(() => button("次へ")!.click())
    expect(scroll).toHaveBeenLastCalledWith({ left: 832 - 300, behavior: "smooth" })
  })

  it("前へ: 左で切れているカードが全体表示のまま入る、最も左のカードを先頭へ送る", () => {
    const { row, scroll, button } = setup(items(12), {}, { view: 640, card: 160, gap: 12, inset: 16 })
    // 7 枚目が先頭。6 枚目（右端 4px）を入れたまま先頭にできるのは 4 枚目まで
    scrollTo(row, 6 * 172)
    act(() => button("前へ")!.click())
    expect(scroll).toHaveBeenLastCalledWith({ left: 3 * 172, behavior: "smooth" })

    scrollTo(row, 10)
    act(() => button("前へ")!.click())
    expect(scroll).toHaveBeenLastCalledWith({ left: 0, behavior: "smooth" })
    scrollTo(row, 172)
    act(() => button("前へ")!.click())
    expect(scroll).toHaveBeenLastCalledWith({ left: 0, behavior: "smooth" })
  })

  it("表示幅より広いカードでも必ず進み・戻り、中身を飛ばさない", () => {
    const view = 300
    const { row, scroll, button } = setup(items(3), {}, { view, card: 700, gap: 12, inset: 16 })
    const walk = (name: string) => {
      const stops = [row.scrollLeft]
      while (button(name)) {
        act(() => button(name)!.click())
        const { left } = scroll.mock.lastCall![0]
        const next = Math.min(Math.max(left, 0), row.scrollWidth - view)
        expect(Math.abs(next - stops.at(-1)!)).toBeGreaterThan(1)
        expect(Math.abs(next - stops.at(-1)!)).toBeLessThanOrEqual(view)
        scrollTo(row, next)
        stops.push(next)
        expect(stops.length).toBeLessThan(20)
      }
      return stops
    }
    expect(walk("次へ").at(-1)).toBe(row.scrollWidth - view)
    expect(walk("前へ").at(-1)).toBe(0)
  })

  it("動きを減らす設定では behavior が auto になる", () => {
    const { scroll, button } = setup()
    stubDisplayPreferences({ reducedMotion: true })
    act(() => button("次へ")!.click())
    expect(scroll).toHaveBeenLastCalledWith({ left: 200, behavior: "auto" })
  })
})

describe("ScrollRow のフォーカス", () => {
  it("末尾で消える「次へ」にフォーカスがあれば列へ移す（先頭の「前へ」も同じ）", () => {
    const { row, button } = setup()
    const focus = vi.spyOn(row, "focus")
    button("次へ")!.focus()
    scrollTo(row, 500)
    expect(button("次へ")).toBeNull()
    expect(document.activeElement).toBe(row)
    expect(focus).toHaveBeenCalledWith({ preventScroll: true })

    button("前へ")!.focus()
    scrollTo(row, 0)
    expect(document.activeElement).toBe(row)
  })

  it("ボタン以外にあるフォーカスは動かさない", () => {
    const { row } = setup(items(4, <a href="#x">見る</a>))
    const link = row.querySelector("a")!
    link.focus()
    scrollTo(row, 500)
    expect(document.activeElement).toBe(link)
  })

  it("押せるものが無くはみ出す列だけ、列自身が Tab で止まる", async () => {
    expect(setup(items(4)).row.tabIndex).toBe(0)
    expect(setup(items(1)).row.tabIndex).toBe(-1)
    expect(setup(items(4, <a href="#x">見る</a>)).row.tabIndex).toBe(-1)
    expect(setup(items(4, <button disabled>見る</button>)).row.tabIndex).toBe(0)

    const { row, rerender } = setup(items(4))
    rerender(items(4, <button>見る</button>))
    await flush()
    expect(row.tabIndex).toBe(-1)
  })

  it("スクロールのたびにはカードの中を調べ直さない", () => {
    const { row } = setup(items(4, <a href="#x">見る</a>))
    const query = vi.spyOn(row, "querySelectorAll")
    scrollTo(row, 100)
    scrollTo(row, 200)
    scrollTo(row, 500)
    expect(query).not.toHaveBeenCalled()
  })

  it("tabIndex を渡せばそちらが優先される", () => {
    expect(setup(items(4), { tabIndex: -1 }).row.tabIndex).toBe(-1)
  })
})

describe("ScrollRow の属性", () => {
  it("ul > li のリストとして描き、aria-label / aria-labelledby と残りの属性を ul に付ける", () => {
    stubDomApis()
    const { host } = mount(
      <ScrollRow aria-labelledby="heading" id="row" className="mt-8" style={{ maxWidth: 300 }} contentClassName="px-8 scroll-px-8" itemWidth={160}>
        {items(1)}
      </ScrollRow>,
    )
    const row = host.querySelector("ul")!
    expect(row.getAttribute("aria-labelledby")).toBe("heading")
    expect(row.getAttribute("role")).toBe("list")
    expect(row.id).toBe("row")
    expect(row.className).toContain("px-8 scroll-px-8")
    expect(row.className).not.toMatch(/px-4|mt-8/)
    const root = host.querySelector<HTMLElement>('[data-slot="scroll-row"]')!
    expect(root).toBe(row.parentElement)
    expect(root.className).toContain("relative min-w-0 mt-8")
    expect(root.style.maxWidth).toBe("300px")
    expect(row.style.maxWidth).toBe("")
    expect(row.style.getPropertyValue("--scroll-row-item-width")).toBe("160px")
    expect(row.children[0].tagName).toBe("LI")
    expect(setup().row.getAttribute("aria-label")).toBe("おすすめ")
  })

  it("ScrollRowItem の className の幅が itemWidth より優先される", () => {
    stubDomApis()
    const { host } = mount(
      <ScrollRow aria-label="a" itemWidth="46%">
        <ScrollRowItem className="w-[60%]">a</ScrollRowItem>
      </ScrollRow>,
    )
    const item = host.querySelector("li")!
    expect(item.className).toContain("w-[60%]")
    expect(item.className).not.toContain("--scroll-row-item-width")
  })

  it("ref は ul に届き、コールバック ref の後始末も呼ばれる", () => {
    stubDomApis()
    const cleanup = vi.fn()
    const ref = vi.fn(() => cleanup)
    const view = mount(<ScrollRow aria-label="a" ref={ref}>{items(1)}</ScrollRow>)
    expect(ref).toHaveBeenCalledExactlyOnceWith(view.host.querySelector("ul"))
    view.unmount()
    expect(cleanup).toHaveBeenCalledTimes(1)
  })

  it("文言は KskLabelsProvider に従う", () => {
    const { resize } = stubDomApis()
    const { host } = mount(
      <KskLabelsProvider locale="en">
        <ScrollRow aria-label="Places">{items(4)}</ScrollRow>
      </KskLabelsProvider>,
    )
    const row = host.querySelector("ul")!
    giveLayout(row)
    resize.trigger(row)
    expect(host.querySelector('button[aria-label="Next"]')).not.toBeNull()
  })

  it("previousLabel / nextLabel は KskLabelsProvider より優先される", () => {
    const { resize } = stubDomApis()
    const { host } = mount(
      <KskLabelsProvider locale="en">
        <ScrollRow aria-label="a" previousLabel="前の場所" nextLabel="次の場所">
          {items(4)}
        </ScrollRow>
      </KskLabelsProvider>,
    )
    const row = host.querySelector("ul")!
    giveLayout(row)
    resize.trigger(row)
    scrollTo(row, 200)
    expect(Array.from(host.querySelectorAll("button"), (button) => button.ariaLabel ?? button.getAttribute("aria-label"))).toEqual([
      "前の場所",
      "次の場所",
    ])
  })

  it("サーバー描画で落ちず、ボタンを含めない。ResizeObserver の無い環境でも動く", () => {
    const html = renderToString(<ScrollRow aria-label="a">{items(4)}</ScrollRow>)
    expect(html).toContain('data-slot="scroll-row"')
    expect(html).not.toContain("<button")
    expect(() => mount(<ScrollRow aria-label="a">{items(4)}</ScrollRow>)).not.toThrow()
  })

  it("package root から公開する", () => {
    expect(PublicApi.ScrollRow).toBe(ScrollRow)
    expect(PublicApi.ScrollRowItem).toBe(ScrollRowItem)
  })
})
