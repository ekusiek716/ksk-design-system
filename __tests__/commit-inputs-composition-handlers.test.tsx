/**
 * @vitest-environment jsdom
 *
 * CommitInput / CommitTextarea / CommitAutoGrowTextarea は、型では `onCompositionStart` /
 * `onCompositionEnd` を受け付けるのに、内部の確定ガード用のハンドラで上書きし、呼び出し側の分を
 * 黙って捨てていた。使う側が「変換中の Enter で送信・blur しない」等のガードを足そうとしても動かない。
 * 内部のガードを先に動かしてから、呼び出し側のハンドラも呼ぶ。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { CommitInput } from "../src/components/ui/commit-input"
import { CommitTextarea } from "../src/components/ui/commit-textarea"
import { CommitAutoGrowTextarea } from "../src/components/ui/commit-auto-grow-textarea"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

type Kind = "input" | "textarea" | "auto-grow"

function renderField(
  kind: Kind,
  props: {
    onCommit: (v: string) => void
    onCompositionStart?: (e: React.CompositionEvent<HTMLInputElement & HTMLTextAreaElement>) => void
    onCompositionEnd?: (e: React.CompositionEvent<HTMLInputElement & HTMLTextAreaElement>) => void
  },
) {
  const common = { value: "", "aria-label": "欄", ...props }
  act(() =>
    root.render(
      kind === "input" ? (
        <CommitInput {...common} />
      ) : kind === "textarea" ? (
        <CommitTextarea {...common} />
      ) : (
        <CommitAutoGrowTextarea {...common} />
      ),
    ),
  )
  return host.querySelector<HTMLInputElement | HTMLTextAreaElement>('[aria-label="欄"]')!
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value)
}

describe.each<Kind>(["input", "textarea", "auto-grow"])("%s の composition ハンドラ", (kind) => {
  it("呼び出し側の onCompositionStart / onCompositionEnd も呼ばれる", () => {
    const calls: string[] = []
    const el = renderField(kind, {
      onCommit: (v) => calls.push(`commit:${v}`),
      onCompositionStart: (e) => calls.push(`start:${e.type}`),
      onCompositionEnd: (e) => calls.push(`end:${e.currentTarget.value}`),
    })
    act(() => {
      el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }))
    })
    setNativeValue(el, "かんじ")
    act(() => {
      el.dispatchEvent(new Event("input", { bubbles: true }))
    })
    act(() => {
      el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "かんじ" }))
    })
    // 内部の確定（commit）が呼び出し側の onCompositionEnd より先。呼び出し側が例外を投げても
    // 確定ガードが先に済んでいるよう、この順番を固定する
    expect(calls).toEqual(["start:compositionstart", "commit:かんじ", "end:かんじ"])
  })

  it("内部の確定ガードはそのまま働く（変換の確定で 1 回だけ onCommit）", () => {
    const commits: string[] = []
    const el = renderField(kind, {
      onCommit: (v) => commits.push(v),
      onCompositionStart: () => {},
      onCompositionEnd: () => {},
    })
    act(() => {
      el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }))
    })
    setNativeValue(el, "かんじ")
    act(() => {
      el.dispatchEvent(new Event("input", { bubbles: true }))
    })
    expect(commits).toEqual([])
    act(() => {
      el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "かんじ" }))
    })
    expect(commits).toEqual(["かんじ"])
  })

  it("呼び出し側のハンドラが無くても動く", () => {
    const commits: string[] = []
    const el = renderField(kind, { onCommit: (v) => commits.push(v) })
    act(() => {
      el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }))
    })
    setNativeValue(el, "あ")
    act(() => {
      el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "あ" }))
    })
    expect(commits).toEqual(["あ"])
  })
})
