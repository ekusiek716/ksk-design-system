import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page, userEvent } from "vitest/browser"
import {
  DataTable,
  DataTableTable,
  DataTableHeader,
  DataTableHead,
  DataTableBody,
  DataTableRow,
  DataTableCell,
  type DataTableColumn,
} from "@/components/patterns/admin/data-table"
import "@/index.css"

/**
 * DataTable で 1 つの列を `width="flex"` にしても、ほかの列の固定の幅（sm / md など）が守られることを
 * 実ブラウザ（chromium）で固定する（issue #1061）。
 *
 * 以前は固定の幅が `w-[200px]` などの width だけだった。表は自動の幅の決め方（table-layout: auto）なので、
 * `w-full` の flex 列が優先され、ほかの列の width は「希望」にとどまり中身の最小の幅まで縮められていた。
 * 日本語は 1 文字ごとに折り返せるため、文字だけのセルは見出しの幅（約 50px）まで細り、行が数倍の高さになった
 * （belle-todo のゲストの表で、続柄の列 48px・行 245px。belle-todo #914）。#91 の受け入れ条件
 * 「ほかの列は固定の幅を保つ」を満たしていなかった。固定列の位置の自動計算（DATA_TABLE_WIDTH_PX）も、
 * 固定の幅の列が指定の px のままであることを前提にしている。
 *
 * 確かめること:
 * 1. rows / columns の API・手組みの DataTableHead / DataTableCell の両方で、flex 列があっても固定の幅の列は指定の px
 * 2. 日本語の文字だけのセルが 1 文字ずつ折り返されず、行が高くならない
 * 3. flex 列は残りの幅を受け持つ（最小 240px）
 * 4. 固定の幅が守られると、幅の広い表は本当に横スクロールする。はみ出しているときだけスクロールする要素が
 *    Tab で止まり、矢印キーで隠れた列へ送れる（中にボタン等が無い表でも。axe: scrollable-region-focusable）。
 *    はみ出していない表では Tab の順を増やさない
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
  container.style.padding = "24px"
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

interface Guest {
  id: string
  name: string
  relation: string
  attendance: string
  request: string
  seat: string
}

const guests: Guest[] = [
  { id: "1", name: "山田 太郎", relation: "新郎大学の友人", attendance: "出席", request: "アレルギー対応", seat: "A 卓" },
  { id: "2", name: "佐藤 花子", relation: "新婦の会社の同僚", attendance: "未定", request: "お子様用の椅子", seat: "B 卓" },
]

const columns: DataTableColumn<Guest>[] = [
  { key: "name", header: "名前", width: "flex", render: (g) => <span>{g.name}</span> },
  { key: "relation", header: "続柄", width: "md", render: (g) => <span>{g.relation}</span> },
  { key: "attendance", header: "出欠", width: "sm", render: (g) => <span>{g.attendance}</span> },
  { key: "request", header: "依頼ごと", width: "md", render: (g) => <span>{g.request}</span> },
  { key: "seat", header: "配席", width: "sm", render: (g) => <span>{g.seat}</span> },
]

const EXPECTED: Record<string, number> = { relation: 200, attendance: 120, request: 200, seat: 120 }

function headWidths(): Record<string, number> {
  const ths = Array.from(container!.querySelectorAll<HTMLElement>("thead th"))
  const out: Record<string, number> = {}
  columns.forEach((c, i) => {
    out[c.key] = ths[i].getBoundingClientRect().width
  })
  return out
}

function tallestRow(): number {
  return Math.max(...Array.from(container!.querySelectorAll<HTMLElement>("tbody tr")).map((tr) => tr.getBoundingClientRect().height))
}

describe("DataTable: flex 列があっても固定の幅の列は指定の幅を保つ（#1061）", () => {
  for (const width of [1024, 1920]) {
    it(`rows / columns の API（画面の幅 ${width}）: 続柄・依頼ごとは 200px、出欠・配席は 120px のまま`, async () => {
      await mount(<DataTable rows={guests} columns={columns} getRowId={(g) => g.id} />, width)
      const w = headWidths()
      for (const [key, px] of Object.entries(EXPECTED)) {
        expect(Math.round(w[key]), `${key} の列`).toBe(px)
      }
      expect(w.name).toBeGreaterThanOrEqual(240)
      // 文字だけのセルが 1 文字ずつ折り返されない（1 行の行の高さに収まる）
      expect(tallestRow()).toBeLessThan(80)
    })
  }

  it("手組みの DataTableHead / DataTableCell（画面の幅 1024）でも、md の列は 200px のまま", async () => {
    await mount(
      <DataTable>
        <DataTableTable>
          <DataTableHeader>
            <tr>
              <DataTableHead width="flex">名前</DataTableHead>
              <DataTableHead width="md">続柄</DataTableHead>
              <DataTableHead width="lg">メモ</DataTableHead>
            </tr>
          </DataTableHeader>
          <DataTableBody>
            <DataTableRow>
              <DataTableCell width="flex">山田 太郎</DataTableCell>
              <DataTableCell width="md">新郎大学の友人</DataTableCell>
              <DataTableCell width="lg">当日は受付を手伝ってもらう予定</DataTableCell>
            </DataTableRow>
          </DataTableBody>
        </DataTableTable>
      </DataTable>,
      1024,
    )
    const ths = Array.from(container!.querySelectorAll<HTMLElement>("thead th")).map((th) => Math.round(th.getBoundingClientRect().width))
    expect(ths[1]).toBe(200)
    expect(ths[2]).toBe(300)
    expect(tallestRow()).toBeLessThan(80)
  })
})

describe("DataTable: 横にはみ出す表はキーボードで送れる（#1061）", () => {
  const wide: DataTableColumn<Guest>[] = [
    { key: "name", header: "名前", width: "md", render: (g) => g.name },
    { key: "relation", header: "続柄", width: "lg", render: (g) => g.relation },
    { key: "request", header: "依頼ごと", width: "lg", render: (g) => g.request },
    { key: "seat", header: "配席", width: "lg", render: (g) => g.seat },
  ]

  it("幅の広い表（固定の幅の合計 1100px・表示 560px）は横スクロールし、Tab で止まって矢印キーで送れる", async () => {
    await mount(
      <div style={{ maxWidth: 560 }}>
        <button type="button">前の操作</button>
        <DataTable rows={guests} columns={wide} getRowId={(g) => g.id} />
      </div>,
      1024,
    )
    const frame = container!.querySelector<HTMLElement>('[data-slot="data-table"]')!
    expect(frame.scrollWidth).toBeGreaterThan(frame.clientWidth)
    await expect.poll(() => frame.getAttribute("tabindex")).toBe("0")
    await userEvent.click(container!.querySelector("button")!)
    await userEvent.tab()
    expect(document.activeElement).toBe(frame)
    await userEvent.keyboard("{ArrowRight}")
    await expect.poll(() => frame.scrollLeft).toBeGreaterThan(0)
  })

  it("はみ出していない表は Tab で止まらない（Tab の順を増やさない）", async () => {
    await mount(<DataTable rows={guests} columns={columns} getRowId={(g) => g.id} />, 1920)
    const frame = container!.querySelector<HTMLElement>('[data-slot="data-table"]')!
    expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth)
    expect(frame.hasAttribute("tabindex")).toBe(false)
  })
})
