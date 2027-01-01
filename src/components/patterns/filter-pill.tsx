import * as React from "react"
import { cn } from "@/lib/utils"
import { getActiveElement } from "@/lib/active-element"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { formatKskLabel, useKskLabels } from "../ui/ksk-labels"

/** ピルの高さ。行内に並べる密度に合わせて選ぶ。 */
type FilterPillSize = "sm" | "md"

interface FilterPillProps {
  /** ピルに表示するラベル（例: "エリア"）。 */
  label: string
  /**
   * 適用中の値の表示テキスト。指定すると `ラベル: 値` 形式で表示し、
   * ピルが適用中（Brand 配色）になる。未指定 = 未適用。
   *
   * 「適用中かどうか」の正本はこの prop（`active` を別に持たない）。
   * 値の整形（複数選択の "渋谷 他2件" 等）は呼び出し側の責務。
   */
  value?: string
  /**
   * 適用中の値をクリアする操作。渡した場合のみ、適用中のピル内に
   * クリアボタン（×）が表示される。
   *
   * クリアボタンは Popover トリガーの**入れ子ではなく兄弟**として配置される
   * （button の入れ子は不正な HTML になるため。ListItem の secondaryAction と同じ構造）。
   * 押しても Popover は開かない。
   */
  onClear?: () => void
  /** クリアボタンの aria-label。省略時は KskLabelsProvider の `filterPillClear`（`{label}` をラベルに置換。Provider 無しは `{label}をクリア`、locale="en" で `Clear {label}`）。 */
  clearLabel?: string
  /**
   * Popover の中身。フィルタ UI は自由スロット（チェックリスト・スライダー・
   * カレンダー等、任意の ReactNode を置ける）。
   *
   * 閉じる操作は Popover 側（Esc / 外側クリック）に任せるか、
   * `open` / `onOpenChange` で制御する。
   */
  children: React.ReactNode
  /** Popover の開閉（制御モード）。未指定なら内部 state。 */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Popover の初期開閉（非制御モード）。 */
  defaultOpen?: boolean
  /**
   * Popover パネル（role="dialog"）の accessible name。
   * 省略時は KskLabelsProvider の `filterPillPanel`（`{label}` をラベルに置換。Provider 無しは `{label}のフィルタ`、locale="en" で `{label} filter`）。パネル内に見出しがある場合はそれと揃える。
   */
  panelLabel?: string
  /** Popover の寄せ。既定は `start`（トリガーの左端揃え）。 */
  align?: "start" | "center" | "end"
  /**
   * Popover パネルに渡す className（幅の上書き等）。
   * パネルは画面に入りきらないとき中で縦に送る（overflow-y-auto・issue #1077）ので、枠の外へ出る子は切れる。
   * `p-0` などで余白を外すときは、子の側でフォーカスリングの分（4px 程度）の余白を持つ。
   */
  contentClassName?: string
  /**
   * ラベルの左に出すアイコン（iconsax の size=16 相当を想定）。
   * 装飾なので aria-hidden で描画される。
   */
  icon?: React.ReactNode
  size?: FilterPillSize
  disabled?: boolean
  className?: string
}

// SSR で useLayoutEffect の警告を出さないため（alert-dialog / sheet と同じ）
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

const SIZE_CLASS: Record<FilterPillSize, string> = {
  sm: "h-[var(--Control-Height-Sm)] typo-label-xs",
  md: "h-[var(--Control-Height-Sm)] sm:h-[var(--Control-Height-Md)] typo-label-sm",
}

/**
 * FilterPill — 任意コンテンツの Popover を開くフィルタピル。適用中は
 * ピル内にクリアボタンを持つ。
 *
 * 使い分け:
 * - `FilterChip`: 押すたびに on/off が切り替わるだけの単純トグル。パネルを持たない。
 * - `DropdownFilter`: 選択肢が「単一選択のリスト」に収まるとき。
 * - `FilterPill`: パネルの中身が任意（複数選択・範囲スライダー・日付など）で、
 *   適用中の値を明示的にクリアさせたいとき。
 *
 * 構造:
 *   ルートは `<div>`（ピルの面）で、その中に Popover トリガーの `<button>` と
 *   クリアの `<button>` を**兄弟**として置く。トリガー内部にクリアを入れると
 *   button の入れ子になり不正な HTML になるため（ListItem の secondaryAction と同じ方針）。
 *
 * a11y:
 *   トリガーは `aria-expanded` / `aria-haspopup="dialog"` を部品側で持つ。
 *   クリアボタンには常に `aria-label`（既定 `{label}をクリア`）が付く。
 *   クリアするとクリアボタンが消えるので、そのとき × にフォーカスがあればトリガーへ移す。
 *   タップ領域は sm でも 32px 高 + 44px 幅相当の padding を確保する。
 *
 * @example
 * ```tsx
 * <FilterPill label="エリア" value={area ?? undefined} onClear={() => setArea(null)}>
 *   <CheckboxGroup ... />
 * </FilterPill>
 * ```
 */
