import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page, userEvent } from "vitest/browser"
import { ScrollArea } from "@/components/ui/scroll-area"
import "@/index.css"

/**
 * ScrollArea のスクロール領域（viewport・tabIndex=0）にキーボードでフォーカスしたとき、
 * フォーカスリングが実際に画面に描かれることを、フォーカス前後の画素の差で確かめる。
 *
 * viewport の ring（外側の box-shadow）は、同じ大きさの Root の overflow-hidden に
 * 全部切り取られ、何も見えていなかった（bundletube の IconPicker・DS の MultiSelect の一覧・
 * AdminShell のサイドバーが該当）。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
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

/** --Focus-High-Emphasis の実際の色（rgb） */
function focusColor(): [number, number, number] {
  const probe = document.createElement("div")
  probe.style.color = "var(--Focus-High-Emphasis)"
  document.body.appendChild(probe)
  const m = getComputedStyle(probe).color.match(/\d+(\.\d+)?/g)!.map(Number)
  probe.remove()
  return [m[0], m[1], m[2]]
}

/** スクリーンショットの中で、フォーカスの色に近い画素の数 */
async function countFocusPixels(base64: string) {
  const img = new Image()
  img.src = `data:image/png;base64,${base64}`
  await img.decode()
  const canvas = document.createElement("canvas")
  canvas.width = img.width
  canvas.height = img.height
  const ctx = canvas.getContext("2d")!
  ctx.drawImage(img, 0, 0)
  const { data } = ctx.getImageData(0, 0, img.width, img.height)
  const [r, g, b] = focusColor()
  let count = 0
  for (let i = 0; i < data.length; i += 4) {
    if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 60) count++
  }
  return count
}

function Example({ className }: { className?: string }) {
  return (
    <div data-testid="frame" style={{ padding: 12, width: 240 }}>
      <button type="button">前</button>
      <ScrollArea className={className}>
        <div style={{ height: 400 }}>
          {Array.from({ length: 20 }, (_, i) => (
            <p key={i}>行 {i + 1}</p>
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}

describe("ScrollArea のフォーカスリング", () => {
  for (const [className, scrolled] of [
    ["h-40", false],
    ["h-40 rounded-lg border border-[var(--Border-Low-Emphasis)]", false],
    ["h-40", true],
  ] as const) {
    it(`キーボードでフォーカスすると、リングが描かれる（className="${className}"${scrolled ? "・途中までスクロール" : ""}）`, async () => {
      await mount(<Example className={className} />)
      await wait(50)
      if (scrolled) {
        document.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!.scrollTop = 120
        await wait(50)
      }
      const frame = document.querySelector<HTMLElement>("[data-testid='frame']")!
      const before = await countFocusPixels(await shot(frame))
      const prev = await page.getByRole("button", { name: "前" }).element()
      ;(prev as HTMLElement).focus()
      await userEvent.tab()
      const viewport = document.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!
      expect(document.activeElement).toBe(viewport)
      expect(viewport.matches(":focus-visible")).toBe(true)
      await wait(50)
      const after = await countFocusPixels(await shot(frame))
      // 3px のリングが四辺に描かれる。角丸と縁のにじみを見込んで、周囲の長さ × 1px ぶんを下限にする
      //（リングが切り取られていた修正前は、フォーカスの色の画素が 0 だった）
      const { width, height } = viewport.getBoundingClientRect()
      expect(after - before).toBeGreaterThan(2 * (width + height))
    })
  }
})
