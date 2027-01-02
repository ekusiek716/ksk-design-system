import { afterEach, describe, expect, it } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page, userEvent } from "vitest/browser"
import { ScrollRow, ScrollRowItem } from "@/components/patterns/scroll-row"
import { DataTable, type DataTableColumn } from "@/components/patterns/admin/data-table"
import { Card } from "@/components/ui/card"
import { Spinner } from "@/components/ui/spinner"
import { StatusActionBadge } from "@/components/ui/status-action-badge"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { SubNav } from "@/components/ui/sub-nav"
import { KanbanColumn } from "@/components/patterns/kanban-column"
import { KebabMenu } from "@/components/patterns/admin/kebab-menu"
import "@/index.css"

/**
 * 横に送れる列（ScrollRow の ul・DataTable のスクロール領域）の中にある読み上げ用の隠し文字（sr-only）・
 * absolute の子が、列のスクロールで切られ、ページ全体を横に広げないことを実ブラウザ（chromium）で固定する
 * （issue #1093）。
 *
 * 以前は、スクロールする要素が `relative` でなかった。sr-only は `position: absolute` なので、その基準
 * （containing block）はさらに外の `relative` の箱（ScrollRow のルート・DataTable の枠）になり、
 * スクロールで切られなかった。後ろのカード・右の列にある隠し文字の位置がそのままページの幅に数えられ、
 * スマホの幅で指を横に動かすと列ではなくページ全体がずれた（ScrollRow は幅 390 で約 850px、
 * DataTable は #1061 で固定の幅の列が縮まなくなってから幅 360・390 でも）。
 *
 * 確かめること:
 * 1. 幅 320 / 360 / 390 で、ScrollRow のカードに Spinner・StatusActionBadge（compact）・sr-only を置いても、
 *    DataTable の見出し・セルに sr-only を置いても、ページは横に送れない（scrollWidth が clientWidth を超えない）
 * 2. 直しで見た目が変わっていない: ScrollRow の送りボタンはルートの左右の端・縦の中央のまま、DataTable の
 *    端の影は枠の内側 1px・固定列はスクロールしても左端に残る・フォーカスの枠は出る、列の中から開いた
 *    Popover はボタンの真下に出る（Portal なので列の基準の変化を受けない）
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

async function mount(node: React.ReactElement, width: number) {
  await page.viewport(width, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

/**
 * 条件が成り立つまでフレームごとに確かめて待つ（送りボタン・Tab で止まる指定は ResizeObserver の後に付くので、
 * 決まったフレーム数では待たない。遅い CI でも結果が変わらないように）。上限は 2 秒
 */
async function waitFor(condition: () => boolean) {
  const start = performance.now()
  while (!condition()) {
    if (performance.now() - start > 2000) throw new Error("waitFor: 2 秒待っても条件が成り立たなかった")
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    })
  }
}

/** ページが横に送れる量（px）。0 ならページは横にずれない */
function pageOverflowX() {
  const html = document.documentElement
  return html.scrollWidth - html.clientWidth
}

const WIDTHS = [320, 360, 390] as const

function ScrollRowWithHiddenText() {
  return (
    <ScrollRow aria-label="おすすめ" itemWidth="46%">
      {Array.from({ length: 8 }, (_, i) => (
        <ScrollRowItem key={i}>
          <Card className="p-4">
            <p className="typo-body-md text-[var(--Text-High-Emphasis)]">カード {i + 1}</p>
            <Spinner size="sm" />
            <StatusActionBadge state="syncing" compact label="同期中" />
            <span className="sr-only">隠し文字 {i + 1}</span>
          </Card>
        </ScrollRowItem>
      ))}
    </ScrollRow>
  )
}

interface Row {
  id: string
  name: string
  email: string
  status: string
}

const rows: Row[] = [
  { id: "1", name: "山田 太郎", email: "taro@example.com", status: "有効" },
  { id: "2", name: "佐藤 花子", email: "hanako@example.com", status: "停止" },
]

