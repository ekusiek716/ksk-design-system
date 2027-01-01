import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * リンク項目を消費側のルーターコンポーネントで描画するためのレンダースロット。
 *
 * 渡された props（`href` / `className` / `children` / `aria-label` / `onClick`）を
 * **そのまま**転送すること。className を落とすとフッターの配色・hover が失われ、
 * `onClick` を落とすとリンク項目の onClick が呼ばれない。AppHeader・SidebarNav の
 * `render` と同じ形で、DS 側は見た目、消費側は遷移方法を担う。
 *
 * `onClick` はリンク項目（`FooterLink`）に onClick があるときだけ渡る。
 * SNS リンク（`FooterSocialLink`）には onClick が無いので常に undefined。
 *
 * @example
 * render: (p) => <Link {...p} href={p.href!} />
 */
type FooterLinkRender = (props: {
  href?: string
  className?: string
  children: React.ReactNode
  "aria-label"?: string
  onClick?: () => void
}) => React.ReactElement

interface FooterLink {
  label: string
  href?: string
  onClick?: () => void
  /** next/link 等で描画したいときのレンダースロット。@see FooterLinkRender */
  render?: FooterLinkRender
}

interface FooterSocialLink {
  label: string
  href?: string
  icon: React.ReactNode
  /** next/link 等で描画したいときのレンダースロット。@see FooterLinkRender */
  render?: FooterLinkRender
}

interface FooterLinkGroup {
  title: string
  links: FooterLink[]
}

interface FooterProps {
  logo?: React.ReactNode
  linkGroups?: FooterLinkGroup[]
  /**
   * 決済ブランドのバッジ文字列。**既定は空**（v1.62.0 で `[]` に変更）。
   * 表示したい場合のみ明示的に渡す: `paymentIcons={["VISA", "Master", "JCB"]}`
   */
  paymentIcons?: string[]
  socialLinks?: FooterSocialLink[]
  /**
   * リンク以外の短い案内文・補足を置く枠。
   * linkGroups の**下**・socialLinks の**上**、フッター本文幅いっぱいに描画される。
   *
   * 想定する中身: 事業者表記・特商法などの短い注記、ニュースレター登録の 1 行、
   * アプリバッジなどの小さな画像。
   * 置かないもの: ナビゲーションリンク（`linkGroups`）、SNS アイコン（`socialLinks`）、
   * 著作権表記（`copyright`）。縦に長いブロックを入れるとフッターの重心が崩れる。
   */
  extra?: React.ReactNode
  copyright?: string
  className?: string
}

function renderFooterLink(
  link: { href?: string; onClick?: () => void; render?: FooterLinkRender },
  options: { className: string; children: React.ReactNode; ariaLabel?: string }
) {
  if (link.render) {
    return link.render({
      href: link.href,
      className: options.className,
      children: options.children,
      "aria-label": options.ariaLabel,
      onClick: link.onClick,
    })
  }
  if (link.href) {
    return (
      <a
        href={link.href}
        onClick={link.onClick}
        aria-label={options.ariaLabel}
        className={options.className}
      >
        {options.children}
      </a>
    )
  }
  return (
    <button
      type="button"
      onClick={link.onClick}
      aria-label={options.ariaLabel}
      className={options.className}
    >
      {options.children}
    </button>
  )
}

/**
 * リンクのまとまりの列の数（issue #1050）。768px（md）未満は 2 列（1 グループなら 1 列）、
 * 768px 以上はグループ数（最大 4）。5 つ目以降は次の行へ回る。
 * Tailwind が拾えるよう、クラス名は組み立てずに完全な文字列で並べる。
 */
function linkGroupColumnsClass(count: number) {
  if (count <= 1) return "grid-cols-1"
  if (count === 2) return "grid-cols-2"
  if (count === 3) return "grid-cols-2 md:grid-cols-3"
  return "grid-cols-2 md:grid-cols-4"
}

function Footer({
  logo,
  linkGroups = [],
  paymentIcons = [],
  socialLinks = [],
  extra,
  copyright,
  className,
}: FooterProps) {
  return (
    <footer
      data-slot="footer"
      className={cn(
        "bg-[var(--Surface-Inverse)] text-[var(--Text-on-Inverse)] w-full",
        className
      )}
    >
      <div className="max-w-5xl mx-auto px-6 py-10">
        {/* Logo */}
        {logo && <div className="mb-8">{logo}</div>}

        {/* Link groups */}
        {linkGroups.length > 0 && (
          <div
            data-slot="footer-link-groups"
            className={cn("grid gap-8 mb-8", linkGroupColumnsClass(linkGroups.length))}
          >
            {linkGroups.map((group, i) => (
              <div key={i}>
                {/* #1066: ダークは Surface-Inverse が白・Text-on-Inverse が Gray-900 に反転し、50% では 3.39:1 と AA を
                    割るので、ダークだけリンクと同じ 70% にする（ライトは変えない） */}
                <h4 className="typo-label-xs font-bold uppercase tracking-wider text-[var(--Text-on-Inverse)]/50 [.dark_&]:text-[var(--Text-on-Inverse)]/70 mb-3">
                  {group.title}
                </h4>
                <ul className="flex flex-col gap-2">
                  {group.links.map((link, j) => (
                    <li key={j}>
                      {renderFooterLink(link, {
                        className:
                          "typo-body-sm text-[var(--Text-on-Inverse)]/70 hover:text-[var(--Text-on-Inverse)] transition-colors",
                        children: link.label,
                      })}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        {/* Extra slot（リンク以外の短い案内文・補足） */}
        {extra && (
          <div className="mb-6 typo-body-sm text-[var(--Text-on-Inverse)]/70">
            {extra}
          </div>
        )}

        {/* Social links */}
        {socialLinks.length > 0 && (
          <div className="flex flex-wrap gap-3 mb-6">
            {socialLinks.map((s, i) => (
              <React.Fragment key={i}>
                {renderFooterLink(s, {
                  className:
                    "size-9 shrink-0 rounded-full bg-[var(--Object-on-Inverse)]/10 hover:bg-[var(--Object-on-Inverse)]/20 flex items-center justify-center transition-colors",
                  children: s.icon,
                  ariaLabel: s.label,
                })}
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Payment icons */}
        {paymentIcons.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-6">
            {paymentIcons.map((p, i) => (
              <span
                key={i}
                // #1066: ダークの札（白に Gray-900 を 10%）の上では 60% の文字が 4.34:1 と AA を割るので、ダークだけ 70%
                className="px-2 py-1 rounded bg-[var(--Object-on-Inverse)]/10 text-[var(--Text-on-Inverse)]/60 [.dark_&]:text-[var(--Text-on-Inverse)]/70 typo-label-xs"
              >
                {p}
              </span>
            ))}
          </div>
        )}

        {/* Copyright */}
        {copyright && (
          <p className="typo-body-xs text-[var(--Text-on-Inverse)]/60 border-t border-[var(--Object-on-Inverse)]/10 pt-4">
            {copyright}
          </p>
        )}
      </div>
    </footer>
  )
}

export { Footer }
export type { FooterProps, FooterLinkGroup, FooterLink, FooterSocialLink, FooterLinkRender }
