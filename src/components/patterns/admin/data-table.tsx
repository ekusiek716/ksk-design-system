import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { isImeComposing } from "@/lib/ime"
import { useComposedRef } from "@/lib/compose-ref"
import { useScrollEdges, type ScrollEdges } from "@/lib/use-scroll-edges"
import { useDragScroll } from "../../ui/use-drag-scroll"
import { formatKskLabel, useKskLabels } from "../../ui/ksk-labels"
import { Checkbox } from "../../ui/checkbox"
import { Avatar, AvatarImage, AvatarFallback } from "../../ui/avatar"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "../../ui/select"
import { DatePicker } from "../../ui/date-picker"
import { Chip } from "../chip"
import { SimplePagination } from "../simple-pagination"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "../../ui/dropdown-menu"
import {
  ArrowUp2,
  ArrowDown2,
  ArrowSwapVertical,
  More,
  Add,
  ExportSquare,
  HamburgerMenu,
  ArrowRight2,
} from "iconsax-reactjs"

// ─── Types ───

type SortDirection = "asc" | "desc" | null

/** 列の sticky 位置。`true` は `"left"` のエイリアス。 */
type StickyPosition = "left" | "right" | true

type DataTableRowId = string | number
type DataTableSelectionMode = "none" | "single" | "multi"
type DataTableColumnAlign = "left" | "center" | "right"
type DataTableEditTrigger = "click" | "doubleClick" | "focus" | "manual"
type DataTableSelectContentPosition = React.ComponentProps<typeof SelectContent>["position"]
type DataTableColumnWidth =
  | "auto"
  | "narrow"
  | "checkbox"
  | "action"
  | "sm"
  | "md"
  | "lg"
  | "xl"
  | "flex"

interface DataTableSortState {
  key: string
  direction: Exclude<SortDirection, null>
}

interface DataTableCommitOptions {
  close?: boolean
}

interface DataTableCellContext<TRow, TValue = unknown> {
  row: TRow
  index: number
  rowIndex: number
  rowId: DataTableRowId
  column: DataTableColumn<TRow>
  value: TValue
  isEditing: boolean
  startEdit: () => void
  commitEdit: (row: TRow, options?: DataTableCommitOptions) => void
  commitValue: (value: TValue, options?: DataTableCommitOptions) => void
  cancelEdit: () => void
}

interface DataTableColumnEditOptions {
  trigger?: DataTableEditTrigger
}

interface DataTableColumnOption<TValue extends string = string> {
  label: string
  value: TValue
  icon?: React.ReactNode
}

type DataTableCellRenderer<TRow, TValue> = {
  bivarianceHack(context: DataTableCellContext<TRow, TValue>): React.ReactNode
}["bivarianceHack"]

type DataTableCellCommitHandler<TRow, TValue> = {
  bivarianceHack(row: TRow, value: TValue, index: number): void
}["bivarianceHack"]

type DataTableRowCommitHandler<TRow> = {
  bivarianceHack(row: TRow, previousRow: TRow, index: number): void
}["bivarianceHack"]

type DataTableRowClickHandler<TRow> = {
  bivarianceHack(
    row: TRow,
    index: number,
    rowId: DataTableRowId,
    event: React.MouseEvent<HTMLTableRowElement> | React.KeyboardEvent<HTMLTableRowElement>
  ): void
}["bivarianceHack"]

// DataTable の columns 配列は列ごとに Date / string[] / string など別の value 型を混在させる。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
interface DataTableColumn<TRow, TValue = any> {
  key: string
  header: React.ReactNode
  render?: (row: TRow, index: number) => React.ReactNode
  value?: (row: TRow, index: number) => TValue
  cell?: DataTableCellRenderer<TRow, TValue>
  editCell?: DataTableCellRenderer<TRow, TValue>
  sortValue?: (row: TRow, index: number) => string | number | Date | null | undefined
  sortable?: boolean
  edit?: DataTableColumnEditOptions
  align?: DataTableColumnAlign
  width?: DataTableColumnWidth
  className?: string
  headerClassName?: string
  sticky?: StickyPosition
  stickyOffset?: number
  editable?: boolean
  editValue?: (row: TRow, index: number) => string
  onEditChange?: (row: TRow, value: string, index: number) => void
  onCellCommit?: DataTableCellCommitHandler<TRow, TValue>
  onRowCommit?: DataTableRowCommitHandler<TRow>
  onEditCancel?: (row: TRow, index: number) => void
  editOptions?: DataTableColumnOption<string>[]
}

interface DataTableSelectionState {
  mode?: DataTableSelectionMode
  selectedRowIds?: DataTableRowId[]
  defaultSelectedRowIds?: DataTableRowId[]
  onSelectionChange?: (rowIds: DataTableRowId[]) => void
}

interface DataTableSection {
  key: string
  label: string
  count?: number
  open?: boolean
  onToggle?: () => void
  stickyLeft?: boolean
  stickyOffset?: number
  headingSize?: DataTableSectionHeadingSize
}

interface IndexedRow<TRow> {
  row: TRow
  index: number
}

interface SectionedRow<TRow> extends IndexedRow<TRow> {
  section?: DataTableSection | null
  renderSection: boolean
  sectionOpen: boolean
}

const EMPTY_ROWS: readonly unknown[] = []
const EMPTY_COLUMNS: readonly DataTableColumn<unknown>[] = []

function resolveRowId<TRow>(
  row: TRow,
  index: number,
  getRowId?: (row: TRow, index: number) => DataTableRowId
): DataTableRowId {
  if (getRowId) return getRowId(row, index)
  if (row && typeof row === "object" && "id" in row) {
    const id = (row as { id?: unknown }).id
    if (typeof id === "string" || typeof id === "number") return id
  }
  return index
}

function getColumnFallbackValue<TRow>(row: TRow, key: string): unknown {
  if (!row || typeof row !== "object" || !(key in row)) return null
  return (row as Record<string, unknown>)[key]
}

function getColumnRawValue<TRow, TValue>(
  row: TRow,
  index: number,
  column: DataTableColumn<TRow, TValue>
): TValue {
  if (column.value) return column.value(row, index)
  return getColumnFallbackValue(row, column.key) as TValue
}

function createDataTableCellContext<TRow, TValue>(
  row: TRow,
  index: number,
  rowId: DataTableRowId,
  column: DataTableColumn<TRow, TValue>,
  value: TValue,
  isEditing: boolean,
  startEdit: () => void,
  closeEdit: () => void,
  onRowCommit?: DataTableRowCommitHandler<TRow>
): DataTableCellContext<TRow, TValue> {
  const shouldClose = (options?: DataTableCommitOptions) => options?.close !== false
  return {
    row,
    index,
    rowIndex: index,
    rowId,
    column: column as DataTableColumn<TRow>,
    value,
    isEditing,
    startEdit,
    commitEdit: (nextRow, options) => {
      column.onRowCommit?.(nextRow, row, index)
      onRowCommit?.(nextRow, row, index)
      if (shouldClose(options)) closeEdit()
    },
    commitValue: (nextValue, options) => {
      column.onCellCommit?.(row, nextValue, index)
      if (typeof nextValue === "string") {
        column.onEditChange?.(row, nextValue, index)
      }
      if (shouldClose(options)) closeEdit()
    },
    cancelEdit: () => {
      column.onEditCancel?.(row, index)
      closeEdit()
    },
  }
}

function getColumnValue<TRow, TValue>(
  row: TRow,
  index: number,
  column: DataTableColumn<TRow, TValue>,
  context: DataTableCellContext<TRow, TValue>
): React.ReactNode {
  if (column.cell) return column.cell(context)
  if (column.render) return column.render(row, index)
  return getColumnRawValue(row, index, column) as React.ReactNode
}

function getCellEditTriggerProps<TRow, TValue>(
  column: DataTableColumn<TRow, TValue>,
  context: DataTableCellContext<TRow, TValue>
): React.ComponentProps<"td"> {
  // editCell も edit 指定も無い列は表示専用。編集トリガーを付けず、行クリックの当たり判定も
  // そのまま残す（issue #793 / #814）。
  if (!column.editCell && !column.edit) return {}
  const trigger = column.edit?.trigger ?? "doubleClick"
  if (trigger === "manual") return {}

  // 編集を始める操作（クリック・ダブルクリック・フォーカス）は行クリックではない。
  // 編集できるセル全体を行クリックの当たり判定から外す（issue #793）。
  // doubleClick も 1 回目のクリックが行クリックになるため対象に含める。
  //
  // td は trigger を問わず Tab 順に入れ、Enter で編集を始められるようにする（issue #814）。
  // 編集中は Tab 順から外し（-1）、editCell の中の操作要素だけを Tab で巡回させる。
  // フォーカスの出し入れは DataTableEditableCell が受け持つ。
  const keyProps: React.ComponentProps<"td"> & { "data-table-ignore-row-click": true } = {
    "data-table-ignore-row-click": true,
    tabIndex: context.isEditing ? -1 : 0,
    onKeyDown: (event) => {
      // #809: IME 変換中の Esc は変換の取り消しなので、編集全体は取り消さない。
      if (event.key === "Escape" && context.isEditing && !isImeComposing(event)) {
        event.stopPropagation()
        context.cancelEdit()
      }
      if (event.key === "Enter" && !context.isEditing) {
        // セル内のボタン・リンク・Portal 先から来た Enter は、それぞれの既定動作
        // （ボタンの click・リンクの遷移）に任せる（issue #814）。
        if (isFromNestedInteractive(event)) return
        event.preventDefault()
        // 行の onKeyDown（onRowClick）へ同じ Enter を渡さない
        event.stopPropagation()
        context.startEdit()
      }
    },
  }

  // 編集中の Select / DatePicker のポップアップは body へ Portal されるが、React の合成
  // イベントは Portal を越えて td まで届く。選択肢をタップすると、確定（closeEdit）の直後に
  // その click が td の onClick に届いて startEdit が走り、セルが開き直っていた（issue #793）。
  // td の DOM の外から来たイベントと、すでに編集中のときは編集開始を無視する。
  const startEditFrom = (event: React.SyntheticEvent<HTMLTableCellElement>) => {
    if (context.isEditing || isFromOutsideDom(event)) return
    context.startEdit()
  }

  if (trigger === "click") {
    return {
      ...keyProps,
      onClick: startEditFrom,
    }
  }
  if (trigger === "focus") {
    return {
      ...keyProps,
      onFocus: startEditFrom,
    }
  }
  return {
    ...keyProps,
    onDoubleClick: startEditFrom,
  }
}

