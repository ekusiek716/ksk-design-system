import { afterEach, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { cdp } from "vitest/browser"
import { Toaster, toast } from "@/components/ui/toast"
import { HapticsProvider, type HapticKind } from "@/lib/haptics"
import "@/index.css"

/**
 * Toast を払って消す・消える向きを実ブラウザで固定する（docs/motion-feel.md）。
 *
 * - 入ってきた向き（下）へ速く払うと消え、触覚（light）を出す。ゆっくり動かして止めてから離すと戻る
 * - 上（入ってきた向きの逆）へ引くと粘る
 * - 消える動き（閉じるボタン等）は下へ帰りながら薄くなる
 * - 読み上げ領域（aria-live）は常設のまま、文言は store から消えた時点で外れる
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | undefined
let host: HTMLDivElement | undefined

afterEach(async () => {
  // 払った直後の click の握りつぶし（次の tick で解ける）が残っている間に閉じるボタンを押さない
  await sleep(20)
  act(() => {
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-slot="toast"][data-state="open"] [data-slot="button"]')) b.click()
  })
  await sleep(600)
  if (root) act(() => root!.unmount())
  root = undefined
  host?.remove()
  await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "" }] })
})

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

async function mountWithToast(onHaptic?: (kind: HapticKind) => void) {
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
  act(() =>
    root!.render(
      <HapticsProvider onHaptic={onHaptic}>
        <Toaster />
      </HapticsProvider>,
    ),
  )
  let id = ""
  act(() => {
    id = toast("保存しました", { duration: 0 })
  })
  // 入場の動き（fade-in-up）が終わるのを待つ
  await sleep(400)
  // このテストで出した通知（前のテストの残りを掴まないよう、最後に出た開いているカード）
  const card = [...document.querySelectorAll<HTMLElement>('[data-slot="toast"][data-state="open"]')].at(-1)!
  const polite = document.querySelector<HTMLElement>('[data-slot="toast-live-polite"]')!
  return { card, polite, id }
}

const translateY = (el: HTMLElement) => {
  const m = /translateY\((-?[\d.]+)px\)/.exec(el.style.transform)
  return m ? Number(m[1]) : 0
}

let pointerId = 200
function pointer(el: HTMLElement) {
  const target = el.querySelector("p") ?? el
  const r = el.getBoundingClientRect()
  const x = r.left + r.width / 3
  const y = r.top + r.height / 2
  const id = ++pointerId
  const fire = (type: string, clientY: number) =>
    act(() => {
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: id,
          isPrimary: true,
          pointerType: "touch",
          clientX: x,
          clientY,
          button: 0,
          buttons: type === "pointerup" ? 0 : 1,
        }),
      )
    })
  return { y, fire }
}

async function swipe(el: HTMLElement, dy: number, { steps = 4, interval = 8, holdMs = 0 } = {}) {
  const { y, fire } = pointer(el)
  fire("pointerdown", y)
  for (let i = 1; i <= steps; i++) {
    await sleep(interval)
    fire("pointermove", y + (dy * i) / steps)
  }
  if (holdMs) await sleep(holdMs)
  fire("pointerup", y + dy)
}

async function waitFor(check: () => boolean, timeout = 2000) {
  const start = performance.now()
  while (!check()) {
    if (performance.now() - start > timeout) throw new Error("waitFor: timeout")
    await sleep(16)
  }
}

it("下（入ってきた向き）へ短く速く払うと消え、触覚を出す。読み上げ領域は残り、文言は外れる", async () => {
  const onHaptic = vi.fn()
  const { card, polite } = await mountWithToast(onHaptic)
  expect(polite.textContent).toContain("保存しました")
  await swipe(card, 24, { interval: 8 })
  expect(onHaptic).toHaveBeenCalledWith("light")
  // store からはすぐ消える: 読み上げ領域から文言が外れ、カードは退場中（押せない・読めない）
  expect(polite.textContent).not.toContain("保存しました")
  expect(card.getAttribute("data-state")).toBe("closed")
  expect(card.hasAttribute("inert")).toBe(true)
  // 退場は下へ（入ってきた向き）
  await sleep(50)
  expect(translateY(card)).toBeGreaterThan(24)
  await waitFor(() => !card.isConnected)
  // 読み上げ領域そのものは常設（差し替えない）
  expect(document.querySelector('[data-slot="toast-live-polite"]')).toBe(polite)
  expect(polite.getAttribute("aria-live")).toBe("polite")
})

it("同じ距離でも、ゆっくり動かして止めてから離すと、ばねで元の位置へ戻る", async () => {
  const onHaptic = vi.fn()
  const { card, polite } = await mountWithToast(onHaptic)
  await swipe(card, 24, { interval: 120, holdMs: 120 })
  expect(card.getAttribute("data-state")).toBe("open")
  await waitFor(() => translateY(card) === 0)
  expect(card.style.opacity).toBe("")
  expect(onHaptic).not.toHaveBeenCalled()
  expect(polite.textContent).toContain("保存しました")
})

it("払っている間は指に 1:1 で付いてきて、位置に合わせて薄くなる。上へは粘る", async () => {
  const { card } = await mountWithToast()
  const { y, fire } = pointer(card)
  fire("pointerdown", y)
  fire("pointermove", y + 12)
  fire("pointermove", y + 20)
  expect(translateY(card)).toBe(20)
  const opacity = Number(card.style.opacity)
  expect(opacity).toBeLessThan(1)
  expect(opacity).toBeGreaterThan(0)
  fire("pointermove", y - 60)
  const up = translateY(card)
  expect(up).toBeLessThan(0)
  expect(up).toBeGreaterThan(-60)
  await sleep(120)
  fire("pointerup", y - 60)
  await waitFor(() => translateY(card) === 0)
  expect(card.getAttribute("data-state")).toBe("open")
})

it("戻る途中で掴むと、見えている位置から付いてくる", async () => {
  const { card } = await mountWithToast()
  const first = pointer(card)
  first.fire("pointerdown", first.y)
  first.fire("pointermove", first.y + 12)
  first.fire("pointermove", first.y + 20)
  await sleep(120)
  first.fire("pointerup", first.y + 20)
  await sleep(40)
  const second = pointer(card)
  second.fire("pointerdown", second.y)
  const caught = translateY(card)
  expect(caught).toBeGreaterThan(0)
  expect(caught).toBeLessThan(20)
  await sleep(60)
  expect(translateY(card)).toBe(caught)
  second.fire("pointermove", second.y + 12)
  expect(translateY(card)).toBeCloseTo(caught + 12, 5)
  await sleep(120)
  second.fire("pointerup", second.y + 12)
})

it("払っている最中に toast.dismiss で消えたら、離しても戻らずに下へ帰って外れる", async () => {
  const { card, id } = await mountWithToast()
  const { y, fire } = pointer(card)
  fire("pointerdown", y)
  fire("pointermove", y + 12)
  fire("pointermove", y + 16)
  // 指を止めてから（速度 0）、払っている最中にアプリ側から消し、すぐ離す（まだ高さの半分を越えていない）
  await sleep(80)
  act(() => toast.dismiss(id))
  expect(card.getAttribute("data-state")).toBe("closed")
  fire("pointerup", y + 16)
  await waitFor(() => !card.isConnected)
})

it("閉じるボタンで消すと、下へ帰りながら薄くなってから外れる", async () => {
  const { card } = await mountWithToast()
  act(() => card.querySelector<HTMLButtonElement>('[data-slot="button"]')!.click())
  expect(card.getAttribute("data-state")).toBe("closed")
  await sleep(80)
  expect(translateY(card)).toBeGreaterThan(0)
  expect(Number(card.style.opacity)).toBeLessThan(1)
  await waitFor(() => !card.isConnected)
})

it("動きを減らす設定のときは、位置を動かさずフェードで消える", async () => {
  await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] })
  const { card } = await mountWithToast()
  act(() => card.querySelector<HTMLButtonElement>('[data-slot="button"]')!.click())
  await sleep(40)
  expect(translateY(card)).toBe(0)
  expect(card.style.opacity).toBe("0")
  await waitFor(() => !card.isConnected, 1000)
})

it("toast() だけ（Toaster なし）でも、最後の 1 件の退場が終わるまで表示を残す", async () => {
  const id = toast("一時的な通知", { duration: 0 })
  await sleep(400)
  const card = [...document.querySelectorAll<HTMLElement>("[data-slot='toast'][data-state='open']")].at(-1)!
  // auto-root（Toaster の無い表示）に出ている
  expect(document.querySelector("[data-ksk-toast-auto-root]")).not.toBeNull()
  expect(card).not.toBeNull()
  act(() => toast.dismiss(id))
  await sleep(60)
  expect(card.isConnected).toBe(true)
  expect(translateY(card)).toBeGreaterThan(0)
  await waitFor(() => document.querySelector("[data-ksk-toast-auto-root]") === null)
})

it("上へ粘っている位置で掴み直して上へ動かすと、上へ動く（下へ跳ばない）", async () => {
  const { card } = await mountWithToast()
  const first = pointer(card)
  first.fire("pointerdown", first.y)
  first.fire("pointermove", first.y - 12)
  first.fire("pointermove", first.y - 80)
  await sleep(120)
  first.fire("pointerup", first.y - 80)
  await nextFrame()
  const second = pointer(card)
  second.fire("pointerdown", second.y)
  const caught = translateY(card)
  expect(caught).toBeLessThan(-1)
  second.fire("pointermove", second.y - 12)
  expect(translateY(card)).toBeLessThan(caught)
  await sleep(120)
  second.fire("pointerup", second.y - 12)
})
