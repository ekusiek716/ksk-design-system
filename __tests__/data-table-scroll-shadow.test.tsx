/**
 * @vitest-environment jsdom
 *
 * DataTable の横スクロール: 隠れた列がある側の端にだけ影を出す。
 *
 * - 初期（SSR・初回描画）は影なし（サーバーとクライアントで描画が食い違わない）
 * - 右に隠れた列があれば右端、スクロールして左に隠れた分が出れば左端にも影
 * - 全部見えている表には影を出さない
 * - 固定列（sticky）がある側は、固定列の影があるので出さない
 * - 影は装飾（aria-hidden・タップを奪わない）。フェードは reduced-motion で止まる
 */
import * as React from "react"
import { act } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  DataTable,
  type DataTableColumn,
} from "../src/components/patterns/admin/data-table"
import { measureScrollEdges } from "../src/lib/use-scroll-edges"

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined
}

type Row = { id: number; a: string; b: string; c: string }
const rows: Row[] = [{ id: 1, a: "A", b: "B", c: "C" }]
const columns: DataTableColumn<Row>[] = [
  { key: "a", header: "A", width: "sm" },
  { key: "b", header: "B", width: "sm" },
  { key: "c", header: "C", width: "sm" },
]
const getRowId = (row: Row) => row.id

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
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

/** jsdom はレイアウトを持たないので、スクロール要素の寸法・位置を直接差し込む */
function setScroll(el: HTMLElement, m: { scrollWidth: number; clientWidth: number; scrollLeft: number }) {
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: m.scrollWidth })
  Object.defineProperty(el, "clientWidth", { configurable: true, value: m.clientWidth })
  el.scrollLeft = m.scrollLeft
}

function scroller() {
  return container.querySelector<HTMLElement>('[data-slot="data-table"]')!
}
function shadow(side: "left" | "right") {
  return container.querySelector<HTMLElement>(`[data-slot="data-table-scroll-shadow"] [data-side="${side}"]`)!
}
function visible(side: "left" | "right") {
  return shadow(side).getAttribute("data-visible") === "true"
}
function scrollTo(m: { scrollWidth: number; clientWidth: number; scrollLeft: number }) {
  act(() => {
    setScroll(scroller(), m)
    scroller().dispatchEvent(new Event("scroll"))
  })
}

describe("measureScrollEdges", () => {
  const node = (m: { scrollWidth: number; clientWidth: number; scrollLeft: number }, dir = "ltr") => {
    const el = document.createElement("div")
    el.style.direction = dir
    document.body.appendChild(el)
    setScroll(el, m)
    return el
  }

  it("全部見えているなら両側とも false", () => {
    expect(measureScrollEdges(node({ scrollWidth: 300, clientWidth: 300, scrollLeft: 0 }))).toEqual({ left: false, right: false })
  })
  it("端に着いた丸め誤差（1px 以内）は隠れた内容とみなさない", () => {
    expect(measureScrollEdges(node({ scrollWidth: 301, clientWidth: 300, scrollLeft: 0 }))).toEqual({ left: false, right: false })
  })
  it("先頭にいれば右だけ、途中なら両側、末尾なら左だけ", () => {
    expect(measureScrollEdges(node({ scrollWidth: 600, clientWidth: 300, scrollLeft: 0 }))).toEqual({ left: false, right: true })
    expect(measureScrollEdges(node({ scrollWidth: 600, clientWidth: 300, scrollLeft: 100 }))).toEqual({ left: true, right: true })
    expect(measureScrollEdges(node({ scrollWidth: 600, clientWidth: 300, scrollLeft: 300 }))).toEqual({ left: true, right: false })
  })
  it("RTL では読み始め（右端）が起点。scrollLeft は 0 → 負の値", () => {
    expect(measureScrollEdges(node({ scrollWidth: 600, clientWidth: 300, scrollLeft: 0 }, "rtl"))).toEqual({ left: true, right: false })
    expect(measureScrollEdges(node({ scrollWidth: 600, clientWidth: 300, scrollLeft: -300 }, "rtl"))).toEqual({ left: false, right: true })
  })
})

