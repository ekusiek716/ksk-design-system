import { afterEach, expect, it, vi } from "vitest"
import { act } from "react"
import * as React from "react"
import { createRoot, type Root } from "react-dom/client"
import { cdp, page, userEvent } from "vitest/browser"
import { Toaster, toast } from "@/components/ui/toast"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { advance, restoreClock, stopClock } from "./manual-clock"
import "@/index.css"

/**
 * Sheet・Dialog・AlertDialog を開いている間に出した Toast を押せる（issue #1005）。
 *
 * Radix の modal な Dialog は開いている間 `body` を `pointer-events: none` にし、自分の層にだけ
 * `auto` を付ける。Toast は body 直下へ Portal するので、指定が無いと `none` を受け継ぎ、
 * 押した指が通知を素通りして下のシートのボタンや背景（= 外側を押した扱いでモーダルが閉じる）に届いていた。
 * jsdom は pointer-events で当たり判定をしないので、chromium の実マウスで確かめる。
 *
 * `force: true` で押すのは、Playwright の「その点で要素が押せるか」の待ちを飛ばし、
 * 利用者の指と同じく「その座標を押したら何に届くか」を見るため。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  restoreClock()
  for (const el of document.querySelectorAll<HTMLButtonElement>('[data-slot="toast"] [data-slot="button"]')) {
    act(() => el.click())
  }
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
  container = undefined
  document.body.style.pointerEvents = ""
  await parkMouse()
})

/**
 * 本物のマウスを、通知の出る位置（画面の下）から左上へ外しておく。
 *
 * マウスの位置はファイルをまたいで同じページに残る。次に同じページで流れるファイルの通知が
 * マウスの下に出ると、「ポインタが乗っている間は自動消去を止める」（#798）がすぐ働き、
 * toast-pause.test.tsx が待つ時間の中で消え終わらなくなる（#1007 のマージ後の CI で起きた）。
 */
async function parkMouse() {
  const spot = document.createElement("div")
  spot.dataset.testid = "park-mouse"
  spot.style.cssText = "position:fixed;left:0;top:0;width:8px;height:8px"
  document.body.appendChild(spot)
  try {
    // 要素から作る locator は DOM の並びに頼るので、後始末の途中でずれないよう testid で引く
    await page.getByTestId("park-mouse").hover({ force: true })
  } finally {
    spot.remove()
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function mount(node: React.ReactElement, { toaster = true }: { toaster?: boolean } = {}) {
  await page.viewport(390, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(toaster ? <Toaster>{node}</Toaster> : node)
  })
  // モーダルの入場が終わるのを待つ
  await wait(400)
}

async function showToast() {
  const onAction = vi.fn()
  act(() => {
    toast.caution("購入できませんでした", { duration: 60_000, action: { label: "再試行", onClick: onAction } })
  })
  // 通知の入場（下から上がる動き）が終わってから座標を取る
  await wait(600)
  const card = document.querySelector<HTMLElement>('[data-slot="toast"]')!
  const action = card.querySelector<HTMLButtonElement>('[data-slot="toast-action"]')!
  const close = card.querySelector<HTMLButtonElement>('[data-slot="button"]')!
  return { card, action, close, onAction }
}

/** 要素の中心の当たり判定が、その要素自身（か子孫）になる */
function hitsItself(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  return !!hit && el.contains(hit)
}

/**
 * 画面のその座標を本物のマウスで押して離す。要素ではなく座標を押すので、1 回目で通知が閉じる動きに
 * 入った後の 2 回目が、その座標の何に届くかを見られる（利用者の二度タップ・ダブルクリックと同じ）。
 * 座標は、下に敷いた画面いっぱいのボタン（UnderButton）の中の位置として Playwright に渡す。
 * `force: true` で「その点でボタンが押せるか」の待ちを飛ばし、上に何があってもその点を押す。
 */
async function clickAt(clientX: number, clientY: number) {
  const under = document.querySelector<HTMLElement>('[data-testid="under"]')!
  const r = under.getBoundingClientRect()
  await userEvent.click(under, { position: { x: clientX - r.left, y: clientY - r.top }, force: true })
}

const center = (el: Element) => {
  const r = el.getBoundingClientRect()
  return [r.left + r.width / 2, r.top + r.height / 2] as const
}

/** 下に敷く、画面いっぱいのボタン。通知を素通りした指がここへ届くと押される */
function UnderButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" data-testid="under" onClick={onClick} style={{ display: "block", width: "100%", height: 2000 }}>
      購入する
    </button>
  )
}

