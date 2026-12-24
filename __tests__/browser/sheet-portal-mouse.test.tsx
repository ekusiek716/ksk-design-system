import { afterEach, expect, it, vi } from "vitest"
import { act } from "react"
import * as React from "react"
import { createRoot, type Root } from "react-dom/client"
import { cdp, page } from "vitest/browser"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import "@/index.css"

/**
 * シートの中から開いた部品（Portal で画面上はシートの外に描かれる）をマウスで操作しても、
 * 後ろのシートが動かない（issue #1013）。
 *
 * React の合成イベントは Portal の中（Select の一覧・メニュー・Dialog）からも React の木をたどって
 * SheetContent の onPointerDown / onPointerMove に届く。#787 の「入力欄・文字の上では動かさない」判定は
 * シートの DOM の中だけを見るので、Portal の中の操作が「シートを掴む操作」として扱われ、
 * - シートの中の Dialog の入力欄で文字をなぞると、後ろのシートが下がる・速いと閉じる
 * - Select・メニューを押したまま項目まで動かして離すと、シートが動いて項目が選ばれない
 * になっていた。
 *
 * 本物のマウス（CDP の Input.dispatchMouseEvent）で押す・動かす・離す。jsdom はレイアウトと当たり判定が
 * 無く、Radix の層が下の層を pointer-events: none にする動きも再現しないため。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  // 押したまま次のテストへ持ち越さない
  await cdp().send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 0, y: 0, button: "left", buttons: 0, clickCount: 1 })
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
  container = undefined
  document.body.style.pointerEvents = ""
})

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function mount(node: React.ReactElement) {
  await page.viewport(1024, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
  // シートの入場（ばね）が終わるのを待つ
  await wait(700)
}

/** translate3d の 1 つ目（x）か 2 つ目（y）の値。% のときはシートの高さで px に直す（sheet-interruptible と同じ） */
function offsetOf(el: HTMLElement, axis: "x" | "y" = "y"): number {
  const m = /translate3d\(\s*([-\d.e]+)(px|%)?,\s*([-\d.e]+)(px|%)?,/.exec(el.style.transform)
  if (!m) return 0
  const value = Number(axis === "x" ? m[1] : m[3])
  const unit = axis === "x" ? m[2] : m[4]
  return unit === "%" ? (value / 100) * el.offsetHeight : value
}

/** CDP の座標はテスト実行 iframe の外側基準。2 点に mouseMoved を送って iframe 内の clientX/Y との一次変換を求める。 */
async function calibrate() {
  const seen: Array<[number, number]> = []
  const onMove = (e: PointerEvent) => seen.push([e.clientX, e.clientY])
  window.addEventListener("pointermove", onMove, true)
  for (const p of [100, 200]) {
    await cdp().send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p, y: p, button: "none", buttons: 0 })
  }
  await wait(20)
  window.removeEventListener("pointermove", onMove, true)
  const [[x1, y1], [x2, y2]] = seen.slice(-2)
  const sx = (x2 - x1) / 100
  const sy = (y2 - y1) / 100
  const ox = x1 - 100 * sx
  const oy = y1 - 100 * sy
  return (x: number, y: number) => [(x - ox) / sx, (y - oy) / sy] as const
}

type ToPage = Awaited<ReturnType<typeof calibrate>>

async function mouse(toPage: ToPage, type: "mousePressed" | "mouseMoved" | "mouseReleased", clientX: number, clientY: number, pressed: boolean) {
  const [x, y] = toPage(clientX, clientY)
  await cdp().send("Input.dispatchMouseEvent", {
    type,
    x,
    y,
    button: type === "mouseMoved" && !pressed ? "none" : "left",
    buttons: pressed ? 1 : 0,
    clickCount: type === "mouseMoved" ? 0 : 1,
  })
}

const center = (el: Element) => {
  const r = el.getBoundingClientRect()
  return [r.left + r.width / 2, r.top + r.height / 2] as const
}

/**
 * from で押し、1 フレームごとに steps 回に分けて to まで動かす（離さない）。
 * 動かしている間に watch の要素がいちばん大きく動いた量（px）を返す。
 */
async function pressAndMove(
  toPage: ToPage,
  from: readonly [number, number],
  to: readonly [number, number] | (() => readonly [number, number]),
  steps: number,
  watch: { el: HTMLElement; axis: "x" | "y" },
) {
  const base = offsetOf(watch.el, watch.axis)
  let maxMoved = 0
  await mouse(toPage, "mouseMoved", from[0], from[1], false)
  await mouse(toPage, "mousePressed", from[0], from[1], true)
  // 押した所で開く部品（Select・メニュー）が描かれ、位置が決まるのを待つ
  await frame()
  await frame()
  const [tx, ty] = typeof to === "function" ? to() : to
  for (let i = 1; i <= steps; i++) {
    await frame()
    await mouse(toPage, "mouseMoved", from[0] + ((tx - from[0]) * i) / steps, from[1] + ((ty - from[1]) * i) / steps, true)
    maxMoved = Math.max(maxMoved, Math.abs(offsetOf(watch.el, watch.axis) - base))
  }
  return { maxMoved, at: [tx, ty] as const }
}