describe("DataTable scroll edge shadow", () => {
  it("SSR の初期描画は影なし・装飾として隠す", () => {
    const html = renderToStaticMarkup(<DataTable rows={rows} columns={columns} getRowId={getRowId} />)
    expect(html).toContain('data-slot="data-table-scroll-shadow"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).toContain('data-side="left" data-visible="false"')
    expect(html).toContain('data-side="right" data-visible="false"')
    // どちらの影も opacity-100 を持たない
    expect(html).not.toContain("opacity-100")
  })

  it("影は装飾: タップを奪わず、フェードは reduced-motion で止まる", () => {
    render(<DataTable rows={rows} columns={columns} getRowId={getRowId} />)
    const frame = container.querySelector('[data-slot="data-table-scroll-shadow"]')!
    expect(frame.getAttribute("aria-hidden")).toBe("true")
    expect(frame.className).toContain("pointer-events-none")
    expect(shadow("left").className).toContain("motion-reduce:transition-none")
    expect(shadow("left").className).toContain("duration-[var(--Motion-Duration-Fast)]")
  })

  it("マウント後、隠れた列が右にあれば右端にだけ影が出る", () => {
    render(<DataTable rows={rows} columns={columns} getRowId={getRowId} />)
    expect(visible("left")).toBe(false)
    expect(visible("right")).toBe(false)
    scrollTo({ scrollWidth: 600, clientWidth: 300, scrollLeft: 0 })
    expect(visible("left")).toBe(false)
    expect(visible("right")).toBe(true)
    expect(shadow("right").className).toContain("opacity-100")
  })

  it("スクロールして左に隠れた分が出たら左端にも、末尾に着いたら右端は消える", () => {
    render(<DataTable rows={rows} columns={columns} getRowId={getRowId} />)
    scrollTo({ scrollWidth: 600, clientWidth: 300, scrollLeft: 120 })
    expect(visible("left")).toBe(true)
    expect(visible("right")).toBe(true)
    scrollTo({ scrollWidth: 600, clientWidth: 300, scrollLeft: 300 })
    expect(visible("left")).toBe(true)
    expect(visible("right")).toBe(false)
  })

  it("全部見えている表には影を出さない", () => {
    render(<DataTable rows={rows} columns={columns} getRowId={getRowId} />)
    scrollTo({ scrollWidth: 300, clientWidth: 300, scrollLeft: 0 })
    expect(visible("left")).toBe(false)
    expect(visible("right")).toBe(false)
  })

  it("固定列がある側には出さない（固定列の影と重ねない）", () => {
    const sticky: DataTableColumn<Row>[] = [
      { key: "a", header: "A", width: "sm", sticky: "left" },
      { key: "b", header: "B", width: "sm" },
      { key: "c", header: "C", width: "sm" },
    ]
    render(<DataTable rows={rows} columns={sticky} getRowId={getRowId} />)
    scrollTo({ scrollWidth: 600, clientWidth: 300, scrollLeft: 120 })
    expect(visible("left")).toBe(false) // 左は固定列の影があるので出さない
    expect(visible("right")).toBe(true)
  })

  it("右固定列がある側にも出さない", () => {
    const sticky: DataTableColumn<Row>[] = [
      { key: "a", header: "A", width: "sm" },
      { key: "b", header: "B", width: "sm" },
      { key: "c", header: "C", width: "sm", sticky: "right" },
    ]
    render(<DataTable rows={rows} columns={sticky} getRowId={getRowId} />)
    scrollTo({ scrollWidth: 600, clientWidth: 300, scrollLeft: 120 })
    expect(visible("left")).toBe(true)
    expect(visible("right")).toBe(false)
  })

  it("frameClassName は外枠に、className は内側のスクロール要素に付く（配置と縦スクロールを分けて指定できる）", () => {
    render(<DataTable className="max-h-64" frameClassName="flex-1 hidden md:block" rows={rows} columns={columns} getRowId={getRowId} />)
    const frame = container.querySelector<HTMLElement>('[data-slot="data-table-frame"]')!
    expect(frame.className).toContain("flex-1")
    expect(frame.className).toContain("hidden")
    expect(scroller().parentElement).toBe(frame)
    expect(scroller().className).toContain("max-h-64")
    expect(scroller().className).not.toContain("flex-1")
  })

  it("padding-left を持つだけの sticky 要素は固定列とみなさない（左端の影は出る）", () => {
    render(
      <DataTable>
        <table>
          <thead>
            <tr>
              <th className="sticky top-0" style={{ paddingLeft: 16 }}>
                A
              </th>
            </tr>
          </thead>
        </table>
      </DataTable>
    )
    scrollTo({ scrollWidth: 600, clientWidth: 300, scrollLeft: 120 })
    expect(visible("left")).toBe(true)
  })

  it("consumer の ref はスクロール要素に届き、className もそのまま付く", () => {
    const ref = React.createRef<HTMLDivElement>()
    render(<DataTable ref={ref} className="max-h-64" rows={rows} columns={columns} getRowId={getRowId} />)
    expect(ref.current).toBe(scroller())
    expect(scroller().className).toContain("max-h-64")
    expect(scroller().className).toContain("overflow-x-auto")
  })
})
