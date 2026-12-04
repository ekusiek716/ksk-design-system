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

function Harness({
  initial,
  variant,
  sticky = false,
  scale,
}: {
  initial: string
  variant: "underline" | "chip"
  sticky?: boolean
  scale?: number
}) {
  const [value, setValue] = React.useState(initial)
  return (
    // 位置の基準になる親（Sheet / Card 等の relative）。SubNav はその中で左に 120px 寄っている
    <div
      style={{
        position: "relative",
        paddingLeft: 120,
        width: 480,
        transform: scale ? `scale(${scale})` : undefined,
        transformOrigin: "0 0",
      }}
    >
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
}

/** 選んだ項目の中心と箱の中心の差（スクロールの座標、px）。 */
function centerOffset() {
  const tablist = container!.querySelector<HTMLElement>('[role="tablist"]')!
  const active = container!.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')!
  const box = tablist.getBoundingClientRect()
  const tab = active.getBoundingClientRect()
  const scale = box.width / tablist.offsetWidth
  return Math.round((tab.left + tab.width / 2 - (box.left + box.width / 2)) / scale)
}

/** スムーズスクロールが終わるのを待って、中央からのずれが 2px 以内になることを確かめる。 */
async function expectCentered() {
  await expect.poll(() => Math.abs(centerOffset()), { timeout: 3000 }).toBeLessThanOrEqual(2)
}

describe.each(["underline", "chip"] as const)("SubNav（%s）: 選んだ項目を中央へ寄せる", (variant) => {
  it("最初に選ばれている項目が箱の中央に来る", async () => {
    await mount(<Harness initial="t6" variant={variant} />)
    await expectCentered()
  })

  it("スクロール済みの状態で別の項目を押しても、その項目が箱の中央に来る", async () => {
    await mount(<Harness initial="t6" variant={variant} />)
    const tabs = container!.querySelectorAll<HTMLElement>('[role="tab"]')
    await act(async () => {
      tabs[8].click()
    })
    // 押す前の位置が中央に残っているだけで通らないよう、押した項目が中央へ動くのを待つ
    await expectCentered()
  })

  it("sticky（外側か箱自身が位置の基準になる形）でも中央に来る", async () => {
    await mount(<Harness initial="t6" variant={variant} sticky />)
    await expectCentered()
  })

  it("親が拡大・縮小している（Dialog の開くアニメーション等）ときも中央に来る", async () => {
    await mount(<Harness initial="t6" variant={variant} scale={0.8} />)
    await expectCentered()
  })

  it("先頭の項目は左端のまま（負の位置へはスクロールしない）", async () => {
    await mount(<Harness initial="t0" variant={variant} />)
    await new Promise((resolve) => setTimeout(resolve, 500))
    const tablist = container!.querySelector<HTMLElement>('[role="tablist"]')!
    expect(tablist.scrollLeft).toBe(0)
  })
})
