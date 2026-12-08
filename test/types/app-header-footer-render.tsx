/**
 * AppHeader の nav / Footer のリンクの render スロットに props を足しても、
 * 既存の書き方が型で壊れないこと（tsc -p tsconfig.type-tests.json で検査）。
 */
import * as React from "react"
import { AppHeader, type AppHeaderNavRender } from "../../src/components/patterns/app-header"
import { Footer, type FooterLinkRender } from "../../src/components/patterns/footer"

function RouterLink(props: React.ComponentProps<"a">) {
  return <a {...props} />
}

// 1. 従来の書き方（一部の props だけを使う）
const legacyHeader: AppHeaderNavRender = (p) => (
  <a href={p.href} className={p.className} onClick={p.onClick}>
    {p.children}
  </a>
)

// 2. 引数の型を自分で狭く書いた関数（足した props を知らない）も代入できる
function narrowHeaderRender(p: {
  href?: string
  className?: string
  children: React.ReactNode
  onClick?: () => void
}) {
  return <a href={p.href} className={p.className}>{p.children}</a>
}
function narrowFooterRender(p: {
  href?: string
  className?: string
  children: React.ReactNode
  "aria-label"?: string
}) {
  return <a href={p.href} className={p.className} aria-label={p["aria-label"]}>{p.children}</a>
}

// 3. そのまま転送する書き方（SidebarNav と同じ）
const spreadHeader: AppHeaderNavRender = (p) => <RouterLink {...p} href={p.href!} />
const spreadFooter: FooterLinkRender = (p) => <RouterLink {...p} href={p.href!} />

// 足した props の型
const currentCheck: AppHeaderNavRender = (p) => {
  const current: "page" | undefined = p["aria-current"]
  const active: true | undefined = p["data-active"]
  return <a aria-current={current} data-active={active}>{p.children}</a>
}
const footerClick: FooterLinkRender = (p) => {
  const onClick: (() => void) | undefined = p.onClick
  return <a onClick={onClick}>{p.children}</a>
}

export const header = (
  <AppHeader
    layout="logo"
    nav={[
      { label: "a", href: "/a", render: legacyHeader },
      { label: "b", href: "/b", render: narrowHeaderRender },
      { label: "c", href: "/c", render: spreadHeader },
      { label: "d", href: "/d", isActive: true, render: currentCheck },
    ]}
  />
)

export const footer = (
  <Footer
    linkGroups={[
      {
        title: "g",
        links: [
          { label: "a", href: "/a", render: narrowFooterRender },
          { label: "b", href: "/b", onClick: () => {}, render: spreadFooter },
          { label: "c", href: "/c", render: footerClick },
        ],
      },
    ]}
    socialLinks={[{ label: "x", href: "/x", icon: null, render: narrowFooterRender }]}
  />
)
