import * as React from "react"
import type { Meta, StoryObj } from "@storybook/react"
import { expect, within } from "storybook/test"
import {
  DataTable,
  DataTableTable,
  DataTableHeader,
  DataTableBody,
  DataTableRow,
  DataTableHead,
  DataTableCell,
  DataTableAvatarCell,
  DataTableCheckboxCell,
  DataTableActionCell,
  DataTableEmptyState,
  DataTableAddRow,
  DataTableSectionRow,
  DataTableNumberCell,
  DataTableLinkCell,
  DataTableDragHandleCell,
  DataTableInputCell,
  DataTableSelectCell,
  DataTableDateCell,
  DataTableImageCell,
  createDataTableDateColumn,
  createDataTableChipColumn,
  createDataTableSelectColumn,
} from "./data-table"
import type { DataTableColumn, DataTableRowId, DataTableSortState, SortDirection } from "./data-table"
import { Badge } from "../../ui/badge"
import { Button } from "../../ui/button"
import { Input } from "../../ui/input"
import { BulkActions } from "./bulk-actions"
import { cn } from "@/lib/utils"

const meta: Meta = {
  title: "Components/Admin/DataTable",
}
export default meta

// ─── Sample Data ───

interface User {
  id: string
  name: string
  email: string
  avatar?: string
  status: "active" | "inactive" | "pending" | "suspended"
}

const sampleUsers: User[] = [
  {
    id: "1",
    name: "田中 太郎",
    email: "tanaka@example.com",
    avatar: "https://api.dicebear.com/7.x/shapes/svg?seed=tanaka",
    status: "active",
  },
  {
    id: "2",
    name: "鈴木 花子",
    email: "suzuki@example.com",
    avatar: "https://api.dicebear.com/7.x/shapes/svg?seed=suzuki",
    status: "inactive",
  },
  {
    id: "3",
    name: "佐藤 一郎",
    email: "sato@example.com",
    avatar: "https://api.dicebear.com/7.x/shapes/svg?seed=sato",
    status: "pending",
  },
  {
    id: "4",
    name: "山田 美咲",
    email: "yamada@example.com",
    avatar: "https://api.dicebear.com/7.x/shapes/svg?seed=yamada",
    status: "active",
  },
]

const statusBadgeVariant: Record<User["status"], "default" | "secondary" | "outline" | "destructive"> = {
  active: "default",
  inactive: "secondary",
  pending: "outline",
  suspended: "destructive",
}

const statusLabel: Record<User["status"], string> = {
  active: "有効",
  inactive: "無効",
  pending: "保留中",
  suspended: "停止",
}

const statusOptions = [
  { label: "有効", value: "active" },
  { label: "無効", value: "inactive" },
  { label: "保留中", value: "pending" },
  { label: "停止", value: "suspended" },
]

// ─── Default Story ───

