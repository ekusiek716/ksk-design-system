/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest"
import { restoreOpenerFocus } from "../src/lib/focus-restore"

/**
 * #1044: restoreOpenerFocus は、今のフォーカスがほかの開いているモーダル
 * （`[role=dialog|alertdialog][aria-modal=true]`）の中にあり、戻り先がそのモーダルの外なら、
 * フォーカスを動かさず既定の戻し（Radix）も止める。戻り先が同じモーダルの中なら従来どおり戻す。
 *
 * ブラウザのテスト（__tests__/browser/overlay-autofocus-focus-restore.test.tsx）は、閉じた時点で
 * フォーカスが body にある経路と、別のモーダルの外へ持ち出さない経路を通す。ここでは
 * 「同じモーダルの中なら戻す」・shadow root の中のフォーカス・非モーダルの層を直接固定する。
 */

afterEach(() => {
  document.body.innerHTML = ""
})

function closeEvent(): Event {
  return new CustomEvent("focusScope.autoFocusOnUnmount", { bubbles: false, cancelable: true })
}

function button(label: string, parent: HTMLElement = document.body): HTMLButtonElement {
  const el = document.createElement("button")
  el.type = "button"
  el.textContent = label
  parent.appendChild(el)
  return el
}

function layer({ role = "dialog", modal = true }: { role?: "dialog" | "alertdialog"; modal?: boolean } = {}) {
  const el = document.createElement("div")
  el.setAttribute("role", role)
  if (modal) el.setAttribute("aria-modal", "true")
  document.body.appendChild(el)
  return el
}

describe("#1044 restoreOpenerFocus: ほかの開いているモーダルの中のフォーカス", () => {
  it("フォーカスがモーダルの中・戻り先がその外なら、動かさずに既定の戻しを止める", () => {
    const opener = button("開いたボタン")
    const modal = layer()
    const inside = button("2 つ目の中", modal)
    inside.focus()
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(document.activeElement).toBe(inside)
    expect(event.defaultPrevented).toBe(true)
  })

  it("alertdialog の中でも同じ", () => {
    const opener = button("開いたボタン")
    const modal = layer({ role: "alertdialog" })
    const inside = button("確認の中", modal)
    inside.focus()
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(document.activeElement).toBe(inside)
    expect(event.defaultPrevented).toBe(true)
  })

  it("戻り先が無い（消えた）ときも、モーダルの中のフォーカスは動かさず既定の戻しを止める", () => {
    const opener = button("開いたボタン")
    opener.remove()
    const modal = layer()
    const inside = button("2 つ目の中", modal)
    inside.focus()
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(document.activeElement).toBe(inside)
    expect(event.defaultPrevented).toBe(true)
  })

  it("戻り先が同じモーダルの中（重ねた層を閉じた）なら、従来どおり戻す", () => {
    const modal = layer()
    const opener = button("下の層の開いたボタン", modal)
    const other = button("下の層のほかのボタン", modal)
    other.focus()
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(document.activeElement).toBe(opener)
    expect(event.defaultPrevented).toBe(true)
  })

  it("open な shadow root の中のフォーカスも、外側のモーダルの中として扱う", () => {
    const opener = button("開いたボタン")
    const modal = layer()
    const host = document.createElement("div")
    modal.appendChild(host)
    const shadow = host.attachShadow({ mode: "open" })
    const inside = document.createElement("input")
    shadow.appendChild(inside)
    inside.focus()
    expect(shadow.activeElement).toBe(inside)
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(shadow.activeElement).toBe(inside)
    expect(event.defaultPrevented).toBe(true)
  })

  it("戻り先が同じモーダルの中の shadow root にあれば、戻す", () => {
    const modal = layer()
    const host = document.createElement("div")
    modal.appendChild(host)
    const shadow = host.attachShadow({ mode: "open" })
    const opener = document.createElement("button")
    shadow.appendChild(opener)
    const other = button("同じ層のほかのボタン", modal)
    other.focus()
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(shadow.activeElement).toBe(opener)
    expect(event.defaultPrevented).toBe(true)
  })
})

describe("#1044 restoreOpenerFocus: 従来どおりの場合", () => {
  it("フォーカスが body なら、戻り先へ戻す", () => {
    const opener = button("開いたボタン")
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(document.activeElement).toBe(opener)
    expect(event.defaultPrevented).toBe(true)
  })

  it("フォーカスが body で戻り先が無ければ、何もせず既定の戻しに任せる", () => {
    const event = closeEvent()
    restoreOpenerFocus(event, null)
    expect(document.activeElement).toBe(document.body)
    expect(event.defaultPrevented).toBe(false)
  })

  it("非モーダルの層（aria-modal なし）の中のフォーカスは、従来どおり戻り先へ戻す", () => {
    const opener = button("開いたボタン")
    const nonModal = layer({ modal: false })
    const inside = button("非モーダルの中", nonModal)
    inside.focus()
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(document.activeElement).toBe(opener)
    expect(event.defaultPrevented).toBe(true)
  })
})

describe("#1054 restoreOpenerFocus: 閉じる動きの途中の層は、開いているモーダルに数えない", () => {
  it('フォーカスが閉じる途中のモーダル（data-state="closed"）の中なら、戻り先へ戻す', () => {
    const opener = button("最初に開いたボタン")
    const closing = layer({ role: "alertdialog" })
    closing.setAttribute("data-state", "closed")
    const inside = button("破棄する", closing)
    inside.focus()
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(document.activeElement).toBe(opener)
    expect(event.defaultPrevented).toBe(true)
  })

  it('開いているモーダル（data-state="open"）の中なら、今までどおり動かさない（#1044）', () => {
    const opener = button("開いたボタン")
    const open = layer()
    open.setAttribute("data-state", "open")
    const inside = button("2 つ目の中", open)
    inside.focus()
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(document.activeElement).toBe(inside)
    expect(event.defaultPrevented).toBe(true)
  })

  it("閉じる途中の層が開いているモーダルの中にあれば、外側の開いているモーダルを見る", () => {
    const opener = button("開いたボタン")
    const open = layer()
    open.setAttribute("data-state", "open")
    const closing = document.createElement("div")
    closing.setAttribute("role", "dialog")
    closing.setAttribute("aria-modal", "true")
    closing.setAttribute("data-state", "closed")
    open.appendChild(closing)
    const inside = button("閉じる途中の層の中", closing)
    inside.focus()
    const event = closeEvent()
    restoreOpenerFocus(event, opener)
    expect(document.activeElement).toBe(inside)
    expect(event.defaultPrevented).toBe(true)
  })
})