function DataTableWithHiddenText({ sticky = false }: { sticky?: boolean }) {
  const columns: DataTableColumn<Row>[] = [
    { key: "name", header: "名前", width: "sm", sticky: sticky ? "left" : undefined, render: (r) => r.name },
    { key: "email", header: "メール", width: "md", render: (r) => r.email },
    { key: "status", header: "状態", width: "sm", render: (r) => r.status },
    {
      key: "actions",
      // 見本（Row Click / Full Cell Hit Area）と同じ、見た目は無ラベルの操作列
      header: <span className="sr-only">操作</span>,
      width: "action",
      render: (r) => (
        <>
          <span aria-hidden>…</span>
          <span className="sr-only">{r.name} の操作</span>
        </>
      ),
    },
  ]
  return (
    <div className="p-4">
      <DataTable rows={rows} columns={columns} getRowId={(r) => r.id} />
    </div>
  )
}

describe("横に送れる列の中の隠し文字がページを広げない（issue #1093）", () => {
  it.each(WIDTHS)("ScrollRow: 幅 %d でページが横に送れない", async (width) => {
    await mount(<ScrollRowWithHiddenText />, width)
    const list = container!.querySelector<HTMLElement>('[data-slot="scroll-row-content"]')!
    // 列そのものははみ出している（隠し文字を切るのは列のスクロール）
    expect(list.scrollWidth).toBeGreaterThan(list.clientWidth)
    expect(pageOverflowX()).toBe(0)
  })

  it.each(WIDTHS)("DataTable: 幅 %d でページが横に送れない", async (width) => {
    await mount(<DataTableWithHiddenText />, width)
    const scroller = container!.querySelector<HTMLElement>('[data-slot="data-table"]')!
    expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth)
    expect(pageOverflowX()).toBe(0)
  })
})