export const Default: StoryObj = {
  render: function DefaultStory() {
    const [selected, setSelected] = React.useState<Set<string>>(new Set())
    const [sortCol, setSortCol] = React.useState<string | null>(null)
    const [sortDir, setSortDir] = React.useState<SortDirection>(null)

    const toggleAll = () => {
      if (selected.size === sampleUsers.length) {
        setSelected(new Set())
      } else {
        setSelected(new Set(sampleUsers.map((u) => u.id)))
      }
    }

    const toggleOne = (id: string) => {
      setSelected((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      })
    }

    const handleSort = (col: string) => {
      if (sortCol === col) {
        setSortDir((prev) => (prev === "asc" ? "desc" : prev === "desc" ? null : "asc"))
        if (sortDir === "desc") setSortCol(null)
      } else {
        setSortCol(col)
        setSortDir("asc")
      }
    }

    const sortedUsers = React.useMemo(() => {
      if (!sortCol || !sortDir) return sampleUsers
      return [...sampleUsers].sort((a, b) => {
        const aVal = a[sortCol as keyof User] ?? ""
        const bVal = b[sortCol as keyof User] ?? ""
        const cmp = String(aVal).localeCompare(String(bVal), "ja")
        return sortDir === "asc" ? cmp : -cmp
      })
    }, [sortCol, sortDir])

    return (
      <div className="space-y-4 p-6">
        <DataTable>
          <DataTableTable>
            <DataTableHeader>
              <tr>
                <DataTableCheckboxCell
                  as="th"
                  checked={selected.size === sampleUsers.length}
                  indeterminate={selected.size > 0 && selected.size < sampleUsers.length}
                  onCheckedChange={toggleAll}
                />
                <DataTableHead
                  sortable
                  sortDirection={sortCol === "name" ? sortDir : null}
                  onSort={() => handleSort("name")}
                >
                  名前
                </DataTableHead>
                <DataTableHead
                  sortable
                  sortDirection={sortCol === "email" ? sortDir : null}
                  onSort={() => handleSort("email")}
                >
                  メールアドレス
                </DataTableHead>
                <DataTableHead>ステータス</DataTableHead>
                {/* 見た目上は無ラベル（行メニューの列）。axe: empty-table-header 対策で
                    スクリーンリーダー向けの見出しテキストを sr-only で用意する。 */}
                <DataTableHead>
                  <span className="sr-only">操作</span>
                </DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              {sortedUsers.map((user) => (
                <DataTableRow key={user.id} selected={selected.has(user.id)}>
                  <DataTableCheckboxCell
                    checked={selected.has(user.id)}
                    onCheckedChange={() => toggleOne(user.id)}
                  />
                  <DataTableAvatarCell
                    src={user.avatar}
                    title={user.name}
                    caption={user.email}
                  />
                  <DataTableCell>{user.email}</DataTableCell>
                  <DataTableCell>
                    <Badge variant={statusBadgeVariant[user.status]}>
                      {statusLabel[user.status]}
                    </Badge>
                  </DataTableCell>
                  <DataTableActionCell
                    items={[
                      { label: "編集", onClick: () => console.log("edit", user.id) },
                      { label: "複製", onClick: () => console.log("duplicate", user.id) },
                      {
                        label: "削除",
                        destructive: true,
                        onClick: () => console.log("delete", user.id),
                      },
                    ]}
                  />
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTableTable>
        </DataTable>

        <BulkActions selectedCount={selected.size} onClear={() => setSelected(new Set())}>
          <Button variant="ghost-inverse" size="sm" className="rounded-full">
            削除する
          </Button>
          <Button variant="ghost-inverse" size="sm" className="rounded-full">
            エクスポート
          </Button>
        </BulkActions>
      </div>
    )
  },
}

// ─── Rows / Columns API ───

export const RowsAndColumns: StoryObj = {
  name: "Rows / Columns API",
  render: function RowsAndColumnsStory() {
    const [users, setUsers] = React.useState<User[]>(sampleUsers)
    const [selectedIds, setSelectedIds] = React.useState<DataTableRowId[]>(["1"])
    const [sort, setSort] = React.useState<DataTableSortState | null>({
      key: "name",
      direction: "asc",
    })

    const columns = React.useMemo<DataTableColumn<User>[]>(
      () => [
        {
          key: "name",
          header: "名前",
          sortable: true,
          sortValue: (user) => user.name,
          render: (user) => (
            <div className="flex flex-col min-w-0">
              <span className="typo-label-md text-[var(--Text-High-Emphasis)] truncate">
                {user.name}
              </span>
              <span className="typo-body-sm text-[var(--Text-Low-Emphasis)] truncate">
                {user.email}
              </span>
            </div>
          ),
        },
        {
          key: "email",
          header: "メールアドレス",
          sortable: true,
        },
        {
          key: "status",
          header: "ステータス",
          sortable: true,
          editable: true,
          editValue: (user) => user.status,
          editOptions: statusOptions,
          onEditChange: (user, value) => {
            setUsers((current) =>
              current.map((item) =>
                item.id === user.id ? { ...item, status: value as User["status"] } : item
              )
            )
          },
        },
      ],
      []
    )

    return (
      <div className="space-y-4 p-6">
        <BulkActions selectedCount={selectedIds.length} onClear={() => setSelectedIds([])}>
          <Button variant="ghost-inverse" size="sm" className="rounded-full">
            選択中のユーザーを更新
          </Button>
        </BulkActions>
        <DataTable
          rows={users}
          columns={columns}
          getRowId={(user) => user.id}
          sort={sort}
          onSortChange={setSort}
          selection={{
            mode: "multi",
            selectedRowIds: selectedIds,
            onSelectionChange: setSelectedIds,
          }}
          sectionRow={(user) => ({
            key: user.status === "active" ? "active" : "other",
            label: user.status === "active" ? "有効なユーザー" : "その他のユーザー",
          })}
          emptyMessage="ユーザーが見つかりません"
          emptyDescription="rows と columns だけで空状態まで表示できます。"
        />
      </div>
    )
  },
}

// ─── Rich Columns / CellContext API ───

type TaskStatus = "todo" | "doing" | "done"
type TaskTag = "guest" | "date" | "plus" | "blocked"

interface PlanningTask {
  id: string
  title: string
  owner: string
  dueDate?: Date
  tags: TaskTag[]
  status: TaskStatus
}

const taskStatusOptions = [
  { label: "未着手", value: "todo" },
  { label: "進行中", value: "doing" },
  { label: "完了", value: "done" },
] as const

const taskTagOptions = [
  { label: "ゲスト", value: "guest" },
  { label: "日程", value: "date" },
  { label: "Plus", value: "plus" },
  { label: "要確認", value: "blocked" },
] as const

export const RichColumns: StoryObj = {
  name: "Rich Columns (CellContext API)",
  render: function RichColumnsStory() {
    const [tasks, setTasks] = React.useState<PlanningTask[]>([
      {
        id: "task-1",
        title: "招待ゲストの確定",
        owner: "田中",
        dueDate: new Date(2026, 5, 26),
        tags: ["guest", "blocked"],
        status: "doing",
      },
      {
        id: "task-2",
        title: "オンボーディング CTA の文言調整",
        owner: "鈴木",
        dueDate: new Date(2026, 5, 30),
        tags: ["plus"],
        status: "todo",
      },
      {
        id: "task-3",
        title: "サンプル日程の入力",
        owner: "佐藤",
        tags: ["date"],
        status: "done",
      },
    ])

    const updateTask = React.useCallback(
      (id: string, patch: Partial<PlanningTask>) => {
        setTasks((current) =>
          current.map((task) => (task.id === id ? { ...task, ...patch } : task))
        )
      },
      []
    )

    const columns = React.useMemo<DataTableColumn<PlanningTask>[]>(
      () => [
        {
          key: "title",
          header: "タスク",
          sortable: true,
          edit: { trigger: "doubleClick" },
          sortValue: (task) => task.title,
          onRowCommit: (task) => updateTask(task.id, task),
          cell: ({ row, isEditing, commitEdit, cancelEdit }) =>
            isEditing ? (
              <Input
                autoFocus
                defaultValue={row.title}
                className="h-9"
                onBlur={(event) =>
                  commitEdit({ ...row, title: event.currentTarget.value })
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    commitEdit({ ...row, title: event.currentTarget.value })
                  }
                  if (event.key === "Escape") {
                    event.stopPropagation()
                    cancelEdit()
                  }
                }}
              />
            ) : (
              <div className="flex flex-col min-w-0">
                <span className="typo-label-md text-[var(--Text-High-Emphasis)] truncate">
                  {row.title}
                </span>
                <span className="typo-body-sm text-[var(--Text-Low-Emphasis)] truncate">
                  担当: {row.owner}
                </span>
              </div>
            ),
        },
        createDataTableDateColumn<PlanningTask>({
          key: "dueDate",
          header: "期限",
          sortable: true,
          width: "sm",
          value: (task) => task.dueDate,
          onCommit: (task, dueDate) => updateTask(task.id, { dueDate }),
        }),
        createDataTableChipColumn<PlanningTask, TaskTag>({
          key: "tags",
          header: "タグ",
          width: "md",
          multiple: true,
          value: (task) => task.tags,
          options: taskTagOptions,
          onCommit: (task, tags) =>
            updateTask(task.id, { tags: Array.isArray(tags) ? [...tags] : [] }),
        }),
        createDataTableSelectColumn<PlanningTask, TaskStatus>({
          key: "status",
          header: "状態",
          width: "sm",
          sortable: true,
          value: (task) => task.status,
          options: taskStatusOptions,
          onCommit: (task, status) => updateTask(task.id, { status }),
        }),
      ],
      [updateTask]
    )

    return (
      <div className="p-6">
        <DataTable
          rows={tasks}
          columns={columns}
          getRowId={(task) => task.id}
          emptyMessage="タスクがありません"
        />
      </div>
    )
  },
}

// ─── Empty State ───

export const Empty: StoryObj = {
  render: () => (
    <div className="p-6">
      <DataTable>
        <DataTableTable>
          <DataTableHeader>
            <tr>
              <DataTableHead>名前</DataTableHead>
              <DataTableHead>メールアドレス</DataTableHead>
              <DataTableHead>ステータス</DataTableHead>
            </tr>
          </DataTableHeader>
          <DataTableBody>
            <DataTableEmptyState
              colSpan={3}
              message="ユーザーが見つかりません"
              description="条件を変更してもう一度検索してください"
            />
          </DataTableBody>
        </DataTableTable>
      </DataTable>
    </div>
  ),
}

// ─── With Sections ───

export const WithSections: StoryObj = {
  render: function SectionsStory() {
    const [activeOpen, setActiveOpen] = React.useState(true)
    const [inactiveOpen, setInactiveOpen] = React.useState(true)

    const activeUsers = sampleUsers.filter((u) => u.status === "active")
    const inactiveUsers = sampleUsers.filter((u) => u.status !== "active")

    return (
      <div className="p-6">
        <DataTable>
          <DataTableTable>
            <DataTableHeader>
              <tr>
                <DataTableHead>名前</DataTableHead>
                <DataTableHead>メールアドレス</DataTableHead>
                <DataTableHead>ステータス</DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              <DataTableSectionRow
                label="有効なユーザー"
                count={activeUsers.length}
                open={activeOpen}
                onToggle={() => setActiveOpen(!activeOpen)}
                colSpan={3}
              />
              {activeOpen &&
                activeUsers.map((user) => (
                  <DataTableRow key={user.id}>
                    <DataTableAvatarCell src={user.avatar} title={user.name} />
                    <DataTableCell>{user.email}</DataTableCell>
                    <DataTableCell>
                      <Badge variant={statusBadgeVariant[user.status]}>
                        {statusLabel[user.status]}
                      </Badge>
                    </DataTableCell>
                  </DataTableRow>
                ))}

              <DataTableSectionRow
                label="その他のユーザー"
                count={inactiveUsers.length}
                open={inactiveOpen}
                onToggle={() => setInactiveOpen(!inactiveOpen)}
                colSpan={3}
              />
              {inactiveOpen &&
                inactiveUsers.map((user) => (
                  <DataTableRow key={user.id}>
                    <DataTableAvatarCell src={user.avatar} title={user.name} />
                    <DataTableCell>{user.email}</DataTableCell>
                    <DataTableCell>
                      <Badge variant={statusBadgeVariant[user.status]}>
                        {statusLabel[user.status]}
                      </Badge>
                    </DataTableCell>
                  </DataTableRow>
                ))}

              <DataTableAddRow colSpan={3} onClick={() => console.log("add")} />
            </DataTableBody>
          </DataTableTable>
        </DataTable>
      </div>
    )
  },
}

// ─── With Various Cell Types ───

export const CellVariants: StoryObj = {
  render: function CellVariantsStory() {
    const [inputVal, setInputVal] = React.useState("サンプル商品")
    const [selectVal, setSelectVal] = React.useState("published")
    const [dateVal, setDateVal] = React.useState<Date | undefined>(new Date(2026, 5, 25))

    return (
      <div className="p-6">
        <DataTable>
          <DataTableTable>
            <DataTableHeader>
              <tr>
                {/* ドラッグハンドル列。見た目上は無ラベル（axe: empty-table-header 対策）。 */}
                <DataTableHead>
                  <span className="sr-only">並べ替え</span>
                </DataTableHead>
                <DataTableHead>画像</DataTableHead>
                <DataTableHead>商品名</DataTableHead>
                <DataTableHead>ステータス</DataTableHead>
                <DataTableHead>発売日</DataTableHead>
                <DataTableHead>価格</DataTableHead>
                <DataTableHead>リンク</DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              <DataTableRow>
                <DataTableDragHandleCell />
                <DataTableImageCell
                  src="https://placehold.co/40x40/e2e8f0/475569?text=A"
                  title="商品A"
                  caption="SKU-001"
                />
                <DataTableInputCell
                  value={inputVal}
                  onChange={setInputVal}
                  placeholder="商品名を入力"
                />
                <DataTableSelectCell
                  value={selectVal}
                  onValueChange={setSelectVal}
                  contentPosition="popper"
                  options={[
                    { label: "公開", value: "published" },
                    { label: "下書き", value: "draft" },
                    { label: "非公開", value: "archived" },
                  ]}
                />
                <DataTableDateCell value={dateVal} onValueChange={setDateVal} width="sm" />
                <DataTableNumberCell value={3980} prefix="¥" />
                <DataTableLinkCell href="https://example.com" external>
                  詳細を見る
                </DataTableLinkCell>
              </DataTableRow>
              <DataTableRow>
                <DataTableDragHandleCell />
                <DataTableImageCell
                  src="https://placehold.co/40x40/e2e8f0/475569?text=B"
                  title="商品B"
                  caption="SKU-002"
                />
                <DataTableInputCell
                  value="別の商品"
                  placeholder="商品名を入力"
                />
                <DataTableSelectCell
                  value="draft"
                  options={[
                    { label: "公開", value: "published" },
                    { label: "下書き", value: "draft" },
                    { label: "非公開", value: "archived" },
                  ]}
                />
                <DataTableDateCell value={new Date(2026, 6, 1)} width="sm" />
                <DataTableNumberCell value={12500} prefix="¥" />
                <DataTableLinkCell href="https://example.com">
                  内部リンク
                </DataTableLinkCell>
              </DataTableRow>
            </DataTableBody>
          </DataTableTable>
        </DataTable>
      </div>
    )
  },
}

// ─── Row Click / Full Cell Hit Area ───

export const RowClickHitArea: StoryObj = {
  name: "Row Click / Full Cell Hit Area",
  render: function RowClickHitAreaStory() {
    const [activeUserId, setActiveUserId] = React.useState<string>("1")

    const columns = React.useMemo<DataTableColumn<User>[]>(
      () => [
        {
          key: "name",
          header: "名前",
          width: "flex",
          render: (user) => (
            <div className="flex min-w-0 flex-col">
              <span className="truncate typo-label-md text-[var(--Text-High-Emphasis)]">
                {user.name}
              </span>
              <span className="truncate typo-body-sm text-[var(--Text-Low-Emphasis)]">
                {user.email}
              </span>
            </div>
          ),
        },
        {
          key: "status",
          header: "ステータス",
          width: "sm",
          render: (user) => (
            <Badge variant={statusBadgeVariant[user.status]}>
              {statusLabel[user.status]}
            </Badge>
          ),
        },
        {
          key: "actions",
          // 見た目上は無ラベル（操作列）。axe: empty-table-header 対策で
          // スクリーンリーダー向けの見出しテキストを sr-only で用意する。
          header: <span className="sr-only">操作</span>,
          width: "action",
          cell: ({ row }) => (
            <Button size="sm" variant="secondary" onClick={() => setActiveUserId(row.id)}>
              詳細
            </Button>
          ),
        },
      ],
      []
    )

    return (
      <div className="space-y-3 p-6">
        <DataTable
          rows={sampleUsers}
          columns={columns}
          getRowId={(user) => user.id}
          onRowClick={(user) => setActiveUserId(user.id)}
          rowClassName={(user) =>
            user.id === activeUserId
              ? "bg-[var(--Surface-Accent-Primary-Light)]"
              : undefined
          }
        />
        <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">
          選択中: {sampleUsers.find((user) => user.id === activeUserId)?.name}
        </p>
      </div>
    )
  },
}

// ─── Flexible Column Width ───

/**
 * flex の列と、日本語の文字だけの固定の幅の列（issue #1061）。flex の列が残りの幅を受け持っても、
 * 続柄・依頼ごと（md = 200px）・出欠・配席（sm = 120px）は指定の幅を保つ。以前は固定の幅が「希望」扱いで、
 * 文字だけのセルは 1 文字ずつ折り返して見出しの幅（約 50px）まで細り、行が数倍の高さになっていた。
 */
export const FlexWithJapaneseTextColumns: StoryObj = {
  name: "flex の列 + 日本語の文字だけの固定の幅の列",
  tags: ["interaction-demo"],
  render: () => {
    type Guest = { id: string; name: string; relation: string; attendance: string; request: string; seat: string }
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
    return (
      <div className="p-6">
        <DataTable rows={guests} columns={columns} getRowId={(g) => g.id} />
      </div>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const width = (name: string) => Math.round(canvas.getByRole("columnheader", { name }).getBoundingClientRect().width)
    await expect(width("続柄")).toBe(200)
    await expect(width("依頼ごと")).toBe(200)
    await expect(width("出欠")).toBe(120)
    await expect(width("配席")).toBe(120)
    // 文字だけのセルが 1 文字ずつ折り返されない（行が 1 行の高さに収まる）
    for (const row of canvasElement.querySelectorAll("tbody tr")) {
      await expect(row.getBoundingClientRect().height).toBeLessThan(80)
    }
  },
}

export const FlexibleColumnWidth: StoryObj = {
  name: "Flexible Column Width",
  render: function FlexibleColumnWidthStory() {
    const [owner, setOwner] = React.useState("デザイン")
    const [status, setStatus] = React.useState("doing")

    return (
      <div className="p-6">
        <DataTable>
          <DataTableTable className="min-w-[720px]">
            <DataTableHeader>
              <tr>
                <DataTableHead width="narrow">ID</DataTableHead>
                <DataTableHead width="flex">内容</DataTableHead>
                <DataTableHead width="sm">担当</DataTableHead>
                <DataTableHead width="sm">状態</DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              <DataTableRow>
                <DataTableCell width="narrow">#104</DataTableCell>
                <DataTableCell width="flex">
                  <div className="min-w-0">
                    <div className="truncate typo-label-md">
                      長い説明を持つタスクでも flex 列が残り幅を受け持つ
                    </div>
                    <div className="truncate typo-body-sm text-[var(--Text-Low-Emphasis)]">
                      固定列を増やしても本文列だけを伸縮させたい管理画面向け
                    </div>
                  </div>
                </DataTableCell>
                <DataTableInputCell width="sm" value={owner} onChange={setOwner} />
                <DataTableSelectCell
                  width="sm"
                  value={status}
                  onValueChange={setStatus}
                  options={taskStatusOptions}
                />
              </DataTableRow>
            </DataTableBody>
          </DataTableTable>
        </DataTable>
      </div>
    )
  },
}

// ─── Sticky Columns ───

export const StickyColumns: StoryObj = {
  name: "Sticky Columns (左端固定)",
  render: function StickyColumnsStory() {
    const rows = Array.from({ length: 12 }).map((_, i) => ({
      id: `row-${i + 1}`,
      name: `ユーザー ${i + 1}`,
      email: `user${i + 1}@example.com`,
      department: ["営業", "開発", "デザイン", "マーケ"][i % 4],
      country: ["JP", "US", "DE", "SG", "FR"][i % 5],
      city: ["Tokyo", "NYC", "Berlin", "Singapore", "Paris"][i % 5],
      role: ["Manager", "Lead", "Member", "Owner"][i % 4],
      joined: `2024-${String((i % 12) + 1).padStart(2, "0")}-01`,
      revenue: 100000 + i * 31337,
      orders: 3 + i,
      lastLogin: `2026-05-${String((i % 28) + 1).padStart(2, "0")}`,
    }))

    return (
      <div className="p-6">
        <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)] mb-3">
          横スクロールして左端 2 列が固定されることを確認。
          `sticky` prop を `DataTableHead` / `DataTableCell` 系に付与。
        </p>
        <DataTable>
          <DataTableTable className="min-w-[1200px]">
            <DataTableHeader>
              <tr>
                <DataTableHead sticky="left" stickyOffset={0} className="w-[140px]">
                  名前
                </DataTableHead>
                <DataTableHead sticky="left" stickyOffset={140} className="w-[200px]">
                  メールアドレス
                </DataTableHead>
                <DataTableHead>部署</DataTableHead>
                <DataTableHead>国</DataTableHead>
                <DataTableHead>都市</DataTableHead>
                <DataTableHead>役割</DataTableHead>
                <DataTableHead>入社日</DataTableHead>
                <DataTableHead>売上</DataTableHead>
                <DataTableHead>注文数</DataTableHead>
                <DataTableHead>最終ログイン</DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              <DataTableSectionRow
                label="今月参加"
                count={rows.length}
                colSpan={10}
                stickyLeft
                stickyOffset={0}
                headingSize="lg"
              />
              {rows.map((r) => (
                <DataTableRow key={r.id}>
                  <DataTableCell sticky="left" stickyOffset={0} className="w-[140px]">
                    {r.name}
                  </DataTableCell>
                  <DataTableCell sticky="left" stickyOffset={140} className="w-[200px]">
                    {r.email}
                  </DataTableCell>
                  <DataTableCell>{r.department}</DataTableCell>
                  <DataTableCell>{r.country}</DataTableCell>
                  <DataTableCell>{r.city}</DataTableCell>
                  <DataTableCell>{r.role}</DataTableCell>
                  <DataTableCell>{r.joined}</DataTableCell>
                  <DataTableNumberCell value={r.revenue} prefix="¥" />
                  <DataTableNumberCell value={r.orders} />
                  <DataTableCell>{r.lastLogin}</DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTableTable>
        </DataTable>
      </div>
    )
  },
}

// ─── Drag & Drop 並べ替え ───

export const DragAndDrop: StoryObj = {
  name: "Drag & Drop (行の並べ替え)",
  render: function DragAndDropStory() {
    const [rows, setRows] = React.useState(sampleUsers)
    const [dragIndex, setDragIndex] = React.useState<number | null>(null)
    // ドロップ先を「行と行の間」= 挿入位置(0..rows.length)で持つ。
    // 行インデックスだと最下行の“下”を指せず「一番下に移動できない」が起きるため。
    const [overPos, setOverPos] = React.useState<number | null>(null)

    const reset = () => {
      setDragIndex(null)
      setOverPos(null)
    }

    const handleDrop = () => {
      if (dragIndex !== null && overPos !== null) {
        setRows((prev) => {
          const next = [...prev]
          const [moved] = next.splice(dragIndex, 1)
          // dragIndex を抜いた分、挿入位置が後ろなら 1 つ詰める
          const insertAt = dragIndex < overPos ? overPos - 1 : overPos
          next.splice(insertAt, 0, moved)
          return next
        })
      }
      reset()
    }

    return (
      <div className="p-6">
        <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)] mb-3">
          行頭のハンドルを掴んでドラッグすると並べ替えできます。
        </p>
        <DataTable>
          <DataTableTable>
            <DataTableHeader>
              <tr>
                {/* ドラッグハンドル列。見た目上は無ラベル（axe: empty-table-header 対策）。 */}
                <DataTableHead className="w-[36px]">
                  <span className="sr-only">並べ替え</span>
                </DataTableHead>
                <DataTableHead>名前</DataTableHead>
                <DataTableHead>メールアドレス</DataTableHead>
                <DataTableHead>ステータス</DataTableHead>
              </tr>
            </DataTableHeader>
            <DataTableBody>
              {rows.map((user, index) => (
                <DataTableRow
                  key={user.id}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => {
                    e.preventDefault()
                    // カーソルが行の上半分なら「この行の前」、下半分なら「この行の後」に挿入
                    const rect = e.currentTarget.getBoundingClientRect()
                    const after = e.clientY - rect.top > rect.height / 2
                    const pos = after ? index + 1 : index
                    if (pos !== overPos) setOverPos(pos)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    handleDrop()
                  }}
                  onDragEnd={reset}
                  className={cn(
                    dragIndex === index && "opacity-40",
                    // 挿入位置インジケータ（行間の線）。最下行の“下”も表示できる。
                    dragIndex !== null && overPos === index &&
                      "shadow-[inset_0_2px_0_var(--Brand-Primary)]",
                    dragIndex !== null && index === rows.length - 1 && overPos === rows.length &&
                      "shadow-[inset_0_-2px_0_var(--Brand-Primary)]"
                  )}
                >
                  <DataTableDragHandleCell />
                  <DataTableAvatarCell src={user.avatar} title={user.name} />
                  <DataTableCell>{user.email}</DataTableCell>
                  <DataTableCell>
                    <Badge variant={statusBadgeVariant[user.status]}>
                      {statusLabel[user.status]}
                    </Badge>
                  </DataTableCell>
                </DataTableRow>
              ))}
            </DataTableBody>
          </DataTableTable>
        </DataTable>
      </div>
    )
  },
}

