import { afterEach, describe, expect, it, vi } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { cdp, page } from "vitest/browser"
import { Sheet, SheetContent, SheetTitle, type SnapPoint } from "@/components/ui/sheet"
import { HapticsProvider, type HapticKind } from "@/lib/haptics"
import { springPresets, stepSpring } from "@/lib/motion"
import { advance, advanceUntil, restoreClock, stopClock } from "./manual-clock"
import "@/index.css"

/**
 * Sheet（Web）を指で掴める・投げられることを実ブラウザ（chromium）で固定する。
 * 原則は docs/motion-feel.md（掴む・投げる・途中で掴み直す・端で粘る・動きを減らす設定）。
 *
 * jsdom はレイアウトしない（シートの高さが 0）ので、動きは一瞬で終わる扱いになり確かめられない。
 * ここでは本物の rAF と PointerEvent の timeStamp（実時間）か、動きの途中を作るテストと段のテストでは止めた時計
 * （manual-clock.ts。フレームが遅れた回に「途中」を通り過ぎないように）で、
 * - 開く途中・戻る途中・段を移る途中の 30% / 70% で掴んでも、見えている位置から指に付いてくる（跳ばない）
 * - 速く弾くと閉じる（その速さのまま下へ消える）、ゆっくり離すと戻る
 * - snap の一番上の段より上へ引くと重くなり、離すと戻る
 * - 背景の暗さが指の位置に連動する、指が動いても React が描き直さない
 * - 閉じる動きは掴めない（取り消さない）、動きを減らす設定ではフェードになる
 * を確かめる。段（snapPoints）に落ち着いたときの触覚（selection）は、掴んだときと違う段へ落ち着いたときだけ。
 * 指の操作は mouse の PointerEvent を直接送る（シートは pointerType / buttons /
 * timeStamp だけを見るので、実機のマウス操作と同じ経路を通る）。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  restoreClock()
  await cdp().send("Emulation.setEmulatedMedia", { features: [] })
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  document.body.style.pointerEvents = ""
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

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** detail は待ち切れたときだけ呼び、エラーに足す（何が起きていたかを切り分けるための値） */
async function until(check: () => boolean, label: string, timeout = 3000, detail?: () => string) {
  const start = performance.now()
  while (!check()) {
    if (performance.now() - start > timeout) {
      throw new Error(`待ちきれなかった: ${label}${detail ? `\n${detail()}` : ""}`)
    }
    await frame()
  }
}

function content() {
  return document.querySelector<HTMLElement>('[data-slot="sheet-content"]')
}

function overlay() {
  return document.querySelector<HTMLElement>('[data-slot="sheet-overlay"]')
}

/** translate3d の 1 つ目（x）か 2 つ目（y）の値。% のときはシートの高さで px に直す */
function offsetOf(el: HTMLElement, axis: "x" | "y" = "y"): number {
  // Chrome は読み戻すと translate3d(0px, 12px, 0px) の形に直す
  const m = /translate3d\(\s*([-\d.e]+)(px|%)?,\s*([-\d.e]+)(px|%)?,/.exec(el.style.transform)
  if (!m) return 0
  const value = Number(axis === "x" ? m[1] : m[3])
  const unit = axis === "x" ? m[2] : m[4]
  return unit === "%" ? (value / 100) * el.offsetHeight : value
}

function opacityOf(el: HTMLElement | null): number {
  if (!el || el.style.opacity === "") return 1
  return Number(el.style.opacity)
}

/** mouse の PointerEvent を送る（timeStamp は送った瞬間の実時間。指の速さを決め打ちにするときだけ渡す） */
function pointer(target: Element, type: string, x: number, y: number, buttons = 1, timeStamp?: number) {
  const event = new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons,
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
  })
  if (timeStamp !== undefined) Object.defineProperty(event, "timeStamp", { value: timeStamp })
  target.dispatchEvent(event)
}

/** 1 フレームごとに (dx, dy) を steps 回に分けて動かす */
async function moveBy(target: Element, from: [number, number], dx: number, dy: number, steps: number) {
  for (let i = 1; i <= steps; i++) {
    await frame()
    pointer(target, "pointermove", from[0] + (dx * i) / steps, from[1] + (dy * i) / steps)
  }
  return [from[0] + dx, from[1] + dy] as [number, number]
}

let renders = 0
function RenderProbe() {
  renders += 1
  return null
}

function SwipeSheet({
  side = "bottom",
  onOpenChange,
  initialOpen = true,
}: {
  side?: "bottom" | "left" | "right"
  onOpenChange?: (open: boolean) => void
  initialOpen?: boolean
}) {
  const [open, setOpen] = React.useState(initialOpen)
  return (
    <>
      <button type="button" data-testid="toggle" onClick={() => setOpen((v) => !v)}>
        開閉
      </button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          onOpenChange?.(next)
          setOpen(next)
        }}
      >
        <SheetContent side={side} swipeToClose>
          <SheetTitle>メモ</SheetTitle>
          <RenderProbe />
          {/* 文字の無い余白（文字の上からのマウスのドラッグは文字選択として扱われるため） */}
          <div data-testid="blank" style={{ height: 400 }} />
        </SheetContent>
      </Sheet>
    </>
  )
}

function SnapSheet({ onSnap, initial = 0.4 }: { onSnap?: (s: SnapPoint | null) => void; initial?: SnapPoint }) {
  const [snap, setSnap] = React.useState<SnapPoint | null>(initial)
  return (
    <Sheet
      open
      snapPoints={[0.4, 0.9]}
      activeSnapPoint={snap}
      setActiveSnapPoint={(s) => {
        onSnap?.(s)
        setSnap(s)
      }}
    >
      <SheetContent side="bottom">
        <SheetTitle>2 段のシート</SheetTitle>
        <div style={{ height: 600 }}>本文</div>
      </SheetContent>
    </Sheet>
  )
}

async function openSwipeSheet(props: Parameters<typeof SwipeSheet>[0] = {}) {
  await mount(<SwipeSheet {...props} />)
  await until(() => content() != null, "シートが出る")
  return content()!
}

/** 落ちたときの切り分け用: シートの今の状態 */
function describeSheet(el: HTMLElement): string {
  return [
    `offsetHeight=${el.offsetHeight}`,
    `innerHeight=${window.innerHeight}`,
    `transform="${el.style.transform}"`,
    `data-snap-active=${el.getAttribute("data-snap-active")}`,
    `isConnected=${el.isConnected}`,
  ].join(" ")
}

