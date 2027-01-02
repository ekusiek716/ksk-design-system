import { afterEach, describe, expect, it, vi } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { cdp, page } from "vitest/browser"
import { Sheet, SheetContent, SheetTitle, type SnapPoint } from "@/components/ui/sheet"
import "@/index.css"

/**
 * Sheet（Web）の入場を「その開いている回で、もう入ってきたか」で決めることを実ブラウザ（chromium）で固定する。
 *
 * - 中身が DOM に入るのが遅れても（重い中身・遅い端末・遅延読み込み）、外から入ってくる
 * - 開いたまま中身が作り直されても（key・swipeToClose・side の付け替え）、入場をやり直さない
 * - 入ってくる途中で作り直されたら、見えている位置から続ける
 *
 * 位置は、要素が DOM に入った直後と style が書かれるたびに MutationObserver で記録する
 * （フレームの後に読むと、負荷でフレームが遅れたときに進んだ後の位置を測ってしまう）。
 * 「途中」を扱うテストは rAF を手で進める（holdFrames）。本物のフレームだと、負荷で数百 ms 飛んだときに
 * 途中を通り越して着いてしまう。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** 中身の描画にかける時間（ms）。以前の「作り直し」の判定（開いてから 100ms）より十分長い */
const SLOW_MS = 250

type Axis = "x" | "y"
interface Sample {
  el: HTMLElement
  offset: number
  opacity: number
}

let root: Root | undefined
let container: HTMLDivElement | undefined
let observer: MutationObserver | undefined
let samples: Sample[] = []

afterEach(async () => {
  releaseFrames()
  observer?.disconnect()
  await cdp().send("Emulation.setEmulatedMedia", { features: [] })
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  document.body.style.pointerEvents = ""
})

// 待つのに使う rAF は、手で進める間も本物を使う
const realFrame = window.requestAnimationFrame.bind(window)
const frame = () => new Promise<void>((resolve) => realFrame(() => resolve()))

let held: Map<number, FrameRequestCallback> | undefined
let heldId = 0
let heldClock = 0

/** ここから rAF を止め、step() で 1 フレーム（16ms）ずつ進める */
function holdFrames() {
  held = new Map()
  heldClock = 0
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    heldId += 1
    held!.set(heldId, cb)
    return heldId
  })
  vi.stubGlobal("cancelAnimationFrame", (id: number) => held?.delete(id))
}

async function step() {
  const now = [...held!.keys()]
  heldClock += 16
  await act(async () => {
    for (const id of now) {
      const cb = held!.get(id)
      held!.delete(id)
      cb?.(heldClock)
    }
  })
}

async function stepUntil(check: () => boolean, label: string) {
  for (let i = 0; !check(); i++) {
    if (i > 120) throw new Error(`進めても届かなかった: ${label}`)
    await step()
  }
}

/** 本物の rAF に戻し、待っていたものを続ける */
function releaseFrames() {
  if (!held) return
  const rest = [...held.values()]
  held = undefined
  vi.unstubAllGlobals()
  for (const cb of rest) realFrame(cb)
}

async function until(check: () => boolean, label: string, timeout = 5000) {
  const start = performance.now()
  while (!check()) {
    if (performance.now() - start > timeout) throw new Error(`待ちきれなかった: ${label}`)
    await frame()
  }
}

const content = () => document.querySelector<HTMLElement>('[data-slot="sheet-content"]')

function offsetOf(el: HTMLElement, axis: Axis): number {
  const m = /translate3d\(\s*([-\d.e]+)(px|%)?,\s*([-\d.e]+)(px|%)?,/.exec(el.style.transform)
  if (!m) return 0
  const value = Number(axis === "x" ? m[1] : m[3])
  return (axis === "x" ? m[2] : m[4]) === "%" ? (value / 100) * el.offsetHeight : value
}

const opacityOf = (el: HTMLElement) => (el.style.opacity === "" ? 1 : Number(el.style.opacity))

/** ここから先のシートの位置を記録する */
function record(axis: Axis = "y") {
  observer?.disconnect()
  samples = []
  observer = new MutationObserver(() => {
    for (const el of document.querySelectorAll<HTMLElement>('[data-slot="sheet-content"]')) {
      samples.push({ el, offset: offsetOf(el, axis), opacity: opacityOf(el) })
    }
  })
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] })
}

/** rest の位置で 3 フレーム続けて動かなくなるまで待つ */
async function settled(axis: Axis = "y", rest: (el: HTMLElement) => number = () => 0) {
  let still = 0
  let last = NaN
  await until(() => {
    const el = content()
    if (!el) return false
    const at = offsetOf(el, axis)
    still = Math.abs(at - last) < 0.05 && Math.abs(at - rest(el)) < 0.5 ? still + 1 : 0
    last = at
    return still >= 3
  }, "止まる")
}

