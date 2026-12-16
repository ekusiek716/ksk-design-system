import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import { Alert } from "@/components/ui/alert"
import "@/index.css"

/**
 * Alert（prop ベース）のアイコンが 1 行目の文字と縦中央でそろうこと。
 * 固定高のアイコンを行頭に置くだけだと、24px のアイコンと 21px の行で 1.5px、
 * 説明だけ（mt-1 付き）だと 2.5px ずれていた。アイコンの入れ物を 1 行目の行高（1lh）にして直した。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
  container = undefined
})

function mount(node: React.ReactElement) {
  container = document.createElement("div")
  container.style.width = "384px"
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root!.render(node)
  })
}

const dot = <svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="9" fill="currentColor" /></svg>

/** アイコンの中心と、1 行目の行の中心の差（px） */
function offset() {
  const alert = container!.querySelector('[data-slot="alert"]')!
  const icon = alert.querySelector("svg")!.getBoundingClientRect()
  const first = alert.querySelector<HTMLElement>(".typo-label-md, .typo-body-sm:not([data-slot=alert-icon])")!
  const lineHeight = parseFloat(getComputedStyle(first).lineHeight)
  return icon.top + icon.height / 2 - (first.getBoundingClientRect().top + lineHeight / 2)
}

const long = "通信が不安定なため、入力内容を送れませんでした。電波の良い場所でもう一度お試しください。それでも直らない場合は、お問い合わせフォームからご連絡ください。"

describe("Alert: アイコンと 1 行目の文字の縦位置", () => {
  for (const variant of ["success", "info", "error", "warning"] as const) {
    it(`${variant}: タイトルあり`, () => {
      mount(<Alert variant={variant} title="タイトル" description="説明です。" />)
      expect(Math.abs(offset())).toBeLessThan(0.25)
    })
    it(`${variant}: 説明だけ`, () => {
      mount(<Alert variant={variant} description="説明だけです。" />)
      expect(Math.abs(offset())).toBeLessThan(0.25)
    })
    it(`${variant}: 複数行`, () => {
      mount(<Alert variant={variant} title="タイトル" description={long} />)
      expect(Math.abs(offset())).toBeLessThan(0.25)
    })
  }

  for (const variant of ["inline-info", "inline-caution", "inline-warning"] as const) {
    it(`${variant}: アイコン付き（タイトルあり / 説明だけ）`, () => {
      mount(<Alert variant={variant} title="タイトル" description="説明です。" icon={dot} />)
      expect(Math.abs(offset())).toBeLessThan(0.25)
      mount(<Alert variant={variant} description="説明だけです。" icon={dot} />)
      expect(Math.abs(offset())).toBeLessThan(0.25)
    })
  }

  it("文字スケール（--Product-Type-Scale）を変えても、そろったまま", () => {
    mount(
      <div style={{ ["--Product-Type-Scale" as string]: 1.25 }}>
        <Alert variant="warning" title="タイトル" description={long} />
      </div>,
    )
    expect(Math.abs(offset())).toBeLessThan(0.25)
  })
})