/** 開いた位置（0）の近くで、3 フレーム続けて動かなくなるまで待つ（ばねが行き過ぎて戻る途中は待つ） */
async function settled(el: HTMLElement) {
  let still = 0
  let last = offsetOf(el)
  // 待ち切れたときに「フレームが来ていない・動き続けている・目標と違う所で止まっている」を見分けるための記録
  const start = performance.now()
  const startHeight = el.offsetHeight
  const samples: { at: number; ms: number }[] = []
  let count = 0
  await until(
    () => {
      const now = offsetOf(el)
      count += 1
      samples.push({ at: now, ms: performance.now() - start })
      if (samples.length > 12) samples.shift()
      still = Math.abs(now - last) < 0.05 && Math.abs(now) < 0.5 ? still + 1 : 0
      last = now
      return still >= 3
    },
    "止まる",
    3000,
    () =>
      [
        `  目標=0px 最後の位置=${last.toFixed(2)}px`,
        // 1 回目の確認はフレームを待たずに行うので、来たフレームの数は確認の回数より 1 少ない
        `  フレーム=${count - 1} 回 / 経過=${(performance.now() - start).toFixed(0)}ms 待ち始めの offsetHeight=${startHeight}`,
        `  ${describeSheet(el)}`,
        `  直近 ${samples.length} 回（位置px@経過ms）: ${samples.map((s) => `${s.at.toFixed(2)}@${s.ms.toFixed(0)}`).join(" ")}`,
      ].join("\n")
  )
}

// ── 止めた時計（manual-clock.ts）の下で使うもの ─────────────────────────────
// 上の frame / wait / until / settled / moveBy は rAF・setTimeout を待つので、止めた時計の下では使わない。

/** 時計を止めてから描く（until で出るのを待たない。出ていなければここで落とす） */
async function mountStopped(node: React.ReactElement) {
  stopClock()
  await mount(node)
  const el = content()
  expect(el, "シートが出る").not.toBeNull()
  return el!
}

/** 指のイベントを act で包んで送る。timeStamp は止めた時計の今（advance で進めた分だけ進む） */
const send = (target: Element, type: string, [x, y]: [number, number], buttons = 1) =>
  act(async () => pointer(target, type, x, y, buttons, performance.now()))

/** moveBy の止めた時計版: 16ms ごとに (dx, dy) を steps 回に分けて動かす */
async function sendMoves(target: Element, from: [number, number], dx: number, dy: number, steps: number) {
  for (let i = 1; i <= steps; i++) {
    advance(16)
    await send(target, "pointermove", [from[0] + (dx * i) / steps, from[1] + (dy * i) / steps])
  }
  return [from[0] + dx, from[1] + dy] as [number, number]
}

/** settled の止めた時計版: 2 秒進めたら、rest（px）で止まっている */
function expectSettled(el: HTMLElement, axis: "x" | "y" = "y", rest = 0) {
  advance(2000)
  const at = offsetOf(el, axis)
  expect(Math.abs(at - rest), `rest=${rest} で止まる: 位置=${at} ${describeSheet(el)}`).toBeLessThan(0.5)
  advance(48)
  expect(offsetOf(el, axis), "止まったまま動かない").toBeCloseTo(at, 1)
}

/**
 * 弾いて離した後、外れるまでの全フレームの位置が、計算した軌跡どおりに進む（戻らない・跳ばない）。
 * perFrame = 離す直前の指の速さ（px / フレーム）
 *
 * 軌跡は、指の速さを初速にして出ていくばね（standard）を、製品と同じ stepSpring で 1 フレームずつ進めた値。
 * 最初の 1 フレームは初速でほぼ決まり、ばねの種類や行き先が違っても差が小さい。差は後のフレームほど
 * 積み上がるので、全フレームを比べる。
 * 行き先は閉じた位置（大きさぶん先）のさらに 1 割先で、閉じた位置を越えたフレームで外れる。1 割は
 * src/lib/sheet-motion.ts の EXIT_OVERSHOOT（0.1、非公開）を直書きしているので、そちらを変えたらここも直す。
 *
 * 許容幅は 1px。正しい実装との差は、実測で最大 0.0005px（12 フレーム。transform の文字列の丸めの分だけ）。
 * それより広くするのは、シートの高さに端数が出る環境のため: 製品は端数のある高さで、ここは整数に丸まる
 * offsetHeight で計算するので、行き先が最大 0.55px ずれる。
 */
function expectThrownAway(el: HTMLElement, axis: "x" | "y", released: number, perFrame: number) {
  const dt = 0.016
  const tolerance = 1
  const size = axis === "x" ? el.offsetWidth : el.offsetHeight
  const seen: number[] = []
  advanceUntil(() => {
    if (!content()) return true
    const now = offsetOf(el, axis)
    expect(now, "戻らない").toBeGreaterThanOrEqual((seen.at(-1) ?? released) - 0.5)
    seen.push(now)
    return false
  }, "外れる")
  // 離した直後のフレームは時計の起点なので動かない。動き始めたフレームから比べる
  const start = seen.findIndex((at) => at > released + 0.5)
  const moved = seen.slice(start)
  let state = { position: released, velocity: perFrame / dt }
  const step = () => (state = stepSpring(state, size * 1.1, springPresets.standard, dt)).position
  const want = moved.map(step)
  const log = moved.map((at, i) => `${at.toFixed(2)}(${want[i].toFixed(2)})`).join(" ")
  // 離してから動き始めるまでに固まらない（正しい実装では、下シートも横も 3 フレーム目で動き始める）
  expect(start, `離してすぐ動き始める。位置(計算): ${log}`).toBeGreaterThanOrEqual(0)
  expect(start, `離してすぐ動き始める。位置(計算): ${log}`).toBeLessThanOrEqual(2)
  // 動き始めの 1 フレームで、離す直前の指の 1 フレームぶん以上進む（速さ 0 から加速し直すと届かない）
  expect(moved[0] - released, `指の速さのまま: ${log}`).toBeGreaterThanOrEqual(perFrame)
  moved.forEach((at, i) => {
    expect(Math.abs(at - want[i]), `動き始めて ${i + 1} フレーム目が計算どおり。位置(計算): ${log}`).toBeLessThan(tolerance)
  })
  // 閉じた位置を越えたフレームで外れる（見えている間に外さない・越えた後も残さない）
  expect(moved.at(-1), `閉じた位置（${size}）を越えたら残さない: ${log}`).toBeLessThan(size + tolerance)
  expect(step(), `閉じた位置（${size}）を越えるまで外さない: ${log}`).toBeGreaterThan(size - tolerance)
}