// ─── 固定列のオフセット自動計算（issue #359）───

export const StickyColumnsAuto: StoryObj = {
  name: "固定列（オフセット自動計算）",
  parameters: {
    docs: {
      description: {
        story:
          "左右に複数の固定列を持つ表。`sticky` を付けるだけで、表示順の先行固定列の幅（`width` enum の実 px）から " +
          "`left` / `right` が自動で決まる。`stickyOffset` の手計算は不要（明示した場合はそちらが優先される）。",
      },
    },
  },
  render: () => {
    const columns: DataTableColumn<User>[] = [
      { key: "id", header: "ID", width: "sm", sticky: "left", render: (row) => row.id },
      { key: "name", header: "名前", width: "md", sticky: "left", render: (row) => row.name },
      { key: "email", header: "メール", width: "lg", render: (row) => row.email },
      { key: "note1", header: "備考1", width: "lg", render: () => "横スクロール確認用の長い列" },
      { key: "note2", header: "備考2", width: "lg", render: () => "横スクロール確認用の長い列" },
      {
        key: "status",
        header: "ステータス",
        width: "sm",
        sticky: "right",
        render: (row) => (
          <Badge variant={statusBadgeVariant[row.status]}>{statusLabel[row.status]}</Badge>
        ),
      },
    ]
    return (
      <div className="max-w-[720px] p-4">
        <DataTable rows={sampleUsers} columns={columns} />
      </div>
    )
  },
}

