import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { SubNav } from "@/components/ui/sub-nav"
import "@/index.css"

/**
 * SubNav は選んだ項目を横スクロールの中央へ寄せる。位置を `offsetLeft` で測っていたが、
 * スクロールする箱（tablist）は位置の基準（offsetParent）にならないので、offsetLeft は
 * 外側の relative な親（Sheet / Card 等）や body からの距離になり、箱の左にある余白・
 * サイドバーの幅ぶん右へずれていた（直す前はこのテストで 120px ずれた）。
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

const items = Array.from({ length: 12 }, (_, i) => ({ value: `t${i}`, label: `タブ項目${i}` }))

function Harness({ initial, variant, sticky = false }: { initial: string; variant: "underline" | "chip"; sticky?: boolean }) {
  const [value, setValue] = React.useState(initial)
  return (
    // 位置の基準になる親（Sheet / Card 等の relative）。SubNav はその中で左に 120px 寄っている
    <div style={{ position: "relative", paddingLeft: 120, width: 480 }}>
      <SubNav items={items} value={value} onChange={setValue} variant={variant} sticky={sticky} />
    </div>
  )
}

async function mount(node: React.ReactElement) {
  await page.viewport(800, 600)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
  await new Promise((resolve) => setTimeout(resolve, 800))
}

function centerOffset() {
  const tablist = container!.querySelector<HTMLElement>('[role="tablist"]')!
  const active = container!.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')!
  const box = tablist.getBoundingClientRect()
  const tab = active.getBoundingClientRect()
  return Math.round(tab.left + tab.width / 2 - (box.left + box.width / 2))
}

describe.each(["underline", "chip"] as const)("SubNav（%s）: 選んだ項目を中央へ寄せる", (variant) => {
  it("最初に選ばれている項目が箱の中央に来る", async () => {
    await mount(<Harness initial="t6" variant={variant} />)
    expect(Math.abs(centerOffset())).toBeLessThanOrEqual(2)
  })

  it("スクロール済みの状態で別の項目を押しても、その項目が箱の中央に来る", async () => {
    await mount(<Harness initial="t6" variant={variant} />)
    const tabs = container!.querySelectorAll<HTMLElement>('[role="tab"]')
    await act(async () => {
      tabs[8].click()
    })
    await new Promise((resolve) => setTimeout(resolve, 800))
    expect(Math.abs(centerOffset())).toBeLessThanOrEqual(2)
  })

  it("sticky（外側か箱自身が位置の基準になる形）でも中央に来る", async () => {
    await mount(<Harness initial="t6" variant={variant} sticky />)
    expect(Math.abs(centerOffset())).toBeLessThanOrEqual(2)
  })

  it("先頭の項目は左端のまま（負の位置へはスクロールしない）", async () => {
    await mount(<Harness initial="t0" variant={variant} />)
    const tablist = container!.querySelector<HTMLElement>('[role="tablist"]')!
    expect(tablist.scrollLeft).toBe(0)
  })
})