const sheetContent = () => document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!

function SwipeSheet({
  side = "bottom",
  onOpenChange,
  children,
}: {
  side?: "bottom" | "right"
  onOpenChange?: (open: boolean) => void
  children: React.ReactNode
}) {
  const [open, setOpen] = React.useState(true)
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange?.(next)
        setOpen(next)
      }}
    >
      <SheetContent side={side} swipeToClose>
        <SheetTitle>メモ</SheetTitle>
        {children}
        <div data-testid="blank" style={{ height: 160 }} />
      </SheetContent>
    </Sheet>
  )
}

function NestedDialog() {
  return (
    <Dialog open>
      <DialogContent>
        <DialogTitle>メモを書く</DialogTitle>
        <textarea
          aria-label="メモ"
          rows={4}
          defaultValue={"一行目の文字をなぞって選ぶ。\n二行目の文字。\n三行目の文字。"}
        />
      </DialogContent>
    </Dialog>
  )
}

function PickSelect({ onValueChange }: { onValueChange: (v: string) => void }) {
  return (
    <Select onValueChange={onValueChange}>
      <SelectTrigger aria-label="席" data-testid="select-trigger">
        <SelectValue placeholder="選ぶ" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="a">A 卓</SelectItem>
        <SelectItem value="b">B 卓</SelectItem>
        <SelectItem value="c">C 卓</SelectItem>
      </SelectContent>
    </Select>
  )
}

