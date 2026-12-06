/**
 * @vitest-environment jsdom
 *
 * ImageAttachmentPicker で画像の「削除」ボタンを押すと、そのボタンごと画像が消え、キーボードの
 * フォーカスが document.body へ落ちていた。Tab で続けて操作していた人は、ページの先頭からたどり直しになる。
 * 消した位置にある次の画像の削除ボタン（無ければ一つ前、画像が無くなれば「画像を追加」ボタン）へ移す。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { ImageAttachmentPicker, type ImageAttachment } from "../src/components/patterns/compact-file-picker"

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

const make = (ids: string[]): ImageAttachment[] => ids.map((id) => ({ id, src: `/${id}.png`, name: `img-${id}` }))

/** 親が onRemove で画像を消す、よくある使い方（id は安定）。 */
function Harness({ initial, indexIds = false }: { initial: string[]; indexIds?: boolean }) {
  const [names, setNames] = React.useState(initial)
  // indexIds: belle-todo のように配列の位置を id にする使い方
  const images = indexIds
    ? names.map((n, i) => ({ id: String(i), src: `/${n}.png`, name: `img-${n}` }))
    : make(names)
  return (
    <ImageAttachmentPicker
      images={images}
      onRemove={(id) =>
        setNames((prev) => (indexIds ? prev.filter((_, i) => i !== Number(id)) : prev.filter((n) => n !== id)))
      }
    />
  )
}

function removeButton(name: string) {
  return Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find((b) =>
    (b.getAttribute("aria-label") ?? "").includes(`img-${name}`),
  )
}

function pressRemove(name: string) {
  const button = removeButton(name)!
  act(() => button.focus())
  expect(document.activeElement).toBe(button)
  act(() => button.click())
}

describe("ImageAttachmentPicker: 削除後のフォーカス", () => {
  it("途中の画像を消すと、同じ位置に来た次の画像の削除ボタンへ移る", () => {
    act(() => root.render(<Harness initial={["a", "b", "c"]} />))
    pressRemove("b")
    expect(removeButton("b")).toBeUndefined()
    expect(document.activeElement).toBe(removeButton("c"))
  })

  it("最後の画像を消すと、一つ前の画像の削除ボタンへ移る", () => {
    act(() => root.render(<Harness initial={["a", "b", "c"]} />))
    pressRemove("c")
    expect(document.activeElement).toBe(removeButton("b"))
  })

  it("画像が無くなったら「画像を追加」ボタンへ移る", () => {
    act(() => root.render(<Harness initial={["a"]} />))
    pressRemove("a")
    const trigger = host.querySelector<HTMLButtonElement>('[data-slot="compact-file-picker"] button')!
    expect(document.activeElement).toBe(trigger)
  })

  it("位置を id にする使い方でも、最後の画像を消したときにフォーカスが落ちない", () => {
    act(() => root.render(<Harness initial={["a", "b"]} indexIds />))
    pressRemove("b")
    expect(document.activeElement).toBe(removeButton("a"))
  })

  it("位置を id にする使い方で途中を消したときは、残ったボタン（次の画像）のまま動かさない", () => {
    act(() => root.render(<Harness initial={["a", "b", "c"]} indexIds />))
    pressRemove("a")
    expect(document.activeElement).toBe(removeButton("b"))
  })

  it("親が消さなかったとき・あとから画像が増えたときはフォーカスを動かさない", () => {
    function Keep() {
      const [images, setImages] = React.useState(make(["a", "b"]))
      return (
        <>
          <ImageAttachmentPicker images={images} onRemove={() => {}} />
          <button type="button" id="outside" onClick={() => setImages(make(["a", "b", "c"]))}>
            add
          </button>
        </>
      )
    }
    act(() => root.render(<Keep />))
    pressRemove("a")
    expect(document.activeElement).toBe(removeButton("a"))
    const outside = host.querySelector<HTMLButtonElement>("#outside")!
    act(() => outside.focus())
    act(() => outside.click())
    expect(document.activeElement).toBe(outside)
  })

  it("消さなかった後にフォーカスが body へ移り、あとで画像が増えても、削除ボタンへ奪わない", () => {
    function KeepThenAdd() {
      const [images, setImages] = React.useState(make(["a", "b"]))
      return (
        <>
          <ImageAttachmentPicker images={images} onRemove={() => {}} />
          <button type="button" id="add" onClick={() => setImages(make(["a", "b", "c"]))} />
        </>
      )
    }
    act(() => root.render(<KeepThenAdd />))
    pressRemove("a")
    act(() => removeButton("a")!.blur())
    expect(document.activeElement).toBe(document.body)
    act(() => host.querySelector<HTMLButtonElement>("#add")!.click())
    expect(document.activeElement).toBe(document.body)
  })

  it("非同期で消す（途中に再描画が挟まる）ときも、消えた後に次の削除ボタンへ移る", () => {
    function AsyncRemove() {
      const [names, setNames] = React.useState(["a", "b", "c"])
      const [removing, setRemoving] = React.useState<string | null>(null)
      // 毎回新しい配列を作る親（途中の再描画でも images が変わる）。#finish が「API の応答」
      return (
        <>
          <ImageAttachmentPicker images={make(names)} loading={removing != null} onRemove={(id) => setRemoving(id)} />
          <button
            type="button"
            id="finish"
            tabIndex={-1}
            onClick={() => {
              setNames((prev) => prev.filter((n) => n !== removing))
              setRemoving(null)
            }}
          />
        </>
      )
    }
    act(() => root.render(<AsyncRemove />))
    pressRemove("b")
    // まだ消えていない（途中の再描画だけ）
    expect(document.activeElement).toBe(removeButton("b"))
    // フォーカスを動かさずに「応答」を返す（click() はフォーカスを移さない）
    act(() => host.querySelector<HTMLButtonElement>("#finish")!.click())
    expect(removeButton("b")).toBeUndefined()
    expect(document.activeElement).toBe(removeButton("c"))
  })

  it("押したボタンにフォーカスが無かった（Safari のマウス操作）ときは動かさない", () => {
    act(() => root.render(<Harness initial={["a", "b", "c"]} />))
    act(() => removeButton("b")!.click())
    expect(removeButton("b")).toBeUndefined()
    expect(document.activeElement).toBe(document.body)
  })

  it('previewVariant="list" でも次の削除ボタンへ移る', () => {
    function ListHarness() {
      const [names, setNames] = React.useState(["a", "b"])
      return (
        <ImageAttachmentPicker
          previewVariant="list"
          images={make(names)}
          onRemove={(id) => setNames((prev) => prev.filter((n) => n !== id))}
        />
      )
    }
    act(() => root.render(<ListHarness />))
    pressRemove("a")
    expect(document.activeElement).toBe(removeButton("b"))
  })
})
