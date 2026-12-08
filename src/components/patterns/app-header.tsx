import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * nav 項目を消費側のルーターコンポーネントで描画するためのレンダースロット。
 *
 * 渡された props（`href` / `className` / `children` / `onClick`）を
 * **そのまま**転送すること。className を落とすとアクティブ色・hover が失われる。
 * Button の `asChild` と同じ思想で、DS 側は見た目、消費側は遷移方法を担う。
 *
 * 現在地の `aria-current` は props に含まれない。項目の `isActive` を見て
 * 呼び出し側で付けること（DS が描く `<a>` / `<button>` には DS が付ける）。
 *
 * @example
 * render: (p) => <Link href={p.href!} className={p.className}>{p.children}</Link>
 */
type AppHeaderNavRender = (props: {
  href?: string
  className?: string
  children: React.ReactNode
  onClick?: () => void
}) => React.ReactElement

interface AppHeaderNavItem {
  label: string
  /**
   * 指定時は `<a href>` として描画する。省略時（onClick だけ）は `<button type="button">`。
   * 空文字も省略と同じ扱い。
   */
  href?: string
  onClick?: () => void
  /**
   * 現在地。文字色は className として `render` にも渡る。
   * `data-active` と `aria-current="page"` は DS が描く `<a>` / `<button>` にだけ付き、
   * `render` の props には含まれないので、render を使う場合は呼び出し側で
   * `aria-current={isActive ? "page" : undefined}` を付けること。
   */
  isActive?: boolean
  /** next/link 等で描画したいときのレンダースロット。@see AppHeaderNavRender */
  render?: AppHeaderNavRender
}

interface AppHeaderProps {
  /**
   * レイアウト:
   * - `default`（既定）: `leading` + `title` + `trailing` の 3 カラム
   * - `logo`: 左にロゴ、右に actions（top page 想定）
   * - `logo-center`: ロゴ中央（checkout / minimal flow 想定）
   * - `back`: 左に戻るボタン、中央タイトル、右 actions（sub page）
   * - `back-search`: 左に戻るボタン、中央に検索 slot、右 actions
   */
  layout?: "default" | "logo" | "logo-center" | "back" | "back-search"
  /** 左端スロット（戻るボタン、ハンバーガー等） */
  leading?: React.ReactNode
  /** ロゴ要素（layout="logo" / "logo-center" で使用） */
  logo?: React.ReactNode
  /** 中央タイトル（layout="default" / "back" で使用） */
  title?: React.ReactNode
  /** サブタイトル（タイトルの下に表示） */
  subtitle?: React.ReactNode
  /** 中央スロット（layout="back-search" で使用） */
  centerSlot?: React.ReactNode
  /** 右端スロット（アクションボタン群） */
  trailing?: React.ReactNode
  /** 旧 prop 名（trailing と等価）。互換用 */
  rightSlot?: React.ReactNode
  /**
   * PC 用インラインナビ。`@[768px]` 以上で表示される。
   * SP では非表示（ハンバーガー → MenuDrawer 経由を想定）。
   */
  nav?: AppHeaderNavItem[]
  /** ヘッダー下部に追加で出すスロット（タブ・ブレッドクラム等） */
  bottomSlot?: React.ReactNode
  /** 固定ヘッダー（スクロールに追従しない） */
  sticky?: boolean
  /** 下線ボーダー */
  bordered?: boolean
  /**
   * 外観バリアント:
   * - "default"     : 通常（Surface-Primary 背景 + ボーダー）
   * - "glass"       : Liquid Glass（コンテンツに重ねる半透明）
   * - "transparent" : 完全透明（スクロール連動で背景を切り替えるときの初期状態）
   */
  variant?: "default" | "glass" | "transparent"
  className?: string
}

/**
 * AppHeader — アプリ汎用ヘッダー。
 *
 * 5 つの layout モード × 3 つの visual variant の組み合わせで、
 * SP / PC で別実装が必要だったヘッダーを 1 コンポーネントに統合する。
 *
 * SP/PC の切り替え（PC 用 inline nav の表示）は、`<header>` 自身に宣言した
 * `@container` の幅で決まる。利用側で `@container` の親を用意する必要は無い。
 * `sticky` を使うときは、AppHeader を高さがヘッダーと同じ要素（`<div>` 等）で
 * 包まないこと。sticky は親の箱の中でしか貼り付かないため、包むとスクロールで
 * ヘッダーごと流れてしまう。ページ（layout）の直下に置く。
 * MobileAppShell 等のシェルの header スロットに入れる場合は、上に残す役目を
 * シェルが持つので AppHeader の `sticky` は不要。
 *
 * @example
 * // サブページ（戻る + タイトル）
 * <AppHeader layout="back" leading={<BackButton />} title="設定" />
 *
 * @example
 * // トップ（ロゴ + PC 用 inline nav）
 * <AppHeader
 *   layout="logo"
 *   logo={<Logo />}
 *   nav={[{label: "求人", href: "/jobs"}, {label: "企業", href: "/companies"}]}
 *   trailing={<UserMenu />}
 * />
 */
