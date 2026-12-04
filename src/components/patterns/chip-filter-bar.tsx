import * as React from "react"
import { cn } from "@/lib/utils"
import { formatKskLabel, useKskLabels, useKskLocale } from "../ui/ksk-labels"

interface ChipFilterBarProps {
  children: React.ReactNode
  /** 検索結果件数。指定すると children の下に件数テキストを表示する */
  resultCount?: number
  /**
   * 件数テキストのフォーマッタ。未指定時は KskLabelsProvider の `chipFilterBarResultCount`（`{count}` を件数に置換。Provider 無しは `"{n}件"`、locale="en" で `"{n} results"`。数値は ja は ja-JP / en は en-US で桁区切り）。
   * 英語の単複（1 result / 2 results）まで出し分けたい消費側はここに関数を渡して差し替える。
   */
  resultCountLabel?: (n: number) => string
  /**
   * true でバー全体（チップ行と件数テキスト）をスクロール時に上部固定する。背景を敷いて下のリストの
   * 透けを防ぐ。固定位置は `stickyOffset` で調整する。
   *
   * `position: sticky` は根の要素（`data-slot="chip-filter-bar"`）に付く（issue #807。v2.22.0 までは
   * 子のチップ行に付いていたため、件数行ぶんしか貼り付かず流れていた）。貼り付く範囲は
   * **呼び出し側の親ブロック**の内側なので、その親が下の一覧全体を含む高さを持つこと
   * （スクロール枠の直下や、一覧と同じ親の中に置く）。
   * sticky 時は外側の `className` が背景を持つ要素に付くため、`px-*` を渡すと背景が狭まる。
   * 左右余白は `gutter` / `contentClassName` で付ける。
   */
  sticky?: boolean
  /**
   * sticky 時の `top` オフセット（px）。固定ヘッダー等の高さ分だけ相殺したい場合に指定する。
   * @default 0
   */
  stickyOffset?: number
  /**
   * true で自前の overflow/padding ラッパーを付けず children のみ返す。
   * 外側の 1 つのスクロール行に他の要素（view セレクタ等）と並べて横スクロールを
   * 共有させたい場合に使う（二重スクロールコンテナの回避）。
   */
  bare?: boolean
  /**
   * 内側（チップ列と件数テキスト）の左右余白（issue #667）。`Container` の gutter と同じ語彙
   * （`tight` = 16px / `default` = 24px / `fluid` = 画面幅で 16〜28px。`fluid` は `Container gutter="fluid"`
   * と同じ `--Container-Gutter-Fluid` を読むので本文と左端がそろう。issue #711）。外側（sticky の背景）は
   * 全幅のまま、チップと件数だけが余白の内側に収まる。横スクロールの始点・終点も余白ぶん内側になる。
   * @default "none"
   */
  gutter?: "none" | "tight" | "default" | "fluid"
  /**
   * 内側（チップ列 div と件数 p の両方）に付ける className（issue #667）。`gutter` の語彙に無い
   * 余白（consumer 独自のページ余白変数 `px-[var(--page-px)]` 等）を渡すときに使う。
   * 外側の `className` と違い、sticky の背景を狭めない。`bare` のときは無視される。
   */
  contentClassName?: string
  className?: string
}

const GUTTER_CLASS = {
  none: "",
  tight: "px-4",
  default: "px-6",
  fluid: "px-[var(--Container-Gutter-Fluid,clamp(1rem,4vw,1.75rem))]",
} as const

/**
 * ChipFilterBar — Chip を横スクロール表示するフィルターバーパターン。
 * belle-todo の FilterBar（Chips.tsx 107-134行）を移植。
 *
 * DS 既存の `commerce/FilterBar`（filters/sortOptions 統合型）とは別 API・別用途。
 * 本コンポーネントは children に任意の Chip 群を渡すシンプルな横スクロールラッパー。
 *
 * 選択中のチップの見た目は既定で primary ボタンと同じ Brand 色の塗り。同じ画面に primary ボタンがある
 * 絞り込みでは、チップ側に `selectedAppearance="subtle"`（淡い面 + 枠。`Button variant="secondary-switch"`
 * と同じ）を渡す（ctaHierarchy: 目立つ塗りは主な操作 1 つだけ・issue #858）。
 */
function ChipFilterBar({
  children,
  resultCount,
  resultCountLabel: resultCountLabelProp,
  sticky = false,
  stickyOffset = 0,
  bare = false,
  gutter = "none",
  contentClassName,
  className,
}: ChipFilterBarProps) {
  const defaultLabels = useKskLabels()
  const locale = useKskLocale() ?? "ja"
  // ロケールを明示する（SSR 環境とブラウザでロケールが異なると hydration mismatch になるため）
  const resultCountLabel =
    resultCountLabelProp ??
    ((n: number) =>
      formatKskLabel(defaultLabels.chipFilterBarResultCount, {
        count: n.toLocaleString(locale === "en" ? "en-US" : "ja-JP"),
      }))
  if (bare) return <>{children}</>
  const innerClassName = cn(GUTTER_CLASS[gutter], contentClassName)

  return (
    <div
      data-slot="chip-filter-bar"
      // sticky は根（この div）に付ける（issue #807）。子のチップ行に付けると、貼り付く範囲が
      // この div（件数行ぶんの高さしか無い）に限られ、少しスクロールすると一緒に流れてしまう。
      // 背景・上下余白も根に持たせ、件数行も背景の内側に収める。
      className={cn(sticky && "sticky z-[var(--Z-Sticky)] bg-[var(--Surface-Primary)] py-2", className)}
      style={sticky ? { top: stickyOffset } : undefined}
    >
      <div
        className={cn(
          // min-h-11 + items-center は Chip の 44px 当たり判定を守るために必須。
          // Chip は見た目の高さ(28/32/36px)を保ったまま透明な before 擬似要素で
          // タップ領域を 44px に広げているが、overflow-x-auto は仕様上
          // overflow-y も auto に落ちる（visible にはできない）ため、行の高さが
          // チップの実高のままだと擬似要素の上下がクリップされて当たり判定が戻ってしまう。
          // 行自体を 44px 確保し、チップは中央寄せにして見た目を変えずに収める。
          // items-center を外すと flex の stretch でチップ自体が 44px に伸びるので注意。
          "flex min-h-11 items-center gap-2 overflow-x-auto scrollbar-hide"
        )}
      >
        {innerClassName ? (
          // 余白は背景を持つ行（スクロールコンテナ）ではなく、その内側のラッパーに付ける（issue #667）。
          // スクロールコンテナ自身の右 padding はスクロール末尾で効かないブラウザがあるため、
          // 中身ぶんの幅（w-max）を持つラッパーの padding にする。min-w-full で短いときも左余白を保つ。
          // 余白を指定しないときはラッパーを足さない（従来と同じ DOM）。
          <div
            data-slot="chip-filter-bar-content"
            className={cn("flex w-max min-w-full shrink-0 items-center gap-2", innerClassName)}
          >
            {children}
          </div>
        ) : (
          children
        )}
      </div>
      {resultCount !== undefined && (
        <p className={cn("mt-2 typo-label-xs text-[var(--Text-Low-Emphasis)]", innerClassName)}>
          {resultCountLabel(resultCount)}
        </p>
      )}
    </div>
  )
}

export { ChipFilterBar }
export type { ChipFilterBarProps }