function PickMenu({ onEdit }: { onEdit: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger data-testid="menu-trigger">操作</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem>複製</DropdownMenuItem>
        <DropdownMenuItem onSelect={onEdit}>編集</DropdownMenuItem>
        <DropdownMenuItem>削除</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const selectItem = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((el) => el.textContent?.includes(label))!
const menuItem = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes(label))!

it("対照: シートの中の文字の無い所から下へ引けば、シートは今までどおり動く", async () => {
  await mount(
    <SwipeSheet>
      <p>本文</p>
    </SwipeSheet>,
  )
  const toPage = await calibrate()
  const sheet = sheetContent()
  const from = center(document.querySelector('[data-testid="blank"]')!)
  const { maxMoved, at } = await pressAndMove(toPage, from, [from[0], from[1] + 60], 6, { el: sheet, axis: "y" })
  await mouse(toPage, "mouseReleased", at[0], at[1], false)
  expect(maxMoved).toBeGreaterThan(30)
})

it("下シート（swipeToClose）の中の Dialog の入力欄で文字をなぞっても、後ろのシートは動かず閉じない", async () => {
  const onOpenChange = vi.fn()
  await mount(
    <SwipeSheet onOpenChange={onOpenChange}>
      <NestedDialog />
    </SwipeSheet>,
  )
  const toPage = await calibrate()
  const sheet = sheetContent()
  const textarea = document.querySelector<HTMLTextAreaElement>("textarea")!
  const r = textarea.getBoundingClientRect()
  const from = [r.left + 12, r.top + 10] as const
  // 速く・長くなぞる（直す前はシートが閉じた形）
  const { maxMoved, at } = await pressAndMove(toPage, from, [from[0], from[1] + 180], 6, { el: sheet, axis: "y" })
  await mouse(toPage, "mouseReleased", at[0], at[1], false)
  await wait(400)
  expect(maxMoved).toBe(0)
  expect(onOpenChange).not.toHaveBeenCalled()
  expect(document.querySelector("textarea")).not.toBeNull()
})

it("下シート（swipeToClose）の中の Select を押したまま項目まで動かして離すと、その項目が選ばれ、シートは動かない", async () => {
  const onValueChange = vi.fn()
  await mount(
    <SwipeSheet>
      <PickSelect onValueChange={onValueChange} />
    </SwipeSheet>,
  )
  const toPage = await calibrate()
  const sheet = sheetContent()
  const from = center(document.querySelector('[data-testid="select-trigger"]')!)
  const { maxMoved, at } = await pressAndMove(toPage, from, () => center(selectItem("B 卓")), 8, { el: sheet, axis: "y" })
  await mouse(toPage, "mouseReleased", at[0], at[1], false)
  expect(maxMoved).toBe(0)
  expect(onValueChange).toHaveBeenCalledWith("b")
})

it("下シート（swipeToClose）の中の DropdownMenu を押したまま項目まで動かして離すと、その項目が選ばれ、シートは動かない", async () => {
  const onEdit = vi.fn()
  await mount(
    <SwipeSheet>
      <PickMenu onEdit={onEdit} />
    </SwipeSheet>,
  )
  const toPage = await calibrate()
  const sheet = sheetContent()
  const from = center(document.querySelector('[data-testid="menu-trigger"]')!)
  const { maxMoved, at } = await pressAndMove(toPage, from, () => center(menuItem("編集")), 8, { el: sheet, axis: "y" })
  await mouse(toPage, "mouseReleased", at[0], at[1], false)
  expect(maxMoved).toBe(0)
  expect(onEdit).toHaveBeenCalledTimes(1)
})

it("横ドロワー（side=right・swipeToClose）の中の Dialog の入力欄で文字を右へなぞっても、ドロワーは動かず閉じない", async () => {
  const onOpenChange = vi.fn()
  await mount(
    <SwipeSheet side="right" onOpenChange={onOpenChange}>
      <NestedDialog />
    </SwipeSheet>,
  )
  const toPage = await calibrate()
  const sheet = sheetContent()
  const textarea = document.querySelector<HTMLTextAreaElement>("textarea")!
  const r = textarea.getBoundingClientRect()
  const from = [r.left + 12, r.top + 10] as const
  const { maxMoved, at } = await pressAndMove(toPage, from, [from[0] + 180, from[1] + 4], 6, { el: sheet, axis: "x" })
  await mouse(toPage, "mouseReleased", at[0], at[1], false)
  await wait(400)
  expect(maxMoved).toBe(0)
  expect(onOpenChange).not.toHaveBeenCalled()
})

it("横ドロワー（side=right・swipeToClose）の中の Select を押したまま項目まで動かして離すと、その項目が選ばれ、ドロワーは動かない", async () => {
  const onValueChange = vi.fn()
  await mount(
    <SwipeSheet side="right">
      <PickSelect onValueChange={onValueChange} />
    </SwipeSheet>,
  )
  const toPage = await calibrate()
  const sheet = sheetContent()
  const from = center(document.querySelector('[data-testid="select-trigger"]')!)
  // 項目の右端へ動かす（下より右へ大きく動く＝ドロワーを閉じる向きの動きになる）
  const { maxMoved, at } = await pressAndMove(
    toPage,
    from,
    () => {
      const r = selectItem("B 卓").getBoundingClientRect()
      return [r.right - 8, r.top + r.height / 2] as const
    },
    8,
    { el: sheet, axis: "x" },
  )
  expect(at[0] - from[0]).toBeGreaterThan(at[1] - from[1])
  await mouse(toPage, "mouseReleased", at[0], at[1], false)
  expect(maxMoved).toBe(0)
  expect(onValueChange).toHaveBeenCalledWith("b")
})

it("段付きのシート（snapPoints）の本文の Select を押したまま項目まで動かして離すと、その項目が選ばれ、シートは動かない", async () => {
  const onValueChange = vi.fn()
  await mount(
    <Sheet open snapPoints={[0.5, 0.9]}>
      <SheetContent side="bottom">
        <SheetTitle>2 段のシート</SheetTitle>
        <PickSelect onValueChange={onValueChange} />
        <div style={{ height: 200 }} />
      </SheetContent>
    </Sheet>,
  )
  const toPage = await calibrate()
  const sheet = sheetContent()
  const from = center(document.querySelector('[data-testid="select-trigger"]')!)
  const { maxMoved, at } = await pressAndMove(toPage, from, () => center(selectItem("B 卓")), 8, { el: sheet, axis: "y" })
  await mouse(toPage, "mouseReleased", at[0], at[1], false)
  expect(maxMoved).toBe(0)
  expect(onValueChange).toHaveBeenCalledWith("b")
})

it("シートの中に書いたシートの文字をなぞっても、後ろ（外側）のシートは動かない", async () => {
  await mount(
    <SwipeSheet>
      <Sheet open>
        <SheetContent side="bottom" swipeToClose>
          <SheetTitle>上のシート</SheetTitle>
          <p data-testid="inner-text">上のシートの本文の文字をなぞって選ぶ。</p>
        </SheetContent>
      </Sheet>
    </SwipeSheet>,
  )
  const toPage = await calibrate()
  const [outer] = document.querySelectorAll<HTMLElement>('[data-slot="sheet-content"]')
  const text = document.querySelector<HTMLElement>('[data-testid="inner-text"]')!
  const r = text.getBoundingClientRect()
  const from = [r.left + 8, r.top + r.height / 2] as const
  const { maxMoved, at } = await pressAndMove(toPage, from, [from[0], from[1] + 80], 8, { el: outer, axis: "y" })
  await mouse(toPage, "mouseReleased", at[0], at[1], false)
  expect(maxMoved).toBe(0)
})
