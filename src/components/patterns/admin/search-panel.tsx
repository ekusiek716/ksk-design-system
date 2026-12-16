import * as React from "react"
import { cn } from "@/lib/utils"
import { isImeComposing } from "@/lib/ime"
import { useLatestRef } from "@/lib/use-latest-ref"
import { Button } from "../../ui/button"
import { useKskLabels } from "../../ui/ksk-labels"

interface SearchPanelProps extends React.ComponentProps<"div"> {
  onSearch?: () => void
  onReset?: () => void
  columns?: 2 | 3 | 4
  layout?: "grid" | "flex"
  /**
   * 検索条件の入力欄（1 行のテキスト入力）で Enter を押したら `onSearch` を呼ぶ。既定 true。
   * IME の変換を確定する Enter・`onKeyDown` で `preventDefault()` した Enter・修飾キー付きの Enter・
   * 候補リストを開いている入力欄（Combobox 等）の Enter では呼ばない。textarea・ボタン・
   * チェックボックス等の Enter も対象外。Enter で検索させたくない画面では false にする。
   *
   * `onSearch` は Enter を押したイベントの後（次のタスク）に、そのときの最新の `onSearch` で呼ぶ。
   * NumberInput のように Enter で値を確定する欄でも、確定後の条件で検索できる。
   * 入力欄側で Enter に検索を割り当てている画面（`onKeyDown` / `<form onSubmit>`）は、二重に検索しないよう
   * そちらを外すか `submitOnEnter={false}` にする。
   */
  submitOnEnter?: boolean
}

/** Enter で検索してよい入力欄か。1 行のテキスト系の input だけ（textarea・ボタン・選択系は除く） */
const ENTER_SEARCH_INPUT_TYPES = new Set(["text", "search", "email", "tel", "url", "number", "password"])

function isEnterSearchTarget(target: EventTarget): boolean {
  if (!(target instanceof HTMLInputElement)) return false
  if (!ENTER_SEARCH_INPUT_TYPES.has(target.type)) return false
  // 候補リストを開いている間の Enter は「候補を選ぶ」操作なので検索に使わない
  return target.getAttribute("aria-expanded") !== "true"
}

const colsClass = {
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "sm:grid-cols-2 lg:grid-cols-4",
}

function SearchPanel({ children, onSearch, onReset, columns = 4, layout = "grid", submitOnEnter = true, className, onKeyDown, ...props }: SearchPanelProps) {
  const defaultLabels = useKskLabels()
  const fieldsClass = layout === "flex"
    ? "flex flex-wrap items-end gap-3 [&>*]:flex [&>*]:flex-col [&>*]:min-w-[140px] [&>*]:flex-1"
    : cn("grid grid-cols-1 gap-3 items-end [&>*]:flex [&>*]:flex-col", colsClass[columns])

  // Enter の後に最新の onSearch を呼ぶための ref とタイマー（NumberInput 等、Enter の blur で値を確定する欄が
  // 親の state を更新し終えてから検索する）。unmount で取り消す
  const onSearchRef = useLatestRef(onSearch)
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  React.useEffect(() => () => clearTimeout(timerRef.current), [])

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    if (!submitOnEnter || !onSearch) return
    if (event.key !== "Enter" || event.defaultPrevented) return
    // IME の変換確定の Enter は検索ではない（issue #301 と同じ型）
    if (isImeComposing(event)) return
    if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return
    // Portal（Popover 等）の中の入力欄から React のイベントが bubble してくる場合は DOM 上の子孫だけに絞る
    if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return
    if (!isEnterSearchTarget(event.target)) return
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => onSearchRef.current?.(), 0)
  }

  return (
    <div data-slot="search-panel" className={cn("rounded-2xl bg-[var(--Surface-Primary)] border border-[var(--Border-Low-Emphasis)] p-4", className)} onKeyDown={handleKeyDown} {...props}>
      {/* 検索フィールド領域 */}
      <div className={fieldsClass}>{children}</div>
      {/* アクションボタン */}
      <div className="flex items-center justify-end gap-2 mt-3">
        {onReset && (
          <Button variant="tertiary" size="sm" onClick={onReset}>
            {defaultLabels.searchPanelReset}
          </Button>
        )}
        <Button size="sm" onClick={onSearch}>
          {/* 検索アイコン */}
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.5" /><path d="M10.5 10.5L13.5 13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          {defaultLabels.searchPanelSearch}
        </Button>
      </div>
    </div>
  )
}

export { SearchPanel }
