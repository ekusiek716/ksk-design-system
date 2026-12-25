import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { CoachMarkOverlay } from "@/components/patterns/coach-mark-overlay"
import "@/index.css"

/**
 * CoachMarkOverlay が、selector に当たる要素のうち見えている要素を照らすことを
 * 実ブラウザで固定する（issue #1040）。
 *
 * PC 用・スマホ用の同じボタンを CSS で出し分ける画面（`hidden lg:block` と `lg:hidden`）では、
 * これまで `document.querySelector` が DOM で先にある隠れた方（display: none・大きさ 0）を選び、
 * 画面の左上の角に 16px の明かりと吹き出しを出していた。見えているボタンは暗いままだった。
 *
 * 見えている要素が 1 つも無いとき（隠れた要素だけ・当たる要素なし）の動きは今回変えない。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  window.scrollTo(0, 0)
})

async function mount(node: React.ReactElement, width: number) {
  await page.viewport(width, 700)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
  // 100ms 後の測り直しと、吹き出しの位置決めを待つ
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 200))
  })
}

const STEPS = [{ selector: '[aria-label="設定"]', title: "設定", desc: "ここから設定" }]

/** PC 用（DOM で先・幅 1024 未満で隠れる）とスマホ用（幅 1024 以上で隠れる）の同じボタン */
function SplitPage() {
  return (
    <div>
      <div className="hidden lg:block" style={{ paddingTop: 120, paddingLeft: 400 }}>
        <button type="button" aria-label="設定" data-testid="pc" style={{ width: 160, height: 48 }}>
          PC の設定
        </button>
      </div>
      <div className="lg:hidden" style={{ paddingTop: 300, paddingLeft: 200 }}>
        <button type="button" aria-label="設定" data-testid="sp" style={{ width: 120, height: 44 }}>
          スマホの設定
        </button>
      </div>
      <CoachMarkOverlay open steps={STEPS} onComplete={() => {}} />
    </div>
  )
}

/** 照らす枠（spotlight）。outline を持つ fixed の要素 */
function spotlight() {
  const scope = document.querySelector<HTMLElement>('[data-slot="coach-mark-overlay"]')!
  const el = Array.from(scope.querySelectorAll<HTMLElement>("div")).find(
    (d) => d.style.position === "fixed" && d.style.outline !== "",
  )
  return el ?? null
}

function balloon() {
  return document.querySelector<HTMLElement>('[data-slot="coach-mark"]')
}

/** 照らす枠が、対象の矩形を padding（既定 8）だけ広げた位置にあること */
function expectSpotlightAround(target: HTMLElement) {
  const t = target.getBoundingClientRect()
  expect(t.width).toBeGreaterThan(0)
  const s = spotlight()
  expect(s).not.toBeNull()
  const r = s!.getBoundingClientRect()
  expect(Math.round(r.left)).toBe(Math.round(Math.max(0, t.left - 8)))
  expect(Math.round(r.top)).toBe(Math.round(Math.max(0, t.top - 8)))
  expect(Math.round(r.width)).toBe(Math.round(t.width + 16))
  expect(Math.round(r.height)).toBe(Math.round(t.height + 16))
}

describe("CoachMarkOverlay が見えている対象を照らす（issue #1040）", () => {
  it("スマホの幅: DOM で先にある隠れた PC 用を飛ばし、見えているスマホ用を照らす", async () => {
    await mount(<SplitPage />, 390)
    const sp = container!.querySelector<HTMLElement>('[data-testid="sp"]')!
    expectSpotlightAround(sp)
    // 吹き出しも左上の角ではなく、見えているボタンの近くに付く
    const b = balloon()
    expect(b).not.toBeNull()
    const br = b!.getBoundingClientRect()
    const tr = sp.getBoundingClientRect()
    expect(br.top).toBeGreaterThanOrEqual(tr.bottom)
  })

  it("PC の幅: 見えている PC 用を照らす", async () => {
    await mount(<SplitPage />, 1024)
    const pc = container!.querySelector<HTMLElement>('[data-testid="pc"]')!
    expectSpotlightAround(pc)
  })

  it("開いたまま幅が変わって出し分けが入れ替わったら、見えている方を照らし直す", async () => {
    await mount(<SplitPage />, 1024)
    const pc = container!.querySelector<HTMLElement>('[data-testid="pc"]')!
    expectSpotlightAround(pc)
    await page.viewport(390, 700)
    await act(async () => {
      window.dispatchEvent(new Event("resize"))
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    const sp = container!.querySelector<HTMLElement>('[data-testid="sp"]')!
    expectSpotlightAround(sp)
  })

  it("visibility: hidden（invisible）で大きさだけ持つ要素も飛ばす", async () => {
    await mount(
      <div>
        <div className="invisible" style={{ paddingTop: 40, paddingLeft: 20 }}>
          <button type="button" aria-label="設定" style={{ width: 100, height: 44 }}>見えない設定</button>
        </div>
        <div style={{ paddingTop: 200, paddingLeft: 160 }}>
          <button type="button" aria-label="設定" data-testid="shown" style={{ width: 120, height: 44 }}>
            見える設定
          </button>
        </div>
        <CoachMarkOverlay open steps={STEPS} onComplete={() => {}} />
      </div>,
      390,
    )
    expectSpotlightAround(container!.querySelector<HTMLElement>('[data-testid="shown"]')!)
  })

  it("見えている要素が無いとき（隠れた要素だけ）は従来どおり、最初に当たった要素の位置を使う", async () => {
    await mount(
      <div>
        <div className="hidden">
          <button type="button" aria-label="設定">隠れた設定</button>
        </div>
        <CoachMarkOverlay open steps={STEPS} onComplete={() => {}} />
      </div>,
      390,
    )
    // 隠れた要素の矩形は 0×0・左上。照らす枠は padding の分だけの 16×16 で左上に出る（従来の動き）
    const r = spotlight()!.getBoundingClientRect()
    expect({ left: r.left, top: r.top, width: r.width, height: r.height }).toEqual({
      left: 0,
      top: 0,
      width: 16,
      height: 16,
    })
  })

  it("当たる要素が無いときは従来どおり、照らす枠を出さず画面中央に出す", async () => {
    await mount(<CoachMarkOverlay open steps={STEPS} onComplete={() => {}} />, 390)
    expect(spotlight()).toBeNull()
    const scope = document.querySelector<HTMLElement>('[data-slot="coach-mark-overlay"]')!
    expect(scope.querySelector(".fixed.inset-0")).not.toBeNull()
  })
})
