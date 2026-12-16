/**
 * ImageUploader の削除ボタン（タッチ端末）。
 *
 * 以前は暗幕と削除ボタンが `opacity-0 group-hover:opacity-100` だけで出ていたため、
 * hover できないスマホ・タブレットでは削除ボタンが見えなかった。
 * hover: none の端末では暗幕を出さず、削除ボタンを常に見せ、押せる範囲を 44px にする。
 */
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ImageUploader } from "../src/components/patterns/admin/image-uploader"

const images = [
  { src: "/a.png", alt: "商品画像1" },
  { src: "/b.png", alt: "商品画像2" },
]

function classOf(html: string, selector: RegExp) {
  const match = selector.exec(html)
  expect(match, String(selector)).not.toBeNull()
  return match![1]
}

describe("ImageUploader touch remove button", () => {
  const html = renderToStaticMarkup(<ImageUploader images={images} onRemove={() => {}} />)

  it("hover できない端末では暗幕を透明にし、常に表示する", () => {
    // 暗幕は `bg-[var(--Overlay-Medium)]` を持つ要素
    const overlay = classOf(html, /<div class="([^"]*bg-\[var\(--Overlay-Medium\)\][^"]*)"/)
    expect(overlay).toContain("[@media(hover:none)]:bg-transparent")
    expect(overlay).toContain("[@media(hover:none)]:opacity-100")
    // 暗幕自体はタップを奪わない（下の画像・他の要素の操作を邪魔しない）
    expect(overlay).toContain("[@media(hover:none)]:pointer-events-none")
  })

  it("マウス端末の挙動（ホバー・フォーカスで表示）は変えない", () => {
    const overlay = classOf(html, /<div class="([^"]*bg-\[var\(--Overlay-Medium\)\][^"]*)"/)
    expect(overlay).toContain("opacity-0")
    expect(overlay).toContain("group-hover:opacity-100")
    expect(overlay).toContain("group-focus-within:opacity-100")
  })

  it("削除ボタンは hover:none で 44px になり、タップを受ける", () => {
    const button = classOf(html, /<button type="button" data-slot="image-uploader-remove" class="([^"]*)"/)
    expect(button).toContain("size-8")
    expect(button).toContain("[@media(hover:none)]:size-11")
    // クラスではなく inline style（pointer-events-mine.test.ts の決まり）
    expect(html).toMatch(/data-slot="image-uploader-remove"[^>]*style="pointer-events:auto"/)
  })

  it("削除ボタンは画像ごとに aria-label を持ち、アイコンは読み上げない", () => {
    expect(html).toContain('aria-label="商品画像1を削除"')
    expect(html).toContain('aria-label="商品画像2を削除"')
    expect(html).toContain('aria-hidden="true"')
  })
})
