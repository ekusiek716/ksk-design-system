import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { cdp, page, userEvent } from "vitest/browser"
import { ScrollArea } from "@/components/ui/scroll-area"
import "@/index.css"

/**
 * ScrollArea のスクロール領域（viewport・tabIndex=0）にキーボードでフォーカスしたとき、
 * フォーカスリングが実際に画面に描かれることを、フォーカス前後の画素の差で確かめる。
 *
 * viewport の ring（外側の box-shadow）は、同じ大きさの Root の overflow-hidden に
 * 全部切り取られ、何も見えていなかった（bundletube の IconPicker・DS の MultiSelect の一覧・
 * AdminShell のサイドバーが該当）。forced-colors の outline も同じく切り取られていた。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  await cdp().send("Emulation.setEmulatedMedia", { features: [] })
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
})

async function mount(node: React.ReactElement) {
  await page.viewport(390, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function shot(el: HTMLElement) {
  return page.screenshot({ element: el, base64: true, save: false }) as unknown as Promise<string>
}

async function pixelsOf(base64: string) {
  const img = new Image()
  img.src = `data:image/png;base64,${base64}`
  await img.decode()
  const canvas = document.createElement("canvas")
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(img, 0, 0)
  return { width: img.width, height: img.height, data: ctx.getImageData(0, 0, img.width, img.height).data }
}

/** --Focus-High-Emphasis の実際の色（rgb） */
function focusColor(): [number, number, number] {
  const probe = document.createElement("div")
  probe.style.color = "var(--Focus-High-Emphasis)"
  document.body.appendChild(probe)
  const m = getComputedStyle(probe).color.match(/\d+(\.\d+)?/g)!.map(Number)
  probe.remove()
  return [m[0], m[1], m[2]]
}

type Px = Awaited<ReturnType<typeof pixelsOf>>

/**
 * ScrollArea の四辺の帯（縁から 4px・角の 12px は除く）ごとに、条件に合う画素の割合を返す。
 * リングが一部の辺だけ切り取られる場合も拾うため、辺ごとに見る。
 */
function edgeRatios(after: Px, match: (i: number) => boolean) {
  const { width: w, height: h } = after
  const band = 4
  const corner = 12
  const ratio = (x0: number, x1: number, y0: number, y1: number) => {
    let hit = 0
    let all = 0
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        all++
        if (match((y * w + x) * 4)) hit++
      }
    }
    return hit / all
  }
  return {
    top: ratio(corner, w - corner, 0, band),
    bottom: ratio(corner, w - corner, h - band, h),
    left: ratio(0, band, corner, h - corner),
    right: ratio(w - band, w, corner, h - corner),
  }
}

/** フォーカス前後で目に見えて色が変わった画素か */
function changed(before: Px, after: Px, i: number) {
  const a = after.data
  const b = before.data
  return Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60
}

function Example({ className, opaque = false }: { className?: string; opaque?: boolean }) {
  return (
    <div style={{ padding: 12, width: 240 }}>
      <button type="button">前</button>
      <ScrollArea className={className}>
        <div style={{ height: 400, background: opaque ? "rgb(240, 240, 240)" : undefined }}>
          {Array.from({ length: 20 }, (_, i) => (
            <p key={i}>行 {i + 1}</p>
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}

async function focusViewportByKeyboard() {
  const prev = await page.getByRole("button", { name: "前" }).element()
  ;(prev as HTMLElement).focus()
  await userEvent.tab()
  const viewport = document.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!
  expect(document.activeElement).toBe(viewport)
  expect(viewport.matches(":focus-visible")).toBe(true)
  await wait(50)
}

describe("ScrollArea のフォーカスリング", () => {
  for (const [label, className, scrolled, opaque] of [
    ["枠なし", "h-40", false, false],
    ["角丸・枠あり", "h-40 rounded-lg border border-[var(--Border-Low-Emphasis)]", false, false],
    ["途中までスクロール", "h-40", true, false],
    ["端まで背景のある子", "h-40 rounded-lg", false, true],
  ] as const) {
    it(`キーボードでフォーカスすると、四辺にリングが描かれる（${label}）`, async () => {
      await mount(<Example className={className} opaque={opaque} />)
      await wait(50)
      const area = document.querySelector<HTMLElement>("[data-slot='scroll-area']")!
      if (scrolled) {
        area.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!.scrollTop = 120
        await wait(50)
      }
      const before = await pixelsOf(await shot(area))
      await focusViewportByKeyboard()
      const after = await pixelsOf(await shot(area))
      expect(after.width).toBe(before.width)
      const { data } = after
      const ratios = edgeRatios(after, (i) => changed(before, after, i))
      // 3px のリング（スクリーンショット上はおよそ 2〜3 画素）が四辺の帯に出る。
      // 修正前（Root の overflow-hidden に切り取られていた）は四辺とも 0、
      // viewport の内側（ring-inset）に描く案では、端まで背景のある子に覆われて 0 だった
      for (const [edge, value] of Object.entries(ratios)) {
        expect(value, edge).toBeGreaterThan(0.3)
      }
      // 変わった画素がフォーカスの色に近い（別の何かが変わったのではない）
      const [r, g, bl] = focusColor()
      let focusLike = 0
      for (let i = 0; i < data.length; i += 4) {
        if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - bl) < 60) focusLike++
      }
      expect(focusLike).toBeGreaterThan(after.width + after.height)
    })
  }

  it("forced-colors モードでも、キーボードでフォーカスすると四辺の表示が変わる", async () => {
    await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "forced-colors", value: "active" }] })
    await mount(<Example className="h-40" />)
    await wait(50)
    const area = document.querySelector<HTMLElement>("[data-slot='scroll-area']")!
    const before = await pixelsOf(await shot(area))
    await focusViewportByKeyboard()
    const after = await pixelsOf(await shot(area))
    expect(after.width).toBe(before.width)
    const ratios = edgeRatios(after, (i) => changed(before, after, i))
    // 2px の outline が内側に出る（修正前は切り取られて、前後のスクリーンショットが同じだった）
    for (const [edge, value] of Object.entries(ratios)) {
      expect(value, edge).toBeGreaterThan(0.3)
    }
  })
})
