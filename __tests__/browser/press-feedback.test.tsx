import { afterEach, describe, expect, it } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { cdp } from "vitest/browser"
import { Button } from "@/components/ui/button"
import { Card, CardAction } from "@/components/ui/card"
import "@/index.css"

/**
 * 押下の反応（共通クラス ksk-press-*。src/styles/press.css）を実ブラウザで固定する。
 *
 * `:active` は jsdom では再現できない（疑似クラスの状態を持たない）。chromium の実マウス入力
 * （CDP の Input.dispatchMouseEvent）で押している間の computed style を読む。
 *
 * 1. 押した瞬間に沈む: 押した pointerdown の中で沈む動きが始まり、その動きの 30ms の時点で、もう縮み
 *    始めている（scale < 1）。沈み切ると縮み率はトークン通り（既定のボタン 0.97 / アイコンだけ 0.94 /
 *    glass 0.97 / Card 0.98）。30ms は実時間で待たず、動き（CSSTransition）の currentTime で指す。
 * 2. 離すと戻る。押している間の transition は 100ms（Press）、離したあとは 150ms（Fast）。
 * 3. disabled は沈まない。
 * 4. Card は押せる面（overlay）を押したときだけ沈み、CardAction（別操作）を押しても沈まない。
 * 5. 動きを減らす設定では縮まない。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  // 押したまま次のテストへ持ち越さない・動きを減らす設定を戻す
  await cdp().send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 0, y: 0, button: "left", buttons: 0, clickCount: 1 })
  await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] })
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
})

function mount(node: React.ReactNode) {
  container = document.createElement("div")
  container.style.cssText = "position:absolute;left:120px;top:40px;width:320px"
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(node))
  return container
}

/** CDP の座標はテスト実行 iframe の外側基準。2 点に mouseMoved を送って iframe 内の clientX/Y との一次変換を求める。 */
let toPage: ((x: number, y: number) => [number, number]) | undefined
async function calibrate() {
  if (toPage) return toPage
  const seen: Array<[number, number]> = []
  const onMove = (e: PointerEvent) => seen.push([e.clientX, e.clientY])
  window.addEventListener("pointermove", onMove, true)
  for (const p of [100, 200]) {
    await cdp().send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p, y: p, button: "none", buttons: 0 })
  }
  await new Promise((r) => setTimeout(r, 20))
  window.removeEventListener("pointermove", onMove, true)
  const [[x1, y1], [x2, y2]] = seen.slice(-2)
  const sx = (x2 - x1) / 100
  const sy = (y2 - y1) / 100
  const ox = x1 - 100 * sx
  const oy = y1 - 100 * sy
  toPage = (x, y) => [(x - ox) / sx, (y - oy) / sy]
  return toPage
}

async function mouse(type: "mousePressed" | "mouseMoved" | "mouseReleased", clientX: number, clientY: number) {
  const [x, y] = (await calibrate())(clientX, clientY)
  await cdp().send("Input.dispatchMouseEvent", {
    type,
    x,
    y,
    button: type === "mouseMoved" ? "none" : "left",
    buttons: type === "mousePressed" ? 1 : 0,
    clickCount: type === "mouseMoved" ? 0 : 1,
  })
}

const center = (el: Element) => {
  const r = el.getBoundingClientRect()
  return [r.left + r.width / 2, r.top + r.height / 2] as const
}

async function press(el: Element) {
  const [x, y] = center(el)
  await mouse("mouseMoved", x, y)
  await mouse("mousePressed", x, y)
}

