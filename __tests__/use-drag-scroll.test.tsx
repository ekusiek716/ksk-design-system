/**
 * @vitest-environment jsdom
 *
 * マウスのドラッグでの横送り（opt-in）。守る落とし穴:
 * - 5px 未満の動きはクリック
 * - ドラッグの直後のクリックだけ無効（押した時点で戻す）
 * - 入力欄・ボタン・リンクの上では始めない
 * - portal 経由で伝わったイベントは無視
 * - タッチ・ペン・主ボタン以外は対象外（端末の操作に任せる）
 * - DataTable は既定オフ
 */
import * as React from "react"
import { act } from "react"
import { createPortal } from "react-dom"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DataTable, type DataTableColumn } from "../src/components/patterns/admin/data-table"
import { useDragScroll } from "../src/components/ui/use-drag-scroll"
import * as PublicApi from "../src/index"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  document.body.innerHTML = ""
})

type PointerInit = { x: number; pointerType?: string; button?: number; pointerId?: number; buttons?: number }

function pointer(type: string, { x, pointerType = "mouse", button = 0, pointerId = 1, buttons }: PointerInit) {
  // 押している間（down / move）は主ボタンが押された状態（buttons: 1）、離したあと（up）は 0
  const pressed = buttons ?? (type === "pointerup" || type === "pointercancel" ? 0 : 1)
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, button, buttons: pressed })
  Object.defineProperty(event, "pointerType", { value: pointerType })
  Object.defineProperty(event, "pointerId", { value: pointerId })
  return event
}

function down(target: Element, init: PointerInit) {
  act(() => {
    target.dispatchEvent(pointer("pointerdown", init))
  })
}
function move(init: PointerInit) {
  act(() => {
    window.dispatchEvent(pointer("pointermove", init))
  })
}
function up(init: PointerInit, type = "pointerup") {
  act(() => {
    window.dispatchEvent(pointer(type, init))
  })
}
/** detail: 1 = マウスのクリック、0 = キーボード（Enter / Space）由来 */
function click(target: Element, detail = 1) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, detail })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

/** jsdom はレイアウトしないので、はみ出している状態（scrollWidth > clientWidth）を作る */
function makeOverflowing(el: HTMLElement) {
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: 1000 })
  Object.defineProperty(el, "clientWidth", { configurable: true, value: 300 })
}

function Scroller({
  enabled = true,
  threshold,
  onItemClick,
  onPortalPointerDown,
}: {
  enabled?: boolean
  threshold?: number
  onItemClick?: () => void
  onPortalPointerDown?: () => void
}) {
  const [node, setNode] = React.useState<HTMLDivElement | null>(null)
  useDragScroll(node, { enabled, threshold })
  return (
    <div
      data-testid="scroller"
      ref={(el) => {
        if (el) makeOverflowing(el)
        setNode(el)
      }}
    >
      <div data-testid="plain">セル</div>
      <button data-testid="btn" onClick={onItemClick}>
        ボタン
      </button>
      <input data-testid="input" />
      <a data-testid="link" href="#x">
        リンク
      </a>
      <div role="button" data-testid="role-button">
        ロール
      </div>
      <div data-no-drag-scroll data-testid="opt-out">
        除外
      </div>
      <div data-testid="clickable" onClick={onItemClick}>
        行
      </div>
      {createPortal(
        <div data-testid="portal-content" onPointerDown={onPortalPointerDown}>
          portal
        </div>,
        document.body
      )}
    </div>
  )
}

function setup(props?: React.ComponentProps<typeof Scroller>) {
  act(() => root.render(<Scroller {...props} />))
  const scroller = document.querySelector<HTMLElement>('[data-testid="scroller"]')!
  scroller.scrollLeft = 100
  const get = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
  return { scroller, get }
}