it("Sheet（bottom）を開いている間の通知の action を押すと action が動き、下のシートのボタンは押されない", async () => {
  const onUnder = vi.fn()
  const onOpenChange = vi.fn()
  await mount(
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetTitle>プレミアム</SheetTitle>
        <UnderButton onClick={onUnder} />
      </SheetContent>
    </Sheet>,
  )
  expect(document.body.style.pointerEvents).toBe("none")
  const { action, onAction } = await showToast()
  await userEvent.click(action, { force: true })
  expect(onUnder).not.toHaveBeenCalled()
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(onAction).toHaveBeenCalledTimes(1)
  expect(hitsItself(action)).toBe(true)
})

it("Dialog を開いている間の通知の × を押すと通知が閉じ、Dialog は閉じない（背景を押した扱いにならない）", async () => {
  const onOpenChange = vi.fn()
  await mount(
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>名前を変える</DialogTitle>
        <input aria-label="名前" />
      </DialogContent>
    </Dialog>,
  )
  const { close } = await showToast()
  await userEvent.click(close, { force: true })
  await wait(600)
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(document.querySelectorAll('[data-slot="toast"]')).toHaveLength(0)
  expect(document.querySelector('[role="dialog"]')).not.toBeNull()
})

it("AlertDialog を開いている間の通知の action を押せる", async () => {
  await mount(
    <AlertDialog open>
      <AlertDialogContent>
        <AlertDialogTitle>削除しますか？</AlertDialogTitle>
      </AlertDialogContent>
    </AlertDialog>,
  )
  const { action, onAction } = await showToast()
  await userEvent.click(action, { force: true })
  expect(onAction).toHaveBeenCalledTimes(1)
  expect(hitsItself(action)).toBe(true)
})

it("DropdownMenu（既定の modal）を開いている間の通知の × を押せ、メニューは閉じない", async () => {
  const onOpenChange = vi.fn()
  await mount(
    <DropdownMenu open onOpenChange={onOpenChange}>
      <DropdownMenuTrigger>メニュー</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>編集</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>,
  )
  expect(document.body.style.pointerEvents).toBe("none")
  const { close } = await showToast()
  await userEvent.click(close, { force: true })
  await wait(600)
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(document.querySelectorAll('[data-slot="toast"]')).toHaveLength(0)
})

it("Toaster を置かない toast() だけの通知（別の React の木に描く）でも、Sheet の上で押せて Sheet は閉じない", async () => {
  const onUnder = vi.fn()
  const onOpenChange = vi.fn()
  await mount(
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetTitle>プレミアム</SheetTitle>
        <UnderButton onClick={onUnder} />
      </SheetContent>
    </Sheet>,
    { toaster: false },
  )
  const { action, close, onAction } = await showToast()
  expect(document.querySelector("[data-ksk-toast-auto-root]")).not.toBeNull()
  await userEvent.click(action, { force: true })
  await userEvent.click(close, { force: true })
  await wait(600)
  expect(onUnder).not.toHaveBeenCalled()
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(onAction).toHaveBeenCalledTimes(1)
  expect(document.querySelectorAll('[data-slot="toast"]')).toHaveLength(0)
})

it("通知の入れ物の隙間は下の画面を塞がない（カードだけが押せる）", async () => {
  await mount(<div />)
  act(() => {
    toast("1 件目", { duration: 60_000 })
    toast("2 件目", { duration: 60_000 })
  })
  await wait(600)
  const viewport = document.querySelector<HTMLElement>('[data-slot="toast-viewport"]')!
  const cards = [...viewport.querySelectorAll<HTMLElement>('[data-slot="toast"]')]
  expect(cards).toHaveLength(2)
  expect(getComputedStyle(viewport).pointerEvents).toBe("none")
  for (const card of cards) expect(getComputedStyle(card).pointerEvents).toBe("auto")
})

