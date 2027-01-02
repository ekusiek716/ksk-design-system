import { afterEach, expect, it, vi } from "vitest"
import { act, useEffect } from "react"
import { createRoot, type Root } from "react-dom/client"
import { userEvent } from "vitest/browser"
import { Toaster, useToast } from "@/components/ui/toast"
import { advance, restoreClock, stopClock } from "./manual-clock"
import "@/index.css"

/**
 * Toast の自動消去の一時停止を実ブラウザで固定する（issue #798）。
 *
 * jsdom の `:focus-visible` は focus 中なら常に真のため、「マウスで action を押すと
 * ブラウザがボタンへフォーカスを移し、フォーカスで止めると別の場所を押すまで消えない」
 * 不具合は jsdom では再現できない。chromium の実マウス・実キーボードで、
 * (a) マウスで action を押してポインタを離せば duration で消える
 * (b) Tab で action にフォーカスしている間は消えない、の 2 点を確かめる。
 *
 * 自動消去の時計は止めておき、操作が終わってから進める（manual-clock.ts）。実時間のままだと、負荷で
 * 入場の動きや本物のクリックが DURATION より長くかかった回に、押す前に通知が消えていた。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const DURATION = 400

let root: Root | undefined
let container: HTMLDivElement | undefined
let outside: HTMLButtonElement | undefined
let show: ReturnType<typeof useToast>["toast"] | undefined

function Capture() {
  const { toast: t } = useToast()
  // 描画中に外の変数へ代入すると react-hooks/globals に触れるため、effect で受け渡す
  useEffect(() => {
    show = t
  }, [t])
  return null
}

afterEach(() => {
  restoreClock()
  for (const el of document.querySelectorAll<HTMLButtonElement>('[data-slot="toast"] [data-slot="button"]')) {
    act(() => el.click())
  }
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
  outside?.remove()
})

async function mount() {
  outside = document.createElement("button")
  outside.textContent = "外のボタン"
  outside.style.cssText = "position:absolute;left:20px;top:20px;width:120px;height:40px"
  document.body.appendChild(outside)
  // 通知を出す前にマウスを外へ置く。マウスの位置はファイルをまたいで同じページに残るので、前のファイルが
  // 画面の下（通知の出る位置）に残していると、通知がマウスの下に出てすぐ自動消去が止まり、
  // 下の待ち時間の中で消え終わらない（#1007 のマージ後の CI で起きた）
  await userEvent.hover(outside)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<Toaster><Capture /></Toaster>))
  stopClock()
  const onClick = vi.fn()
  act(() => show!({ title: "削除しました", duration: DURATION, action: { label: "元に戻す", onClick } }))
  const action = document.querySelector<HTMLButtonElement>('[data-slot="toast-action"]')!
  return { action, onClick }
}

const toasts = () => document.querySelectorAll('[data-slot="toast"]')
/** 自動消去の時間と、その後の退場の動き（上限 1 秒）が終わるまで */
const UNTIL_GONE = DURATION + 1000

it("マウスで action を押し、ポインタをトーストの外へ出せば duration で消える", async () => {
  const { action, onClick } = await mount()
  await userEvent.click(action)
  expect(onClick).toHaveBeenCalledTimes(1)
  // 押した後もボタンにフォーカスは残る（:focus-visible ではない）
  expect(document.activeElement).toBe(action)
  expect(action.matches(":focus-visible")).toBe(false)
  // ポインタが乗っている間は止まっている
  advance(UNTIL_GONE)
  expect(action.closest<HTMLElement>('[data-slot="toast"]')!.dataset.state).toBe("open")
  await userEvent.hover(outside!)
  advance(UNTIL_GONE)
  expect(toasts()).toHaveLength(0)
})

it("Tab で action にフォーカスしている間は消えない", async () => {
  const { action } = await mount()
  await userEvent.hover(outside!)
  outside!.focus()
  await userEvent.keyboard("{Tab}")
  expect(document.activeElement).toBe(action)
  expect(action.matches(":focus-visible")).toBe(true)
  advance(UNTIL_GONE)
  expect(toasts()).toHaveLength(1)
})