async function release(el: Element) {
  const [x, y] = center(el)
  await mouse("mouseReleased", x, y)
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** computed の scale。未指定は "none"（= 等倍） */
const scaleOf = (el: Element) => {
  const v = getComputedStyle(el).scale
  return v === "none" ? 1 : Number(v)
}

const scaleTransition = (el: Element) =>
  el.getAnimations().find((a): a is CSSTransition => a instanceof CSSTransition && a.transitionProperty === "scale")

/**
 * 押して、沈む動きが始まってから ms の時点の scale を返す。動きはその後、沈み切るまで流す。
 *
 * 実時間で ms 待って読むと、負荷でその間に 1 フレームも描かれなかったとき、動きの時計が進まず等倍の
 * まま読める（落ちていた原因）。沈む動きは押した瞬間（pointerdown の時点で `:active` は付いている）に
 * 掴んで止め、時計を ms に合わせて読む。押した瞬間に動きが始まっていなければ、掴めずに落ちる。
 * 沈み切るのは finished で待つ（何秒でも待つ）ので、沈む時間が Press（100ms）・遅れ 0 であることは
 * 動きの設定値で別に確かめる。
 */
async function pressAndScaleAt(el: Element, ms: number) {
  let sink: CSSTransition | undefined
  el.addEventListener(
    "pointerdown",
    () => {
      sink = scaleTransition(el)
      sink?.pause()
    },
    { once: true },
  )
  await press(el)
  expect(sink, "押した瞬間（pointerdown）に、沈む動きが始まっている").toBeDefined()
  const timing = sink!.effect!.getComputedTiming()
  expect({ duration: timing.duration, delay: timing.delay }, "沈む時間は Press、遅れ無し").toEqual({ duration: 100, delay: 0 })
  sink!.currentTime = ms
  const scale = scaleOf(el)
  sink!.play()
  await sink!.finished
  return scale
}

describe("押した瞬間に沈み、離すと戻る", () => {
  it("既定の Button は 0.97 まで沈み、押して約 30ms の時点でもう縮み始めている", async () => {
    const c = mount(<Button>保存</Button>)
    const btn = c.querySelector("button")!
    expect(scaleOf(btn)).toBe(1)
    expect(await pressAndScaleAt(btn, 30), "押して 30ms で縮み始めている").toBeLessThan(1)
    expect(scaleOf(btn)).toBeCloseTo(0.97, 3)
    // 押している間は Press（100ms）、離すと Fast（150ms）で戻る
    expect(getComputedStyle(btn).transitionDuration.split(",")[0].trim()).toBe("0.1s")
    await release(btn)
    expect(getComputedStyle(btn).transitionDuration.split(",")[0].trim()).toBe("0.15s")
    await scaleTransition(btn)?.finished
    expect(scaleOf(btn)).toBe(1)
  })

  it("アイコンだけのボタンは 0.94、glass も他のボタンと同じ 0.97 で、押下に Bounce（行き過ぎ）を使わない", async () => {
    const c = mount(
      <div style={{ display: "flex", gap: 24 }}>
        <Button size="icon" aria-label="追加" data-t="icon">+</Button>
        <Button variant="glass" data-t="glass">ガラス</Button>
      </div>,
    )
    const icon = c.querySelector<HTMLElement>('[data-t="icon"]')!
    const glass = c.querySelector<HTMLElement>('[data-t="glass"]')!
    await press(icon)
    await wait(250)
    expect(scaleOf(icon)).toBeCloseTo(0.94, 3)
    await release(icon)
    expect(await pressAndScaleAt(glass, 30), "glass も押した瞬間に縮み始める（以前は Slow 300ms）").toBeLessThan(1)
    expect(scaleOf(glass)).toBeCloseTo(0.97, 3)
    // Bounce は 1 を超える制御点を持つ。押下の曲線に残っていない
    expect(getComputedStyle(glass).transitionTimingFunction).not.toContain("1.56")
    await release(glass)
  })

  it("disabled は沈まない", async () => {
    const c = mount(<Button disabled>保存</Button>)
    const btn = c.querySelector("button")!
    await press(btn)
    await wait(250)
    expect(scaleOf(btn)).toBe(1)
  })

  it("aria-disabled（loading 中など）も沈まない。disabled と違って押下自体は届くので CSS の :not([aria-disabled]) で止めている", async () => {
    const c = mount(<Button aria-disabled="true">保存</Button>)
    const btn = c.querySelector("button")!
    await press(btn)
    await wait(250)
    expect(btn.matches(":active"), "押下は届いている（:active になる）").toBe(true)
    expect(scaleOf(btn)).toBe(1)
  })
})

describe("Card は押せる面だけが押下の対象", () => {
  it("overlay を押すと 0.98、CardAction を押してもカード全体は沈まない", async () => {
    const c = mount(
      <Card onClick={() => {}} aria-label="記事">
        <CardAction>
          <button type="button" data-t="action" style={{ width: 40, height: 40 }}>
            ⋯
          </button>
        </CardAction>
        <p style={{ height: 120, margin: 0 }}>本文</p>
      </Card>,
    )
    const card = c.querySelector<HTMLElement>('[data-slot="card"]')!
    const overlay = c.querySelector<HTMLElement>('[data-slot="card-overlay"]')!
    const action = c.querySelector<HTMLElement>('[data-t="action"]')!

    await press(action)
    await wait(250)
    expect(scaleOf(card), "CardAction を押してもカード全体は沈まない").toBe(1)
    await release(action)

    // overlay はカード全面を覆う。CardAction と重ならない左上の隅を押す
    const r = overlay.getBoundingClientRect()
    const [x, y] = [r.left + 12, r.bottom - 12]
    await mouse("mouseMoved", x, y)
    await mouse("mousePressed", x, y)
    await wait(250)
    expect(scaleOf(card)).toBeCloseTo(0.98, 3)
    await mouse("mouseReleased", x, y)
  })
})

describe("動きを減らす設定", () => {
  it("押しても縮まない（色の変化だけ残る）", async () => {
    await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] })
    const c = mount(<Button>保存</Button>)
    const btn = c.querySelector("button")!
    const rest = getComputedStyle(btn).backgroundColor
    await press(btn)
    await wait(100)
    expect(scaleOf(btn)).toBe(1)
    // 押下の色（Active-Primary-Button）は付く = 色の変化だけ残る
    expect(getComputedStyle(btn).backgroundColor).not.toBe(rest)
  })
})