/**
 * イベントが `currentTarget` の DOM の外（Portal 先）から React の合成イベントとして
 * 届いたものかを判定する（issue #793）。
 */
function isFromOutsideDom(event: React.SyntheticEvent<HTMLElement>) {
  const target = event.target
  return target instanceof Node && !event.currentTarget.contains(target)
}

/** 開発ビルド判定（本番バンドルでは警告を出さない）。 */
const isDev = () => {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  return Boolean(proc) && proc!.env?.NODE_ENV !== "production"
}

const DATA_TABLE_INTERACTIVE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "[role='button']",
  "[role='menuitem']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='option']",
  "[role='listbox']",
  "[role='dialog']",
  "[data-table-ignore-row-click]",
].join(",")

/**
 * 行（やセル）のクリック・Enter が、入れ子の操作要素から来たものかを判定する。
 *
 * Select・DatePicker・Popover・Sheet などの中身は body へ Portal されるため、DOM 上は
 * 行の子孫ではないが、React の合成イベントは Portal を越えて行まで届く。`closest()` だけでは
 * 判定できないので、`currentTarget` の DOM の外から来たイベントはすべて入れ子の操作として
 * 扱う（issue #793）。
 *
 * `closest()` で見つかった要素は `currentTarget` の内側にあるものだけを数える。表ごと
 * Dialog（`role="dialog"`）の中に置いたときに、外側の祖先に当たって行クリックが
 * 全部止まるのを防ぐため。
 */
function isFromNestedInteractive(
  event: React.MouseEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>
) {
  const target = event.target
  const currentTarget = event.currentTarget
  if (!(target instanceof Node)) return false
  if (target === currentTarget) return false
  if (!currentTarget.contains(target)) return true
  if (!(target instanceof Element)) return false
  const interactive = target.closest(DATA_TABLE_INTERACTIVE_SELECTOR)
  return Boolean(interactive && interactive !== currentTarget && currentTarget.contains(interactive))
}

function getColumnSortValue<TRow, TValue>(
  row: TRow,
  index: number,
  column: DataTableColumn<TRow, TValue>
): string | number | Date | null | undefined {
  if (column.sortValue) return column.sortValue(row, index)
  const value = getColumnRawValue(row, index, column)
  if (value === null) return null
  if (value === undefined) return undefined
  if (typeof value === "string" || typeof value === "number" || value instanceof Date) {
    return value
  }
  return String(value)
}

function compareDataTableValues(
  a: string | number | Date | null | undefined,
  b: string | number | Date | null | undefined
) {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  const normalizedA = a instanceof Date ? a.getTime() : a
  const normalizedB = b instanceof Date ? b.getTime() : b
  if (typeof normalizedA === "number" && typeof normalizedB === "number") {
    return normalizedA - normalizedB
  }
  return String(normalizedA).localeCompare(String(normalizedB), "ja", {
    numeric: true,
    sensitivity: "base",
  })
}

/**
 * 横スクロール時に列を「貼り付け」表示するためのスタイル/クラスを生成するヘルパ。
 *
 * `DataTable` 自体が `overflow-x-auto` のスクロールコンテナになっているため、
 * 子の `<th>` / `<td>` に `position: sticky` と `left`/`right` を指定するだけで
 * 縦方向（行）にもスクロールしながら水平方向の固定が可能になります。
 *
 * 行ホバー時の背景色を上書きするため、固定列は不透明な `--Surface-Primary` を
 * 明示的に塗ります（ヘッダー行は `--Surface-Secondary`）。
 *
 * @param position - "left" | "right" | true (= "left")
 * @param offset - 同じ側に複数の固定列がある場合のオフセット(px)
 * @param isHeader - ヘッダー行のセルの場合は true
 */
function getStickyCellProps(
  position: StickyPosition,
  offset = 0,
  isHeader = false
): { className: string; style: React.CSSProperties } {
  const side: "left" | "right" = position === "right" ? "right" : "left"
  const bg = isHeader ? "var(--Surface-Secondary)" : "var(--Surface-Primary)"
  return {
    className: cn(
      "sticky z-[1]",
      // 横スクロールで列の下に行が潜り込む境界を、ドロップシャドウで明示。
      // 同じ側に複数固定列があっても、外側の列の不透明背景が内側の影を覆うため
      // 実質スクロール領域に面した端の列だけ影が見える。
      side === "left"
        ? "shadow-[var(--shadow-sticky-inline-start)]"
        : "shadow-[var(--shadow-sticky-inline-end)]"
    ),
    style: {
      [side]: offset,
      backgroundColor: bg,
      // 固定列の目印（端の影を出さない側の判定用。`left:` の文字列一致だと padding-left 等と区別できない）
      [`--ksk-sticky-${side}`]: "1",
    } as React.CSSProperties,
  }
}

// ─── Inline SVG Icons ───

function SortIcon({ direction }: { direction: SortDirection }) {
  if (direction === "asc") return <ArrowUp2 size={16} className="shrink-0" />
  if (direction === "desc") return <ArrowDown2 size={16} className="shrink-0" />
  return <ArrowSwapVertical size={16} className="shrink-0 opacity-40" />
}

function MoreDotsIcon() {
  return <More size={16} className="shrink-0" />
}

function PlusIcon() {
  return <Add size={16} className="shrink-0" />
}

function ExternalLinkIcon() {
  return <ExportSquare size={14} className="shrink-0" />
}

function DragHandleIcon() {
  return <HamburgerMenu size={16} className="shrink-0" />
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <ArrowRight2
      size={16}
      className={cn("shrink-0 transition-transform duration-[var(--Motion-Duration-Base)]", open && "rotate-90")}
    />
  )
}

// ─── 1. DataTable ───

interface DataTableProps<TRow = unknown> extends React.ComponentProps<"div"> {
  /**
   * 横スクロールの端の影を重ねるための外枠（`data-slot="data-table-frame"`）に付けるクラス。
   * `className` / `ref` / その他の props は従来どおり内側のスクロール要素（`data-slot="data-table"`）に付く。
   * 親の中での配置（`flex-1` / `self-*` / `order-*` / `col-span-*` / `hidden md:block` など）は
   * 外枠の `frameClassName` に書く。縦スクロール（`max-h-*` / `overflow-y-auto`）は `className`
   */
  frameClassName?: string
  /**
   * マウスのドラッグで表を横へ送れるようにする（opt-in・既定 false）。幅をはみ出す表の閲覧用。
   *
   * 守っていること: マウスだけ（タッチは端末のスクロール）/ 5px 未満の動きはクリック /
   * ドラッグの直後のクリックだけ無効 / 入力欄・ボタン・リンクの上では始めない /
   * portal 経由（行メニューのドロップダウン等）のイベントは無視。詳細は {@link useDragScroll}。
   * 行クリック（`onRowClick`）を持つ表でも、ドラッグ後の誤発火は起きない。
   */
  dragScroll?: boolean
  rows?: readonly TRow[]
  columns?: readonly DataTableColumn<TRow>[]
  getRowId?: (row: TRow, index: number) => DataTableRowId
  onRowCommit?: DataTableRowCommitHandler<TRow>
  sort?: DataTableSortState | null
  defaultSort?: DataTableSortState | null
  onSortChange?: (sort: DataTableSortState | null) => void
  selection?: DataTableSelectionState
  emptyMessage?: string
  emptyDescription?: string
  emptyAction?: React.ReactNode
  sectionRow?: (row: TRow, index: number) => DataTableSection | null | undefined
  onRowClick?: DataTableRowClickHandler<TRow>
  rowClickable?: boolean
  tableClassName?: string
  rowClassName?: string | ((row: TRow, index: number) => string | undefined)
  /**
   * サーバーページング（ページ切り替えを外部で行う）を有効にする。
   *
   * `rows` には「現在ページ分の行だけ」を渡す前提で、`DataTable` は行のスライスをしない。
   * `pageCount` と併せて指定すると、表の下にページ送り UI（{@link SimplePagination}）を表示する。
   */
  manualPagination?: boolean
  /** 総ページ数。`manualPagination` と併せて指定するとページ送り UI が出る。 */
  pageCount?: number
  /** 現在ページ（0-indexed・controlled）。指定すると内部状態は使わない。 */
  pageIndex?: number
  /** 現在ページの初期値（0-indexed・uncontrolled） */
  defaultPageIndex?: number
  /** ページ変更時のコールバック（0-indexed） */
  onPaginationChange?: (pageIndex: number) => void
  /** 選択列ヘッダー（th）の aria-label。省略時は KskLabelsProvider の `dataTableSelectionColumn`（Provider 無しは "行選択"。locale="en" で "Selection"） */
  selectionColumnLabel?: string
  /** 「すべて選択」チェックボックスの aria-label。省略時は KskLabelsProvider の `dataTableSelectAll`（Provider 無しは "すべて選択"。locale="en" で "Select all"） */
  selectAllLabel?: string
}

/**
 * 表の横スクロール領域（`data-slot="data-table"`）と、隠れた列があることを示す端の影。
 *
 * - スクロール領域そのもの（className / ref / props の受け口）は従来どおり。外側に `relative` の
 *   枠を 1 枚足し、その中に端の影（装飾）を重ねる。
 * - 影は、スクロールで画面の外に隠れた内容がある側にだけ出す。初期（SSR・初回描画）は影なし。
 * - すでに固定列（sticky）の影がある側には出さない（二重に濃くならない）。
 * - フェードは Motion トークンで行い、`prefers-reduced-motion` では即時に切り替える。
 * - 影は装飾なので読み上げない（`aria-hidden`）。
 */