/** 今の位置から開いた位置（0）までの progress（割合）を越えた最初のフレームまで進める */
function advanceToward0(el: HTMLElement, progress: number, axis: "x" | "y" = "y") {
  const from = offsetOf(el, axis)
  expect(from, "動き始めは閉じた側にいる").toBeGreaterThan(0)
  advanceUntil(() => 1 - offsetOf(el, axis) / from >= progress, `途中 ${progress}`)
  expect(offsetOf(el, axis), "まだ動いている途中").toBeGreaterThan(5)
}

/** 開く途中で時計を止めたシート */
async function openPartway(progress: number, props: Parameters<typeof SwipeSheet>[0] = {}) {
  const el = await mountStopped(<SwipeSheet {...props} />)
  advance(16)
  advanceToward0(el, progress, props.side === "left" || props.side === "right" ? "x" : "y")
  return el
}

const clickToggle = () =>
  act(async () => {
    document.querySelector<HTMLElement>('[data-testid="toggle"]')!.click()
  })

describe("下シート（swipeToClose）: 出入り", () => {
  it("下から入って止まり、背景の暗さも合わせて濃くなる", async () => {
    // 入り始めの位置は、シートが DOM に入った直後（次のフレームより前）に記録する。出た後のフレームで
    // 読むと、負荷でフレームが遅れたときに、もう進んだ後（着いた後）の位置を測ってしまう
    let first: { offset: number; opacity: number } | undefined
    const observer = new MutationObserver(() => {
      const el = content()
      if (el && !first) first = { offset: offsetOf(el), opacity: opacityOf(overlay()) }
    })
    observer.observe(document.body, { childList: true, subtree: true })
    const el = await openSwipeSheet().finally(() => observer.disconnect())
    // 入り始めはシートの高さ以上に下（画面の外）にいる
    expect(first!.offset).toBeGreaterThan(el.offsetHeight * 0.5)
    expect(first!.opacity).toBeLessThan(1)
    await settled(el)
    expect(opacityOf(overlay())).toBe(1)
  })

  it("閉じると下へ出ていき、出きったら外れる（閉じる動きの間は掴めない）", async () => {
    const onOpenChange = vi.fn()
    const el = await mountStopped(<SwipeSheet onOpenChange={onOpenChange} />)
    expectSettled(el)
    await clickToggle()
    advance(32)
    const leaving = offsetOf(el)
    expect(leaving).toBeGreaterThan(0)
    // 閉じる途中で掴んでも止まらない・戻らない
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    await send(handle, "pointerdown", [100, 400])
    const at = await sendMoves(handle, [100, 400], 0, -80, 3)
    expect(content(), "まだ閉じる途中").not.toBeNull()
    expect(offsetOf(el)).toBeGreaterThan(leaving)
    await send(handle, "pointerup", at, 0)
    advanceUntil(() => content() == null, "外れる")
  })
})

describe("下シート（swipeToClose）: 開き直す", () => {
  it("閉じてから開き直しても、1 回目と同じ距離（画面の下のすぐ外）から入る", async () => {
    const el = await mountStopped(<SwipeSheet />)
    advance(16)
    const firstStart = offsetOf(el)
    expect(firstStart).toBeGreaterThan(el.offsetHeight * 0.5)
    expectSettled(el)
    await clickToggle()
    advanceUntil(() => content() == null, "外れる")
    await clickToggle()
    const again = content()!
    expect(again, "また出る").not.toBeNull()
    advance(16)
    // 前回の閉じた位置の記録が残っていると、2 倍遠く（画面の外の奥）から入ってくる
    expect(offsetOf(again)).toBeCloseTo(firstStart, 0)
    expectSettled(again)
  })

  it("閉じる動きの間の Esc で、閉じたシートをもう一度「閉じる」と知らせない", async () => {
    const onOpenChange = vi.fn()
    const el = await mountStopped(<SwipeSheet onOpenChange={onOpenChange} />)
    expectSettled(el)
    el.focus()
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
    })
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    advance(32)
    expect(content(), "まだ閉じる途中").not.toBeNull()
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
    })
    expect(onOpenChange).toHaveBeenCalledTimes(1)
    advanceUntil(() => content() == null, "外れる")
  })
})