/** 通知が退場の途中（閉じ始めていて、まだ外れていない）にいる */
function expectMidExit(card: HTMLElement) {
  expect(card.isConnected, "退場の途中（まだ外れていない）").toBe(true)
  expect(card.dataset.state).toBe("closed")
  const opacity = Number(getComputedStyle(card).opacity)
  expect(opacity).toBeGreaterThan(0)
  expect(opacity).toBeLessThan(1)
}

/**
 * issue #1012: 閉じる途中（退場中）のカードは inert で当たり判定から外れる。入れ物が none なので、
 * 受け止める箱が無いと、× の二度タップの 2 回目が通知を素通りして下の画面に届いていた
 * （#1007 で入れ物を none にしてから。それより前は入れ物の div が受け止めていた）。
 *
 * 1 回目を押す前に部品の時計を止め、退場を途中（120ms）まで進めて 2 回目を押す（manual-clock.ts）。
 * 実時間のままだと、退場（約 0.45 秒）が終わった後に 2 回目が届く回があり、下の画面が押されて当然の
 * 状態を確かめて落ちていた（負荷の高いとき、2 回目は 1 回目の 0.45〜0.75 秒後に届いていた）。
 */
it("通知の × を続けて 2 回押しても、2 回目は閉じる途中の通知の所で止まり、下の画面に届かない。閉じ終わった後は届く（issue #1012）", async () => {
  const onUnder = vi.fn()
  await mount(<UnderButton onClick={onUnder} />)
  const { card, close } = await showToast()
  const [x, y] = center(close)
  stopClock()
  await clickAt(x, y)
  advance(120)
  expectMidExit(card)
  await clickAt(x, y)
  expect(onUnder).not.toHaveBeenCalled()
  // 閉じ終わった後に受け止める箱が残らない（下の画面を塞がない）
  advance(1200)
  expect(document.querySelectorAll('[data-slot="toast"]')).toHaveLength(0)
  await clickAt(x, y)
  expect(onUnder).toHaveBeenCalledTimes(1)
})

it("Sheet（bottom）を開いている間に通知の × を続けて 2 回押しても、下のシートのボタンは押されず Sheet も閉じない（issue #1012）", async () => {
  const onUnder = vi.fn()
  const onOpenChange = vi.fn()
  await mount(
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetTitle>プレミアム</SheetTitle>
        <UnderButton onClick={onUnder} />
      </SheetContent>
    </Sheet>,
  )
  const { card, close } = await showToast()
  const [x, y] = center(close)
  // 通知の本文の所（× 以外）。閉じる動きでカードは下へずれるので、見えていた位置を先に取る
  const [bx, by] = center(card.querySelector("p")!)
  stopClock()
  await clickAt(x, y)
  advance(120)
  expectMidExit(card)
  await clickAt(x, y)
  await clickAt(bx, by)
  expect(onUnder).not.toHaveBeenCalled()
  expect(onOpenChange).not.toHaveBeenCalled()
})

it("動きを減らす設定（位置を動かさずに薄くして消す）でも、閉じる途中の通知を押した指は下の画面に届かない（issue #1012）", async () => {
  const onUnder = vi.fn()
  await cdp().send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] })
  // フェード（既定 150ms）は CSS の transition で、止めた時計では止まらない。2 回目の押下より前に
  // 閉じ終わらない長さに延ばす（保険のタイマー 400ms は、止めた時計の側なので走らない）
  document.documentElement.style.setProperty("--Motion-Duration-Crossfade", "60s")
  try {
    await mount(<UnderButton onClick={onUnder} />)
    const { card, close } = await showToast()
    const [x, y] = center(close)
    stopClock()
    await clickAt(x, y)
    // 退場を終える保険のタイマー（toast.tsx の fadeOut、400ms）の手前まで進めて、まだ閉じる途中の所で押す
    advance(350)
    expect(card.dataset.state).toBe("closed")
    expect(card.isConnected, "退場の途中（まだ外れていない）").toBe(true)
    await clickAt(x, y)
    expect(onUnder).not.toHaveBeenCalled()
  } finally {
    document.documentElement.style.removeProperty("--Motion-Duration-Crossfade")
    // 既定（OS の設定どおり）へ戻す。no-preference で固定すると、後に同じページで流れるファイルの動きの長さが変わる
    await cdp().send("Emulation.setEmulatedMedia", { features: [] })
  }
})