function DataTableScrollFrame({
  className,
  frameClassName,
  dragScroll = false,
  children,
  ref,
  ...props
}: React.ComponentProps<"div"> & { frameClassName?: string; dragScroll?: boolean }) {
  const [node, setNode] = React.useState<HTMLDivElement | null>(null)
  const composedRef = useComposedRef<HTMLDivElement>(setNode, ref)
  useDragScroll(node, { disabled: !dragScroll })
  // 固定列（sticky）がある側は、固定列の影ですでに示しているので、端の影は出さない。
  const edges = useScrollEdges(node, detectStickySides)
  const showLeft = edges.left
  const showRight = edges.right
  // 横にはみ出しているときは、スクロールする要素自体を Tab で止まれるようにする（中にボタン・入力欄が無い表でも
  // 矢印キーで隠れた列へ送れる。axe: scrollable-region-focusable。ScrollArea・BannerCarousel と同じ扱い）。
  // 固定の幅の列が縮まなくなり（issue #1061）、幅の広い表は本当に横スクロールするようになったため。
  // はみ出していない表では Tab の順を増やさない。固定列の有無に関わらず測る（影の判定とは別）
  const overflow = useScrollEdges(node)
  const scrollable = overflow.left || overflow.right

  return (
    <div data-slot="data-table-frame" className={cn("relative isolate min-w-0 max-w-full", frameClassName)}>
      <div
        data-slot="data-table"
        ref={composedRef}
        tabIndex={scrollable ? 0 : undefined}
        className={cn(
          // relative: 見出し・セルの中の absolute の子（読み上げ用の隠し文字 sr-only など）の基準をこの要素にして、
          // 横スクロールで切る。無いと基準が外の枠になり、右の列の隠し文字の位置までページが横に広がる
          // （issue #1093。#1061 で固定の幅の列が縮まなくなり、幅 360・390 でも起きた）。端の影の基準は枠のまま
          "relative overflow-x-auto rounded-lg border border-[var(--Border-Low-Emphasis)]",
          "focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
          dragScroll && "data-[dragging=true]:cursor-grabbing",
          className
        )}
        {...props}
      >
        {children}
      </div>
      <div
        aria-hidden="true"
        data-slot="data-table-scroll-shadow"
        className="pointer-events-none absolute inset-px z-10 overflow-hidden rounded-lg"
      >
        {/*
          影の元になる要素は枠の外側（-left-3 / -right-3）に置き、枠の overflow-hidden で本体を切り落として
          影だけを内側へ落とす。固定列と同じ影のトークンを使うので、見た目がそろう。
        */}
        <span
          data-side="left"
          data-visible={showLeft ? "true" : "false"}
          className={cn(
            SCROLL_SHADOW_CLASS,
            "-left-3 shadow-[var(--shadow-sticky-inline-start)]",
            showLeft && "opacity-100"
          )}
        />
        <span
          data-side="right"
          data-visible={showRight ? "true" : "false"}
          className={cn(
            SCROLL_SHADOW_CLASS,
            "-right-3 shadow-[var(--shadow-sticky-inline-end)]",
            showRight && "opacity-100"
          )}
        />
      </div>
    </div>
  )
}

const SCROLL_SHADOW_CLASS =
  "absolute -top-3 -bottom-3 w-3 opacity-0 transition-opacity duration-[var(--Motion-Duration-Fast)] motion-reduce:transition-none"

/**
 * 固定列（`getStickyCellProps` が inline style に付ける目印 `--ksk-sticky-left` / `-right`）がある側を調べる。
 * スクロールのたびに呼ばれるので、ブラウザ標準のセレクターで最初の 1 件を見つけたら止める。
 */
function detectStickySides(root: HTMLElement): ScrollEdges {
  return {
    left: root.querySelector('[style*="--ksk-sticky-left"]') !== null,
    right: root.querySelector('[style*="--ksk-sticky-right"]') !== null,
  }
}