describe("下シート（swipeToClose）: 途中で掴み直す", () => {
  it.each([0.3, 0.7])("開く途中の %s で掴むと、その位置で止まり、指に 1:1 で付いてくる", async (progress) => {
    const el = await openPartway(progress)
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    const before = offsetOf(el)
    await send(handle, "pointerdown", [100, 300])
    // 押した瞬間に跳ばない（目標の 0 にも、始まりの位置にも飛ばない）
    expect(offsetOf(el)).toBeCloseTo(before, 1)
    advance(32)
    expect(offsetOf(el)).toBeCloseTo(before, 1)
    // 掴んだ位置から指に 1:1
    let at = await sendMoves(handle, [100, 300], 0, 40, 4)
    expect(offsetOf(el)).toBeCloseTo(before + 40, 0)
    // 開いた位置の近く（閉じる距離の手前）まで押し上げ、指を止めてからゆっくり離すと、開いた位置へ戻る
    at = await sendMoves(handle, at, 0, -(before + 40 - 20), 6)
    expect(offsetOf(el)).toBeCloseTo(20, 0)
    advance(120)
    await send(handle, "pointerup", at, 0)
    expectSettled(el)
    expect(content()).not.toBeNull()
  })

  it.each([0.3, 0.7])("ドラッグを離して戻る途中の %s で掴んでも跳ばない", async (progress) => {
    const el = await mountStopped(<SwipeSheet />)
    expectSettled(el)
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    await send(handle, "pointerdown", [100, 300])
    let at = await sendMoves(handle, [100, 300], 0, 100, 5)
    advance(120)
    await send(handle, "pointerup", at, 0)
    expect(offsetOf(el)).toBeGreaterThan(60)
    advanceToward0(el, progress)
    const before = offsetOf(el)
    await send(handle, "pointerdown", [100, 500])
    expect(offsetOf(el)).toBeCloseTo(before, 1)
    // 押したまま時間が進んでも、戻る動きの続きをしない（押した瞬間は時計が進んでいないので、ここで確かめる）
    advance(32)
    expect(offsetOf(el)).toBeCloseTo(before, 1)
    at = await sendMoves(handle, [100, 500], 0, 20, 2)
    expect(offsetOf(el)).toBeCloseTo(before + 20, 0)
    advance(120)
    await send(handle, "pointerup", at, 0)
    expectSettled(el)
  })

  it("開く途中で掴んで上（開く向き）へ押しても、見えている位置から指に 1:1 で付いてくる", async () => {
    const onOpenChange = vi.fn()
    const el = await openPartway(0.4, { onOpenChange })
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    await send(handle, "pointerdown", [100, 400])
    const before = offsetOf(el)
    const at = await sendMoves(handle, [100, 400], 0, -45, 3)
    expect(offsetOf(el)).toBeCloseTo(before - 45, 0)
    // 上へ弾いたまま離すと、高さの 30% より下にいても閉じずに開いた位置へ行く
    expect(offsetOf(el)).toBeGreaterThan(el.offsetHeight * 0.3)
    await send(handle, "pointerup", at, 0)
    expectSettled(el)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(content()).not.toBeNull()
    expect(offsetOf(el)).toBeCloseTo(0, 1)
  })

  it("開く途中をマウスで押し、ドラッグと決まる前にシートの外で離しても、止まったまま残らない", async () => {
    const el = await openPartway(0.4)
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    await send(handle, "pointerdown", [100, 300])
    const held = offsetOf(el)
    advance(32)
    expect(offsetOf(el)).toBeCloseTo(held, 1)
    // 背景（シートの外）へ出て、そこで離す
    await send(overlay()!, "pointermove", [100, 290])
    await send(overlay()!, "pointerup", [100, 290], 0)
    expectSettled(el)
    expect(content()).not.toBeNull()
  })

  it("離す前にシートが外れたら、一回きりの window のリスナも外す（残さない）", async () => {
    const added: EventListenerOrEventListenerObject[] = []
    const removed: EventListenerOrEventListenerObject[] = []
    const add = vi.spyOn(window, "addEventListener").mockImplementation(function (this: Window, ...args) {
      if (args[0] === "pointerup" && args[2] === true) added.push(args[1] as EventListenerOrEventListenerObject)
      return EventTarget.prototype.addEventListener.apply(this, args as never)
    })
    const remove = vi.spyOn(window, "removeEventListener").mockImplementation(function (this: Window, ...args) {
      if (args[0] === "pointerup" && args[2] === true) removed.push(args[1] as EventListenerOrEventListenerObject)
      return EventTarget.prototype.removeEventListener.apply(this, args as never)
    })
    try {
      const el = await openPartway(0.4)
      await send(el.querySelector("[data-sheet-drag-handle]")!, "pointerdown", [100, 300])
      expect(added.length).toBeGreaterThan(0)
      // 離さないまま、外から閉じる
      await clickToggle()
      advanceUntil(() => content() == null, "閉じて外れる")
      for (const listener of added) expect(removed).toContain(listener)
    } finally {
      add.mockRestore()
      remove.mockRestore()
    }
  })

  it("掴んで動かさずに離す（タップ）と、開く動きの続きをする", async () => {
    const el = await openPartway(0.4)
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    await send(handle, "pointerdown", [100, 300])
    const held = offsetOf(el)
    await send(handle, "pointerup", [100, 300], 0)
    // 続きは止まった位置から（跳ばない）。1 フレーム目は時計の起点なので、動くのは 2 フレーム目から
    expect(offsetOf(el)).toBeCloseTo(held, 1)
    advance(32)
    expect(offsetOf(el)).toBeLessThan(held)
    expect(offsetOf(el)).toBeGreaterThan(held * 0.5)
    expectSettled(el)
  })
})

describe("下シート（swipeToClose）: 投げる", () => {
  it("短い距離でも速く弾くと閉じ、離した位置からその速さのまま下へ消える（0 へ跳ね戻らない）", async () => {
    const onOpenChange = vi.fn()
    const el = await mountStopped(<SwipeSheet onOpenChange={onOpenChange} />)
    expectSettled(el)
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    await send(handle, "pointerdown", [100, 300])
    const at = await sendMoves(handle, [100, 300], 0, 60, 3)
    const released = offsetOf(el)
    await send(handle, "pointerup", at, 0)
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expectThrownAway(el, "y", released, 60 / 3)
  })

  it("同じ距離でも、指を止めてからゆっくり離すと閉じずに戻る", async () => {
    const onOpenChange = vi.fn()
    const el = await openSwipeSheet({ onOpenChange })
    await settled(el)
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    pointer(handle, "pointerdown", 100, 300)
    const at = await moveBy(handle, [100, 300], 0, 60, 3)
    await wait(120)
    pointer(handle, "pointerup", at[0], at[1], 0)
    expect(onOpenChange).not.toHaveBeenCalled()
    await settled(el)
  })

  it("背景の暗さが指の位置に連動し、指が動いても React は描き直さない", async () => {
    const el = await openSwipeSheet()
    await settled(el)
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    renders = 0
    pointer(handle, "pointerdown", 100, 300)
    const at = await moveBy(handle, [100, 300], 0, 80, 8)
    const ratio = offsetOf(el) / 80
    expect(ratio).toBeCloseTo(1, 1)
    const dimmed = opacityOf(overlay())
    expect(dimmed).toBeLessThan(0.95)
    expect(dimmed).toBeGreaterThan(0.3)
    expect(renders).toBe(0)
    await moveBy(handle, at, 0, 30, 3)
    expect(opacityOf(overlay())).toBeLessThan(dimmed)
    await wait(120)
    pointer(handle, "pointerup", at[0], at[1] + 30, 0)
    await settled(el)
    expect(opacityOf(overlay())).toBe(1)
  })
})

