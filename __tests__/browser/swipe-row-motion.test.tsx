import { afterEach, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { cdp } from "vitest/browser"
import { SwipeRow } from "@/components/patterns/swipe-row"
import { HapticsProvider, type HapticKind } from "@/lib/haptics"
import { advance, restoreClock, stopClock } from "./manual-clock"
import "@/index.css"

/**
 * SwipeRow の「投げる・途中で掴む・端で粘る」を実ブラウザで固定する（docs/motion-feel.md）。
 *
 * 指の速度は PointerEvent.timeStamp（実時間）から出すので、move の間隔を実際に空けて
 * 「同じ距離を速く払う／ゆっくり動かして止めてから離す」を作り分ける。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  restoreClock()
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
  await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "" }] })
})

function mount(onHaptic?: (kind: HapticKind) => void) {
  container = document.createElement("div")
  container.style.cssText = "position:absolute;left:200px;top:40px;width:320px"
  document.body.appendChild(container)
  root = createRoot(container)
  act(() =>
    root!.render(
      <HapticsProvider onHaptic={onHaptic}>
        <SwipeRow actions={[{ label: "削除", onClick: vi.fn(), variant: "destructive" }]}>
          <div data-testid="body" style={{ height: 48 }}>
            行
          </div>
        </SwipeRow>
      </HapticsProvider>,
    ),
  )
  const body = container.querySelector<HTMLElement>('[data-testid="body"]')!
  const main = body.parentElement as HTMLElement
  const group = container.querySelector<HTMLElement>('[role="group"]')!
  return { body, main, group }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

/** 行本体の今の横位置（px）。閉じた位置では transform を外すので 0 */
const translateX = (el: HTMLElement) => {
  const m = /translateX\((-?[\d.]+)px\)/.exec(el.style.transform)
  return m ? Number(m[1]) : 0
}

async function settled(el: HTMLElement, timeout = 2000) {
  const start = performance.now()
  let last = NaN
  let stableSince = performance.now()
  while (performance.now() - start < timeout) {
    await nextFrame()
    const now = translateX(el)
    if (now !== last) {
      last = now
      stableSince = performance.now()
    } else if (performance.now() - stableSince > 100) {
      return now
    }
  }
  return translateX(el)
}

let pointerId = 100
function pointer(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const y = r.top + r.height / 2
  const id = ++pointerId
  const fire = (type: string, clientX: number) =>
    act(() => {
      el.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: id,
          isPrimary: true,
          pointerType: "touch",
          clientX,
          clientY: y,
          button: 0,
          buttons: type === "pointerup" ? 0 : 1,
        }),
      )
    })
  return { x: r.left + r.width / 2, fire }
}

/** x から dx まで steps 回に分けて、interval ms ごとに動かす。離す前に holdMs だけ止める */
async function swipe(el: HTMLElement, dx: number, { steps = 4, interval = 8, holdMs = 0 } = {}) {
  const { x, fire } = pointer(el)
  fire("pointerdown", x)
  for (let i = 1; i <= steps; i++) {
    await sleep(interval)
    fire("pointermove", x + (dx * i) / steps)
  }
  if (holdMs) await sleep(holdMs)
  fire("pointerup", x + dx)
}

it("同じ 24px でも、速く払うと開き、ゆっくり動かして止めてから離すと閉じたまま", async () => {
  const fast = mount()
  await swipe(fast.body, -24, { interval: 8 })
  expect(await settled(fast.main)).toBe(-72)
  act(() => root!.unmount())
  container!.remove()

  const slow = mount()
  await swipe(slow.body, -24, { interval: 120, holdMs: 120 })
  expect(await settled(slow.main)).toBe(0)
})

it("開いた行を速く右へ払うと閉じる（短い距離でも）", async () => {
  const { body, main } = mount()
  await swipe(body, -100)
  expect(await settled(main)).toBe(-72)
  await swipe(body, 24, { interval: 8 })
  expect(await settled(main)).toBe(0)
})

it("開いた行を掴んでも跳ばない（その位置から指に付いてくる）", async () => {
  const { body, main } = mount()
  await swipe(body, -100)
  expect(await settled(main)).toBe(-72)
  const { x, fire } = pointer(body)
  fire("pointerdown", x)
  // 閾値（8px）を越えるまでは動かない
  fire("pointermove", x + 6)
  expect(translateX(main)).toBe(-72)
  fire("pointermove", x + 12)
  // 掴んだ所からの差（+12px）だけ動く。閉じた位置（0）や指の位置（+12）へ跳ばない
  expect(translateX(main)).toBe(-60)
  fire("pointermove", x + 20)
  expect(translateX(main)).toBe(-52)
  fire("pointerup", x + 20)
})