function DataTable<TRow = unknown>({
  className,
  frameClassName,
  dragScroll,
  children,
  rows,
  columns,
  getRowId,
  onRowCommit,
  sort,
  defaultSort = null,
  onSortChange,
  selection,
  emptyMessage,
  emptyDescription,
  emptyAction,
  sectionRow,
  onRowClick,
  rowClickable,
  tableClassName,
  rowClassName,
  manualPagination,
  pageCount,
  pageIndex,
  defaultPageIndex = 0,
  onPaginationChange,
  selectionColumnLabel: selectionColumnLabelProp,
  selectAllLabel: selectAllLabelProp,
  ...props
}: DataTableProps<TRow>) {
  const defaultLabels = useKskLabels()
  const selectionColumnLabel = selectionColumnLabelProp ?? defaultLabels.dataTableSelectionColumn
  const selectAllLabel = selectAllLabelProp ?? defaultLabels.dataTableSelectAll
  const [internalSort, setInternalSort] = React.useState<DataTableSortState | null>(defaultSort)
  const [internalPageIndex, setInternalPageIndex] = React.useState(defaultPageIndex)
  const [internalSelectedIds, setInternalSelectedIds] = React.useState<DataTableRowId[]>(
    selection?.defaultSelectedRowIds ?? []
  )
  const [editingCell, setEditingCell] = React.useState<{
    rowId: DataTableRowId
    columnKey: string
  } | null>(null)
  const isHighLevel = rows != null && columns != null
  const activeSort = sort !== undefined ? sort : internalSort
  const activeRows = (rows ?? EMPTY_ROWS) as readonly TRow[]
  const activeColumns = (columns ?? EMPTY_COLUMNS) as readonly DataTableColumn<TRow>[]
  const selectionMode: DataTableSelectionMode = selection?.mode ?? (selection ? "multi" : "none")
  const selectedRowIds = selection?.selectedRowIds ?? internalSelectedIds
  const selectedRowIdSet = React.useMemo(() => new Set(selectedRowIds), [selectedRowIds])

  const indexedRows = React.useMemo<IndexedRow<TRow>[]>(
    () => activeRows.map((row, index) => ({ row, index })),
    [activeRows]
  )

  const sortedRows = React.useMemo<IndexedRow<TRow>[]>(() => {
    if (!activeSort) return indexedRows
    const column = activeColumns.find((item) => item.key === activeSort.key)
    if (!column || !column.sortable) return indexedRows
    const direction = activeSort.direction === "asc" ? 1 : -1
    return [...indexedRows].sort((a, b) => {
      const aValue = getColumnSortValue(a.row, a.index, column)
      const bValue = getColumnSortValue(b.row, b.index, column)
      return compareDataTableValues(aValue, bValue) * direction
    })
  }, [activeColumns, activeSort, indexedRows])

  const sortedRowIds = React.useMemo(
    () => sortedRows.map(({ row, index }) => resolveRowId(row, index, getRowId)),
    [getRowId, sortedRows]
  )

  const selectedVisibleCount = React.useMemo(
    () => sortedRowIds.filter((id) => selectedRowIdSet.has(id)).length,
    [selectedRowIdSet, sortedRowIds]
  )

  const sectionedRows = React.useMemo<SectionedRow<TRow>[]>(() => {
    const result = sortedRows.reduce<{
      previousSectionKey: string | null
      rows: SectionedRow<TRow>[]
    }>(
      (acc, item) => {
        const section = sectionRow?.(item.row, item.index)
        return {
          previousSectionKey: section?.key ?? acc.previousSectionKey,
          rows: [
            ...acc.rows,
            {
              ...item,
              section,
              renderSection: Boolean(section && section.key !== acc.previousSectionKey),
              sectionOpen: section?.open !== false,
            },
          ],
        }
      },
      { previousSectionKey: null, rows: [] }
    )
    return result.rows
  }, [sectionRow, sortedRows])

  const updateSelectedRowIds = React.useCallback(
    (next: DataTableRowId[]) => {
      if (selection?.selectedRowIds === undefined) setInternalSelectedIds(next)
      selection?.onSelectionChange?.(next)
    },
    [selection]
  )

  const toggleAllRows = React.useCallback(() => {
    if (selectionMode !== "multi") return
    const visibleIdSet = new Set(sortedRowIds)
    const hiddenSelected = selectedRowIds.filter((id) => !visibleIdSet.has(id))
    if (selectedVisibleCount === sortedRowIds.length) {
      updateSelectedRowIds(hiddenSelected)
      return
    }
    updateSelectedRowIds([...hiddenSelected, ...sortedRowIds])
  }, [
    selectedRowIds,
    selectedVisibleCount,
    selectionMode,
    sortedRowIds,
    updateSelectedRowIds,
  ])

  const toggleRow = React.useCallback(
    (id: DataTableRowId) => {
      if (selectionMode === "none") return
      if (selectionMode === "single") {
        updateSelectedRowIds(selectedRowIdSet.has(id) ? [] : [id])
        return
      }
      const next = selectedRowIdSet.has(id)
        ? selectedRowIds.filter((selectedId) => selectedId !== id)
        : [...selectedRowIds, id]
      updateSelectedRowIds(next)
    },
    [selectedRowIdSet, selectedRowIds, selectionMode, updateSelectedRowIds]
  )

  const handleSort = React.useCallback(
    (column: DataTableColumn<TRow>) => {
      if (!column.sortable) return
      const next =
        activeSort?.key !== column.key
          ? { key: column.key, direction: "asc" as const }
          : activeSort.direction === "asc"
            ? { key: column.key, direction: "desc" as const }
            : null
      if (sort === undefined) setInternalSort(next)
      onSortChange?.(next)
    },
    [activeSort, onSortChange, sort]
  )

  const selectionColSpan = selectionMode === "none" ? 0 : 1
  const colSpan = activeColumns.length + selectionColSpan

  // 固定列の left/right は、表示順の先行固定列の幅から自動で求める（stickyOffset 明示があればそちら優先）。
  const stickyOffsets = React.useMemo(() => resolveStickyOffsets(activeColumns), [activeColumns])
  const resolveColumnStickyOffset = (column: DataTableColumn<TRow>) =>
    stickyOffsets.get(column.key)?.offset ?? column.stickyOffset

  React.useEffect(() => {
    if (!isDev()) return
    const unresolved = activeColumns.filter(
      (column) => column.sticky && stickyOffsets.get(column.key)?.offset === undefined
    )
    if (unresolved.length === 0) return
    console.warn(
      `[ksk-ds] DataTable: 固定列 ${unresolved
        .map((column) => `"${column.key}"`)
        .join(" / ")} のオフセットを自動計算できません。` +
        `先行する固定列の width が "auto" / "flex" で幅が確定しないためです。` +
        `該当列に width（"sm" 等）を指定するか、stickyOffset を明示してください。`
    )
  }, [activeColumns, stickyOffsets])

  const activePageIndex = pageIndex ?? internalPageIndex
  const paginationEnabled = Boolean(manualPagination) && typeof pageCount === "number" && pageCount > 0
  const handlePageChange = (nextPage: number) => {
    const nextIndex = nextPage - 1
    if (pageIndex === undefined) setInternalPageIndex(nextIndex)
    onPaginationChange?.(nextIndex)
  }

  if (!isHighLevel) {
    return (
      <DataTableScrollFrame className={className} frameClassName={frameClassName} dragScroll={dragScroll} {...props}>
        {children}
      </DataTableScrollFrame>
    )
  }

  const table = (
    <DataTableScrollFrame className={className} frameClassName={frameClassName} dragScroll={dragScroll} {...props}>
      <DataTableTable className={tableClassName}>
        <DataTableHeader>
          <tr>
            {selectionMode !== "none" && (
              <DataTableHead className="w-[40px]" aria-label={selectionColumnLabel}>
                {selectionMode === "multi" && (
                  <Checkbox
                    checked={
                      sortedRowIds.length > 0 && selectedVisibleCount === sortedRowIds.length
                        ? true
                        : selectedVisibleCount > 0
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={toggleAllRows}
                    aria-label={selectAllLabel}
                  />
                )}
              </DataTableHead>
            )}
            {activeColumns.map((column) => (
              <DataTableHead
                key={column.key}
                sortable={column.sortable}
                sortDirection={activeSort?.key === column.key ? activeSort.direction : null}
                onSort={() => handleSort(column)}
                width={column.width}
                sticky={column.sticky}
                stickyOffset={resolveColumnStickyOffset(column)}
                className={cn(
                  column.align === "center" && "text-center",
                  column.align === "right" && "text-right",
                  column.headerClassName
                )}
              >
                {column.header}
              </DataTableHead>
            ))}
          </tr>
        </DataTableHeader>
        <DataTableBody>
          {sortedRows.length === 0 && (
            <DataTableEmptyState
              colSpan={colSpan}
              message={emptyMessage}
              description={emptyDescription}
              action={emptyAction}
            />
          )}
          {sectionedRows.map(({ row, index, section, renderSection, sectionOpen }) => {
            const rowId = resolveRowId(row, index, getRowId)
            const selected = selectedRowIdSet.has(rowId)
            return (
              <React.Fragment key={rowId}>
                {renderSection && section && (
                  <DataTableSectionRow
                    label={section.label}
                    count={section.count}
                    open={section.open}
                    onToggle={section.onToggle}
                    colSpan={colSpan}
                    stickyLeft={section.stickyLeft}
                    stickyOffset={section.stickyOffset}
                    headingSize={section.headingSize}
                  />
                )}
                {sectionOpen && (
                  <DataTableRow
                    selected={selected}
                    clickable={rowClickable ?? Boolean(onRowClick)}
                    onRowClick={
                      onRowClick ? (event) => onRowClick(row, index, rowId, event) : undefined
                    }
                    className={
                      typeof rowClassName === "function" ? rowClassName(row, index) : rowClassName
                    }
                  >
                    {selectionMode !== "none" && (
                      <DataTableCheckboxCell
                        checked={selected}
                        onCheckedChange={() => toggleRow(rowId)}
                        aria-label={formatKskLabel(defaultLabels.dataTableSelectRowId, { id: String(rowId) })}
                      />
                    )}
                    {activeColumns.map((column) => {
                      const rawValue = getColumnRawValue(row, index, column)
                      const isEditing =
                        editingCell?.rowId === rowId && editingCell.columnKey === column.key
                      const startEdit = () => setEditingCell({ rowId, columnKey: column.key })
                      const closeEdit = () =>
                        setEditingCell((current) =>
                          current?.rowId === rowId && current.columnKey === column.key
                            ? null
                            : current
                        )
                      const context = createDataTableCellContext(
                        row,
                        index,
                        rowId,
                        column,
                        rawValue,
                        isEditing,
                        startEdit,
                        closeEdit,
                        onRowCommit
                      )
                      if (column.cell || column.editCell) {
                        const editTriggerProps = getCellEditTriggerProps(column, context)
                        return (
                          <DataTableEditableCell
                            key={column.key}
                            {...editTriggerProps}
                            isEditing={isEditing}
                            align={column.align}
                            width={column.width}
                            sticky={column.sticky}
                            stickyOffset={resolveColumnStickyOffset(column)}
                            className={column.className}
                          >
                            {isEditing && column.editCell
                              ? column.editCell(context)
                              : getColumnValue(row, index, column, context)}
                          </DataTableEditableCell>
                        )
                      }
                      if (column.editable) {
                        const value =
                          column.editValue?.(row, index) ??
                          String(getColumnSortValue(row, index, column) ?? "")
                        if (column.editOptions) {
                          return (
                            <DataTableSelectCell
                              key={column.key}
                              value={value}
                              options={column.editOptions}
                              onValueChange={(next) => column.onEditChange?.(row, next, index)}
                              className={column.className}
                              width={column.width}
                              sticky={column.sticky}
                              stickyOffset={resolveColumnStickyOffset(column)}
                            />
                          )
                        }
                        return (
                          <DataTableInputCell
                            key={column.key}
                            value={value}
                            onChange={(next) => column.onEditChange?.(row, next, index)}
                            className={column.className}
                            width={column.width}
                            sticky={column.sticky}
                            stickyOffset={resolveColumnStickyOffset(column)}
                          />
                        )
                      }
                      return (
                        <DataTableCell
                          key={column.key}
                          align={column.align}
                          width={column.width}
                          sticky={column.sticky}
                          stickyOffset={resolveColumnStickyOffset(column)}
                          className={column.className}
                        >
                          {getColumnValue(row, index, column, context)}
                        </DataTableCell>
                      )
                    })}
                  </DataTableRow>
                )}
              </React.Fragment>
            )
          })}
        </DataTableBody>
      </DataTableTable>
    </DataTableScrollFrame>
  )

  if (!paginationEnabled) return table

  // ページ送り UI は横スクロールコンテナの外側に置く（表を横に流しても操作系が消えないように）。
  return (
    <div data-slot="data-table-paginated" className="flex flex-col gap-3">
      {table}
      <SimplePagination
        className="self-end"
        page={activePageIndex + 1}
        totalPages={pageCount ?? 1}
        onPageChange={handlePageChange}
      />
    </div>
  )
}

// ─── 2. DataTableTable ───

interface DataTableTableProps extends React.ComponentProps<"table"> {}

function DataTableTable({ className, children, ...props }: DataTableTableProps) {
  return (
    <table
      data-slot="data-table-table"
      className={cn("w-full border-collapse", className)}
      {...props}
    >
      {children}
    </table>
  )
}

// ─── 3. DataTableHeader ───

interface DataTableHeaderProps extends React.ComponentProps<"thead"> {}

function DataTableHeader({ className, children, ...props }: DataTableHeaderProps) {
  return (
    <thead
      data-slot="data-table-header"
      className={cn("bg-[var(--Surface-Secondary)] [&>tr]:border-b [&>tr]:border-[var(--Border-Low-Emphasis)]", className)}
      {...props}
    >
      {children}
    </thead>
  )
}

// ─── 4. DataTableBody ───

interface DataTableBodyProps extends React.ComponentProps<"tbody"> {}

function DataTableBody({ className, children, ...props }: DataTableBodyProps) {
  return (
    <tbody
      data-slot="data-table-body"
      className={cn("[&>tr:not(:last-child)]:border-b [&>tr:not(:last-child)]:border-b-[var(--Border-Low-Emphasis)]", className)}
      {...props}
    >
      {children}
    </tbody>
  )
}

// ─── 5. DataTableRow ───

interface DataTableRowProps extends React.ComponentProps<"tr"> {
  selected?: boolean
  clickable?: boolean
  onRowClick?: (
    event: React.MouseEvent<HTMLTableRowElement> | React.KeyboardEvent<HTMLTableRowElement>
  ) => void
}

function DataTableRow({
  className,
  selected,
  clickable,
  onRowClick,
  onClick,
  onKeyDown,
  role,
  tabIndex,
  children,
  ...props
}: DataTableRowProps) {
  const isInteractive = clickable || Boolean(onRowClick)
  const handleClick: React.MouseEventHandler<HTMLTableRowElement> = (event) => {
    onClick?.(event)
    if (event.defaultPrevented || !onRowClick || isFromNestedInteractive(event)) return
    onRowClick(event)
  }
  const handleKeyDown: React.KeyboardEventHandler<HTMLTableRowElement> = (event) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || !onRowClick || isFromNestedInteractive(event)) return
    if (event.key !== "Enter" && event.key !== " ") return
    event.preventDefault()
    onRowClick(event)
  }
  return (
    <tr
      data-slot="data-table-row"
      data-selected={selected || undefined}
      data-clickable={isInteractive || undefined}
      role={role}
      tabIndex={isInteractive && tabIndex == null ? 0 : tabIndex}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={cn(
        "border-l-2 border-l-transparent transition-colors",
        isInteractive && !selected && "hover:bg-[var(--Surface-Secondary)]/50",
        selected && "bg-[var(--Surface-Accent-Primary-Light)] border-l-[var(--Brand-Primary)]",
        isInteractive &&
          "cursor-pointer focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-[var(--Focus-High-Emphasis)]",
        className
      )}
      {...props}
    >
      {children}
    </tr>
  )
}