// ─── 横スクロールの端の影 ───

export const ScrollEdgeShadow: StoryObj = {
  name: "横スクロールの端の影",
  parameters: {
    docs: {
      description: {
        story:
          "列が表示幅に収まらないとき、隠れた列がある側の端にだけ薄い影を出す。初期表示（サーバー描画）は影なしで、" +
          "表示後にスクロール位置を測って出す。右へスクロールすると左端にも影が出て、末尾に着くと右端の影は消える。" +
          "全部の列が見えている表には出ない。固定列（`sticky`）がある側には、固定列の影があるので重ねて出さない" +
          "（下の 2 つ目の表は左に固定列がある例）。影は装飾で読み上げず、フェードは `prefers-reduced-motion` で止まる。",
      },
    },
  },
  render: () => {
    const wide: DataTableColumn<User>[] = [
      { key: "id", header: "ID", width: "sm", render: (row) => row.id },
      { key: "name", header: "名前", width: "md", render: (row) => row.name },
      { key: "email", header: "メール", width: "lg", render: (row) => row.email },
      { key: "note1", header: "備考1", width: "lg", render: () => "横スクロール確認用の長い列" },
      { key: "note2", header: "備考2", width: "lg", render: () => "横スクロール確認用の長い列" },
    ]
    const withSticky = wide.map((column, index) => (index === 0 ? { ...column, sticky: "left" as const } : column))
    return (
      <div className="flex max-w-[560px] flex-col gap-6 p-4">
        <DataTable rows={sampleUsers.slice(0, 3)} columns={wide} />
        <DataTable rows={sampleUsers.slice(0, 3)} columns={withSticky} />
      </div>
    )
  },
}

