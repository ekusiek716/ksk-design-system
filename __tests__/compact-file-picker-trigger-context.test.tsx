/**
 * @vitest-environment jsdom
 *
 * CompactFilePicker の見出し（label）と説明（description）は、見えない file input（tabIndex=-1）
 * にだけ `<label htmlFor>` で結ばれていた。利用者が実際に押す「選択する」ボタンには結ばれて
 * いないので、読み上げでは「写真を追加、ボタン」だけになり、何のファイル（ロゴ・バックアップ等）か、
 * どの形式（JPG / PNG / WebP）かが伝わらなかった。
 * ボタンの名前は見えている文言のまま（WCAG 2.5.3）、見出しと説明を aria-describedby で結ぶ。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { CompactFilePicker, ImageAttachmentPicker } from "../src/components/patterns/compact-file-picker"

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

function render(node: React.ReactElement) {
  act(() => root.render(node))
  return host.querySelector<HTMLButtonElement>('[data-slot="button"]')!
}

/** aria-describedby が指す要素の文字を、並び順につないだもの。 */
function description(el: Element) {
  const ids = (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean)
  return ids.map((id) => document.getElementById(id)?.textContent ?? `<missing ${id}>`).join(" / ")
}

describe("CompactFilePicker: 押すボタンに見出しと説明を結ぶ", () => {
  it("見出しをボタンの説明として結ぶ（名前は見えている文言のまま）", () => {
    const button = render(<CompactFilePicker label="ロゴ" triggerLabel="写真を追加" />)
    expect(button.textContent).toBe("写真を追加")
    expect(button.hasAttribute("aria-label")).toBe(false)
    expect(description(button)).toBe("ロゴ")
  })

  it("説明があれば見出しのあとに結ぶ", () => {
    const button = render(<CompactFilePicker label="バックアップ" description="JSON ファイル" />)
    expect(description(button)).toBe("バックアップ / JSON ファイル")
  })

  it("ImageAttachmentPicker でも見出しと既定の説明（形式）を結ぶ", () => {
    const button = render(<ImageAttachmentPicker label="写真" triggerLabel="写真を追加" />)
    expect(description(button)).toBe("写真 / JPG / PNG / WebP")
  })

  it("label={null}（見出しを出さない）なら説明だけを結び、何も無ければ付けない", () => {
    const withDescription = render(<CompactFilePicker label={null} description="PDF のみ" />)
    expect(description(withDescription)).toBe("PDF のみ")
    const bare = render(<CompactFilePicker label={null} />)
    expect(bare.hasAttribute("aria-describedby")).toBe(false)
  })

  it("同じ画面に 2 つ置いても、それぞれのボタンが自分の見出しを指す（id を渡しても衝突しない）", () => {
    act(() =>
      root.render(
        <>
          <CompactFilePicker id="file" label="ロゴ" />
          <CompactFilePicker label="バックアップ" loading />
        </>,
      ),
    )
    const [first, second] = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-slot="button"]'))
    expect(description(first)).toBe("ロゴ")
    expect(description(second)).toBe("バックアップ")
    expect(first.getAttribute("aria-describedby")).not.toBe(second.getAttribute("aria-describedby"))
  })

  it("見えない file input の label 結び付きは従来どおり", () => {
    render(<CompactFilePicker id="logo-file" label="ロゴ" />)
    expect(host.querySelector("label")?.htmlFor).toBe("logo-file")
    expect(host.querySelector<HTMLInputElement>('input[type="file"]')?.id).toBe("logo-file")
  })
})