describe("直しで見た目が変わらない（issue #1093）", () => {
  it("ScrollRow の送りボタンは、ルートの左右の端（8px 内側）・縦の中央に出る", async () => {
    await mount(<ScrollRowWithHiddenText />, 390)
    // 送りボタンは hover できる端末だけに出る。CI の chromium（hover できない）でも測れるよう出す
    const style = document.createElement("style")
    style.textContent = '[data-slot="scroll-row"] > button { display: inline-flex !important }'
    container!.appendChild(style)
    const rowRoot = container!.querySelector<HTMLElement>('[data-slot="scroll-row"]')!
    const list = container!.querySelector<HTMLElement>('[data-slot="scroll-row-content"]')!
    list.scrollLeft = 200
    await act(async () => {
      list.dispatchEvent(new Event("scroll"))
    })
    const buttonsOf = () => Array.from(rowRoot.querySelectorAll<HTMLElement>(":scope > button"))
    await waitFor(() => buttonsOf().length === 2)
    const buttons = buttonsOf()
    const rootRect = rowRoot.getBoundingClientRect()
    const [previous, next] = buttons.map((button) => button.getBoundingClientRect())
    expect(previous.left - rootRect.left).toBeCloseTo(8, 0)
    expect(rootRect.right - next.right).toBeCloseTo(8, 0)
    for (const rect of [previous, next]) {
      expect(rect.top + rect.height / 2).toBeCloseTo(rootRect.top + rootRect.height / 2, 0)
    }
    // 送りボタンは列の上に重なる（列が relative になっても覆われない）
    const hit = document.elementFromPoint(next.left + next.width / 2, next.top + next.height / 2)
    expect(buttons[1].contains(hit)).toBe(true)
  })

  it("DataTable の端の影は枠の内側 1px、固定列はスクロールしても左端に残る", async () => {
    await mount(<DataTableWithHiddenText sticky />, 390)
    const frame = container!.querySelector<HTMLElement>('[data-slot="data-table-frame"]')!
    const scroller = container!.querySelector<HTMLElement>('[data-slot="data-table"]')!
    const shadow = container!.querySelector<HTMLElement>('[data-slot="data-table-scroll-shadow"]')!
    const frameRect = frame.getBoundingClientRect()
    const shadowRect = shadow.getBoundingClientRect()
    expect(shadowRect.left - frameRect.left).toBeCloseTo(1, 0)
    expect(frameRect.right - shadowRect.right).toBeCloseTo(1, 0)
    expect(shadowRect.top - frameRect.top).toBeCloseTo(1, 0)
    expect(frameRect.bottom - shadowRect.bottom).toBeCloseTo(1, 0)

    const stickyHead = scroller.querySelector<HTMLElement>("thead th")!
    scroller.scrollLeft = 120
    await act(async () => {
      scroller.dispatchEvent(new Event("scroll"))
    })
    expect(scroller.scrollLeft).toBeGreaterThan(0)
    // 固定列は、スクロールする要素の枠線の内側（スクロールで見える範囲の左端）に貼り付いたまま
    const scrollport = scroller.getBoundingClientRect().left + scroller.clientLeft
    expect(stickyHead.getBoundingClientRect().left).toBeCloseTo(scrollport, 0)
    // 固定列は流れる列の上に重なる
    const headRect = stickyHead.getBoundingClientRect()
    const hit = document.elementFromPoint(headRect.left + 10, headRect.top + headRect.height / 2)
    expect(stickyHead.contains(hit)).toBe(true)
  })

  it("DataTable: はみ出す表に Tab で入るとフォーカスの枠が出る", async () => {
    await mount(<DataTableWithHiddenText />, 390)
    const scroller = container!.querySelector<HTMLElement>('[data-slot="data-table"]')!
    // はみ出しを測った後（ResizeObserver の後）に Tab で止まる指定が付く
    await waitFor(() => scroller.tabIndex === 0)
    await userEvent.tab()
    expect(document.activeElement).toBe(scroller)
    expect(getComputedStyle(scroller).boxShadow).not.toBe("none")
  })

  it.each([
    ["ScrollRow", "scroll-row-content"],
    ["DataTable", "data-table"],
  ] as const)("%s の中から開いた Popover はボタンの真下に出る", async (name, slot) => {
    // 回帰の見張り: 吹き出しは Portal で body に出るので、列の基準（relative）の変化を受けないことを確かめる
    // （直す前も通る。直しで吹き出しの位置がずれていないことの確認）
    const trigger = (
      <Popover>
        <PopoverTrigger asChild>
          <Button size="sm" variant="secondary">
            開く
          </Button>
        </PopoverTrigger>
        <PopoverContent>中身</PopoverContent>
      </Popover>
    )
    const node =
      name === "ScrollRow" ? (
        <ScrollRow aria-label="列" itemWidth="46%">
          {Array.from({ length: 4 }, (_, i) => (
            <ScrollRowItem key={i}>
              <Card className="p-4">{i === 1 ? trigger : <span>カード</span>}</Card>
            </ScrollRowItem>
          ))}
        </ScrollRow>
      ) : (
        <div className="p-4">
          <DataTable
            rows={rows}
            getRowId={(r) => r.id}
            columns={[
              { key: "name", header: "名前", width: "md", render: (r) => r.name },
              { key: "open", header: "操作", width: "sm", render: (r) => (r.id === "1" ? trigger : null) },
              { key: "email", header: "メール", width: "md", render: (r) => r.email },
            ]}
          />
        </div>
      )
    await mount(node, 390)
    const list = container!.querySelector<HTMLElement>(`[data-slot="${slot}"]`)!
    list.scrollLeft = 40
    const button = container!.querySelector<HTMLElement>("button[aria-haspopup]")!
    await userEvent.click(button)
    const contentOf = () => document.querySelector<HTMLElement>('[data-slot="popover-content"]')
    await waitFor(() => (contentOf()?.getBoundingClientRect().height ?? 0) > 0)
    const content = contentOf()!
    const buttonRect = button.getBoundingClientRect()
    const contentRect = content.getBoundingClientRect()
    // 既定は下（sideOffset 4px）。入場の拡大は上端を起点にするので、途中でも上端は動かない
    expect(contentRect.top).toBeGreaterThanOrEqual(buttonRect.bottom)
    expect(contentRect.top - buttonRect.bottom).toBeLessThanOrEqual(8)
    // 横はボタンの真下にかかる（中央そろえ。画面の端では内側へ押し戻される）・画面からはみ出さない
    const buttonCenter = buttonRect.left + buttonRect.width / 2
    expect(contentRect.left).toBeLessThanOrEqual(buttonCenter)
    expect(contentRect.right).toBeGreaterThanOrEqual(buttonCenter)
    expect(contentRect.left).toBeGreaterThanOrEqual(0)
    expect(contentRect.right).toBeLessThanOrEqual(window.innerWidth)
    await userEvent.keyboard("{Escape}")
  })
})