function FilterPill({
  label,
  value,
  onClear,
  clearLabel,
  children,
  open,
  onOpenChange,
  defaultOpen,
  panelLabel,
  align = "start",
  contentClassName,
  icon,
  size = "md",
  disabled = false,
  className,
}: FilterPillProps) {
  const defaultLabels = useKskLabels()
  const isActive = value != null && value !== ""
  const showClear = isActive && Boolean(onClear)

  // クリアボタンは絞り込み中だけ出るので、押すとボタンごと消え、フォーカスが document.body へ落ちる。
  // × が外れる瞬間（React は DOM から外す前に ref を外す）に × にフォーカスがあったときだけ覚えておき、
  // × が消えた後、フォーカスが body にあればトリガーへ移す。押した時点では覚えないので、親が値を消さない・
  // 後で別の経路で消える、といった場合に古い印が残ってフォーカスを奪うことがない。非同期のクリアにも効く。
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const clearButtonRef = React.useRef<HTMLButtonElement | null>(null)
  const restoreFocusAfterClearRef = React.useRef(false)
  const setClearButton = React.useCallback((node: HTMLButtonElement | null) => {
    if (node) {
      // 付き直り（Activity / Suspense で隠れて戻る等）で、前の外れ方の印を持ち越さない
      clearButtonRef.current = node
      restoreFocusAfterClearRef.current = false
      return
    }
    const prev = clearButtonRef.current
    clearButtonRef.current = null
    if (prev != null && getActiveElement(prev) === prev) restoreFocusAfterClearRef.current = true
  }, [])
  useIsomorphicLayoutEffect(() => {
    if (showClear || !restoreFocusAfterClearRef.current) return
    restoreFocusAfterClearRef.current = false
    const active = getActiveElement()
    if (active == null || active === document.body || active === document.documentElement) {
      triggerRef.current?.focus()
    }
  }, [showClear])

  return (
    <div
      data-slot="filter-pill"
      data-active={isActive || undefined}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border border-[var(--Border-Low-Emphasis)] transition-colors duration-[var(--Motion-Duration-Base)]",
        isActive
          ? "border-[var(--Brand-Primary)] bg-[var(--Brand-Primary)] text-[var(--Text-on-Inverse)]"
          : "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)] text-[var(--Text-Medium-Emphasis)]",
        disabled && "cursor-not-allowed opacity-50",
        SIZE_CLASS[size],
        className,
      )}
    >
      <Popover open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            ref={triggerRef}
            type="button"
            disabled={disabled}
            aria-haspopup="dialog"
            className={cn(
              "flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-full pl-4",
              // 文脈非依存: 親の継承に頼らずボタン自身が文字色を明示する
              isActive
                ? "text-[var(--Text-on-Inverse)]"
                : "text-[var(--Text-Medium-Emphasis)]",
              showClear ? "pr-1.5" : "pr-4",
              "cursor-pointer focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
              // 選択中はピルの面が Brand-Primary でリング（Brand-600）と同色になるため 2px 離す
              isActive && "focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--Surface-Primary)]",
              "disabled:cursor-not-allowed disabled:pointer-events-none",
            )}
          >
            {icon && (
              <span aria-hidden="true" className="shrink-0 inline-flex">
                {icon}
              </span>
            )}
            <span className="truncate">{isActive ? `${label}: ${value}` : label}</span>
            <ChevronDownIcon />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align={align}
          aria-label={panelLabel ?? formatKskLabel(defaultLabels.filterPillPanel, { label })}
          className={cn("w-72", contentClassName)}
        >
          {children}
        </PopoverContent>
      </Popover>
      {showClear && (
        <button
          ref={setClearButton}
          type="button"
          disabled={disabled}
          aria-label={clearLabel ?? formatKskLabel(defaultLabels.filterPillClear, { label })}
          onClick={(event) => {
            event.stopPropagation()
            onClear?.()
          }}
          className={cn(
            // クリアは isActive のときだけ表示されるため、文字色は on-Inverse を明示
            "mr-1 flex size-7 shrink-0 items-center justify-center rounded-full text-[var(--Text-on-Inverse)]",
            "cursor-pointer transition-colors duration-[var(--Motion-Duration-Fast)]",
            "hover:bg-[var(--Text-on-Inverse)]/20",
            "focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
            // ピルの面（Brand-Primary）の上に乗るため、面と同色のリングが溶けないよう 2px 離す
            "focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--Surface-Primary)]",
            "disabled:cursor-not-allowed disabled:pointer-events-none",
          )}
        >
          <CloseIcon />
        </button>
      )}
    </div>
  )
}

function ChevronDownIcon() {
  return (
    <svg aria-hidden className="size-3 shrink-0" viewBox="0 0 12 12" fill="none">
      <path
        d="M3 4.5L6 7.5L9 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg aria-hidden className="size-3" viewBox="0 0 12 12" fill="none">
      <path
        d="M3 3L9 9M9 3L3 9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

export { FilterPill }
export type { FilterPillProps, FilterPillSize }