// ─── 6. DataTableHead ───

interface DataTableHeadProps extends Omit<React.ComponentProps<"th">, "width"> {
  sortable?: boolean
  sortDirection?: SortDirection
  onSort?: () => void
  width?: DataTableColumnWidth
  /** 横スクロール時に列を貼り付け表示する */
  sticky?: StickyPosition
  /** 同じ側に複数の固定列がある場合のオフセット(px) */
  stickyOffset?: number
}

function DataTableHead({
  className,
  children,
  sortable,
  sortDirection,
  onSort,
  width,
  sticky,
  stickyOffset,
  style,
  ...props
}: DataTableHeadProps) {
  const stickyProps = sticky ? getStickyCellProps(sticky, stickyOffset, true) : null
  return (
    <th
      data-slot="data-table-head"
      className={cn(
        dataTableHeadVariants({ width }),
        stickyProps?.className,
        className
      )}
      style={stickyProps ? { ...stickyProps.style, ...style } : style}
      aria-sort={
        sortDirection === "asc" ? "ascending" : sortDirection === "desc" ? "descending" : undefined
      }
      {...props}
    >
      {sortable ? (
        // ソートはキーボード到達可能な button に。aria-sort は th 側に置く。
        <button
          type="button"
          onClick={onSort}
          className="inline-flex items-center gap-1 cursor-pointer select-none rounded-sm focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)] hover:text-[var(--Text-High-Emphasis)] transition-colors"
        >
          {children}
          <SortIcon direction={sortDirection ?? null} />
        </button>
      ) : (
        children
      )}
    </th>
  )
}

// ─── 7. DataTableCell ───

// 固定の幅は width と同じ px の min-width も付ける（issue #1061）。表は自動の幅の決め方（table-layout: auto）
// なので、`w-full` の flex 列があると width だけの列は「希望」扱いになり、中身の最小の幅まで縮められていた
// （日本語の文字だけのセルは 1 文字ずつ折り返せるので、見出しの幅の約 50px まで細る）。固定列の位置の自動計算
// （DATA_TABLE_WIDTH_PX）も、固定の幅の列が指定の px のままであることを前提にしている。
const dataTableWidthVariants = {
  auto: "",
  narrow: "w-[48px] min-w-[48px]",
  checkbox: "w-[40px] min-w-[40px]",
  action: "w-[48px] min-w-[48px]",
  sm: "w-[120px] min-w-[120px]",
  md: "w-[200px] min-w-[200px]",
  lg: "w-[300px] min-w-[300px]",
  xl: "w-[400px] min-w-[400px]",
  flex: "w-full min-w-[240px]",
} as const

/**
 * `width` enum の実 px 幅。`dataTableWidthVariants` の Tailwind クラスと対になっており、
 * 固定列オフセットの自動計算（{@link resolveStickyOffsets}）で先行列の幅を積算するために使う。
 *
 * `auto` / `flex` は内容やコンテナ幅に依存して確定しないため `null`。
 * クラス側と食い違うと固定列がズレるため、`__tests__/data-table-sticky-offsets.test.tsx` で
 * `dataTableWidthVariants` の `w-[Npx]` と一致することを検査している。
 */
const DATA_TABLE_WIDTH_PX: Record<DataTableColumnWidth, number | null> = {
  auto: null,
  flex: null,
  narrow: 48,
  checkbox: 40,
  action: 48,
  sm: 120,
  md: 200,
  lg: 300,
  xl: 400,
}

/** 固定列オフセットの解決結果。`offset` が `undefined` の列は自動計算できなかったもの。 */
interface DataTableStickyOffset {
  offset: number | undefined
  /** `stickyOffset` の明示指定があったか（自動計算より常に優先される） */
  explicit: boolean
}

function accumulateStickyOffsets<TRow>(
  columns: readonly DataTableColumn<TRow>[],
  side: "left" | "right",
  result: Map<string, DataTableStickyOffset>
) {
  const ordered = side === "left" ? columns : [...columns].reverse()
  let accumulated = 0
  // 先行する固定列に幅不定（auto / flex）のものが混ざった時点で、以降の積算は成立しない。
  let resolvable = true
  for (const column of ordered) {
    if (!column.sticky) continue
    const columnSide: "left" | "right" = column.sticky === "right" ? "right" : "left"
    if (columnSide !== side) continue
    const explicit = typeof column.stickyOffset === "number"
    const offset = explicit ? column.stickyOffset : resolvable ? accumulated : undefined
    result.set(column.key, { offset, explicit })
    const width = DATA_TABLE_WIDTH_PX[column.width ?? "auto"]
    if (width == null) {
      resolvable = false
      continue
    }
    // 明示指定があればそれを基点に積み直す（手計算と自動計算が混在しても破綻しないように）
    accumulated = (explicit ? (column.stickyOffset as number) : accumulated) + width
  }
}

/**
 * 表示順の先行固定列の幅を積算して、各固定列の `left` / `right` オフセット(px)を求める。
 *
 * - `stickyOffset` の明示指定は常に優先される（後方互換）
 * - 先行固定列に幅不定（`width` が `auto` / `flex`）の列があると積算できないため `offset` は `undefined` になる
 * - 固定でない列は積算に含めない（横スクロールで流れるため）
 */
function resolveStickyOffsets<TRow>(
  columns: readonly DataTableColumn<TRow>[]
): Map<string, DataTableStickyOffset> {
  const result = new Map<string, DataTableStickyOffset>()
  accumulateStickyOffsets(columns, "left", result)
  accumulateStickyOffsets(columns, "right", result)
  return result
}

const dataTableHeadVariants = cva(
  "px-3 py-2.5 text-left whitespace-nowrap typo-label-sm text-[var(--Text-Medium-Emphasis)]",
  {
    variants: {
      width: dataTableWidthVariants,
    },
    defaultVariants: {
      width: "auto",
    },
  }
)

const dataTableCellVariants = cva("px-3 py-2.5 typo-body-md text-[var(--Text-High-Emphasis)]", {
  variants: {
    align: {
      left: "text-left",
      center: "text-center",
      right: "text-right",
    },
    // 見出しと同じ（固定の幅は min-width も付ける。issue #1061）
    width: dataTableWidthVariants,
  },
  defaultVariants: {
    align: "left",
    width: "auto",
  },
})

interface DataTableCellProps
  extends Omit<React.ComponentProps<"td">, "align" | "width">,
    VariantProps<typeof dataTableCellVariants> {
  clickable?: boolean
  /** 横スクロール時に列を貼り付け表示する */
  sticky?: StickyPosition
  /** 同じ側に複数の固定列がある場合のオフセット(px) */
  stickyOffset?: number
}

function DataTableCell({
  className,
  align,
  width,
  children,
  clickable,
  sticky,
  stickyOffset,
  style,
  ...props
}: DataTableCellProps) {
  const stickyProps = sticky ? getStickyCellProps(sticky, stickyOffset) : null
  return (
    <td
      data-slot="data-table-cell"
      data-clickable={clickable || undefined}
      className={cn(
        dataTableCellVariants({ align, width }),
        clickable && "cursor-pointer select-none",
        stickyProps?.className,
        className
      )}
      style={stickyProps ? { ...stickyProps.style, ...style } : style}
      {...props}
    >
      {children}
    </td>
  )
}

/** 編集開始時にフォーカスを移す、editCell の中の操作要素。 */
const DATA_TABLE_EDIT_FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "a[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",")

interface DataTableEditableCellProps extends DataTableCellProps {
  isEditing: boolean
}

/**
 * rows/columns API の cell / editCell 列に使う内部の td（issue #814）。
 *
 * - キーボードで編集を始めたとき（td にフォーカスがある状態で編集に入ったとき）は、
 *   editCell の最初の操作要素へフォーカスを移す
 * - 確定・取り消しで editCell が消えてフォーカスが失われたら、同じ td へ戻す。
 *   このとき trigger="focus" の onFocus は呼ばない（戻しただけで編集が再開しないように）
 * - Tab 順に入る td（tabIndex を持つもの）にだけ focus-visible のリングを付ける
 */
function DataTableEditableCell({
  isEditing,
  onFocus,
  className,
  ...props
}: DataTableEditableCellProps) {
  const cellRef = React.useRef<HTMLTableCellElement>(null)
  const previousEditingRef = React.useRef(isEditing)
  const restoringFocusRef = React.useRef(false)

  React.useEffect(() => {
    const cell = cellRef.current
    const wasEditing = previousEditingRef.current
    previousEditingRef.current = isEditing
    if (!cell || wasEditing === isEditing) return
    const doc = cell.ownerDocument
    const active = doc.activeElement
    if (isEditing) {
      if (active === cell) {
        cell.querySelector<HTMLElement>(DATA_TABLE_EDIT_FOCUSABLE_SELECTOR)?.focus()
      }
      return
    }
    // editCell と一緒にフォーカス中の要素が消えた（body に落ちた）ときだけ戻す。
    // 別のセルや表の外へ移ったフォーカスは奪わない。
    if (active && active !== doc.body) return
    restoringFocusRef.current = true
    try {
      cell.focus()
    } finally {
      restoringFocusRef.current = false
    }
  }, [isEditing])

  const handleFocus: React.FocusEventHandler<HTMLTableCellElement> = (event) => {
    if (restoringFocusRef.current) return
    onFocus?.(event)
  }

  return (
    <DataTableCell
      ref={cellRef}
      onFocus={handleFocus}
      className={cn(
        props.tabIndex != null &&
          "focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-[var(--Focus-High-Emphasis)]",
        className
      )}
      {...props}
    />
  )
}

