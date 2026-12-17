/**
 * @vitest-environment jsdom
 *
 * Sheet（snapPoints）を離したときの行き先を「勢いのまま止まる位置」で選ぶこと（着地の予測）と、
 * 一番上の段より上へ引いたときの端の抵抗、ドラッグ中に途中の値を誰へ知らせるかを固定する。
 *
 * jsdom はレイアウトしないので、ばねは動かず行き先へ置かれる（行き先の選び方だけを見る）。
 * 時刻は PointerEvent の timeStamp で決まるため、イベントごとに固定する。
 * 実時間の動き（掴み直し・ばね）は __tests__/browser/sheet-interruptible.test.tsx。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Sheet, SheetContent, SheetTitle, unRubberBandClamp, type SnapPoint } from "../src/components/ui/sheet"
import { rubberBandClamp } from "../src/lib/motion"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
let root: Root | null = null

afterEach(() => {
  if (root) act(() => root!.unmount())
  root = null
  container?.remove()
  container = null
  document.body.innerHTML = ""
})

function mount(ui: React.ReactElement) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(ui))
}

const content = () => document.querySelector<HTMLElement>('[data-slot="sheet-content"]')

function pointer(target: Element, type: string, y: number, timeStamp: number) {
  const ev = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 100, clientY: y, button: 0, buttons: 1 })
  Object.defineProperty(ev, "pointerType", { value: "touch" })
  Object.defineProperty(ev, "pointerId", { value: 1 })
  Object.defineProperty(ev, "timeStamp", { value: timeStamp })
  act(() => {
    target.dispatchEvent(ev)
  })
}

/**
 * ハンドルを dy px 動かす。stepMs ごとに 4 回に分けて動かし、最後の移動から releaseAfterMs 後に離す。
 * releaseAfterMs が 40ms 以上なら「指を止めてから離した」（速度 0）。
 */
function drag(dy: number, { stepMs = 16, releaseAfterMs = 0 } = {}) {
  const handle = content()!.querySelector<HTMLElement>(".cursor-grab")!
  pointer(handle, "pointerdown", 400, 1000)
  for (let i = 1; i <= 4; i++) pointer(handle, "pointermove", 400 + (dy * i) / 4, 1000 + i * stepMs)
  pointer(handle, "pointerup", 400 + dy, 1000 + 4 * stepMs + releaseAfterMs)
}

function Controlled({ initial, onSnap, onOpenChange }: {
  initial: SnapPoint
  onSnap?: (s: SnapPoint | null) => void
  onOpenChange?: (open: boolean) => void
}) {
  const [open, setOpen] = React.useState(true)
  const [snap, setSnap] = React.useState<SnapPoint | null>(initial)
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange?.(next)
        setOpen(next)
      }}
      snapPoints={[0.4, 0.9]}
      activeSnapPoint={snap}
      setActiveSnapPoint={(s) => {
        onSnap?.(s)
        setSnap(s)
      }}
    >
      <SheetContent side="bottom">
        <SheetTitle>2 段のシート</SheetTitle>
      </SheetContent>
    </Sheet>
  )
}

// jsdom の innerHeight は 768。比率 1 = 768px。

