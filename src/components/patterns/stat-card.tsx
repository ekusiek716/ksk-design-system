import * as React from "react"
import { cn } from "@/lib/utils"

type StatCardVariant = "default" | "success" | "caution" | "info" | "accent"

interface StatCardProps extends Omit<React.ComponentProps<"div">, "onClick"> {
  label: string
  value: string | number
  unit?: string
  trend?: { value: number; label?: string }
  icon?: React.ReactNode
  /**
   * カードのカラーバリアント。
   * - "default"  : 標準（白背景・低強調ボーダー）
   * - "success"  : 緑系（成功・達成指標）
   * - "caution"  : 赤系（注意・危険指標）
   * - "info"     : 青系（情報・参考指標）
   * - "accent"   : ブランド色（主要KPI）
   * @default "default"
   */
  variant?: StatCardVariant
  /**
   * Interactive モード: true にすると card が実 `<button>` として描画される。
   * - ネイティブ button のフォーカスリング・キーボード操作（Enter/Space）を自動付与
   * - hover で軽い陰り、cursor-pointer、active:scale
   *
   * onClick だけ渡しても interactive=true 扱いする。
   */
  interactive?: boolean
  onClick?: React.MouseEventHandler<HTMLDivElement>
  /**
   * 影の強さ（issue #689）。既定 md（従来どおり）。Card / 面の中に並べる StatCard は `none` にする
   * （composition.json の cardHierarchy: 面の中の面は影なし）。`!shadow-none` で消さない。
   */
  elevation?: "none" | "sm" | "md"
}

const ELEVATION_CLASS = {
  none: "",
  sm: "shadow-[var(--shadow-sm)]",
  md: "shadow-[var(--shadow-md)]",
} as const

const variantStyles: Record<StatCardVariant, { card: string; icon: string; hoverBg: string }> = {
  default:  {
    card: "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)]",
    icon: "text-[var(--Object-Medium-Emphasis)]",
    hoverBg: "hover:bg-[var(--Surface-Secondary)]",
  },
  success:  {
    card: "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Success)]",
    icon: "text-[var(--Object-Success)]",
    hoverBg: "hover:brightness-[0.98]",
  },
  caution:  {
    card: "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Caution)]",
    icon: "text-[var(--Object-Caution)]",
    hoverBg: "hover:brightness-[0.98]",
  },
  info:     {
    card: "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Info)]",
    icon: "text-[var(--Text-Info)]",
    hoverBg: "hover:brightness-[0.98]",
  },
  accent:   {
    card: "border-[var(--Brand-Primary)]/20 bg-[var(--Surface-Accent-Primary-Light)]",
    icon: "text-[var(--Object-Accent-Primary)]",
    hoverBg: "hover:brightness-[0.98]",
  },
}

/**
 * StatCard — KPI / メトリクス表示用の小さなカード。
 *
 * - `label` + `value` (+ optional `unit`, `trend`, `icon`) でデータ部を表現
 * - `variant` で色 (default / success / caution / info / accent)
 * - `interactive` (または `onClick`) でボタン化 — タップでナビゲートする
 *   ホーム画面のメトリクスタイル等に最適
 */
function StatCard({
  className,
  label,
  value,
  unit,
  trend,
  icon,
  variant = "default",
  interactive,
  onClick,
  elevation = "md",
  ...props
}: StatCardProps) {
  const styles = variantStyles[variant]
  const isInteractive = interactive ?? !!onClick
  // interactive 時は実 <button> を描画する（role=button の div + 手動
  // keydown による Enter/Space 再実装は、フォーカスリング・タップ領域・
  // Space のページスクロール抑止をすべて自前で正しく持つ必要があり漏れやすい。
  // 非 interactive 時は従来どおり素の div。issue #461。
  const Comp = (isInteractive ? "button" : "div") as React.ElementType

  return (
    <Comp
      type={isInteractive ? "button" : undefined}
      data-slot="stat-card"
      data-variant={variant}
      data-interactive={isInteractive || undefined}
      data-elevation={elevation}
      onClick={isInteractive ? onClick : undefined}
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-[var(--Border-Low-Emphasis)] p-4 text-left",
        ELEVATION_CLASS[elevation],
        styles.card,
        isInteractive && [
          "w-full appearance-none cursor-pointer transition-all",
          styles.hoverBg,
          "active:scale-[0.98]",
          "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--Focus-High-Emphasis)] focus-visible:ring-offset-2",
        ],
        className,
      )}
      {...props}
    >
      <div className="flex items-center justify-between">
        <span data-slot="stat-card-label" className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">
          {label}
        </span>
        {icon && (
          <span className={styles.icon}>{icon}</span>
        )}
      </div>
      {/* 値は数字と記号だけで折り返す位置が無い（「¥3,000,000」など）。2 列に並べた幅 360px の画面では
          カードの枠の外へはみ出していたので、値の行の幅（@container）が 9.5rem 未満の狭いカードだけ
          値を一段小さく（typo-heading-xl）する。数字の途中では割らず、広いカードの文字サイズは変えない。
          @container を Root でなくこの行に付けるのは、Root に付けると中身の幅で決まる置き場所
          （幅の指定が無い flex の行など）でカードが余白だけの幅に潰れるため。 */}
      <div className="@container flex items-baseline gap-1">
        <span data-slot="stat-card-value" className="typo-heading-2xl @max-[9.5rem]:typo-heading-xl text-[var(--Text-High-Emphasis)]">
          {value}
        </span>
        {unit && (
          <span data-slot="stat-card-unit" className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">
            {unit}
          </span>
        )}
      </div>
      {trend && (
        <div
          data-slot="stat-card-trend"
          className={cn(
            "typo-body-sm flex items-center gap-1",
            trend.value >= 0
              ? "text-[var(--Text-Success)]"
              : "text-[var(--Text-Caution)]"
          )}
        >
          <span>
            {trend.value >= 0 ? "+" : ""}
            {trend.value}%
          </span>
          {trend.label && (
            <span className="text-[var(--Text-Low-Emphasis)]">
              {trend.label}
            </span>
          )}
        </div>
      )}
    </Comp>
  )
}

export { StatCard }
export type { StatCardProps, StatCardVariant }
