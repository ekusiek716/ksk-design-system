import { Chip } from "@/components/patterns/chip"
// 公開する型宣言に @/ を残さない（dist/types は consumer から @/ を解決できない）ので型だけ相対で読む
import type { ChipSelectedAppearance } from "./chip"
import { cn } from "@/lib/utils"

export interface FilterChipProps {
  /** チップに表示するラベル */
  label: string
  /** active 時に "ラベル: 値" 形式で併記する値 (任意) */
  value?: string
  /** 絞り込み中（強調表示）か */
  isActive?: boolean
  /** クリック時のコールバック。active なときも呼ばれる（再タップで off にしたい場合は外側で判断）。 */
  onClick: () => void
  /**
   * 絞り込み中（`isActive`）の見た目（issue #858）。`"primary"`（既定）は Brand 色の塗り + 白文字、
   * `"subtle"` は `Button variant="secondary-switch"` と同じ淡い面 + ブランド文字 + 枠。
   * primary ボタンと同じ画面に並べるときは `"subtle"`（ctaHierarchy: 目立つ塗りは主な操作 1 つだけ）。
   */
  selectedAppearance?: ChipSelectedAppearance
  className?: string
}

/**
 * FilterChip — FilterBar の中で使う「絞り込み中かどうか」をトグルするチップ。
 *
 * - 非 active: outline スタイル、label のみ
 * - active: filled (Brand 色。`selectedAppearance="subtle"` なら淡い面 + 枠)、`value` 指定時は "ラベル: 値"
 * - 再タップ時は親が onClick で off に戻す想定（onRemove は廃止 — `◯` と `×` が
 *   視覚的に混乱するためフィードバックを受け統一）
 *
 * @example
 * <FilterChip label="エリア" value="渋谷" isActive onClick={clearAreaFilter} />
 *
 * isActive を切り替えても同じ `<button>` を保つ（key を isActive に紐付けない）。
 * そのためキーボードで押した直後もフォーカスが残り、aria-pressed の変化が
 * そのまま支援技術に伝わる。Chip は selected を props から毎回描くだけで
 * 状態を持たないので、作り直さなくても見た目は正しく切り替わる（issue #784）。
 */
export function FilterChip({ label, value, isActive, onClick, selectedAppearance = "primary", className }: FilterChipProps) {
  return (
    <Chip
      size="lg"
      selected={!!isActive}
      selectedAppearance={selectedAppearance}
      // subtle は絞り込み中・解除中とも outline の枠を持たせる（切り替えで幅が 2px 動かない）
      variant={isActive && selectedAppearance === "primary" ? "filled" : "outline"}
      onClick={onClick}
      className={cn("flex-shrink-0", className)}
    >
      {isActive && value ? `${label}: ${value}` : label}
    </Chip>
  )
}
