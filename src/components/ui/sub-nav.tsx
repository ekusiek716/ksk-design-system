import * as React from "react"
import { cn } from "@/lib/utils"

interface SubNavItem {
  label: string
  value: string
  badge?: number
  /** ホバー/長押し時の補足。title と aria-describedby に反映する。 */
  description?: string
  /** description の短い別名。description がある場合は description を優先。 */
  title?: string
}

interface SubNavProps {
  items: SubNavItem[]
  value: string
  onChange: (value: string) => void
  variant?: "underline" | "chip"
  /** スクロール時に上部に固定 */
  sticky?: boolean
  className?: string
}

function SubNav({
  items,
  value,
  onChange,
  variant = "underline",
  sticky = false,
  className,
}: SubNavProps) {
  const activeRef = React.useRef<HTMLButtonElement>(null)
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const navId = React.useId()

  // アクティブ項目を中央にスクロール。
  // 位置は画面上の矩形で測る。offsetLeft はスクロールする箱ではなく位置の基準（offsetParent。
  // relative の Sheet / Card や body）からの距離なので、箱の左にある余白・サイドバーの幅ぶん
  // 右へずれ、狭い箱では選んだ項目が見えない位置まで流れていた。
  React.useEffect(() => {
    const el = activeRef.current
    const container = scrollRef.current
    if (!el || !container) return
    const elRect = el.getBoundingClientRect()
    const containerRect = container.getBoundingClientRect()
    // 矩形は親の transform（Dialog の開くアニメーションの scale 等）を含み、clientLeft / clientWidth /
    // scrollLeft は含まない。矩形の差を拡大率で割り戻してスクロールの座標にそろえる。
    const scale = container.offsetWidth ? containerRect.width / container.offsetWidth : 1
    const elCenter = (elRect.left - containerRect.left) / scale + elRect.width / scale / 2
    const containerCenter = container.clientLeft + container.clientWidth / 2
    container.scrollTo({ left: container.scrollLeft + elCenter - containerCenter, behavior: "smooth" })
  }, [value])

  if (variant === "chip") {
    return (
      <div
        data-slot="sub-nav"
        data-variant="chip"
        ref={scrollRef}
        className={cn(
          // relative: タブの中の読み上げ用の隠し文字（sr-only は absolute）の基準をこの箱にして、
          // 箱のスクロールで切る。static だと基準が外になり、右の方のタブの隠し文字でスマホのページ
          // 全体が横にずれた（issue #1098）。sticky のときは下の sticky が勝つ（sticky も基準になる）
          "relative flex gap-2 overflow-x-auto scrollbar-hide px-1 py-3",
          sticky && "sticky top-0 z-[var(--Z-Sticky)] bg-[var(--Surface-Primary)]",
          className
        )}
        role="tablist"
      >
        {items.map((item) => {
          const isActive = item.value === value
          const description = item.description ?? item.title
          const descriptionId = description ? `${navId}-${item.value}-description` : undefined
          return (
            <button
              key={item.value}
              ref={isActive ? activeRef : undefined}
              role="tab"
              aria-selected={isActive}
              aria-describedby={descriptionId}
              title={description}
              onClick={() => onChange(item.value)}
              className={cn(
                "flex items-center gap-1.5 shrink-0 px-3.5 py-1.5 rounded-full border border-transparent typo-label-md transition-colors",
                isActive
                  ? "bg-[var(--Brand-Primary)] border-[var(--Brand-Primary)] text-[var(--Text-on-Inverse)]"
                  : "border-transparent bg-[var(--Surface-Tertiary)] text-[var(--Text-Medium-Emphasis)] hover:bg-[var(--Surface-Quaternary)] hover:text-[var(--Text-High-Emphasis)]"
              )}
            >
              {item.label}
              {item.badge !== undefined && (
                <span className={cn(
                  "inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full typo-label-xs",
                  isActive
                    ? "bg-[color-mix(in_srgb,var(--Text-on-Inverse)_30%,transparent)] text-[var(--Text-on-Inverse)]"
                    : "bg-[var(--Brand-Primary)] text-[var(--Text-on-Inverse)]"
                )}>
                  {item.badge}
                </span>
              )}
              {description && (
                <span id={descriptionId} className="sr-only">
                  {description}
                </span>
              )}
            </button>
          )
        })}
      </div>
    )
  }

  // underline variant
  return (
    <div
      data-slot="sub-nav"
      data-variant="underline"
      className={cn(
        "border-b border-[var(--Border-Low-Emphasis)]",
        sticky && "sticky top-0 z-[var(--Z-Sticky)] bg-[var(--Surface-Primary)]",
        className
      )}
    >
      {/* relative: タブの中の隠し文字（sr-only）の基準をこの箱にして、箱のスクロールで切る（issue #1098）。
          外の div が sticky でも、基準が箱の外になると切られない */}
      <div
        ref={scrollRef}
        className="relative flex overflow-x-auto scrollbar-hide px-1"
        role="tablist"
      >
        {items.map((item) => {
          const isActive = item.value === value
          const description = item.description ?? item.title
          const descriptionId = description ? `${navId}-${item.value}-description` : undefined
          return (
            <button
              key={item.value}
              ref={isActive ? activeRef : undefined}
              role="tab"
              aria-selected={isActive}
              aria-describedby={descriptionId}
              title={description}
              onClick={() => onChange(item.value)}
              className={cn(
                "flex items-center gap-1.5 shrink-0 px-4 py-3 typo-label-md transition-colors border-b-[3px] -mb-px",
                isActive
                  ? "border-[var(--Brand-Primary)] text-[var(--Brand-Primary)]"
                  : "border-transparent text-[var(--Text-Medium-Emphasis)] hover:text-[var(--Text-High-Emphasis)]"
              )}
            >
              {item.label}
              {item.badge !== undefined && (
                <span className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full typo-label-xs bg-[var(--Brand-Primary)] text-[var(--Text-on-Inverse)]">
                  {item.badge}
                </span>
              )}
              {description && (
                <span id={descriptionId} className="sr-only">
                  {description}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export { SubNav }
export type { SubNavProps, SubNavItem }