it("動いている途中で掴むと、見えている位置から付いてくる", async () => {
  const { body, main, group } = mount()
  // 時計を止めて 60ms ぶん進めた所で掴む（manual-clock.ts）。実時間で待つと掴む位置がフレームの遅れで
  // 変わり、まだ動いていない・端（-72）を越えて抵抗が掛かる位置で掴んで落ちることがあった
  stopClock()
  // フォーカスで開く（ばねで動き出す）
  act(() => group.querySelector("button")!.focus())
  advance(60)
  const { x, fire } = pointer(body)
  fire("pointerdown", x)
  const caught = translateX(main)
  // 途中で止まっている（閉じた位置でも開いた位置でもない）
  expect(caught).toBeLessThan(-1)
  expect(caught).toBeGreaterThan(-71)
  advance(80)
  // 掴んでいる間はばねが止まっている
  expect(translateX(main)).toBe(caught)
  fire("pointermove", x - 12)
  // 読み戻す transform は有効 6 桁に丸められる（-8.26047 → -20.2605）ので、比べるのは 0.001px まで
  expect(translateX(main)).toBeCloseTo(caught - 12, 3)
  fire("pointerup", x - 12)
  act(() => (document.activeElement as HTMLElement | null)?.blur())
})

it("掴んだだけで離したら（タップ）、止めた動きを元の行き先へ続ける", async () => {
  const { body, main, group } = mount()
  act(() => group.querySelector("button")!.focus())
  await sleep(40)
  const { x, fire } = pointer(body)
  fire("pointerdown", x)
  fire("pointerup", x)
  // フォーカスはまだアクションにあるので、開く行き先へ続く
  expect(await settled(main)).toBe(-72)
})

it("開く側の端を越えて引くと、越えた分ほど重くなり、アクションの帯が伸びて隙間を見せない", async () => {
  const { body, main, group } = mount()
  const { x, fire } = pointer(body)
  fire("pointerdown", x)
  fire("pointermove", x - 20)
  fire("pointermove", x - 72)
  expect(translateX(main)).toBe(-72)
  fire("pointermove", x - 172)
  const beyond = translateX(main)
  // 100px 越えて引いても、動くのはその一部（壁でも 1:1 でもない）
  expect(beyond).toBeLessThan(-72)
  expect(beyond).toBeGreaterThan(-172)
  expect(group.getBoundingClientRect().width).toBeCloseTo(-beyond, 0)
  fire("pointerup", x - 172)
  expect(await settled(main)).toBe(-72)
  expect(group.getBoundingClientRect().width).toBe(72)
})

it("開閉が決まって状態が変わったときだけ、触覚（light）を出す", async () => {
  const onHaptic = vi.fn()
  const { body, main } = mount(onHaptic)
  await swipe(body, -100)
  await settled(main)
  expect(onHaptic).toHaveBeenCalledTimes(1)
  expect(onHaptic).toHaveBeenCalledWith("light")
  // 開いたまま少し動かして戻す: 状態は変わらないので鳴らさない
  await swipe(body, 10, { interval: 120, holdMs: 120 })
  expect(await settled(main)).toBe(-72)
  expect(onHaptic).toHaveBeenCalledTimes(1)
  await swipe(body, 100)
  expect(await settled(main)).toBe(0)
  expect(onHaptic).toHaveBeenCalledTimes(2)
})

it("動きを減らす設定のときは、離したら行き先へすぐ置く（ばねで動かさない）", async () => {
  await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] })
  const { body, main } = mount()
  const { x, fire } = pointer(body)
  fire("pointerdown", x)
  fire("pointermove", x - 20)
  fire("pointermove", x - 50)
  // 指に付いてくる動きはそのまま
  expect(translateX(main)).toBe(-50)
  await sleep(120)
  fire("pointerup", x - 50)
  expect(translateX(main)).toBe(-72)
})

it("端を越えた位置（引きすぎて戻る途中）で掴んで左へ動かすと、左へ動く（右へ跳ばない）", async () => {
  const { body, main } = mount()
  const first = pointer(body)
  first.fire("pointerdown", first.x)
  first.fire("pointermove", first.x - 20)
  first.fire("pointermove", first.x - 200)
  await sleep(120)
  first.fire("pointerup", first.x - 200)
  // 戻り始めた直後（まだ -72 より左）に掴む
  await nextFrame()
  const second = pointer(body)
  second.fire("pointerdown", second.x)
  const caught = translateX(main)
  expect(caught).toBeLessThan(-73)
  second.fire("pointermove", second.x - 12)
  expect(translateX(main)).toBeLessThan(caught)
  second.fire("pointerup", second.x - 12)
})

it("動いている途中で押して、ドラッグになる前に行の外へ出たら、止めた動きを続ける", async () => {
  const { body, main, group } = mount()
  act(() => group.querySelector("button")!.focus())
  await sleep(40)
  const { x, fire } = pointer(body)
  fire("pointerdown", x)
  const caught = translateX(main)
  await sleep(60)
  expect(translateX(main)).toBe(caught)
  // 行の外へ出る（React の onPointerLeave は pointerout から作られる）。外で離した pointerup は届かない
  act(() => {
    main.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerId: pointerId, pointerType: "touch", relatedTarget: document.body }))
  })
  expect(await settled(main)).toBe(-72)
})