describe("横ドロワー（swipeToClose）", () => {
  it("速く弾くと閉じる向きへそのまま出ていき、背景の暗さも連動する（0 へ跳ね戻らない）", async () => {
    const onOpenChange = vi.fn()
    const el = await mountStopped(<SwipeSheet side="right" onOpenChange={onOpenChange} />)
    expectSettled(el, "x")
    const body = el.querySelector('[data-testid="blank"]')!
    await send(body, "pointerdown", [200, 300])
    const at = await sendMoves(body, [200, 300], 60, 0, 3)
    expect(offsetOf(el, "x")).toBeGreaterThan(40)
    expect(opacityOf(overlay())).toBeLessThan(1)
    const released = offsetOf(el, "x")
    await send(body, "pointerup", at, 0)
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expectThrownAway(el, "x", released, 60 / 3)
  })

  it("開く途中で掴んで開く向き（左）へ押しても、見えている位置から指に付いてくる", async () => {
    const el = await openPartway(0.4, { side: "right" })
    const body = el.querySelector('[data-testid="blank"]')!
    await send(body, "pointerdown", [200, 300])
    const before = offsetOf(el, "x")
    const at = await sendMoves(body, [200, 300], -30, 0, 2)
    expect(offsetOf(el, "x")).toBeCloseTo(before - 30, 0)
    await send(body, "pointerup", at, 0)
    expectSettled(el, "x")
    expect(content()).not.toBeNull()
  })

  it("開く途中で掴むと、その位置から指に付いてくる", async () => {
    const el = await openPartway(0.5, { side: "right" })
    const body = el.querySelector('[data-testid="blank"]')!
    const before = offsetOf(el, "x")
    await send(body, "pointerdown", [200, 300])
    expect(offsetOf(el, "x")).toBeCloseTo(before, 1)
    // 押したまま時間が進んでも、開く動きの続きをしない
    advance(32)
    expect(offsetOf(el, "x")).toBeCloseTo(before, 1)
    let at = await sendMoves(body, [200, 300], 30, 0, 3)
    expect(offsetOf(el, "x")).toBeCloseTo(before + 30, 0)
    // 開いた位置の近くまで戻してから、ゆっくり離すと開いた位置へ戻る
    at = await sendMoves(body, at, -(before + 30 - 10), 0, 4)
    advance(120)
    await send(body, "pointerup", at, 0)
    expectSettled(el, "x")
  })
})

describe("snap（2 段）", () => {
  function handleOf(el: HTMLElement) {
    return el.querySelector<HTMLElement>(".cursor-grab")!
  }

  it("一番上の段より上へ引くと、端の抵抗で指より少ししか動かず、引くほど重くなる。離すと戻る", async () => {
    const el = await mountStopped(<SnapSheet initial={0.9} />)
    expectSettled(el)
    const handle = handleOf(el)
    await send(handle, "pointerdown", [100, 200])
    let at = await sendMoves(handle, [100, 200], 0, -100, 5)
    const first = -offsetOf(el)
    expect(first).toBeGreaterThan(5)
    expect(first).toBeLessThan(100)
    at = await sendMoves(handle, at, 0, -100, 5)
    const second = -offsetOf(el)
    // さらに 100px 引いても、増える量は最初の 100px より小さい（だんだん重くなる）
    expect(second).toBeGreaterThan(first)
    expect(second - first).toBeLessThan(first)
    expect(second).toBeLessThan(120)
    // 裾: 上へずれてもシートの下に隙間が見えない（シートと同じ面が画面の下端を覆う）
    const bottomEdge = document.elementFromPoint(195, 798)
    expect(el.contains(bottomEdge)).toBe(true)
    advance(120)
    await send(handle, "pointerup", at, 0)
    expectSettled(el)
  })

  it("上へ引いて離し、戻る途中（まだ一番上の段より上）で掴んでも、端の方へ跳ばない", async () => {
    const el = await mountStopped(<SnapSheet initial={0.9} />)
    expectSettled(el)
    const handle = handleOf(el)
    await send(handle, "pointerdown", [100, 300])
    const at = await sendMoves(handle, [100, 300], 0, -200, 6)
    const pulled = offsetOf(el)
    expect(pulled).toBeLessThan(-30)
    advance(120)
    await send(handle, "pointerup", at, 0)
    advanceUntil(() => offsetOf(el) > pulled * 0.6, "戻る途中")
    const caught = offsetOf(el)
    expect(caught).toBeLessThan(-5)
    await send(handle, "pointerdown", [100, 300])
    expect(offsetOf(el)).toBeCloseTo(caught, 1)
    await sendMoves(handle, [100, 300], 0, -2, 1)
    // 上へ 2px 引いた: 見えている位置から少しだけ上へ（0 の方へ跳ばない）
    expect(offsetOf(el)).toBeLessThanOrEqual(caught + 0.05)
    expect(offsetOf(el)).toBeGreaterThan(caught - 2)
    advance(120)
    await send(handle, "pointerup", [100, 298], 0)
    expectSettled(el)
  })

  it("下の段から短く速く上へ弾くと上の段へ、ゆっくり離すと元の段へ戻る（着地の予測）", async () => {
    const onSnap = vi.fn()
    const el = await mountStopped(<SnapSheet onSnap={onSnap} initial={0.4} />)
    const rest04 = (0.5 / 0.9) * el.offsetHeight
    expectSettled(el, "y", rest04)
    const handle = handleOf(el)

    await send(handle, "pointerdown", [100, 500])
    let at = await sendMoves(handle, [100, 500], 0, -60, 3)
    advance(120)
    await send(handle, "pointerup", at, 0)
    expect(onSnap).toHaveBeenLastCalledWith(0.4)
    expectSettled(el, "y", rest04)

    await send(handle, "pointerdown", [100, 500])
    at = await sendMoves(handle, [100, 500], 0, -80, 2)
    await send(handle, "pointerup", at, 0)
    expect(onSnap).toHaveBeenLastCalledWith(0.9)
    expectSettled(el)
  })

  it.each([0.3, 0.7])("段を下へ移る途中の %s で掴んでも跳ばない（閉じる向きへ動いている途中）", async (progress) => {
    const el = await mountStopped(<SnapSheet initial={0.9} />)
    expectSettled(el)
    el.focus()
    await act(async () => {
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))
    })
    const target = (0.5 / 0.9) * el.offsetHeight
    advanceUntil(() => offsetOf(el) / target >= progress, `下へ移る途中 ${progress}`)
    const handle = handleOf(el)
    const before = offsetOf(el)
    expect(before, "まだ下の段に着いていない").toBeLessThan(target - 5)
    await send(handle, "pointerdown", [100, 400])
    expect(offsetOf(el)).toBeCloseTo(before, 1)
    advance(32)
    expect(offsetOf(el)).toBeCloseTo(before, 1)
    const at = await sendMoves(handle, [100, 400], 0, 20, 2)
    expect(offsetOf(el)).toBeCloseTo(before + 20, 0)
    advance(120)
    await send(handle, "pointerup", at, 0)
  })

  it("制御版で親が段を変えなかったら、離したあと親の段へ戻る（見た目と activeSnapPoint をずらさない）", async () => {
    const onSnap = vi.fn()
    function Fixed() {
      return (
        <Sheet open snapPoints={[0.4, 0.9]} activeSnapPoint={0.4} setActiveSnapPoint={onSnap}>
          <SheetContent side="bottom">
            <SheetTitle>固定</SheetTitle>
          </SheetContent>
        </Sheet>
      )
    }
    const el = await mountStopped(<Fixed />)
    const rest04 = (0.5 / 0.9) * el.offsetHeight
    expectSettled(el, "y", rest04)
    const handle = handleOf(el)
    await send(handle, "pointerdown", [100, 500])
    const at = await sendMoves(handle, [100, 500], 0, -80, 2)
    await send(handle, "pointerup", at, 0)
    expect(onSnap).toHaveBeenLastCalledWith(0.9)
    expectSettled(el, "y", rest04)
    expect(el.getAttribute("data-snap-active")).toBe("0.4")
  })

  it("指が動いても Sheet 自身は描き直さない（途中の値は consumer の setActiveSnapPoint にだけ届く）", async () => {
    const onSnap = vi.fn()
    function Uncontrolled() {
      return (
        <Sheet open snapPoints={[0.4, 0.9]} setActiveSnapPoint={onSnap}>
          <SheetContent side="bottom">
            <SheetTitle>非制御</SheetTitle>
            <RenderProbe />
          </SheetContent>
        </Sheet>
      )
    }
    const el = await mountStopped(<Uncontrolled />)
    expect(el.getAttribute("data-snap-active"), "下の段").toBe("0.4")
    expectSettled(el, "y", (0.5 / 0.9) * el.offsetHeight)
    renders = 0
    const handle = handleOf(el)
    await send(handle, "pointerdown", [100, 500])
    const at = await sendMoves(handle, [100, 500], 0, -120, 8)
    expect(renders).toBe(0)
    expect(el.getAttribute("data-snap-active")).toBe("0.4")
    // 途中の比率は従来どおり consumer へ届く
    expect(onSnap).toHaveBeenCalled()
    expect(onSnap.mock.calls.some(([v]) => typeof v === "number" && v > 0.4 && v < 0.9)).toBe(true)
    advance(120)
    await send(handle, "pointerup", at, 0)
  })
})