describe("useDragScroll", () => {
  it("マウスのドラッグで scrollLeft が動く（右へ引くと左側が見える）", () => {
    const { scroller, get } = setup()
    down(get("plain"), { x: 200 })
    move({ x: 150 })
    expect(scroller.scrollLeft).toBe(150)
    move({ x: 230 })
    expect(scroller.scrollLeft).toBe(70)
    up({ x: 230 })
    move({ x: 100 })
    expect(scroller.scrollLeft).toBe(70)
  })

  it("5px 未満の動きはドラッグではなくクリック（scrollLeft は動かず、クリックも通る）", () => {
    const onItemClick = vi.fn()
    const { scroller, get } = setup({ onItemClick })
    down(get("clickable"), { x: 200 })
    move({ x: 197 })
    expect(scroller.scrollLeft).toBe(100)
    expect(scroller.getAttribute("data-dragging")).toBeNull()
    up({ x: 197 })
    click(get("clickable"))
    expect(onItemClick).toHaveBeenCalledTimes(1)
  })

  it("ちょうど 5px からドラッグが始まる", () => {
    const { scroller, get } = setup()
    down(get("plain"), { x: 200 })
    move({ x: 196 })
    expect(scroller.scrollLeft).toBe(100)
    move({ x: 195 })
    expect(scroller.scrollLeft).toBe(105)
  })

  it("threshold を差し替えられる", () => {
    const { scroller, get } = setup({ threshold: 20 })
    down(get("plain"), { x: 200 })
    move({ x: 185 })
    expect(scroller.scrollLeft).toBe(100)
    move({ x: 175 })
    expect(scroller.scrollLeft).toBe(125)
  })

  it("ドラッグの直後のクリックだけ無効。その次のクリックは通る", () => {
    const onItemClick = vi.fn()
    const { get } = setup({ onItemClick })
    down(get("clickable"), { x: 200 })
    move({ x: 150 })
    up({ x: 150 })
    const afterDrag = click(get("clickable"))
    expect(onItemClick).not.toHaveBeenCalled()
    expect(afterDrag.defaultPrevented).toBe(true)

    // 次のクリックは通る（押下なしの click でも、無効化は 1 回で消えている）
    click(get("clickable"))
    expect(onItemClick).toHaveBeenCalledTimes(1)
  })

  it("ドラッグ後に click が起きなかった（領域の外で離した）ときも、次に押した時点で無効化が戻る", () => {
    const onItemClick = vi.fn()
    const { get } = setup({ onItemClick })
    down(get("plain"), { x: 200 })
    move({ x: 150 })
    up({ x: 150 })
    // click が発火しないまま、次の操作（動かさない単なるクリック）
    down(get("clickable"), { x: 120 })
    up({ x: 120 })
    click(get("clickable"))
    expect(onItemClick).toHaveBeenCalledTimes(1)
  })

  it("主ボタンが離れた状態の move（window の外で離して pointerup を受け取れなかった）でドラッグを終える", () => {
    const { scroller, get } = setup()
    down(get("plain"), { x: 200 })
    move({ x: 150 })
    expect(scroller.scrollLeft).toBe(150)
    move({ x: 50, buttons: 0 })
    expect(scroller.scrollLeft).toBe(150)
    expect(scroller.getAttribute("data-dragging")).toBeNull()
    expect(scroller.style.userSelect).toBe("")
    // 終わったあとは、押し直さない限り動かない
    move({ x: 20 })
    expect(scroller.scrollLeft).toBe(150)
    const after = new Event("selectstart", { bubbles: true, cancelable: true })
    act(() => {
      document.body.dispatchEvent(after)
    })
    expect(after.defaultPrevented).toBe(false)
  })

  it("ウィンドウがフォーカスを失ったらドラッグを終える（selectstart の抑止も外す）", () => {
    const { scroller, get } = setup()
    down(get("plain"), { x: 200 })
    move({ x: 150 })
    act(() => {
      window.dispatchEvent(new Event("blur"))
    })
    expect(scroller.getAttribute("data-dragging")).toBeNull()
    move({ x: 50 })
    expect(scroller.scrollLeft).toBe(150)
    const after = new Event("selectstart", { bubbles: true, cancelable: true })
    act(() => {
      document.body.dispatchEvent(after)
    })
    expect(after.defaultPrevented).toBe(false)
  })

  it("pointercancel でも終わる", () => {
    const { scroller, get } = setup()
    down(get("plain"), { x: 200 })
    move({ x: 150 })
    up({ x: 150 }, "pointercancel")
    move({ x: 50 })
    expect(scroller.scrollLeft).toBe(150)
    expect(scroller.getAttribute("data-dragging")).toBeNull()
  })

  it("ドラッグ中は data-dragging と user-select: none、終わると戻る", () => {
    const { scroller, get } = setup()
    down(get("plain"), { x: 200 })
    move({ x: 150 })
    expect(scroller.getAttribute("data-dragging")).toBe("true")
    expect(scroller.style.userSelect).toBe("none")
    up({ x: 150 })
    expect(scroller.getAttribute("data-dragging")).toBeNull()
    expect(scroller.style.userSelect).toBe("")
  })

  it.each(["input", "btn", "link", "role-button", "opt-out"])("%s の上では始めない", (id) => {
    const { scroller, get } = setup()
    down(get(id), { x: 200 })
    move({ x: 100 })
    expect(scroller.scrollLeft).toBe(100)
    expect(scroller.getAttribute("data-dragging")).toBeNull()
  })

  it("ボタンの上で押してドラッグしても、ボタンのクリックは通る", () => {
    const onItemClick = vi.fn()
    const { get } = setup({ onItemClick })
    down(get("btn"), { x: 200 })
    move({ x: 150 })
    up({ x: 150 })
    click(get("btn"))
    expect(onItemClick).toHaveBeenCalledTimes(1)
  })

  it("ドラッグ直後でも、キーボード由来の click（detail 0）は握りつぶさない", () => {
    const onItemClick = vi.fn()
    const { get } = setup({ onItemClick })
    down(get("plain"), { x: 200 })
    move({ x: 150 })
    up({ x: 150 })
    click(get("clickable"), 0)
    expect(onItemClick).toHaveBeenCalledTimes(1)
    // 印は残っているので、次のマウスのクリックは（押下なしなら）1 回だけ無効になる
    click(get("clickable"), 1)
    expect(onItemClick).toHaveBeenCalledTimes(1)
  })

  it("ドラッグ中は文字の選択を始めさせない（selectstart を止める）。終わると戻る", () => {
    const { get } = setup()
    down(get("plain"), { x: 200 })
    move({ x: 150 })
    const during = new Event("selectstart", { bubbles: true, cancelable: true })
    act(() => {
      document.body.dispatchEvent(during)
    })
    expect(during.defaultPrevented).toBe(true)
    up({ x: 150 })
    const after = new Event("selectstart", { bubbles: true, cancelable: true })
    act(() => {
      document.body.dispatchEvent(after)
    })
    expect(after.defaultPrevented).toBe(false)
  })

  it("portal の中の操作はドラッグの起点にならない（DOM 上は領域の外なのでリスナーに届かない）", () => {
    const onPortalPointerDown = vi.fn()
    const { scroller, get } = setup({ onPortalPointerDown })
    down(get("portal-content"), { x: 200 })
    expect(onPortalPointerDown).toHaveBeenCalledTimes(1)
    move({ x: 100 })
    expect(scroller.scrollLeft).toBe(100)
  })

  it("タッチ・ペン・主ボタン以外は端末の操作に任せる（始めない）", () => {
    const { scroller, get } = setup()
    for (const init of [
      { x: 200, pointerType: "touch" },
      { x: 200, pointerType: "pen" },
      { x: 200, button: 2 },
    ]) {
      down(get("plain"), init)
      move({ x: 100 })
      up({ x: 100 })
      expect(scroller.scrollLeft).toBe(100)
    }
  })

  it("横にはみ出していなければ何もしない", () => {
    const { scroller, get } = setup()
    Object.defineProperty(scroller, "scrollWidth", { configurable: true, value: 300 })
    down(get("plain"), { x: 200 })
    move({ x: 100 })
    expect(scroller.scrollLeft).toBe(100)
  })

  it("enabled=false なら何もしない", () => {
    const { scroller, get } = setup({ enabled: false })
    down(get("plain"), { x: 200 })
    move({ x: 100 })
    expect(scroller.scrollLeft).toBe(100)
  })

  it("ドラッグ中の dragstart（画像・リンクのゴースト）は止める。ドラッグ中でなければ止めない", () => {
    const { get } = setup()
    const idle = new Event("dragstart", { bubbles: true, cancelable: true })
    act(() => {
      get("plain").dispatchEvent(idle)
    })
    expect(idle.defaultPrevented).toBe(false)
    down(get("plain"), { x: 200 })
    const active = new Event("dragstart", { bubbles: true, cancelable: true })
    act(() => {
      get("plain").dispatchEvent(active)
    })
    expect(active.defaultPrevented).toBe(true)
  })

  it("enabled を false にしたら後始末する（リスナーが残らない）", () => {
    const { scroller, get } = setup()
    down(get("plain"), { x: 200 })
    move({ x: 150 })
    act(() => root.render(<Scroller enabled={false} />))
    move({ x: 50 })
    expect(scroller.scrollLeft).toBe(150)
    expect(scroller.getAttribute("data-dragging")).toBeNull()
  })

  it("公開 API に含まれる", () => {
    expect(typeof PublicApi.useDragScroll).toBe("function")
  })
})

