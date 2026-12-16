/**
 * @vitest-environment jsdom
 *
 * 数量ボタン・ページ送りの端でフォーカスが落ちない。
 * 端（最大・最小・先頭・末尾）で native `disabled` にすると、キーボードで押し続けて端に着いた瞬間に
 * 押していたボタンが無効になり、フォーカスが body へ落ちる。端では `aria-disabled` にして、
 * 押しても値を変えない（フォーカスは残る）。`disabled` prop による全体の無効は native のまま。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { QuantitySelector } from "../src/components/patterns/commerce/quantity-selector"
import { SimplePagination } from "../src/components/patterns/simple-pagination"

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
})

function byLabel(label: string) {
  const el = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  if (!el) throw new Error(`button "${label}" not found`)
  return el
}

function Controlled({
  initial,
  min,
  max,
  size,
  showTrash,
  onChangeSpy,
  onDelete,
}: {
  initial: number
  min?: number
  max?: number
  size: "sm" | "md"
  showTrash?: boolean
  onChangeSpy?: (v: number) => void
  onDelete?: () => void
}) {
  const [value, setValue] = React.useState(initial)
  return (
    <QuantitySelector
      value={value}
      min={min}
      max={max}
      size={size}
      showTrash={showTrash}
      onDelete={onDelete}
      onChange={(v) => {
        onChangeSpy?.(v)
        setValue(v)
      }}
    />
  )
}

describe.each(["sm", "md"] as const)("QuantitySelector（%s）の端", (size) => {
  it("増やして最大に着いても、押していた + ボタンにフォーカスが残り、押しても値は変わらない", () => {
    const spy = vi.fn()
    act(() => root.render(<Controlled initial={8} max={10} size={size} onChangeSpy={spy} />))
    const inc = byLabel("数量を増やす")
    inc.focus()
    act(() => inc.click())
    act(() => inc.click())
    expect(container.textContent).toContain("10")
    expect(document.activeElement).toBe(inc)
    expect(inc.disabled).toBe(false)
    expect(inc.getAttribute("aria-disabled")).toBe("true")
    expect(spy).toHaveBeenCalledTimes(2)

    act(() => inc.click())
    expect(spy).toHaveBeenCalledTimes(2)
    expect(container.textContent).toContain("10")
    expect(document.activeElement).toBe(inc)
  })

  it("減らして最小に着いても、− ボタンにフォーカスが残り、押しても値は変わらない", () => {
    const spy = vi.fn()
    act(() => root.render(<Controlled initial={2} min={1} size={size} onChangeSpy={spy} />))
    const dec = byLabel("数量を減らす")
    dec.focus()
    act(() => dec.click())
    expect(document.activeElement).toBe(dec)
    expect(dec.disabled).toBe(false)
    expect(dec.getAttribute("aria-disabled")).toBe("true")
    act(() => dec.click())
    expect(spy).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain("1")
  })

  it("端でないボタンには aria-disabled を付けない", () => {
    act(() => root.render(<Controlled initial={5} min={1} max={10} size={size} />))
    expect(byLabel("数量を増やす").hasAttribute("aria-disabled")).toBe(false)
    expect(byLabel("数量を減らす").hasAttribute("aria-disabled")).toBe(false)
  })

  it("showTrash の最小値ではゴミ箱として押せる（aria-disabled にしない）", () => {
    const onDelete = vi.fn()
    act(() => root.render(<Controlled initial={1} min={1} size={size} showTrash onDelete={onDelete} />))
    const trash = byLabel("削除")
    expect(trash.hasAttribute("aria-disabled")).toBe(false)
    act(() => trash.click())
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it("disabled prop 全体の無効は native disabled のまま。押しても変わらない", () => {
    const spy = vi.fn()
    act(() => root.render(<QuantitySelector value={5} size={size} disabled onChange={spy} />))
    const inc = byLabel("数量を増やす")
    const dec = byLabel("数量を減らす")
    expect(inc.disabled).toBe(true)
    expect(dec.disabled).toBe(true)
    expect(inc.hasAttribute("aria-disabled")).toBe(false)
    act(() => inc.click())
    expect(spy).not.toHaveBeenCalled()
  })
})

describe("SimplePagination の端", () => {
  function Pager({ total = 3, onChange }: { total?: number; onChange?: (p: number) => void }) {
    const [page, setPage] = React.useState(2)
    return (
      <SimplePagination
        page={page}
        totalPages={total}
        onPageChange={(p) => {
          onChange?.(p)
          setPage(p)
        }}
      />
    )
  }

  function nav() {
    const buttons = container.querySelectorAll<HTMLButtonElement>("nav button")
    return { prev: buttons[0], next: buttons[1] }
  }

  it("次へで末尾に着いても「次へ」にフォーカスが残り、押しても進まない", () => {
    const spy = vi.fn()
    act(() => root.render(<Pager onChange={spy} />))
    const { next } = nav()
    next.focus()
    act(() => next.click())
    expect(spy).toHaveBeenCalledWith(3)
    expect(document.activeElement).toBe(next)
    expect(next.disabled).toBe(false)
    expect(next.getAttribute("aria-disabled")).toBe("true")
    act(() => next.click())
    expect(spy).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(next)
  })

  it("前へで先頭に着いても「前へ」にフォーカスが残る", () => {
    const spy = vi.fn()
    act(() => root.render(<Pager onChange={spy} />))
    const { prev } = nav()
    prev.focus()
    act(() => prev.click())
    expect(spy).toHaveBeenCalledWith(1)
    expect(document.activeElement).toBe(prev)
    expect(prev.getAttribute("aria-disabled")).toBe("true")
    act(() => prev.click())
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it("端でないときは aria-disabled を付けない。端の見た目（半透明・ホバーなし）を保つクラスが付く", () => {
    act(() => root.render(<Pager />))
    const { prev, next } = nav()
    expect(prev.hasAttribute("aria-disabled")).toBe(false)
    expect(next.hasAttribute("aria-disabled")).toBe(false)
    act(() => root.render(<SimplePagination page={1} totalPages={1} onPageChange={() => {}} />))
    const edge = nav()
    expect(edge.prev.getAttribute("aria-disabled")).toBe("true")
    expect(edge.next.getAttribute("aria-disabled")).toBe("true")
    expect(edge.prev.className).toContain("aria-disabled:opacity-50")
    expect(edge.prev.className).toContain("aria-disabled:pointer-events-none")
  })
})