describe("下シート（swipeToClose なし）", () => {
  it("下から入り、止まったら transform を外す。閉じると下へ出ていく", async () => {
    function Plain() {
      const [open, setOpen] = React.useState(true)
      return (
        <>
          <button type="button" data-testid="toggle" onClick={() => setOpen((v) => !v)}>
            開閉
          </button>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent side="bottom">
              <SheetTitle>通常</SheetTitle>
              <div style={{ height: 200 }}>本文</div>
            </SheetContent>
          </Sheet>
        </>
      )
    }
    const el = await mountStopped(<Plain />)
    advance(16)
    const firstStart = offsetOf(el)
    expect(firstStart).toBeGreaterThan(100)
    advanceUntil(() => el.style.transform === "", "止まって transform を外す")
    await clickToggle()
    advance(32)
    expect(content(), "まだ閉じる途中").not.toBeNull()
    expect(offsetOf(el)).toBeGreaterThan(0)
    advanceUntil(() => content() == null, "外れる")
    // 開き直しても同じ距離から入る
    await clickToggle()
    expect(content(), "また出る").not.toBeNull()
    advance(16)
    expect(offsetOf(content()!)).toBeCloseTo(firstStart, 0)
  })
})

describe("動きを減らす設定", () => {
  it("出入りは位置を動かさずフェードにする（フェードは消さない）。指の 1:1 はそのまま", async () => {
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    const el = await mountStopped(<SwipeSheet />)
    advance(32)
    expect(offsetOf(el)).toBe(0)
    expect(opacityOf(el)).toBeLessThan(1)
    advanceUntil(() => opacityOf(el) === 1, "フェードで出る")
    const handle = el.querySelector("[data-sheet-drag-handle]")!
    await send(handle, "pointerdown", [100, 300])
    const at = await sendMoves(handle, [100, 300], 0, 50, 5)
    expect(offsetOf(el)).toBeCloseTo(50, 0)
    advance(120)
    await send(handle, "pointerup", at, 0)
    // 離した後の着地は動かさずに置く
    advance(16)
    expect(offsetOf(el)).toBe(0)
    await clickToggle()
    advance(32)
    expect(content(), "まだ消える途中").not.toBeNull()
    expect(offsetOf(el)).toBe(0)
    expect(opacityOf(el)).toBeLessThan(1)
    advanceUntil(() => content() == null, "フェードで消えて外れる")
  })
})