describe("snap の着地の予測（離した位置ではなく、勢いのまま止まる位置に近い段）", () => {
  it("下の段から 60px を短く速く上へ弾くと、上の段へ行く", () => {
    const onSnap = vi.fn()
    mount(<Controlled initial={0.4} onSnap={onSnap} />)
    drag(-60, { stepMs: 8 })
    expect(onSnap).toHaveBeenLastCalledWith(0.9)
  })

  it("同じ 60px でも、指を止めてから離すと元の段へ戻る", () => {
    const onSnap = vi.fn()
    mount(<Controlled initial={0.4} onSnap={onSnap} />)
    drag(-60, { releaseAfterMs: 100 })
    expect(onSnap).toHaveBeenLastCalledWith(0.4)
  })

  it("上の段から 100px を速く下へ弾くと下の段へ行く（閉じはしない）", () => {
    const onSnap = vi.fn()
    const onOpenChange = vi.fn()
    mount(<Controlled initial={0.9} onSnap={onSnap} onOpenChange={onOpenChange} />)
    drag(100, { stepMs: 8 })
    expect(onSnap).toHaveBeenLastCalledWith(0.4)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("下の段から下へ強く弾くと、位置が閉じる線の手前でも閉じる（#821 どおり最下段へ戻してから）", () => {
    const onSnap = vi.fn()
    const onOpenChange = vi.fn()
    mount(<Controlled initial={0.4} onSnap={onSnap} onOpenChange={onOpenChange} />)
    // 0.4 - 80/768 ≈ 0.30（閉じる線 0.2 より上）だが、80px / 32ms の勢いで予測は 0.2 を下回る
    drag(80, { stepMs: 8 })
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onSnap).toHaveBeenLastCalledWith(0.4)
  })
})

describe("snap の端の抵抗（一番上の段より上へ引く）", () => {
  it("上へ引いた量より少しだけ動き、引くほど増え方が鈍る。離すと一番上の段へ戻る", () => {
    const onSnap = vi.fn()
    mount(<Controlled initial={0.9} onSnap={onSnap} />)
    const el = content()!
    const handle = el.querySelector<HTMLElement>(".cursor-grab")!
    const percent = () => Number(/translate3d\(0, ([-\d.e]+)%/.exec(el.style.transform)![1])
    expect(percent()).toBe(0)
    pointer(handle, "pointerdown", 400, 1000)
    pointer(handle, "pointermove", 300, 1016)
    const first = -percent()
    pointer(handle, "pointermove", 200, 1032)
    const second = -percent()
    // 100px（≈ 0.13 = シートの高さ 0.9 の 14%）引いても、シートはそれより少ししか動かない
    expect(first).toBeGreaterThan(0)
    expect(first).toBeLessThan((100 / 768 / 0.9) * 100)
    expect(second).toBeGreaterThan(first)
    expect(second - first).toBeLessThan(first)
    pointer(handle, "pointerup", 200, 1200)
    expect(percent()).toBe(0)
    expect(onSnap).toHaveBeenLastCalledWith(0.9)
  })
})

describe("unRubberBandClamp — 端の外で掴んだ位置を、抵抗をかける前の位置へ戻す", () => {
  it("rubberBandClamp の逆になっている（範囲の中はそのまま）", () => {
    const d = 0.15
    for (const raw of [-0.5, -0.2, -0.05, 0, 0.3, 0.9, 1.0, 1.3]) {
      const shown = rubberBandClamp(raw, 0, 0.9, d)
      expect(unRubberBandClamp(shown, 0, 0.9, d)).toBeCloseTo(raw, 9)
    }
  })

  it("一番上の段より上で掴んで少し動かしても、端の方へ跳ばない", () => {
    const d = 0.15
    const grabbed = -0.05 // 見えている位置（抵抗で縮んだ値）
    const start = unRubberBandClamp(grabbed, 0, 0.9, d)
    // 指を上へ 1px（画面 800px）動かすと、もっと上へ少しだけ進む
    const next = rubberBandClamp(start - 1 / 800, 0, 0.9, d)
    expect(next).toBeLessThan(grabbed)
    expect(grabbed - next).toBeLessThan(1 / 800)
    // 逆変換しないで起点にすると、0 の方へ大きく戻ってしまう（直した不具合）
    expect(rubberBandClamp(grabbed - 1 / 800, 0, 0.9, d)).toBeGreaterThan(grabbed + 0.02)
  })
})

describe("ドラッグ中の途中の値", () => {
  it("非制御版でも consumer の setActiveSnapPoint には途中の比率が届き、Sheet の段（data-snap-active）は離すまで変えない", () => {
    const onSnap = vi.fn()
    mount(
      <Sheet open snapPoints={[0.4, 0.9]} setActiveSnapPoint={onSnap}>
        <SheetContent side="bottom">
          <SheetTitle>非制御</SheetTitle>
        </SheetContent>
      </Sheet>
    )
    const el = content()!
    const handle = el.querySelector<HTMLElement>(".cursor-grab")!
    pointer(handle, "pointerdown", 400, 1000)
    pointer(handle, "pointermove", 360, 1016)
    pointer(handle, "pointermove", 320, 1032)
    expect(el.getAttribute("data-snap-active")).toBe("0.4")
    const midway = onSnap.mock.calls.map(([v]) => v as number)
    expect(midway.length).toBeGreaterThan(0)
    expect(midway.every((v) => v > 0.4 && v < 0.9)).toBe(true)
    pointer(handle, "pointerup", 320, 1200)
    expect(onSnap).toHaveBeenLastCalledWith(0.4)
  })

  it("6px 未満しか動かさずに離した（タップ）ときは、途中の値を知らせない", () => {
    const onSnap = vi.fn()
    mount(<Controlled initial={0.4} onSnap={onSnap} />)
    const handle = content()!.querySelector<HTMLElement>(".cursor-grab")!
    pointer(handle, "pointerdown", 400, 1000)
    pointer(handle, "pointermove", 397, 1016)
    pointer(handle, "pointerup", 397, 1032)
    expect(onSnap).not.toHaveBeenCalled()
    expect(content()!.style.transform).toBe(`translate3d(0, ${((0.9 - 0.4) / 0.9) * 100}%, 0)`)
  })
})
