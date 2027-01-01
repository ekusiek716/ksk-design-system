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

// 増減の補足ラベル（trend.label）。状態色の地（success / caution / info）と accent の面（ダークは Brand-900）の上では、
// ダークの Text-Low（白 48%）が地へ合成されて 3.6〜4.5:1 と AA を割るため、ダークだけ Text-Medium にする
// （ライトは Text-Low でも 7:1 以上あるので変えない）。scripts/check-contrast.mjs がこの指定を確かめる。
const TREND_LABEL_ON_STATUS = "text-[var(--Text-Low-Emphasis)] [.dark_&]:text-[var(--Text-Medium-Emphasis)]"

const variantStyles: Record<StatCardVariant, { card: string; icon: string; hoverBg: string; trendLabel: string }> = {
  default:  {
    card: "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)]",
    icon: "text-[var(--Object-Medium-Emphasis)]",
    hoverBg: "hover:bg-[var(--Surface-Secondary)]",
    trendLabel: "text-[var(--Text-Low-Emphasis)]",
  },
  success:  {
    card: "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Success)]",
    icon: "text-[var(--Object-Success)]",
    hoverBg: "hover:brightness-[0.98]",
    trendLabel: TREND_LABEL_ON_STATUS,
  },
  caution:  {
    card: "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Caution)]",
    icon: "text-[var(--Object-Caution)]",
    hoverBg: "hover:brightness-[0.98]",
    trendLabel: TREND_LABEL_ON_STATUS,
  },
  info:     {
    card: "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Info)]",
    icon: "text-[var(--Text-Info)]",
    hoverBg: "hover:brightness-[0.98]",
    trendLabel: TREND_LABEL_ON_STATUS,
  },
  accent:   {
    card: "border-[var(--Brand-Primary)]/20 bg-[var(--Surface-Accent-Primary-Light)]",
    icon: "text-[var(--Object-Accent-Primary)]",
    hoverBg: "hover:brightness-[0.98]",
    // #1066: ダークの面は Brand-900 で、Text-Low（白 48%）は 3.65:1 と AA を割るので、状態色と同じくダークだけ Text-Medium
    trendLabel: TREND_LABEL_ON_STATUS,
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
          "w-full appearance-none cursor-pointer ksk-press-weak",
          styles.hoverBg,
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
          9.5rem は「¥3,000,000」を typo-heading-2xl で出すのに要る幅（実測 146.9px）に少し余裕を足した値。
          rem なのでブラウザの文字サイズ設定に連動する（typo-* は --Product-Type-Unit が既定の 1px だと連動しない）。
          @container を付けた要素は中身の幅が外へ伝わらないため、幅の指定が無い置き場所（flex の子・
          inline-block の中など）ではカードがラベルの幅まで縮み、値がはみ出してしまう。そこで同じセルに
          見えない寸法用の写し（疑似要素の文字なので DOM のテキストにも読み上げにも出ない）を重ね、
          カードの幅をこれまでどおり値（typo-heading-2xl）＋単位の幅まで広げる。
          仕様: 判定はカードの幅だけで、値の長さは見ない（CSS では測れない）。狭いカードでは「12人」の
          ような短い値も一段小さくなり、幅が中身で決まる置き場所では値の右に少し空きが出る。 */}
      <div className="grid grid-cols-[minmax(0,1fr)]">
        <span
          aria-hidden="true"
          data-value={String(value)}
          data-unit={unit}
          className={cn(
            "invisible col-start-1 row-start-1 flex h-0 items-baseline gap-1 overflow-hidden",
            "before:typo-heading-2xl before:content-[attr(data-value)]",
            unit && "after:typo-body-sm after:content-[attr(data-unit)]",
          )}
        />
        <div className="@container col-start-1 row-start-1 flex items-baseline gap-1">
          <span data-slot="stat-card-value" className="typo-heading-2xl @max-[9.5rem]:typo-heading-xl text-[var(--Text-High-Emphasis)]">
            {value}
          </span>
          {unit && (
            <span data-slot="stat-card-unit" className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">
              {unit}
            </span>
          )}
        </div>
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
            <span className={styles.trendLabel}>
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