function AppHeader({
  layout = "default",
  leading,
  logo,
  title,
  subtitle,
  centerSlot,
  trailing,
  rightSlot,
  nav,
  bottomSlot,
  sticky = false,
  bordered = true,
  variant = "default",
  className,
}: AppHeaderProps) {
  const isGlass = variant === "glass"
  const isTransparent = variant === "transparent"
  const right = trailing ?? rightSlot

  const renderCenter = () => {
    if (layout === "back-search" && centerSlot) {
      return <div className="flex-1 min-w-0">{centerSlot}</div>
    }
    if (layout === "logo-center") {
      return (
        <div className="flex-1 flex justify-center min-w-0">
          {logo}
        </div>
      )
    }
    if (layout === "logo") {
      return (
        <>
          <div className="shrink-0">{logo}</div>
          {/* PC: inline ナビを並べる */}
          {nav && nav.length > 0 && (
            <nav className="hidden @[768px]:flex items-center gap-4 ml-6">
              {nav.map((item) => {
                const navClassName = cn(
                  "typo-label-md text-[var(--Text-Medium-Emphasis)] hover:text-[var(--Text-High-Emphasis)] transition-colors",
                  item.isActive && "text-[var(--Brand-Primary)]"
                )
                if (item.render) {
                  return (
                    <React.Fragment key={item.label}>
                      {item.render({
                        href: item.href,
                        className: navClassName,
                        children: item.label,
                        onClick: item.onClick,
                      })}
                    </React.Fragment>
                  )
                }
                const itemProps = {
                  onClick: item.onClick,
                  "data-active": item.isActive || undefined,
                  // 現在地は色だけでなく読み上げにも伝える（SidebarNav / BottomTabBar と同じ）
                  "aria-current": item.isActive ? ("page" as const) : undefined,
                  className: navClassName,
                }
                // href の無い <a> は Tab で止まらず Enter でも押せないので、
                // onClick だけの項目は Footer・SidebarNav と同じく <button> で描く
                if (!item.href) {
                  return (
                    <button key={item.label} type="button" {...itemProps}>
                      {item.label}
                    </button>
                  )
                }
                return (
                  <a key={item.label} href={item.href} {...itemProps}>
                    {item.label}
                  </a>
                )
              })}
            </nav>
          )}
          <div className="flex-1" />
        </>
      )
    }
    // default / back: 中央にタイトル
    return (
      <div className="flex-1 flex flex-col justify-center min-w-0">
        {title && (
          typeof title === "string"
            ? <span className="typo-heading-sm text-[var(--Text-High-Emphasis)] truncate">{title}</span>
            : title
        )}
        {subtitle && (
          typeof subtitle === "string"
            ? <span className="typo-body-xs text-[var(--Text-Medium-Emphasis)] truncate">{subtitle}</span>
            : subtitle
        )}
      </div>
    )
  }

  return (
    <header
      data-slot="app-header"
      data-variant={variant}
      data-layout={layout}
      className={cn(
        "@container",
        // Sticky
        sticky && "sticky top-0 z-[var(--Z-Nav)]",
        className
      )}
    >
      <div
        className={cn(
          "flex items-center gap-2 h-14 px-4",
          isGlass && "glass",
          !isGlass && !isTransparent && "bg-[var(--Surface-Primary)]",
          bordered && !isGlass && !isTransparent && "border-b border-[var(--Border-Low-Emphasis)]",
          bordered && isGlass && "border-b border-[rgba(255,255,255,0.25)]",
        )}
      >
        {leading && (
          <div className="flex items-center shrink-0">{leading}</div>
        )}
        {renderCenter()}
        {right && (
          <div className="flex items-center gap-1 shrink-0">{right}</div>
        )}
      </div>
      {bottomSlot && (
        <div
          className={cn(
            !isGlass && !isTransparent && "bg-[var(--Surface-Primary)]",
            bordered && "border-b border-[var(--Border-Low-Emphasis)]",
          )}
        >
          {bottomSlot}
        </div>
      )}
    </header>
  )
}

export { AppHeader }
export type { AppHeaderProps, AppHeaderNavItem, AppHeaderNavRender }