// ─── 8. DataTableAvatarCell ───

interface DataTableAvatarCellProps extends React.ComponentProps<"td"> {
  src?: string
  fallback?: string
  title: string
  caption?: string
  /** 横スクロール時に列を貼り付け表示する */
  sticky?: StickyPosition
  /** 同じ側に複数の固定列がある場合のオフセット(px) */
  stickyOffset?: number
}

function DataTableAvatarCell({
  className,
  src,
  fallback,
  title,
  caption,
  sticky,
  stickyOffset,
  style,
  ...props
}: DataTableAvatarCellProps) {
  const stickyProps = sticky ? getStickyCellProps(sticky, stickyOffset) : null
  return (
    <td
      data-slot="data-table-avatar-cell"
      className={cn("px-3 py-2.5", stickyProps?.className, className)}
      style={stickyProps ? { ...stickyProps.style, ...style } : style}
      {...props}
    >
      <div className="flex items-center gap-3">
        <Avatar className="size-8">
          {/* title は隣接する <span> に可視テキストとして既出のため alt は空にし、
              読み上げの重複を避ける（axe: image-redundant-alt）。 */}
          {src && <AvatarImage src={src} alt="" />}
          <AvatarFallback>{fallback ?? title.charAt(0)}</AvatarFallback>
        </Avatar>
        <div className="flex flex-col min-w-0">
          <span className="typo-label-md text-[var(--Text-High-Emphasis)] truncate">{title}</span>
          {caption && (
            <span className="typo-body-sm text-[var(--Text-Low-Emphasis)] truncate">{caption}</span>
          )}
        </div>
      </div>
    </td>
  )
}

// ─── 9. DataTableImageCell ───

interface DataTableImageCellBaseProps {
  src: string
  caption?: string
  imageSize?: number
}

type DataTableImageCellProps = React.ComponentProps<"td"> &
  DataTableImageCellBaseProps &
  (
    | {
        /** 可視タイトルが画像の代替になるため、追加情報が必要な場合のみ指定する */
        title: string
        alt?: string
      }
    | {
        /** 可視タイトルが無い画像は、装飾なら空文字、内容画像なら代替テキストを明示する */
        title?: undefined
        alt: string
      }
  )

function DataTableImageCell({
  className,
  src,
  alt,
  title,
  caption,
  imageSize = 40,
  ...props
}: DataTableImageCellProps) {
  return (
    <td
      data-slot="data-table-image-cell"
      className={cn("px-3 py-2.5", className)}
      {...props}
    >
      <div className="flex items-center gap-3">
        {/* title は隣接する <span> に可視テキストとして既出のため、既定 alt は
            空にする（axe: image-redundant-alt）。追加情報がある場合のみ alt を明示。 */}
        <img
          src={src}
          alt={alt ?? ""}
          className="shrink-0 rounded-lg object-cover"
          style={{ width: imageSize, height: imageSize }}
        />
        {(title || caption) && (
          <div className="flex flex-col min-w-0">
            {title && (
              <span className="typo-label-md text-[var(--Text-High-Emphasis)] truncate">
                {title}
              </span>
            )}
            {caption && (
              <span className="typo-body-sm text-[var(--Text-Low-Emphasis)] truncate">
                {caption}
              </span>
            )}
          </div>
        )}
      </div>
    </td>
  )
}

// ─── 10. DataTableCheckboxCell ───

interface DataTableCheckboxCellProps extends React.ComponentProps<"td"> {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
  indeterminate?: boolean
  /**
   * 描画する要素。ヘッダー行（`<tr>` in `<thead>`）では `"th"` を指定して
   * `<th>` の中に `<td>` がネストされる HTML 妥当性 / hydration エラーを避ける。
   * @default "td"
   */
  as?: "td" | "th"
  /** 横スクロール時に列を貼り付け表示する */
  sticky?: StickyPosition
  /** 同じ側に複数の固定列がある場合のオフセット(px) */
  stickyOffset?: number
}

function DataTableCheckboxCell({
  className,
  checked,
  onCheckedChange,
  indeterminate,
  as: Element = "td",
  sticky,
  stickyOffset,
  style,
  "aria-label": ariaLabel,
  ...props
}: DataTableCheckboxCellProps) {
  const defaultLabels = useKskLabels()
  const stickyProps = sticky ? getStickyCellProps(sticky, stickyOffset, Element === "th") : null
  return (
    <Element
      data-slot="data-table-checkbox-cell"
      className={cn("w-[40px] px-3 py-2.5", stickyProps?.className, className)}
      style={stickyProps ? { ...stickyProps.style, ...style } : style}
      {...props}
    >
      {/* aria-label は th/td ではなく実際に role="checkbox" を持つ内側の
          Checkbox に渡す必要がある（axe: button-name）。既定値も用意し、
          呼び出し側が渡し忘れても無名の checkbox にならないようにする。 */}
      <Checkbox
        checked={indeterminate ? "indeterminate" : checked}
        onCheckedChange={(v) => onCheckedChange?.(v === true)}
        aria-label={ariaLabel ?? (Element === "th" ? defaultLabels.dataTableSelectAll : defaultLabels.dataTableSelectRow)}
      />
    </Element>
  )
}

// ─── 11. DataTableActionCell ───

interface DataTableActionMenuItem {
  label: string
  icon?: React.ReactNode
  onClick?: () => void
  destructive?: boolean
}

interface DataTableActionCellProps extends React.ComponentProps<"td"> {
  items: DataTableActionMenuItem[]
  /** 行メニュー起動ボタンの aria-label。省略時は KskLabelsProvider の `dataTableRowMenu`（Provider 無しは "行メニュー"。locale="en" で "Row menu"） */
  menuLabel?: string
}

