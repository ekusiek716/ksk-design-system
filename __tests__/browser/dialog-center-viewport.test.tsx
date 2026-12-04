import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import "@/index.css"

/**
 * 中央表示（position="center"・既定）の Dialog が、中身が画面より高いときに画面からはみ出さないこと。
 *
 * 以前は `top: 50%` + `translateY(-50%)` だけで高さの上限もスクロールも無く、中身が画面より高いと
 * 上下が画面外へ出て、見出しや末尾の操作（保存ボタン等）に届かなかった（固定配置なのでページを
 * スクロールしても届かない）。position="top" は既に `max-h-[calc(100dvh_-_…)] overflow-y-auto` を持つ。
 * consumer（belle-todo）は 3 か所で `max-h-* overflow-y-auto` を自前で足して回避していた。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
})

async function mount(node: React.ReactElement, width: number, height: number) {
  await page.viewport(width, height)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
  // 開くアニメーション（zoom-in-95）が終わってから測る
  await new Promise((resolve) => setTimeout(resolve, 400))
}

function TallDialog({ rows, className }: { rows: number; className?: string }) {
  return (
    <Dialog open>
      <DialogContent className={className}>
        <DialogTitle>見出し</DialogTitle>
        <DialogDescription>説明</DialogDescription>
        {Array.from({ length: rows }, (_, i) => (
          <p key={i}>行 {i + 1}</p>
        ))}
        <button type="button" data-testid="last">保存</button>
      </DialogContent>
    </Dialog>
  )
}

const content = () => document.querySelector<HTMLElement>('[data-slot="dialog-content"]')!

describe("Dialog（中央表示）の高さ", () => {
  it("中身が画面より高いとき、面は画面内に収まり、中身をスクロールして末尾まで届く", async () => {
    // 横向きのスマホ相当
    await mount(<TallDialog rows={40} />, 844, 390)
    const r = content().getBoundingClientRect()
    expect(r.top).toBeGreaterThanOrEqual(0)
    expect(r.bottom).toBeLessThanOrEqual(window.innerHeight)
    // 末尾の操作までスクロールで届く
    const el = content()
    expect(el.scrollHeight).toBeGreaterThan(el.clientHeight)
    el.scrollTop = el.scrollHeight
    const last = document.querySelector<HTMLElement>('[data-testid="last"]')!.getBoundingClientRect()
    expect(last.bottom).toBeLessThanOrEqual(window.innerHeight)
    expect(last.top).toBeGreaterThanOrEqual(0)
  })

  it("中身が収まるときは従来どおり中身なりの高さで、スクロールしない", async () => {
    await mount(<TallDialog rows={2} />, 390, 844)
    const el = content()
    const r = el.getBoundingClientRect()
    expect(el.scrollHeight).toBe(el.clientHeight)
    // 画面の縦中央に置く
    expect(Math.abs(r.top + r.height / 2 - window.innerHeight / 2)).toBeLessThan(2)
  })

  it("consumer が className で渡した上限は従来どおり効く", async () => {
    await mount(<TallDialog rows={40} className="max-h-[200px]" />, 390, 844)
    expect(content().getBoundingClientRect().height).toBeLessThanOrEqual(200)
  })
})
