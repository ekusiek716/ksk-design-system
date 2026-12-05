/**
 * @vitest-environment jsdom
 *
 * FileUpload のドロップ枠（role="button" の div）のキーボード操作と無効状態
 *
 * 以前は:
 *   - Space を押すとファイル選択が開くのと同時に、既定の動きでページがスクロールしていた
 *     （div は button ではないので、Space の既定はスクロール）
 *   - disabled でも、読み上げでは押せるボタンとして伝わっていた（aria-disabled が無い）
 *   - disabled の間も、フォーカスが残っていれば Enter / Space で操作の処理が走っていた
 *
 * 固定する契約:
 *   - Enter / Space でファイル選択を開き、キーの既定の動き（スクロール）は止める
 *   - disabled のときは aria-disabled="true" を出し、Enter / Space で何もしない
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FileUpload } from "../src/components/patterns/file-upload"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

function mount(props: Partial<React.ComponentProps<typeof FileUpload>> = {}) {
  act(() => root.render(<FileUpload {...props} />))
  const zone = container.querySelector<HTMLElement>('[data-slot="file-upload"] [role="button"]')!
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
  const click = vi.spyOn(input, "click").mockImplementation(() => {})
  return { zone, click }
}

function key(target: Element, k: string) {
  const ev = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })
  act(() => {
    target.dispatchEvent(ev)
  })
  return ev.defaultPrevented
}

describe("FileUpload のドロップ枠のキーボード操作", () => {
  it("Space でファイル選択を開き、ページのスクロール（既定の動き）は止める", () => {
    const { zone, click } = mount()
    expect(key(zone, " ")).toBe(true)
    expect(click).toHaveBeenCalledTimes(1)
  })

  it("Enter でファイル選択を開き、既定の動きは止める", () => {
    const { zone, click } = mount()
    expect(key(zone, "Enter")).toBe(true)
    expect(click).toHaveBeenCalledTimes(1)
  })

  it("ほかのキーには反応しない", () => {
    const { zone, click } = mount()
    expect(key(zone, "a")).toBe(false)
    expect(click).not.toHaveBeenCalled()
  })

  it("disabled のときは aria-disabled を出し、Enter / Space で何もしない", () => {
    const { zone, click } = mount({ disabled: true })
    expect(zone.getAttribute("aria-disabled")).toBe("true")
    // フォーカスが残っていても、Space でページはスクロールさせない
    expect(key(zone, " ")).toBe(true)
    key(zone, "Enter")
    expect(click).not.toHaveBeenCalled()
  })

  it("disabled でないときは aria-disabled を出さない", () => {
    const { zone } = mount()
    expect(zone.hasAttribute("aria-disabled")).toBe(false)
  })
})