function DataTableActionCell({ className, items, menuLabel: menuLabelProp, ...props }: DataTableActionCellProps) {
  const defaultLabels = useKskLabels()
  const menuLabel = menuLabelProp ?? defaultLabels.dataTableRowMenu
  return (
    <td
      data-slot="data-table-action-cell"
      className={cn("w-[48px] px-3 py-2.5", className)}
      {...props}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex size-8 items-center justify-center rounded-full text-[var(--Text-Medium-Emphasis)] hover:bg-[var(--Surface-Secondary)] transition-colors"
            aria-label={menuLabel}
          >
            <MoreDotsIcon />
          </button>
        </DropdownMenuTrigger>
        {/* Radix が body へ Portal するため、テーブルの overflow-x-auto にクリップされない */}
        <DropdownMenuContent align="end" className="min-w-[160px]">
          {items.map((item) => (
            <DropdownMenuItem
              key={item.label}
              variant={item.destructive ? "destructive" : "default"}
              onSelect={() => item.onClick?.()}
            >
              {item.icon}
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </td>
  )
}

// ─── 12. DataTableInputCell ───

interface DataTableInputCellProps
  extends Omit<React.ComponentProps<"td">, "onChange" | "width">,
    Pick<DataTableCellProps, "width" | "sticky" | "stickyOffset"> {
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  /** input の aria-label。省略時は placeholder、それも無ければ KskLabelsProvider の `dataTableInput`（Provider 無しは「入力」）。 */
  "aria-label"?: string
}

function DataTableInputCell({
  className,
  value,
  onChange,
  placeholder,
  width,
  sticky,
  stickyOffset,
  style,
  "aria-label": ariaLabel,
  ...props
}: DataTableInputCellProps) {
  const defaultLabels = useKskLabels()
  const stickyProps = sticky ? getStickyCellProps(sticky, stickyOffset) : null
  return (
    <td
      data-slot="data-table-input-cell"
      className={cn(
        dataTableCellVariants({ width }),
        "py-1.5",
        stickyProps?.className,
        className
      )}
      style={stickyProps ? { ...stickyProps.style, ...style } : style}
      {...props}
    >
      <input
        type="text"
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder ?? defaultLabels.dataTableInput}
        className={cn(
          "w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 typo-body-md text-[var(--Text-High-Emphasis)]",
          "hover:border-[var(--Border-Low-Emphasis)]",
          "focus-visible:border-[var(--Border-Accent-Primary)] focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
          "placeholder:text-[var(--Text-Low-Emphasis)]"
        )}
      />
    </td>
  )
}

// ─── 13. DataTableSelectCell ───

interface DataTableSelectCellProps
  extends Omit<React.ComponentProps<"td">, "width">,
    Pick<DataTableCellProps, "width" | "sticky" | "stickyOffset"> {
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  options: readonly { label: string; value: string }[]
  contentPosition?: DataTableSelectContentPosition
  triggerClassName?: string
  contentClassName?: string
  /** SelectTrigger の aria-label。省略時は placeholder、それも無ければ KskLabelsProvider の `dataTableSelect`（Provider 無しは「選択」）。 */
  "aria-label"?: string
}

function DataTableSelectCell({
  className,
  value,
  onValueChange,
  placeholder,
  options,
  width,
  sticky,
  stickyOffset,
  style,
  contentPosition = "popper",
  triggerClassName,
  contentClassName,
  "aria-label": ariaLabel,
  ...props
}: DataTableSelectCellProps) {
  const defaultLabels = useKskLabels()
  const stickyProps = sticky ? getStickyCellProps(sticky, stickyOffset) : null
  return (
    <td
      data-slot="data-table-select-cell"
      className={cn(
        dataTableCellVariants({ width }),
        "py-1.5",
        stickyProps?.className,
        className
      )}
      style={stickyProps ? { ...stickyProps.style, ...style } : style}
      {...props}
    >
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger
          className={cn(
            "h-8 min-w-[120px] typo-body-md border-transparent hover:border-[var(--Border-Low-Emphasis)]",
            width === "flex" && "w-full",
            triggerClassName
          )}
          aria-label={ariaLabel ?? placeholder ?? defaultLabels.dataTableSelect}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position={contentPosition} className={contentClassName}>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </td>
  )
}

// ─── 13b. DataTableDateCell ───

interface DataTableDateCellProps
  extends Omit<React.ComponentProps<"td">, "value" | "onChange" | "width">,
    Pick<DataTableCellProps, "width" | "sticky" | "stickyOffset"> {
  value?: Date
  onValueChange?: (date: Date | undefined) => void
  /** プレースホルダー。省略時は DatePicker の既定（KskLabelsProvider の `datePickerPlaceholder`。Provider 無しは "日付を選択"） */
  placeholder?: string
  disabled?: boolean
  dateFormat?: string
  triggerLabel?: string
  pickerClassName?: string
  /**
   * 値があるとき日付のクリアボタンを出し、押すと `onValueChange(undefined)` を呼ぶ。既定 false。
   * 選択中の日の再押下では値が外れないので、任意の日付を消せるセルはこれを付ける（issue #803）。
   */
  clearable?: boolean
  /** クリアボタンの aria-label。省略時は DatePicker の既定（KskLabelsProvider の `datePickerClear`）。 */
  clearLabel?: string
}

function DataTableDateCell({
  className,
  value,
  onValueChange,
  placeholder,
  disabled,
  dateFormat,
  triggerLabel,
  pickerClassName,
  clearable,
  clearLabel,
  width,
  sticky,
  stickyOffset,
  style,
  ...props
}: DataTableDateCellProps) {
  const stickyProps = sticky ? getStickyCellProps(sticky, stickyOffset) : null
  return (
    <td
      data-slot="data-table-date-cell"
      className={cn(
        dataTableCellVariants({ width }),
        "py-1.5",
        stickyProps?.className,
        className
      )}
      style={stickyProps ? { ...stickyProps.style, ...style } : style}
      {...props}
    >
      <DatePicker
        value={value}
        onChange={onValueChange}
        placeholder={placeholder}
        disabled={disabled}
        dateFormat={dateFormat}
        triggerLabel={triggerLabel}
        clearable={clearable}
        clearLabel={clearLabel}
        className={cn("h-8 min-w-[150px] px-2 typo-body-md", width === "flex" && "w-full", pickerClassName)}
      />
    </td>
  )
}

// ─── 14. DataTableNumberCell ───

interface DataTableNumberCellProps extends React.ComponentProps<"td"> {
  value: number | string
  prefix?: string
  suffix?: string
}

function DataTableNumberCell({
  className,
  value,
  prefix,
  suffix,
  children,
  ...props
}: DataTableNumberCellProps) {
  return (
    <td
      data-slot="data-table-number-cell"
      className={cn(
        "px-3 py-2.5 text-right typo-body-md tabular-nums text-[var(--Text-High-Emphasis)]",
        className
      )}
      {...props}
    >
      {prefix}
      {typeof value === "number" ? value.toLocaleString() : value}
      {suffix}
    </td>
  )
}

// ─── 15. DataTableDragHandleCell ───

interface DataTableDragHandleCellProps extends React.ComponentProps<"td"> {}

function DataTableDragHandleCell({ className, ...props }: DataTableDragHandleCellProps) {
  return (
    <td
      data-slot="data-table-drag-handle-cell"
      className={cn("w-[36px] px-2 py-2.5 cursor-grab text-[var(--Text-Low-Emphasis)]", className)}
      {...props}
    >
      <DragHandleIcon />
    </td>
  )
}

// ─── 16. DataTableLinkCell ───

interface DataTableLinkCellProps extends React.ComponentProps<"td"> {
  href: string
  external?: boolean
  children: React.ReactNode
}

function DataTableLinkCell({
  className,
  href,
  external,
  children,
  ...props
}: DataTableLinkCellProps) {
  return (
    <td
      data-slot="data-table-link-cell"
      className={cn("px-3 py-2.5", className)}
      {...props}
    >
      <a
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noopener noreferrer" : undefined}
        className="inline-flex items-center gap-1 whitespace-nowrap typo-body-md text-[var(--Text-Accent-Primary)] hover:underline"
      >
        {children}
        {external && <ExternalLinkIcon />}
      </a>
    </td>
  )
}

// ─── 17. DataTableBulkActions ───

interface DataTableBulkActionsProps extends React.ComponentProps<"div"> {
  selectedCount: number
  /** 選択件数の表示と既定 aria-label。省略時は KskLabelsProvider の `bulkActionsCount`（`{count}` を件数に置換。Provider 無しは "N件を選択中"。英語の単複は関数 prop で） */
  countLabel?: (selectedCount: number) => string
}

function DataTableBulkActions({
  className,
  selectedCount,
  countLabel: countLabelProp,
  children,
  ...props
}: DataTableBulkActionsProps) {
  const defaultLabels = useKskLabels()
  if (selectedCount === 0) return null
  const countLabel = countLabelProp ?? ((n: number) => formatKskLabel(defaultLabels.bulkActionsCount, { count: n }))
  const selectionLabel = countLabel(selectedCount)
  return (
    <div
      data-slot="data-table-bulk-actions"
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-lg bg-[var(--Surface-Accent-Primary-Light)] px-4 py-3",
        className
      )}
      role="toolbar"
      aria-label={selectionLabel}
      {...props}
    >
      <span className="typo-label-md text-[var(--Text-High-Emphasis)] shrink-0">
        {selectionLabel}
      </span>
      {children}
    </div>
  )
}

// ─── 18. DataTableSectionRow ───

type DataTableSectionHeadingSize = "sm" | "md" | "lg"

const dataTableSectionHeadingClass: Record<DataTableSectionHeadingSize, string> = {
  sm: "typo-label-md",
  md: "typo-label-lg",
  lg: "typo-heading-sm",
}

interface DataTableSectionRowProps extends React.ComponentProps<"tr"> {
  label: string
  count?: number
  open?: boolean
  onToggle?: () => void
  colSpan?: number
  stickyLeft?: boolean
  stickyOffset?: number
  headingSize?: DataTableSectionHeadingSize
  contentClassName?: string
  buttonClassName?: string
}

function DataTableSectionRow({
  className,
  label,
  count,
  open = true,
  onToggle,
  colSpan,
  stickyLeft,
  stickyOffset = 0,
  headingSize = "md",
  contentClassName,
  buttonClassName,
  ...props
}: DataTableSectionRowProps) {
  return (
    <tr
      data-slot="data-table-section-row"
      className={cn("bg-[var(--Surface-Tertiary)] border-y border-[var(--Border-Low-Emphasis)]", className)}
      {...props}
    >
      <td colSpan={colSpan} className={cn(stickyLeft ? "p-0" : "px-3 py-2")}>
        <div
          className={cn(
            stickyLeft &&
              "sticky z-[1] inline-flex bg-[var(--Surface-Tertiary)] px-3 py-2",
            contentClassName
          )}
          style={stickyLeft ? { left: stickyOffset } : undefined}
        >
          <button
            type="button"
            className={cn(
              "inline-flex items-center gap-2 text-[var(--Text-High-Emphasis)] focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
              dataTableSectionHeadingClass[headingSize],
              buttonClassName
            )}
            onClick={onToggle}
            aria-expanded={open}
          >
            <ChevronIcon open={open} />
            {label}
            {count !== undefined && (
              <span className="typo-body-md text-[var(--Text-Low-Emphasis)]">({count})</span>
            )}
          </button>
        </div>
      </td>
    </tr>
  )
}

// ─── 19. DataTableAddRow ───

interface DataTableAddRowProps extends React.ComponentProps<"tr"> {
  /** ボタンの文言。省略時は KskLabelsProvider の `dataTableAddRow`（Provider 無しは "追加する"。locale="en" で "Add"） */
  label?: string
  onClick?: () => void
  colSpan?: number
}

function DataTableAddRow({
  className,
  label: labelProp,
  onClick,
  colSpan,
  ...props
}: DataTableAddRowProps) {
  const defaultLabels = useKskLabels()
  const label = labelProp ?? defaultLabels.dataTableAddRow
  return (
    <tr
      data-slot="data-table-add-row"
      className={cn("border-t border-dashed border-[var(--Border-Low-Emphasis)]", className)}
      {...props}
    >
      <td colSpan={colSpan} className="px-3 py-2">
        <button
          type="button"
          className="inline-flex items-center gap-2 typo-label-md text-[var(--Text-Accent-Primary)] hover:underline"
          onClick={onClick}
        >
          <PlusIcon />
          {label}
        </button>
      </td>
    </tr>
  )
}

// ─── 20. DataTableEmptyState ───

interface DataTableEmptyStateProps extends React.ComponentProps<"tr"> {
  icon?: React.ReactNode
  /** 見出し。省略時は KskLabelsProvider の `dataTableEmpty`（Provider 無しは "データがありません"。locale="en" で "No data"） */
  message?: string
  description?: string
  action?: React.ReactNode
  colSpan?: number
}

function DataTableEmptyState({
  className,
  icon,
  message: messageProp,
  description,
  action,
  colSpan,
  ...props
}: DataTableEmptyStateProps) {
  const defaultLabels = useKskLabels()
  const message = messageProp ?? defaultLabels.dataTableEmpty
  return (
    <tr
      data-slot="data-table-empty-state"
      className={cn("", className)}
      {...props}
    >
      <td colSpan={colSpan} className="px-3 py-12">
        <div className="flex flex-col items-center gap-3 text-center">
          {icon && (
            <div className="text-[var(--Text-Low-Emphasis)]">{icon}</div>
          )}
          <p className="typo-heading-md text-[var(--Text-Medium-Emphasis)]">{message}</p>
          {description && (
            <p className="typo-body-md text-[var(--Text-Low-Emphasis)] max-w-sm">{description}</p>
          )}
          {action && <div className="mt-2">{action}</div>}
        </div>
      </td>
    </tr>
  )
}

