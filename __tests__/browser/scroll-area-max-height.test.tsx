import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page, userEvent } from "vitest/browser"
import { ScrollArea } from "@/components/ui/scroll-area"
import { MultiSelect } from "@/components/ui/multi-select"
import { AdminShell } from "@/components/patterns/shells/admin-shell"
import "@/index.css"

/**
 * ScrollArea に高さの上限（max-h-*）だけを渡したとき、上限を超えた中身がスクロールできる。
 *
 * viewport は size-full（height: 100%）で、Root の高さが決まっていない（max-height だけ）と
 * 100% が効かず、viewport が中身の高さまで伸びて Root の overflow-hidden に切り取られていた。
 * viewport 自身はスクロールしないので、ホイール・スクロールバーで上限より下へ進めない。
 * DS の MultiSelect の一覧（max-h-60）が該当（選択肢が 7 件ほどを超えると下が出せない）。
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

async function mount(node: React.ReactElement) {
  await page.viewport(390, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

const rows = (n: number) => Array.from({ length: n }, (_, i) => <p key={i} style={{ height: 32, margin: 0 }}>行 {i + 1}</p>)

describe("ScrollArea の高さの上限", () => {
  it("max-h だけを渡すと、上限の高さで止まり、中身をスクロールできる", async () => {
    await mount(<ScrollArea className="max-h-60">{rows(30)}</ScrollArea>)
    await wait(50)
    const area = document.querySelector<HTMLElement>("[data-slot='scroll-area']")!
    const viewport = area.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!
    expect(area.getBoundingClientRect().height).toBeCloseTo(240, 0)
    expect(viewport.getBoundingClientRect().height).toBeLessThanOrEqual(240.5)
    // viewport 自身がスクロールできる（ホイール・スクロールバーはこの scrollTop を動かす）
    expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight)
    viewport.scrollTop = 200
    await wait(50)
    expect(viewport.scrollTop).toBeGreaterThan(0)
  })

  it("枠線と余白のある Root でも、一番下までスクロールすると最後の行が全部見える", async () => {
    await mount(<ScrollArea className="max-h-60 rounded-lg border border-[var(--Border-Low-Emphasis)] p-4">{rows(30)}</ScrollArea>)
    await wait(50)
    const area = document.querySelector<HTMLElement>("[data-slot='scroll-area']")!
    const viewport = area.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!
    expect(area.getBoundingClientRect().height).toBeCloseTo(240, 0)
    viewport.scrollTop = viewport.scrollHeight
    await wait(50)
    const last = await page.getByText("行 30").element()
    // Root の内側（枠線 1px・余白 16px を除く）の下端より上に収まる
    expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(area.getBoundingClientRect().bottom - 17 + 0.5)
  })

  it("中身が上限より短いときは、中身の高さのまま（余白を作らない）", async () => {
    await mount(<ScrollArea className="max-h-60">{rows(3)}</ScrollArea>)
    await wait(50)
    const area = document.querySelector<HTMLElement>("[data-slot='scroll-area']")!
    expect(area.getBoundingClientRect().height).toBeCloseTo(96, 0)
  })

  it("高さを決めた（h-40）ときは、従来どおりその高さでスクロールする", async () => {
    await mount(<ScrollArea className="h-40">{rows(30)}</ScrollArea>)
    await wait(50)
    const viewport = document.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!
    expect(viewport.getBoundingClientRect().height).toBeCloseTo(160, 0)
    viewport.scrollTop = 200
    expect(viewport.scrollTop).toBeGreaterThan(0)
  })

  for (const items of [3, 40]) {
    it(`AdminShell のサイドバー（項目 ${items} 件）: フッターは下端に置かれ、長いときはスクロールできる`, async () => {
      await page.viewport(1280, 600)
      container = document.createElement("div")
      document.body.appendChild(container)
      root = createRoot(container)
      await act(async () => {
        root!.render(
          <AdminShell
            skipLink={false}
            sidebar={
              <div className="flex grow flex-col">
                {Array.from({ length: items }, (_, i) => <a key={i} href="#" className="block h-11">項目 {i + 1}</a>)}
                <div data-testid="footer" className="mt-auto h-11">フッター</div>
              </div>
            }
          >
            <p>本文</p>
          </AdminShell>
        )
      })
      await wait(50)
      const aside = document.querySelector<HTMLElement>("[data-slot='admin-sidebar']")!
      const viewport = aside.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]")!
      const footer = document.querySelector<HTMLElement>("[data-testid='footer']")!
      const ar = aside.getBoundingClientRect()
      expect(viewport.getBoundingClientRect().height).toBeCloseTo(ar.height, 0)
      if (items === 3) {
        expect(footer.getBoundingClientRect().bottom).toBeCloseTo(ar.bottom, 0)
      } else {
        expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight)
        viewport.scrollTop = viewport.scrollHeight
        await wait(50)
        expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(ar.bottom + 0.5)
      }
    })
  }

  it("MultiSelect の一覧で、選択肢が多いと最後の選択肢までスクロールできる", async () => {
    const options = Array.from({ length: 30 }, (_, i) => ({ value: `v${i}`, label: `選択肢 ${i + 1}` }))
    await mount(<MultiSelect options={options} value={[]} onChange={() => {}} triggerLabel="選ぶ" />)
    await wait(50)
    await userEvent.click(await page.getByRole("button", { name: "選ぶ" }).element())
    await wait(200)
    const viewport = document.querySelector<HTMLElement>("[data-slot='popover-content'] [data-radix-scroll-area-viewport], [data-radix-popper-content-wrapper] [data-radix-scroll-area-viewport]")!
    expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight)
    viewport.scrollTop = viewport.scrollHeight
    await wait(50)
    const last = await page.getByText("選択肢 30").element()
    const lr = last.getBoundingClientRect()
    const vr = viewport.getBoundingClientRect()
    expect(lr.bottom).toBeLessThanOrEqual(vr.bottom + 0.5)
    expect(lr.top).toBeGreaterThanOrEqual(vr.top - 0.5)
  })
})
