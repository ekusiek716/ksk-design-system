/**
 * @vitest-environment jsdom
 *
 * Sheet（snapPoints）の ↑/↓ で段を切り替える操作は、シート自身にフォーカスが
 * あるときだけ効く。
 *
 * 以前はシートの中のどこで押した ↑/↓ でも段が切り替わり、preventDefault まで
 * していた。そのため、
 *   - 入力欄・テキストエリアで ↑/↓ を押すと、カーソルが動かずにシートの段が変わる
 *   - NumberInput の ↑/↓（値の増減）と同時にシートの段も変わる
 *   - Select などの選択肢を ↑/↓ で移動すると、シートの段も変わる
 *     （Portal の中のキー入力も React のツリーではシートへ伝わる）
 * という不具合があった。
 *
 * 固定する契約:
 *  - シート自身・中のボタンにフォーカスがあるときは、従来どおり ↑/↓ で段が変わる
 *  - 中の入力欄・テキストエリア・select・編集できる要素で押した ↑/↓ では段を変えず、既定の動きも止めない
 *    （checkbox はボタンと同じく段を切り替える）
 *  - 中の部品が処理済み（preventDefault 済み）の ↑/↓ でも段を変えない
 *  - DOM 上シートの外（Portal の中）で押した ↑/↓ でも段を変えない
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { createPortal } from "react-dom"
import { afterEach, describe, expect, it } from "vitest"

import {
  Sheet,
  SheetContent,
  SheetTitle,
  type SnapPoint,
} from "../src/components/ui/sheet"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const SNAPS: SnapPoint[] = [0.4, 0.9]

let container: HTMLDivElement | null = null
let root: Root | null = null
let latestSnap: SnapPoint | null = 0.4

function Harness() {
  const [snap, setSnap] = React.useState<SnapPoint | null>(0.4)
  React.useEffect(() => {
    latestSnap = snap
  })
  return (
    <Sheet open snapPoints={SNAPS} activeSnapPoint={snap} setActiveSnapPoint={setSnap}>
      <SheetContent side="bottom">
        <SheetTitle>2段階シート</SheetTitle>
        <input data-testid="text" aria-label="メモ" defaultValue="abc" />
        <textarea data-testid="area" aria-label="本文" defaultValue={"1行目\n2行目"} />
        <button type="button" data-testid="button">ボタン</button>
        <input type="checkbox" data-testid="checkbox" aria-label="同意" />
        <select data-testid="select" aria-label="並び順" defaultValue="a">
          <option value="a">A</option>
          <option value="b">B</option>
        </select>
        <div data-testid="editable" contentEditable suppressContentEditableWarning>
          編集できる文
        </div>
        {createPortal(
          <div data-testid="portaled" tabIndex={0}>
            Portal の中の選択肢
          </div>,
          document.body,
        )}
        <div
          data-testid="handled"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" || e.key === "ArrowDown") e.preventDefault()
          }}
        >
          自前で ↑/↓ を処理する部品
        </div>
      </SheetContent>
    </Sheet>
  )
}

function mount(ui: React.ReactElement) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(ui))
}

function content() {
  return document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!
}

function byTestId(id: string) {
  return document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
}

/** keydown を送り、既定の動きが止められたか（defaultPrevented）を返す。 */
function key(target: Element, k: string) {
  const ev = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })
  act(() => {
    target.dispatchEvent(ev)
  })
  return ev.defaultPrevented
}

afterEach(() => {
  if (root) act(() => root!.unmount())
  root = null
  container?.remove()
  container = null
  document.body.innerHTML = ""
})

describe("Sheet snapPoints の ↑/↓ は中の部品が使うキー入力を奪わない", () => {
  it("シート自身で押した ↑/↓ は、従来どおり段を切り替える", () => {
    mount(<Harness />)
    expect(key(content(), "ArrowUp")).toBe(true)
    expect(latestSnap).toBe(0.9)
    expect(key(content(), "ArrowDown")).toBe(true)
    expect(latestSnap).toBe(0.4)
  })

  it("入力欄で押した ↑/↓ では段を変えず、カーソル移動も止めない", () => {
    mount(<Harness />)
    expect(key(byTestId("text"), "ArrowUp")).toBe(false)
    expect(latestSnap).toBe(0.4)
  })

  it("テキストエリアで押した ↑/↓ では段を変えず、カーソル移動も止めない", () => {
    mount(<Harness />)
    expect(key(byTestId("area"), "ArrowUp")).toBe(false)
    expect(latestSnap).toBe(0.4)
    expect(key(byTestId("area"), "ArrowDown")).toBe(false)
    expect(latestSnap).toBe(0.4)
  })

  it("中のボタンで押した ↑/↓ は、従来どおり段を切り替える", () => {
    mount(<Harness />)
    expect(key(byTestId("button"), "ArrowUp")).toBe(true)
    expect(latestSnap).toBe(0.9)
  })

  it("中のチェックボックスで押した ↑/↓ は、ボタンと同じく段を切り替える", () => {
    mount(<Harness />)
    expect(key(byTestId("checkbox"), "ArrowUp")).toBe(true)
    expect(latestSnap).toBe(0.9)
  })

  it("select・編集できる要素で押した ↑/↓ では段を変えず、既定の動きも止めない", () => {
    mount(<Harness />)
    expect(key(byTestId("select"), "ArrowUp")).toBe(false)
    expect(key(byTestId("editable"), "ArrowUp")).toBe(false)
    expect(latestSnap).toBe(0.4)
  })

  it("Portal の中（DOM 上シートの外）で押した ↑/↓ では段を変えない", () => {
    mount(<Harness />)
    expect(key(byTestId("portaled"), "ArrowUp")).toBe(false)
    expect(latestSnap).toBe(0.4)
  })

  it("中の部品が処理済みの ↑/↓ では段を変えない", () => {
    mount(<Harness />)
    key(byTestId("handled"), "ArrowUp")
    expect(latestSnap).toBe(0.4)
  })
})