// 段に落ち着いたときの触覚。onHaptic を差し替えて数える（docs/haptics.md）。
// 鳴らすのは「掴んだときと違う段へ、親にも受け入れられて落ち着いた」ときの 1 回だけ。
describe("snap（2 段）: 段に落ち着いたときの触覚", () => {
  type Mode = "controlled" | "uncontrolled" | "rejecting"

  function HapticSnapSheet({
    onHaptic,
    mode = "controlled",
    initial = 0.4,
    acceptClose = true,
  }: {
    onHaptic: (kind: HapticKind) => void
    mode?: Mode
    initial?: SnapPoint
    acceptClose?: boolean
  }) {
    const [snap, setSnap] = React.useState<SnapPoint | null>(initial)
    const [open, setOpenState] = React.useState(true)
    const setOpen = (next: boolean) => {
      if (acceptClose || next) setOpenState(next)
    }
    const snapProps =
      mode === "controlled"
        ? { activeSnapPoint: snap, setActiveSnapPoint: setSnap }
        : mode === "rejecting"
          ? { activeSnapPoint: 0.4 as SnapPoint, setActiveSnapPoint: () => {} }
          : {}
    return (
      <HapticsProvider onHaptic={onHaptic}>
        <button type="button" data-testid="to-top" onClick={() => setSnap(0.9)}>
          上の段へ
        </button>
        <Sheet open={open} onOpenChange={setOpen} snapPoints={[0.4, 0.9]} {...snapProps}>
          <SheetContent side="bottom">
            <SheetTitle>触覚</SheetTitle>
            <div style={{ height: 600 }}>本文</div>
          </SheetContent>
        </Sheet>
      </HapticsProvider>
    )
  }

  const handleOf = (el: HTMLElement) => el.querySelector<HTMLElement>(".cursor-grab")!

  async function open(onHaptic: (kind: HapticKind) => void, mode?: Mode, extra: { initial?: SnapPoint; acceptClose?: boolean } = {}) {
    const el = await mountStopped(<HapticSnapSheet onHaptic={onHaptic} mode={mode} {...extra} />)
    expectSettled(el, "y", extra.initial === 0.9 ? 0 : (0.5 / 0.9) * el.offsetHeight)
    return el
  }

  /** 指を動かして離し、離したあとの確認（次のフレーム）まで進める */
  async function drag(el: HTMLElement, dy: number, steps: number, holdMs = 0) {
    const handle = handleOf(el)
    await send(handle, "pointerdown", [100, 500])
    const at = await sendMoves(handle, [100, 500], 0, dy, steps)
    advance(holdMs)
    await send(handle, "pointerup", at, 0)
    advance(32)
  }

  it.each<Mode>(["controlled", "uncontrolled"])("別の段へ落ち着くと selection が 1 回だけ鳴る（%s）。戻ると 1 回鳴る", async (mode) => {
    const onHaptic = vi.fn()
    const el = await open(onHaptic, mode)
    expect(onHaptic).not.toHaveBeenCalled()
    // 下の段から、中間（0.65）より上まで引いて止めてから離す: 上の段へ（速さに頼らず位置で決める）
    await drag(el, -330, 5, 120)
    expect(onHaptic).toHaveBeenCalledTimes(1)
    expect(onHaptic).toHaveBeenLastCalledWith("selection")
    expectSettled(el)
    expect(onHaptic).toHaveBeenCalledTimes(1)
    // 上の段から、中間より下まで引いて止めてから離す: 下の段へ（もう 1 回）
    await drag(el, 250, 5, 120)
    expectSettled(el, "y", (0.5 / 0.9) * el.offsetHeight)
    expect(onHaptic).toHaveBeenCalledTimes(2)
    expect(onHaptic).toHaveBeenLastCalledWith("selection")
  })

  it("止めてからゆっくり離して同じ段へ戻るときは鳴らさない", async () => {
    const onHaptic = vi.fn()
    const el = await open(onHaptic)
    await drag(el, -60, 3, 120)
    expectSettled(el, "y", (0.5 / 0.9) * el.offsetHeight)
    expect(el.getAttribute("data-snap-active")).toBe("0.4")
    expect(onHaptic).not.toHaveBeenCalled()
  })

  it("動かさずに離す（タップ）・外から段を変える（activeSnapPoint・↓ キー）では鳴らさない", async () => {
    const onHaptic = vi.fn()
    const el = await open(onHaptic)
    const handle = handleOf(el)
    await send(handle, "pointerdown", [100, 500])
    await send(handle, "pointerup", [100, 500], 0)
    advance(32)
    // 親が段を変える（制御）
    await act(async () => {
      document.querySelector<HTMLElement>('[data-testid="to-top"]')!.click()
    })
    advanceUntil(() => el.getAttribute("data-snap-active") === "0.9", "上の段へ")
    expectSettled(el)
    // キーボードの ↓（Sheet 自身が段を変える）
    el.focus()
    await act(async () => {
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))
    })
    expectSettled(el, "y", (0.5 / 0.9) * el.offsetHeight)
    expect(el.getAttribute("data-snap-active")).toBe("0.4")
    expect(onHaptic).not.toHaveBeenCalled()
  })

  it("親が段を変えなかったとき（元の段へ戻る）は鳴らさない", async () => {
    const onHaptic = vi.fn()
    const el = await open(onHaptic, "rejecting")
    await drag(el, -330, 5, 120)
    expectSettled(el, "y", (0.5 / 0.9) * el.offsetHeight)
    expect(el.getAttribute("data-snap-active"), `元の段のまま: ${describeSheet(el)}`).toBe("0.4")
    expect(
      onHaptic,
      `鳴らさない: 呼ばれた引数=${JSON.stringify(onHaptic.mock.calls)} 位置=${offsetOf(el).toFixed(2)}px ${describeSheet(el)}`
    ).not.toHaveBeenCalled()
  })

  it("下へ弾いて閉じるときは鳴らさない（閉じる操作の触覚は足さない）", async () => {
    const onHaptic = vi.fn()
    const el = await open(onHaptic)
    // 一番下の段の半分（0.2）より下まで引いて離す: 閉じる
    await drag(el, 220, 5, 120)
    advanceUntil(() => content() == null, "閉じて外れる")
    expect(onHaptic).not.toHaveBeenCalled()
  })

  it("上の段から下へ弾いて閉じようとし、親が閉じを受け入れず最下段へ戻るときも鳴らさない（閉じる操作）", async () => {
    const onHaptic = vi.fn()
    const el = await open(onHaptic, "controlled", { initial: 0.9, acceptClose: false })
    await drag(el, 600, 6, 120)
    expectSettled(el, "y", (0.5 / 0.9) * el.offsetHeight)
    expect(content()).not.toBeNull()
    expect(onHaptic).not.toHaveBeenCalled()
  })

  it("動きを減らす設定でも、別の段へ落ち着くと鳴る（触覚は止めない）", async () => {
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })
    const onHaptic = vi.fn()
    const el = await open(onHaptic)
    await drag(el, -330, 5, 120)
    expect(onHaptic).toHaveBeenCalledTimes(1)
    expect(onHaptic).toHaveBeenLastCalledWith("selection")
    expectSettled(el)
  })
})