describe("DataTable dragScroll", () => {
  type Row = { id: string; name: string }
  const rows: Row[] = [
    { id: "a", name: "りんご" },
    { id: "b", name: "みかん" },
  ]
  const columns: DataTableColumn<Row>[] = [{ key: "name", header: "名前", render: (r) => r.name }]

  function renderTable(dragScroll?: boolean, onRowClick?: () => void) {
    act(() =>
      root.render(
        <DataTable rows={rows} columns={columns} getRowId={(r: Row) => r.id} dragScroll={dragScroll} onRowClick={onRowClick} />
      )
    )
    const scroller = document.querySelector<HTMLElement>('[data-slot="data-table"]')!
    makeOverflowing(scroller)
    scroller.scrollLeft = 100
    return scroller
  }

  it("既定はオフ（ドラッグしても動かない）", () => {
    const scroller = renderTable()
    down(scroller.querySelector("td")!, { x: 200 })
    move({ x: 100 })
    expect(scroller.scrollLeft).toBe(100)
  })

  it("dragScroll を付けると、セル上のドラッグで横へ送れる", () => {
    const scroller = renderTable(true)
    down(scroller.querySelector("td")!, { x: 200 })
    move({ x: 100 })
    expect(scroller.scrollLeft).toBe(200)
  })

  it("行クリックを持つ表でも、ドラッグ直後の行クリックは発火しない。通常のクリックは発火する", () => {
    const onRowClick = vi.fn()
    const scroller = renderTable(true, onRowClick)
    const cell = scroller.querySelector("tbody td")!
    down(cell, { x: 200 })
    move({ x: 100 })
    up({ x: 100 })
    click(cell)
    expect(onRowClick).not.toHaveBeenCalled()

    down(cell, { x: 200 })
    up({ x: 200 })
    click(cell)
    expect(onRowClick).toHaveBeenCalledTimes(1)
  })
})