/**
 * #1093 と同じ原因の残り（issue #1098）。SubNav は項目に description / title があると各タブの中に、
 * KanbanColumn は count を渡すと見出しの中に、DS 自身が隠し文字（sr-only）を置く。
 * 以前は SubNav の横に送る箱（tablist）にも KanbanColumn の列（section）にも position が無く、
 * 隠し文字の基準が箱より外になって、右の方のタブ・列の隠し文字でページ全体が横に送れた。
 * （chip で sticky のときだけは箱そのものが sticky なので起きなかった）
 */
const subNavItems = Array.from({ length: 10 }, (_, i) => ({
  value: `t${i}`,
  label: `タブ項目${i + 1}`,
  // description と、その短い別名の title の両方の道を通す
  ...(i % 2 === 0 ? { description: `タブ項目${i + 1} の説明` } : { title: `タブ項目${i + 1} の補足` }),
}))

const SUB_NAV_CASES = [
  ["underline", false],
  ["underline", true],
  ["chip", false],
  ["chip", true],
] as const

function SubNavWithDescriptions({ variant, sticky }: { variant: "underline" | "chip"; sticky: boolean }) {
  const [value, setValue] = React.useState("t0")
  return <SubNav items={subNavItems} value={value} onChange={setValue} variant={variant} sticky={sticky} />
}

function KanbanBoard() {
  // 見本（Components/KanbanColumn の Board）と同じ、使う側が作る横に送る箱。relative は付けない
  return (
    <div data-testid="board" className="flex gap-4 overflow-x-auto p-4">
      {["未着手", "進行中", "確認待ち", "完了"].map((title, i) => (
        <KanbanColumn
          key={title}
          title={title}
          count={i + 1}
          tone="neutral"
          action={<KebabMenu aria-label={`${title}の操作`} items={[{ label: "並べ替え" }, { label: "削除" }]} />}
        >
          <Card elevation="none" className="p-3">
            <p className="typo-body-md text-[var(--Text-High-Emphasis)]">{title}のカード</p>
          </Card>
        </KanbanColumn>
      ))}
    </div>
  )
}

describe("SubNav・KanbanColumn の隠し文字がページを広げない（issue #1098）", () => {
  for (const [variant, sticky] of SUB_NAV_CASES) {
    it.each(WIDTHS)(`SubNav（${variant}${sticky ? "・sticky" : ""}）: 幅 %d でページが横に送れない`, async (width) => {
      await mount(<SubNavWithDescriptions variant={variant} sticky={sticky} />, width)
      const tablist = container!.querySelector<HTMLElement>('[role="tablist"]')!
      // タブは画面に入りきらない（隠し文字を切るのは箱のスクロール）
      expect(tablist.scrollWidth).toBeGreaterThan(tablist.clientWidth)
      expect(container!.querySelectorAll('[role="tab"] .sr-only')).toHaveLength(subNavItems.length)
      expect(pageOverflowX()).toBe(0)
    })
  }

  it.each(WIDTHS)("KanbanColumn（count あり）: 幅 %d でページが横に送れない", async (width) => {
    await mount(<KanbanBoard />, width)
    const board = container!.querySelector<HTMLElement>('[data-testid="board"]')!
    expect(board.scrollWidth).toBeGreaterThan(board.clientWidth)
    expect(container!.querySelectorAll('[data-slot="kanban-column"] h3 .sr-only')).toHaveLength(4)
    // 見出しの読み上げは件数を含んだまま（隠し文字を包む箱は文字を足さない）
    expect(container!.querySelector('[data-slot="kanban-column"] h3')!.textContent).toBe("未着手（1件）")
    expect(pageOverflowX()).toBe(0)
  })
})