describe("snap（2 段）: 中身から引く", () => {
  function BodySheet({ initial = 0.4, onSnap }: { initial?: SnapPoint; onSnap?: (s: SnapPoint | null) => void }) {
    const [snap, setSnap] = React.useState<SnapPoint | null>(initial)
    return (
      <Sheet
        open
        snapPoints={[0.4, 0.9]}
        activeSnapPoint={snap}
        setActiveSnapPoint={(s) => {
          onSnap?.(s)
          setSnap(s)
        }}
      >
        <SheetContent side="bottom">
          <SheetTitle>中身の長いシート</SheetTitle>
          {/* 文字の無い長い余白（マウスで文字の上から始めると文字選択になるため） */}
          <div data-testid="body" style={{ height: 2000 }} />
        </SheetContent>
      </Sheet>
    )
  }

  const scroller = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-testid="body"]')!.parentElement!

  /** 開いて段に止まるまでを止めた時計で進める。時計は止めたまま返す */
  async function openBody(initial: SnapPoint = 0.4) {
    const el = await mountStopped(<BodySheet initial={initial} />)
    const rest = initial === 0.4 ? (0.5 / 0.9) * el.offsetHeight : 0
    expectSettled(el, "y", rest)
    return { el, rest }
  }

  /**
   * 本物のタッチ用: 止まった後で時計を本物へ戻す。ブラウザのスクロールとタッチの配送は実フレームで進み、
   * event.timeStamp も本物なので、指を動かしてから着地するまでは実時間で確かめる。
   */
  async function openBodyForTouch(initial: SnapPoint) {
    const opened = await openBody(initial)
    restoreClock()
    return opened
  }

  /** CDP の本物のタッチ（ブラウザのスクロール・touch-action・preventDefault を通る） */
  async function realTouchDrag(x: number, y: number, dy: number, steps = 8) {
    await cdp().send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 })
    await cdp().send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
    for (let i = 1; i <= steps; i++) {
      await frame()
      await cdp().send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + (dy * i) / steps }],
      })
    }
    await wait(120)
    await cdp().send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await cdp().send("Emulation.setTouchEmulationEnabled", { enabled: false })
  }

  it("マウス: 下の段で中身から上へ引くと、向きが決まった所から指に 1:1 で広がり、中身はスクロールしない", async () => {
    const { el, rest } = await openBody(0.4)
    const body = el.querySelector<HTMLElement>('[data-testid="body"]')!
    await send(body, "pointerdown", [100, 700])
    let at = await sendMoves(body, [100, 700], 0, -10, 1)
    // 遊び幅を越えて向きが決まった時点では、まだ跳ばない
    expect(offsetOf(el)).toBeCloseTo(rest, 0)
    at = await sendMoves(body, at, 0, -100, 5)
    expect(offsetOf(el)).toBeCloseTo(rest - 100, 0)
    expect(scroller(el).scrollTop).toBe(0)
    advance(120)
    await send(body, "pointerup", at, 0)
    // ゆっくり離した: 近い段（ここでは元の段）へ戻る（制御版の親はドラッグ中の途中の比率も受け取っている）
    expectSettled(el, "y", rest)
    expect(el.getAttribute("data-snap-active"), "元の段").toBe("0.4")
  })

  it("マウス: 中身のスクロールバーの上から下へ引いても、シートは動かない（スクロールバーの操作）", async () => {
    const { el } = await openBody(0.9)
    const sc = scroller(el)
    // headless chromium は幅のあるスクロールバーを出す（無い環境では確かめようがないので飛ばす）
    if (sc.offsetWidth - sc.clientWidth < 4) return
    const rect = sc.getBoundingClientRect()
    const x = rect.right - 3
    await send(sc, "pointerdown", [x, rect.top + 40])
    const at = await sendMoves(sc, [x, rect.top + 40], 0, 120, 4)
    expect(Math.abs(offsetOf(el))).toBeLessThan(0.5)
    await send(sc, "pointerup", at, 0)
    expect(el.getAttribute("data-snap-active")).toBe("0.9")
  })

  it("マウス: 一番上の段へ移る途中なら、中身から上へ引いても見えている位置で掴み、指に付いてくる", async () => {
    const el = await mountStopped(<BodySheet initial={0.4} />)
    const rest = (0.5 / 0.9) * el.offsetHeight
    expectSettled(el, "y", rest)
    el.focus()
    await act(async () => {
      el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true, cancelable: true }))
    })
    expect(el.getAttribute("data-snap-active")).toBe("0.9")
    advanceUntil(() => offsetOf(el) < rest * 0.75, "上へ移る途中")
    const body = el.querySelector<HTMLElement>('[data-testid="body"]')!
    await send(body, "pointerdown", [100, 700])
    // 遊び幅（6px）を越えて向きが決まった所で掴む
    let at = await sendMoves(body, [100, 700], 0, -10, 1)
    const caught = offsetOf(el)
    expect(caught).toBeGreaterThan(rest * 0.3)
    at = await sendMoves(body, at, 0, -50, 3)
    advance(100)
    // 掴んだので、ばねの続きで一番上まで行かず、指の分だけ上がった所に留まる
    expect(offsetOf(el)).toBeCloseTo(caught - 50, 0)
    expect(scroller(el).scrollTop).toBe(0)
    // 段の中間（rest の半分）より下で離すと、仕様どおり下の段へ戻る。上の段に近い所まで引いてから、止めて離す
    at = await sendMoves(body, at, 0, rest * 0.25 - (caught - 50), 4)
    expect(offsetOf(el)).toBeCloseTo(rest * 0.25, 0)
    advance(120)
    await send(body, "pointerup", at, 0)
    expectSettled(el)
    expect(el.getAttribute("data-snap-active")).toBe("0.9")
  })

  it("本物のタッチ: 下の段で中身から上へ引くと、シートが広がり中身はスクロールしない", async () => {
    const { el, rest } = await openBodyForTouch(0.4)
    await realTouchDrag(195, 700, -300)
    expect(scroller(el).scrollTop).toBe(0)
    await until(() => el.getAttribute("data-snap-active") === "0.9", "一番上の段へ")
    await settled(el)
    expect(rest).toBeGreaterThan(100)
  })

  it("本物のタッチ: 一番上の段では、上へ引くと中身がスクロールし、シートは動かない", async () => {
    const { el } = await openBodyForTouch(0.9)
    await realTouchDrag(195, 600, -300)
    await until(() => scroller(el).scrollTop > 50, "中身がスクロールする")
    expect(Math.abs(offsetOf(el))).toBeLessThan(0.5)
    expect(el.getAttribute("data-snap-active")).toBe("0.9")
  })

  it("本物のタッチ: 一番上の段で中身が一番上なら、下へ引くとシートが下がる。スクロールの途中なら中身が戻る", async () => {
    const { el } = await openBodyForTouch(0.9)
    scroller(el).scrollTop = 200
    await realTouchDrag(195, 300, 150)
    expect(scroller(el).scrollTop).toBeLessThan(200)
    expect(el.getAttribute("data-snap-active")).toBe("0.9")
    scroller(el).scrollTop = 0
    await frame()
    await realTouchDrag(195, 200, 300)
    await until(() => el.getAttribute("data-snap-active") === "0.4", "下の段へ")
  })
})