// ─── マウスのドラッグで横送り（dragScroll）───

export const DragScroll: StoryObj = {
  name: "マウスのドラッグで横送り（dragScroll）",
  parameters: {
    docs: {
      description: {
        story:
          "`dragScroll` を付けると、幅をはみ出す表をマウスのドラッグで横へ送れる（opt-in・既定オフ）。" +
          "マウスだけ（タッチは端末のスクロールに任せる）。5px 未満の動きはクリック扱いで、ドラッグの直後の 1 回のクリックだけ無効にする" +
          "（行クリックの誤発火を防ぐ。次の押下で必ず戻す）。入力欄・ボタン・リンクの上では始めず（個別に外すなら `data-no-drag-scroll`）、" +
          "portal 経由（行メニューのドロップダウン等）のイベントは無視する。ドラッグ中は `data-dragging=\"true\"` が付く。",
      },
    },
  },
  render: () => {
    const wide: DataTableColumn<User>[] = [
      { key: "id", header: "ID", width: "sm", render: (row) => row.id },
      { key: "name", header: "名前", width: "md", render: (row) => row.name },
      { key: "email", header: "メール", width: "lg", render: (row) => row.email },
      { key: "note1", header: "備考1", width: "lg", render: () => "横スクロール確認用の長い列" },
      { key: "note2", header: "備考2", width: "lg", render: () => "横スクロール確認用の長い列" },
    ]
    return (
      <div className="flex max-w-[560px] flex-col gap-6 p-4">
        <DataTable dragScroll rows={sampleUsers.slice(0, 3)} columns={wide} onRowClick={(row) => window.alert(`行クリック: ${row.name}`)} />
      </div>
    )
  },
}

// ─── サーバーページング（issue #359）───

export const ServerPagination: StoryObj = {
  name: "サーバーページング",
  parameters: {
    docs: {
      description: {
        story:
          "`manualPagination` + `pageCount` を渡すと、表の下にページ送り UI が出る。" +
          "`rows` には現在ページ分の行だけを渡す（DataTable 側では行をスライスしない）。",
      },
    },
  },
  render: () => {
    const pageSize = 2
    const [pageIndex, setPageIndex] = React.useState(0)
    const columns: DataTableColumn<User>[] = [
      { key: "name", header: "名前", width: "md", render: (row) => row.name },
      { key: "email", header: "メール", width: "lg", render: (row) => row.email },
    ]
    const pageCount = Math.ceil(sampleUsers.length / pageSize)
    const rows = sampleUsers.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize)
    return (
      <div className="p-4">
        <DataTable
          rows={rows}
          columns={columns}
          manualPagination
          pageCount={pageCount}
          pageIndex={pageIndex}
          onPaginationChange={setPageIndex}
        />
      </div>
    )
  },
}