// ─── 21. Rows / Columns Helpers ───

type DataTableHelperColumnBase<TRow, TValue> = Pick<
  DataTableColumn<TRow, TValue>,
  | "key"
  | "header"
  | "sortable"
  | "align"
  | "width"
  | "className"
  | "headerClassName"
  | "sticky"
  | "stickyOffset"
  | "edit"
>

interface DataTableDateColumnConfig<TRow>
  extends DataTableHelperColumnBase<TRow, Date | undefined> {
  value: (row: TRow, index: number) => Date | undefined
  onCommit?: (row: TRow, value: Date | undefined, index: number) => void
  /** 編集時のプレースホルダー。省略時は DatePicker の既定（`datePickerPlaceholder`。Provider 無しは "日付を選択"） */
  placeholder?: string
  /** 値が無いときの表示。省略時は KskLabelsProvider の `dataTableEmptyValue`（Provider 無しは "未設定"。locale="en" で "Not set"） */
  emptyLabel?: string
  format?: (value: Date, row: TRow, index: number) => React.ReactNode
  /**
   * 編集時の DatePicker にクリアボタンを出し、押すと `undefined` で確定する。既定 false。
   * 選択中の日の再押下では値が外れないので、任意の日付の列はこれを付ける（issue #803）。
   */
  clearable?: boolean
}

type DataTableChipColumnValue<TValue extends string = string> =
  | TValue
  | readonly TValue[]
  | undefined

interface DataTableChipColumnConfig<TRow, TValue extends string = string>
  extends DataTableHelperColumnBase<TRow, DataTableChipColumnValue<TValue>> {
  value: (row: TRow, index: number) => DataTableChipColumnValue<TValue>
  options: readonly DataTableColumnOption<TValue>[]
  onCommit?: (row: TRow, value: DataTableChipColumnValue<TValue>, index: number) => void
  multiple?: boolean
  /** 値が無いときの表示。省略時は KskLabelsProvider の `dataTableEmptyValue`（Provider 無しは "未設定"） */
  emptyLabel?: string
}

interface DataTableSelectColumnConfig<TRow, TValue extends string = string>
  extends DataTableHelperColumnBase<TRow, TValue | undefined> {
  value: (row: TRow, index: number) => TValue | undefined
  options: readonly DataTableColumnOption<TValue>[]
  onCommit?: (row: TRow, value: TValue, index: number) => void
  /** 編集時のプレースホルダー。省略時は KskLabelsProvider の `dataTableSelect`（Provider 無しは "選択"。locale="en" で "Select"） */
  placeholder?: string
  /** 値が無いときの表示。省略時は KskLabelsProvider の `dataTableEmptyValue`（Provider 無しは "未設定"） */
  emptyLabel?: string
  contentPosition?: DataTableSelectContentPosition
}

function formatDataTableDate(value: Date) {
  return value.toLocaleDateString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
}

function getSelectedOptions<TValue extends string>(
  options: readonly DataTableColumnOption<TValue>[],
  value: DataTableChipColumnValue<TValue>
) {
  const values = new Set(Array.isArray(value) ? value : value ? [value] : [])
  return options.filter((option) => values.has(option.value))
}

/**
 * 列ヘルパー（createDataTable*Column）の「未設定」表示。列定義は render の外で作られるので、
 * 既定文言（KskLabelsProvider の `dataTableEmptyValue`）はこのコンポーネントの中で解決する。
 */
function DataTableEmptyValue({ label }: { label?: string }) {
  const defaultLabels = useKskLabels()
  return <span className="text-[var(--Text-Low-Emphasis)]">{label ?? defaultLabels.dataTableEmptyValue}</span>
}

/** createDataTableSelectColumn の SelectValue。placeholder の既定は `dataTableSelect`（Provider 無しは "選択"）。 */
function DataTableSelectValue({ placeholder }: { placeholder?: string }) {
  const defaultLabels = useKskLabels()
  return <SelectValue placeholder={placeholder ?? defaultLabels.dataTableSelect} />
}

function createDataTableDateColumn<TRow>({
  value,
  onCommit,
  placeholder,
  emptyLabel,
  format,
  clearable,
  ...column
}: DataTableDateColumnConfig<TRow>): DataTableColumn<TRow, Date | undefined> {
  return {
    ...column,
    edit: { trigger: "click", ...column.edit },
    value,
    onCellCommit: onCommit,
    sortValue: (row, index) => value(row, index),
    cell: ({ row, rowIndex, value: cellValue }) =>
      cellValue ? (
        format ? (
          format(cellValue, row, rowIndex)
        ) : (
          formatDataTableDate(cellValue)
        )
      ) : (
        <DataTableEmptyValue label={emptyLabel} />
      ),
    editCell: ({ value: cellValue, commitValue }) => (
      <DatePicker
        value={cellValue}
        onChange={commitValue}
        placeholder={placeholder}
        clearable={clearable}
        className="h-9 min-w-[150px]"
      />
    ),
  }
}

function createDataTableChipColumn<TRow, TValue extends string = string>({
  value,
  options,
  onCommit,
  multiple = false,
  emptyLabel,
  ...column
}: DataTableChipColumnConfig<TRow, TValue>): DataTableColumn<
  TRow,
  DataTableChipColumnValue<TValue>
> {
  return {
    ...column,
    edit: { trigger: "click", ...column.edit },
    value,
    onCellCommit: onCommit,
    sortValue: (row, index) => {
      const currentValue = value(row, index)
      if (Array.isArray(currentValue)) return currentValue.join(",")
      return typeof currentValue === "string" ? currentValue : undefined
    },
    cell: ({ value: cellValue }) => {
      const selectedOptions = getSelectedOptions(options, cellValue)
      if (selectedOptions.length === 0) {
        return <DataTableEmptyValue label={emptyLabel} />
      }
      return (
        <div className="flex flex-wrap gap-1.5">
          {selectedOptions.map((option) => (
            <span
              key={option.value}
              className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[var(--Surface-Accent-Primary-Light)] px-2.5 typo-label-xs text-[var(--Text-Accent-Primary)]"
            >
              {option.icon}
              {option.label}
            </span>
          ))}
        </div>
      )
    },
    editCell: ({ value: cellValue, commitValue }) => {
      const currentValues = new Set(Array.isArray(cellValue) ? cellValue : cellValue ? [cellValue] : [])
      return (
        <div className="flex flex-wrap gap-1.5">
          {options.map((option) => {
            const selected = currentValues.has(option.value)
            const nextValue = multiple
              ? selected
                ? Array.from(currentValues).filter((item) => item !== option.value)
                : [...Array.from(currentValues), option.value]
              : option.value
            return (
              <Chip
                key={option.value}
                size="sm"
                variant="accent"
                selected={selected}
                onClick={() =>
                  commitValue(nextValue as DataTableChipColumnValue<TValue>, {
                    close: !multiple,
                  })
                }
              >
                {option.icon}
                {option.label}
              </Chip>
            )
          })}
        </div>
      )
    },
  }
}

function createDataTableSelectColumn<TRow, TValue extends string = string>({
  value,
  options,
  onCommit,
  placeholder,
  emptyLabel,
  contentPosition = "popper",
  ...column
}: DataTableSelectColumnConfig<TRow, TValue>): DataTableColumn<TRow, TValue | undefined> {
  return {
    ...column,
    edit: { trigger: "click", ...column.edit },
    value,
    onCellCommit: onCommit,
    sortValue: (row, index) => value(row, index),
    cell: ({ value: cellValue }) => {
      const option = options.find((item) => item.value === cellValue)
      return option ? (
        <span className="inline-flex items-center gap-1.5">
          {option.icon}
          {option.label}
        </span>
      ) : (
        <DataTableEmptyValue label={emptyLabel} />
      )
    },
    editCell: ({ value: cellValue, commitValue }) => (
      <Select value={cellValue} onValueChange={(next) => commitValue(next as TValue)}>
        <SelectTrigger className="h-8 min-w-[120px] typo-body-md border-transparent hover:border-[var(--Border-Low-Emphasis)]">
          <DataTableSelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position={contentPosition}>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.icon}
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    ),
  }
}

// ─── Exports ───

export {
  DataTable,
  DataTableTable,
  DataTableHeader,
  DataTableBody,
  DataTableRow,
  DataTableHead,
  DataTableCell,
  DataTableAvatarCell,
  DataTableImageCell,
  DataTableCheckboxCell,
  DataTableActionCell,
  DataTableInputCell,
  DataTableSelectCell,
  DataTableDateCell,
  DataTableNumberCell,
  DataTableDragHandleCell,
  DataTableLinkCell,
  DataTableBulkActions,
  DataTableSectionRow,
  DataTableAddRow,
  DataTableEmptyState,
  createDataTableDateColumn,
  createDataTableChipColumn,
  createDataTableSelectColumn,
}

export { getStickyCellProps, resolveStickyOffsets, DATA_TABLE_WIDTH_PX, dataTableWidthVariants }
export type {
  DataTableStickyOffset,
  SortDirection,
  DataTableActionMenuItem,
  StickyPosition,
  DataTableRowId,
  DataTableSelectionMode,
  DataTableSelectContentPosition,
  DataTableSortState,
  DataTableEditTrigger,
  DataTableColumnWidth,
  DataTableCommitOptions,
  DataTableRowClickHandler,
  DataTableCellContext,
  DataTableColumnEditOptions,
  DataTableColumnOption,
  DataTableRowCommitHandler,
  DataTableColumn,
  DataTableSelectionState,
  DataTableSection,
  DataTableProps,
  DataTableDateColumnConfig,
  DataTableChipColumnValue,
  DataTableChipColumnConfig,
  DataTableSelectColumnConfig,
  DataTableDateCellProps,
  DataTableSectionRowProps,
  DataTableSectionHeadingSize,
}