/** 入り始めにシートの大きさの半分より外にいて、そのあと開いた位置に止まる */
async function expectEnters(axis: Axis = "y", rest?: (el: HTMLElement) => number) {
  await until(() => samples.length > 0, "シートが出る")
  const first = samples[0]
  const size = axis === "x" ? first.el.offsetWidth : first.el.offsetHeight
  expect(first.offset).toBeGreaterThan((rest?.(first.el) ?? 0) + size * 0.3)
  await settled(axis, rest)
}

async function mount(node: React.ReactElement) {
  await page.viewport(390, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await rerender(node)
}

async function rerender(node: React.ReactElement) {
  await act(async () => {
    root!.render(node)
  })
}

/** 描画に SLOW_MS かかる中身（最初の描画だけ） */
function SlowBody() {
  React.useState(() => {
    const until = performance.now() + SLOW_MS
    while (performance.now() < until) {
      // 描画が重い中身の代わり
    }
  })
  return <div style={{ height: 300 }} />
}

interface DemoProps extends Omit<React.ComponentProps<typeof SheetContent>, "ref"> {
  open?: boolean
  slow?: boolean
  snap?: SnapPoint
  contentKey?: string
}

function Demo({ open = true, slow = false, snap, contentKey, side = "bottom", ...props }: DemoProps) {
  return (
    <Sheet open={open} {...(snap ? { snapPoints: [0.4, 0.9], activeSnapPoint: snap, setActiveSnapPoint: () => {} } : {})}>
      <SheetContent key={contentKey} side={side} {...props}>
        <SheetTitle>メモ</SheetTitle>
        {slow ? <SlowBody /> : <div style={{ height: 300 }} />}
      </SheetContent>
    </Sheet>
  )
}

const snapRest = (el: HTMLElement) => (0.5 / 0.9) * el.offsetHeight

describe("中身が DOM に入るのが遅れても、外から入る", () => {
  it.each([
    ["下シート", { side: "bottom" as const }, "y" as const, undefined],
    ["浮いた下シート", { side: "float" as const }, "y" as const, undefined],
    ["下シート（swipeToClose）", { side: "bottom" as const, swipeToClose: true }, "y" as const, undefined],
    ["横ドロワー（swipeToClose）", { side: "right" as const, swipeToClose: true }, "x" as const, undefined],
    ["snapPoints", { side: "bottom" as const, snap: 0.4 as SnapPoint }, "y" as const, snapRest],
  ])("%s", async (_name, props, axis, rest) => {
    record(axis)
    await mount(<Demo slow {...props} />)
    await expectEnters(axis, rest)
  })

  it("StrictMode（開いた直後に作り直される）でも入る", async () => {
    record()
    await mount(
      <React.StrictMode>
        <Demo slow swipeToClose />
      </React.StrictMode>
    )
    await expectEnters()
  })

  it("開いた後に SheetContent が読み込まれても入る（遅延読み込み）", async () => {
    let load!: () => void
    const Lazy = React.lazy(
      () =>
        new Promise<{ default: React.ComponentType }>((resolve) => {
          load = () =>
            resolve({
              default: () => (
                <SheetContent side="bottom">
                  <SheetTitle>遅延読み込み</SheetTitle>
                  <div style={{ height: 300 }} />
                </SheetContent>
              ),
            })
        })
    )
    record()
    await mount(
      <Sheet open>
        <React.Suspense fallback={null}>
          <Lazy />
        </React.Suspense>
      </Sheet>
    )
    const openedAt = performance.now()
    await until(() => performance.now() - openedAt > SLOW_MS, "読み込み中")
    expect(content()).toBeNull()
    await act(async () => load())
    await expectEnters()
  })

  it("閉じて開き直した回も、もう一度入る", async () => {
    await mount(<Demo swipeToClose />)
    await settled()
    await rerender(<Demo swipeToClose open={false} />)
    await until(() => content() == null, "外れる")
    record()
    await rerender(<Demo swipeToClose slow />)
    await expectEnters()
  })

  it("閉じると同時に SheetContent を外す書き方でも、開き直すと入る", async () => {
    const Conditional = ({ open, slow }: { open: boolean; slow?: boolean }) => (
      <Sheet open={open}>
        {open && (
          <SheetContent side="bottom">
            <SheetTitle>メモ</SheetTitle>
            {slow ? <SlowBody /> : <div style={{ height: 300 }} />}
          </SheetContent>
        )}
      </Sheet>
    )
    await mount(<Conditional open />)
    await settled()
    await rerender(<Conditional open={false} />)
    await until(() => content() == null, "外れる")
    record()
    await rerender(<Conditional open slow />)
    await expectEnters()
  })

  it("動きを減らす設定では、遅れてもフェードで出る（位置は動かさない）", async () => {
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    record()
    await mount(<Demo slow swipeToClose />)
    await until(() => samples.length > 0, "シートが出る")
    expect(samples[0].opacity).toBeLessThan(1)
    await until(() => samples.at(-1)!.opacity === 1, "フェードが終わる")
    expect(Math.max(...samples.map((s) => s.offset))).toBe(0)
  })
})

describe("開いたまま中身が作り直されても、入場をやり直さない", () => {
  /** 付け替えの前後で開いた位置から動いていない（入り直していない） */
  async function expectStays(rest: (el: HTMLElement) => number = () => 0) {
    await settled("y", rest)
    expect(samples.length).toBeGreaterThan(0)
    for (const s of samples) expect(Math.abs(s.offset - rest(s.el))).toBeLessThan(0.5)
  }

  it("key が変わって SheetContent ごと作り直された", async () => {
    await mount(<Demo contentKey="a" />)
    await settled()
    const before = content()
    record()
    await rerender(<Demo contentKey="b" />)
    await expectStays()
    expect(content()).not.toBe(before)
  })

  it("StrictMode でも、入り終えた後に key が変わってやり直さない", async () => {
    const strict = (key: string) => (
      <React.StrictMode>
        <Demo contentKey={key} swipeToClose />
      </React.StrictMode>
    )
    await mount(strict("a"))
    await settled()
    const before = content()
    record()
    await rerender(strict("b"))
    await expectStays()
    expect(content()).not.toBe(before)
  })

  it("StrictMode で、入り終えた SheetContent を残したまま 2 つ目を足しても、2 つ目は入り直さない", async () => {
    const strict = (two: boolean) => (
      <React.StrictMode>
        <Sheet open>
          <SheetContent side="bottom">
            <SheetTitle>1 つ目</SheetTitle>
            <div style={{ height: 300 }} />
          </SheetContent>
          {two && (
            <SheetContent side="bottom">
              <SheetTitle>2 つ目</SheetTitle>
              <div style={{ height: 300 }} />
            </SheetContent>
          )}
        </Sheet>
      </React.StrictMode>
    )
    await mount(strict(false))
    await settled()
    const first = content()
    record()
    await rerender(strict(true))
    await until(() => samples.some((s) => s.el !== first), "2 つ目が出る")
    expect(Math.max(...samples.map((s) => s.offset))).toBeLessThan(0.5)
  })

  it("作り直しの描画が重くても、やり直さない", async () => {
    await mount(<Demo contentKey="a" swipeToClose />)
    await settled()
    record()
    await rerender(<Demo contentKey="b" swipeToClose slow />)
    await expectStays()
  })

  it("swipeToClose が付いた・外れた", async () => {
    await mount(<Demo />)
    await settled()
    record()
    await rerender(<Demo swipeToClose />)
    await expectStays()
    record()
    await rerender(<Demo />)
    await settled()
    expect(Math.max(...samples.map((s) => s.offset))).toBeLessThan(0.5)
  })

  it("snapPoints の段に止まったまま作り直された", async () => {
    await mount(<Demo snap={0.4} contentKey="a" />)
    await settled("y", snapRest)
    record()
    await rerender(<Demo snap={0.4} contentKey="b" />)
    await expectStays(snapRest)
  })

  it.each([false, true])("CSS の動きで入った右のドロワーから下シートへ変わった（swipeToClose=%s）", async (swipeToClose) => {
    await mount(<Demo side="right" />)
    await until(() => {
      const el = content()
      return el != null && el.getAnimations().every((a) => a.playState === "finished")
    }, "右から入り終わる")
    await frame()
    await frame()
    record()
    await rerender(<Demo side="bottom" swipeToClose={swipeToClose} />)
    await settled()
    expect(samples.length).toBeGreaterThan(0)
    expect(Math.max(...samples.map((s) => s.offset))).toBeLessThan(0.5)
  })
})

describe("CSS の動きで出るドロワーを、閉じる途中で開き直した", () => {
  it("表示されたあと下シートへ変わっても、入り直さない", async () => {
    await mount(<Demo side="right" />)
    await until(() => content() != null, "右のドロワーが出る")
    const el = content()!
    await rerender(<Demo side="right" open={false} />)
    // 閉じる動きの途中で止めておく（負荷で閉じ終わってしまわないように）
    for (const a of el.getAnimations()) a.pause()
    await rerender(<Demo side="right" />)
    // 同じ要素が残ったまま開き直した
    expect(content()).toBe(el)
    for (let i = 0; i < 4; i++) await frame()
    record()
    await rerender(<Demo side="bottom" />)
    await settled()
    expect(samples.length).toBeGreaterThan(0)
    expect(Math.max(...samples.map((s) => s.offset))).toBeLessThan(0.5)
  })
})

describe("入ってくる途中で作り直された", () => {
  const swipe = { swipeToClose: true }
  const snap = { snap: 0.4 as SnapPoint }
  const drawer = { side: "right" as const, swipeToClose: true }

  /** 次の描画で作り直された要素が、いま見えている位置から続ける */
  async function expectContinues(next: React.ReactElement, axis: Axis = "y", rest?: (el: HTMLElement) => number) {
    const old = content()!
    const seen = offsetOf(old, axis)
    await rerender(next)
    const first = samples.find((s) => s.el !== old)!
    expect(Math.abs(first.offset - seen)).toBeLessThan(2)
    releaseFrames()
    await settled(axis, rest)
  }

  it.each<[string, DemoProps, DemoProps, Axis, ((el: HTMLElement) => number) | undefined]>([
    ["下シートの key", {}, { contentKey: "b" }, "y", undefined],
    ["swipeToClose が付いた", {}, swipe, "y", undefined],
    ["横ドロワーの key", drawer, { ...drawer, contentKey: "b" }, "x", undefined],
    ["snapPoints の key", snap, { ...snap, contentKey: "b" }, "y", snapRest],
  ])("見えている位置から続ける（%s）", async (_name, before, after, axis, rest) => {
    holdFrames()
    record(axis)
    await mount(<Demo contentKey="a" {...before} />)
    const el = content()!
    const start = offsetOf(el, axis)
    const to = rest?.(el) ?? 0
    await stepUntil(() => offsetOf(el, axis) - to < (start - to) * 0.7, "入ってくる途中")
    expect(offsetOf(el, axis) - to).toBeGreaterThan((start - to) * 0.2)
    await expectContinues(<Demo contentKey="a" {...after} />, axis, rest)
  })

  it("閉じる途中で開き直し、戻る途中で作り直されても、見えている位置から続ける", async () => {
    await mount(<Demo contentKey="a" swipeToClose />)
    await settled()
    const el = content()!
    holdFrames()
    await rerender(<Demo contentKey="a" swipeToClose open={false} />)
    await stepUntil(() => offsetOf(el, "y") > el.offsetHeight * 0.4, "閉じる途中")
    await rerender(<Demo contentKey="a" swipeToClose />)
    expect(content()).toBe(el)
    await step()
    await step()
    expect(offsetOf(el, "y")).toBeGreaterThan(el.offsetHeight * 0.2)
    record()
    await expectContinues(<Demo contentKey="b" swipeToClose />)
  })

  it("動きを減らす設定のフェードの途中なら、見えている濃さから続ける（一瞬消えない）", async () => {
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    holdFrames()
    record()
    await mount(<Demo contentKey="a" />)
    const old = content()!
    await stepUntil(() => opacityOf(old) > 0.4, "フェードの途中")
    const seen = opacityOf(old)
    expect(seen).toBeLessThan(0.9)
    await rerender(<Demo contentKey="b" />)
    const el = content()!
    expect(el).not.toBe(old)
    expect(samples.find((s) => s.el === el)!.opacity).toBeCloseTo(seen, 2)
    await stepUntil(() => opacityOf(el) === 1, "フェードが終わる")
    expect(Math.min(...samples.filter((s) => s.el === el).map((s) => s.opacity))).toBeGreaterThanOrEqual(seen - 0.01)
  })

  it("開いた直後の effect で swipeToClose が付いても（画面の幅の判定など）、下から入る", async () => {
    function Switching() {
      const [swipeToClose, setSwipeToClose] = React.useState(false)
      // 利用側の「effect で画面の幅を見て変種を決める」書き方の再現
      // eslint-disable-next-line react-hooks/set-state-in-effect
      React.useEffect(() => setSwipeToClose(true), [])
      return <Demo swipeToClose={swipeToClose} />
    }
    record()
    await mount(<Switching />)
    const el = content()!
    expect(samples.find((s) => s.el === el)!.offset).toBeGreaterThan(el.offsetHeight * 0.5)
    await settled()
  })

  // CSS の動きで出る変種は「一度描かれたか」で決める。開いた commit の次のフレームはまだ最初の描画の前
  // （effect は描画の後に走りうる）なので、そこまでに変わったら入り、2 フレーム目の後なら入り直さない。
  it.each([
    [0, true],
    [1, true],
    [2, false],
  ])("右のドロワーが %i フレーム後に下シートへ変わったとき、下から入るか: %s", async (frames, enters) => {
    holdFrames()
    await mount(<Demo side="right" />)
    for (let i = 0; i < frames; i++) await step()
    record()
    await rerender(<Demo side="bottom" />)
    const el = content()!
    const max = Math.max(...samples.map((s) => s.offset))
    if (enters) expect(max).toBeGreaterThan(el.offsetHeight * 0.5)
    else expect(max).toBeLessThan(0.5)
    releaseFrames()
    await settled()
  })
})