describe("直しで見た目が変わらない（issue #1098）", () => {
  it.each(["underline", "chip"] as const)(
    "SubNav（%s・sticky）はページを送っても上に貼り付いたまま",
    async (variant) => {
      // chip は箱そのものが sticky。直しで足した relative より sticky が勝つ（クラスの合成で relative が落ちる）。
      // underline は外の div が sticky で、relative は中の箱なので競合しない
      await mount(
        <div>
          <div style={{ height: 120 }}>上の中身</div>
          <SubNavWithDescriptions variant={variant} sticky />
          <div style={{ height: 2000 }}>下の中身</div>
        </div>,
        390,
      )
      const nav = container!.querySelector<HTMLElement>('[data-slot="sub-nav"]')!
      expect(getComputedStyle(nav).position).toBe("sticky")
      try {
        window.scrollTo(0, 400)
        await waitFor(() => window.scrollY === 400)
        expect(nav.getBoundingClientRect().top).toBeCloseTo(0, 0)
        // 貼り付いたタブは下の中身より上に重なり、押せる
        const tab = container!.querySelector<HTMLElement>('[role="tab"]')!
        const rect = tab.getBoundingClientRect()
        expect(tab.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2))).toBe(true)
      } finally {
        // 失敗しても次のテストにページの送りを残さない
        window.scrollTo(0, 0)
      }
    },
  )

  it("KanbanColumn の見出しの KebabMenu は、ボタンの真下に開く", async () => {
    // 回帰の見張り: メニューは Portal で body に出るので、列の基準（relative）の変化を受けない
    // （直す前も通る。直しでメニューの位置がずれていないことの確認）
    await mount(<KanbanBoard />, 390)
    const board = container!.querySelector<HTMLElement>('[data-testid="board"]')!
    const kebab = container!.querySelectorAll<HTMLElement>('[data-slot="kanban-column"] button[aria-haspopup]')[1]
    // 2 列目のメニューのボタンが画面に入るまで箱を送る
    board.scrollLeft = Math.max(0, kebab.getBoundingClientRect().right - (window.innerWidth - 20))
    await userEvent.click(kebab)
    const contentOf = () => document.querySelector<HTMLElement>('[data-slot="dropdown-menu-content"]')
    await waitFor(() => (contentOf()?.getBoundingClientRect().height ?? 0) > 0)
    // メニューは上から滑り込む入場の動きがあるので、動きが終わってから測る
    await act(async () => {
      await Promise.all(contentOf()!.getAnimations({ subtree: true }).map((a) => a.finished))
    })
    const buttonRect = kebab.getBoundingClientRect()
    const contentRect = contentOf()!.getBoundingClientRect()
    expect(contentRect.top).toBeGreaterThanOrEqual(buttonRect.bottom)
    expect(contentRect.top - buttonRect.bottom).toBeLessThanOrEqual(8)
    // 右端そろえ（align="end"）。メニューの右端はボタンの右端にそろい、画面からはみ出さない
    expect(contentRect.right).toBeCloseTo(buttonRect.right, 0)
    expect(contentRect.left).toBeGreaterThanOrEqual(0)
    await userEvent.keyboard("{Escape}")
  })

  it("KanbanColumn: transform で隣の列の上へ動かしたカードは、隣の列の面・見出しより手前に描かれる", async () => {
    // 使う側のドラッグの形（dnd-kit を DragOverlay なしで使うなど、カードを z-index なしの transform で動かす）。
    // 列（section）や見出し（h3）に position を付けると、後ろの列の面・見出しの文字がドラッグ中のカードより
    // 手前に描かれ、カードが隠れる。直しは件数の隠し文字を包む小さな箱だけに relative を付けている
    await mount(
      <div className="flex gap-4 p-4">
        <KanbanColumn title="未着手" count={1} tone="neutral">
          <div
            data-testid="dragging"
            style={{ transform: "translate(200px, -44px)" }}
            className="rounded-md bg-[var(--Surface-Primary)] p-3 text-[var(--Text-High-Emphasis)]"
          >
            ドラッグ中のカード
          </div>
        </KanbanColumn>
        <KanbanColumn title="進行中" count={0} tone="info" />
      </div>,
      1280,
    )
    const dragging = container!.querySelector<HTMLElement>('[data-testid="dragging"]')!
    const next = container!.querySelectorAll<HTMLElement>('[data-slot="kanban-column"]')[1]
    const card = dragging.getBoundingClientRect()
    const nextRect = next.getBoundingClientRect()
    const heading = next.querySelector("h3")!.getBoundingClientRect()
    // カードは隣の列の見出しと面に重なっている（前提）
    expect(card.right).toBeGreaterThan(heading.left + 8)
    expect(card.top).toBeLessThan(heading.top + heading.height / 2)
    // 隣の列の見出しの文字の上・隣の列の面の上のどちらも、いちばん手前はドラッグ中のカード
    const overHeading = document.elementFromPoint(heading.left + 8, heading.top + heading.height / 2)
    const overColumn = document.elementFromPoint((nextRect.left + card.right) / 2, card.bottom - 4)
    expect(dragging.contains(overHeading)).toBe(true)
    expect(dragging.contains(overColumn)).toBe(true)
  })
})
