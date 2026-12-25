import { cn } from "@/lib/utils"

export interface CategoryNavItem {
  /** カテゴリ名 */
  name: string
  /** リンクURL */
  href?: string
  /** アイコン画像URL */
  imageUrl: string
  /** アイコンの代替テキスト */
  imageAlt?: string
  /**
   * 選択中フラグ。色に加えて読み上げにも伝える（issue #1042）:
   * - リンクの項目（href）: 選択中は `aria-current="page"`（BottomTabBar と同じ）
   * - ボタンの項目（href なし）: `aria-pressed`。**ボタンの項目のどれか 1 つにでも isSelected を渡すと、
   *   ボタンの項目すべてに `aria-pressed` を付ける**（渡していない項目は `"false"`）。選んでいない項目で
   *   isSelected を省いても、同じ列の中で「押されたトグル」と「ただのボタン」が混ざって読まれないようにするため。
   *   どのボタンの項目にも渡さない列（単なる操作の並び）には付けない。リンクの項目の isSelected は
   *   `aria-current` だけに使い、ボタンの項目の aria-pressed には関わらない。
   */
  isSelected?: boolean
  /** クリックハンドラ */
  onClick?: () => void
  /**
   * 項目の読み上げ名（例: `"かご、17 点"`）。省略時は表示している name がそのまま読まれる。
   * 件数など画面に無い情報を足すときに使い、表示している name を先頭に含める（見えている名前で音声操作できるように）。
   */
  ariaLabel?: string
}

export interface CategoryNavProps {
  /** カテゴリリスト */
  items: CategoryNavItem[]
  /** 追加クラス */
  className?: string
  /**
   * 列の読み上げ名（例: `"カテゴリ"`）。渡すと列が `role="group"` になり、この名前で読まれる。
   * 見出しがあるときは代わりに `aria-labelledby` でその id を指す。どちらも省略時は従来どおり（role なし）。
   */
  "aria-label"?: string
  /** 列の名前になる見出しの id。渡すと列が `role="group"` になる（`aria-label` を参照） */
  "aria-labelledby"?: string
}

/**
 * CategoryIconStrip — カテゴリアイコンフィルター行
 *
 * 商品一覧・検索結果ページ上部に設置するコンパクトなカテゴリフィルター。
 * 小さな円アイコン（40px）＋ラベルを横スクロールで並べる。
 *
 * CategoryScroll との違い:
 * - セクションタイトルなし（フィルターとして使用）
 * - アイコンが小さい（40px）
 * - isSelected で選択状態を持てる（色に加えて aria-current / aria-pressed で読み上げにも伝える。issue #1042）
 *
 * 名前は 56px の幅で折り返し、行数では切らない（長い名前は項目が縦に伸びる。issue #1042）。
 *
 * ### 使用例
 * ```tsx
 * <CategoryIconStrip
 *   items={[
 *     { name: "バースデー", imageUrl: "/cat1.jpg", isSelected: true, onClick: () => setFilter("birthday") },
 *     { name: "記念日", imageUrl: "/cat2.jpg", onClick: () => setFilter("anniversary") },
 *   ]}
 * />
 * ```
 */
function CategoryNav({
  items,
  className,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
}: CategoryNavProps) {
  // 役割の無い div に付けた名前は読まれないので、名前を渡されたときだけ group にする
  const named = Boolean(ariaLabel || ariaLabelledby)
  // ボタンの項目のどれか 1 つにでも isSelected を渡した列は「選ぶための列」。ボタンの項目すべてに aria-pressed を付ける。
  // リンクの項目の選択は aria-current で伝えるので数えない（リンクの列に置いた「もっと見る」等のボタンをトグルにしない）
  const selectable = items.some((item) => !item.href && item.isSelected !== undefined)
  return (
    <div
      data-slot="category-nav"
      role={named ? "group" : undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      className={cn(
        "flex gap-3 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
    >
      {items.map((item, i) => {
        const isInteractive = !!item.href || !!item.onClick

        if (item.href) {
          return (
            <a
              key={i}
              href={item.href}
              // 選択中を色だけでなく読み上げにも伝える（issue #1042。BottomTabBar と同じ aria-current="page"）
              aria-current={item.isSelected ? "page" : undefined}
              aria-label={item.ariaLabel}
              className={cn(
                "flex shrink-0 flex-col items-center gap-1 rounded-lg p-1 transition-colors",
                isInteractive && "hover:bg-[var(--Surface-Secondary)]",
                item.isSelected && "bg-[var(--Surface-Accent-Primary-Light)]"
              )}
            >
              <div
                className={cn(
                  "size-10 overflow-hidden rounded-full border border-[var(--Border-Low-Emphasis)]",
                  item.isSelected
                    ? "border-[var(--Brand-Primary)]"
                    : "border-[var(--Border-Low-Emphasis)]"
                )}
              >
                {/* item.name は隣接する <span> に可視テキストとして既出のため、既定 alt は
                    空にして読み上げの重複を避ける（axe: image-redundant-alt）。
                    通常の写真と異なる追加情報がある場合のみ item.imageAlt で明示する。 */}
                <img
                  src={item.imageUrl}
                  alt={item.imageAlt ?? ""}
                  className="size-full object-cover"
                  loading="lazy"
                />
              </div>
              <span
                className={cn(
                  "w-14 text-center typo-body-xs leading-tight break-words",
                  item.isSelected
                    ? "text-[var(--Text-Accent-Primary)]"
                    : "text-[var(--Text-High-Emphasis)]"
                )}
              >
                {item.name}
              </span>
            </a>
          )
        }

        return (
          <button
            key={i}
            type="button"
            onClick={item.onClick}
            // 選択中を色だけでなく読み上げにも伝える（issue #1042）。選ぶための列でだけ付ける（selectable の説明を参照）
            aria-pressed={selectable ? item.isSelected === true : undefined}
            aria-label={item.ariaLabel}
            className={cn(
              "flex shrink-0 flex-col items-center gap-1 rounded-lg p-1 transition-colors",
              isInteractive && "hover:bg-[var(--Surface-Secondary)]",
              item.isSelected && "bg-[var(--Surface-Accent-Primary-Light)]"
            )}
          >
            <div
              className={cn(
                "size-10 overflow-hidden rounded-full border border-[var(--Border-Low-Emphasis)]",
                item.isSelected
                  ? "border-[var(--Brand-Primary)]"
                  : "border-[var(--Border-Low-Emphasis)]"
              )}
            >
              <img
                src={item.imageUrl}
                alt={item.imageAlt ?? ""}
                className="size-full object-cover"
                loading="lazy"
              />
            </div>
            <span
              className={cn(
                "w-14 text-center typo-body-xs leading-tight break-words",
                item.isSelected
                  ? "text-[var(--Text-Accent-Primary)]"
                  : "text-[var(--Text-High-Emphasis)]"
              )}
            >
              {item.name}
            </span>
          </button>
        )
      })}
      <div className="w-2 shrink-0" aria-hidden="true" />
    </div>
  )
}

export { CategoryNav }
