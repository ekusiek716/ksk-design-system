/**
 * @vitest-environment jsdom
 *
 * ImageGallery の表示中の位置が、images が減ったあとも範囲の外に残らない
 *
 * 以前は表示中の位置（active）を images の長さに合わせていなかった。
 * 3 枚目を表示中に images が 2 枚へ減る（写真を削除した・別の商品へ切り替えた等）と、
 *   - メインの画像が消えて空の枠になる
 *   - 枚数の表示が「3 / 2」になる
 *   - 「次の画像」が押せるまま・どのサムネイルも選択中にならない
 * という状態になっていた。
 *
 * 固定する契約: images が減ったら、表示中の位置は最後の画像に収まる。
 * そのあと images が増えても、元の位置へは飛ばない。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { ImageGallery, type GalleryImage } from "../src/components/ui/image-gallery"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const THREE: GalleryImage[] = [
  { src: "/a.jpg", alt: "A" },
  { src: "/b.jpg", alt: "B" },
  { src: "/c.jpg", alt: "C" },
]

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
})

function render(images: GalleryImage[]) {
  act(() => {
    root.render(<ImageGallery images={images} />)
  })
}

function click(label: string) {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
  if (!button) throw new Error(`${label} not found`)
  act(() => {
    button.click()
  })
}

function mainImage() {
  // サムネイルの img は button の中。メインの img はそれ以外。
  return Array.from(container.querySelectorAll("img")).find((img) => !img.closest("button")) ?? null
}

function counterText() {
  return Array.from(container.querySelectorAll("span"))
    .map((s) => s.textContent ?? "")
    .find((t) => /^\d+ \/ \d+$/.test(t))
}

describe("ImageGallery: images が減ったときの表示中の位置", () => {
  it("3 枚目を表示中に 2 枚へ減ると、最後の画像（2 枚目）を表示する", () => {
    render(THREE)
    click("次の画像")
    click("次の画像")
    expect(mainImage()?.getAttribute("src")).toBe("/c.jpg")

    render(THREE.slice(0, 2))
    expect(mainImage()?.getAttribute("src")).toBe("/b.jpg")
    expect(counterText()).toBe("2 / 2")
    expect(
      container.querySelector<HTMLButtonElement>('button[aria-label="次の画像"]')?.disabled,
    ).toBe(true)
    expect(
      container.querySelector('button[aria-label="画像 2"]')?.getAttribute("aria-pressed"),
    ).toBe("true")
  })

  it("減ったあとに「前の画像」で 1 つ前へ戻れる", () => {
    render(THREE)
    click("次の画像")
    click("次の画像")
    render(THREE.slice(0, 2))
    click("前の画像")
    expect(mainImage()?.getAttribute("src")).toBe("/a.jpg")
    expect(counterText()).toBe("1 / 2")
  })

  it("減ったあとに元の枚数へ戻っても、表示中の画像のまま（元の位置へ飛ばない）", () => {
    render(THREE)
    click("次の画像")
    click("次の画像")
    render(THREE.slice(0, 2))
    render(THREE)
    expect(mainImage()?.getAttribute("src")).toBe("/b.jpg")
    expect(counterText()).toBe("2 / 3")
  })

  it("減ったあとに画像を押すと、onImageClick には収めた位置が渡る", () => {
    const clicked: number[] = []
    const renderWithClick = (images: GalleryImage[]) =>
      act(() => {
        root.render(<ImageGallery images={images} onImageClick={(i) => clicked.push(i)} />)
      })
    renderWithClick(THREE)
    click("次の画像")
    click("次の画像")
    renderWithClick(THREE.slice(0, 2))
    // メインの画像を押す主操作のボタン（aria-label は表示中の画像の名前）
    click("画像 2")
    expect(clicked).toEqual([1])
  })

  it("images が空になっても落ちない", () => {
    render(THREE)
    click("次の画像")
    render([])
    expect(mainImage()).toBeNull()
  })

  it("1 枚に減ると、その 1 枚を表示する", () => {
    render(THREE)
    click("次の画像")
    click("次の画像")
    render(THREE.slice(0, 1))
    expect(mainImage()?.getAttribute("src")).toBe("/a.jpg")
  })
})
