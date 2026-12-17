import * as React from "react"
import type { Meta, StoryObj } from "@storybook/react"
import { expect } from "storybook/test"
import { ArrowLeft2, ArrowRight2, Box, Category, People, Setting2, ShoppingCart } from "iconsax-reactjs"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { SectionHeader } from "@/components/patterns/section-header"
import { SidebarNav, type SidebarNavItem } from "@/components/patterns/sidebar-nav"
import { AdminShell } from "./admin-shell"

const meta: Meta<typeof AdminShell> = {
  title: "Shells/AdminShell",
  component: AdminShell,
  tags: ["autodocs"],
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component: [
          "管理画面の骨組み。sidebar / header は slot なので、合成の規範は本ストーリーが示す（#253 / #254）。",
          "",
          "- サイドバーは頭からつま先まで 1 枚のパネル。ロゴ行の下罫線 / フッター行の上罫線は入れず、分離は余白が担う。罫線はサイドバー右端の縦線とヘッダー下の横線の 2 本だけにする。",
          "- サイドバーの開閉トリガーは SidebarHeader の右端に置く（コンテンツヘッダー左端に置かない）。折りたたみ時はアイコンレール内に残す。",
          "- フッターのアバターはイニシャルを円の 44% 目安に（32px 円 = `typo-label-md` の 14px）。",
          "- シェルヘッダーにページタイトルを複製しない。パンくず・グローバル操作を置き、置くものが無ければ header を省略する。",
          '- ヘッダーと本文は同じ `Container size="fluid"`（gutter 24px）で左の面が揃う。片方だけ padding を上書きしない。',
          "- サイドナビ項目は 44px（`h-11`）。44×44 は本 DS のポリシー（WCAG 2.5.5 Target Size (Enhanced) = AAA 相当。AA の最小要件は 2.5.8 の 24×24）。",
          "- サイドバー slot の最上位は `flex grow flex-col` にする。フッターは `mt-auto` で下端に落ちる。`h-full` は Radix ScrollArea の viewport ラッパー（height:auto）に対して解決されず効かないので使わない。",
        ].join("\n"),
      },
    },
  },
}
export default meta
type Story = StoryObj<typeof AdminShell>

const NAV_ITEMS: SidebarNavItem[] = [
  { label: "ダッシュボード", icon: <Category size={20} />, href: "#main-content" },
  { label: "注文管理", icon: <ShoppingCart size={20} />, href: "#main-content", isActive: true, badgeCount: 3 },
  { label: "商品管理", icon: <Box size={20} />, href: "#main-content" },
  { label: "顧客管理", icon: <People size={20} />, href: "#main-content" },
  { label: "設定", icon: <Setting2 size={20} />, href: "#main-content" },
]

interface SidebarContentProps {
  collapsed: boolean
  onToggle: () => void
}

const SidebarContent = ({ collapsed, onToggle }: SidebarContentProps) => (
  // slot 直下は grow + flex-col。shell 側が ScrollArea の viewport ラッパーを
  // min-h-full の縦 flex に矯正しているので、フッターの mt-auto が下端で効く
  <div className="flex grow flex-col">
    {/* ロゴ行はコンテンツヘッダーと同じ 64px。下罫線は入れない（#253-1） */}
    <div
      className={
        collapsed
          ? "flex h-16 shrink-0 items-center justify-center px-2"
          : "flex h-16 shrink-0 items-center justify-between gap-2 px-3"
      }
    >
      {!collapsed && (
        <span className="typo-label-md text-[var(--Text-High-Emphasis)]">KSK Admin</span>
      )}
      {/* 開閉トリガーはサイドバー側に置き、折りたたみ時もレール内に残す（#253-2）。44px */}
      <Button
        variant="ghost"
        size="icon-xl"
        aria-label={collapsed ? "サイドバーを開く" : "サイドバーを折りたたむ"}
        aria-expanded={!collapsed}
        onClick={onToggle}
        className="text-[var(--Text-Medium-Emphasis)]"
      >
        {collapsed ? <ArrowRight2 size={20} /> : <ArrowLeft2 size={20} />}
      </Button>
    </div>

    <div className={collapsed ? "flex flex-col gap-1 px-2" : "flex flex-col gap-1 px-3"}>
      {!collapsed && (
        <div className="px-3 py-2 typo-label-xs uppercase tracking-wider text-[var(--Text-Low-Emphasis)]">
          メニュー
        </div>
      )}
      {/* 行の高さ 44px・選択中の面・aria-current は SidebarNav が持つ（#254-4 / #611） */}
      <SidebarNav items={NAV_ITEMS} collapsed={collapsed} />
    </div>

    {/* フッターにも上罫線を入れない（#254-1）。分離は余白が担う */}
    <div
      className={
        collapsed
          ? "mt-auto flex shrink-0 items-center justify-center px-2 py-4"
          : "mt-auto flex shrink-0 items-center gap-3 px-6 py-4"
      }
    >
      <Avatar className="size-8">
        {/*
          イニシャルは円の 44%（32px × 0.44 ≒ 14px = typo-label-md）（#253-3）。
          AvatarFallback の既定は typo-label-sm(12px = 37%)。cn() が typo-* を
          classGroup として認識するため（#257）、通常の className 上書きで確実に勝つ。
        */}
        <AvatarFallback className="typo-label-md">KO</AvatarFallback>
      </Avatar>
      {!collapsed && (
        <div className="min-w-0">
          <p className="truncate typo-label-sm text-[var(--Text-High-Emphasis)]">高尾 由季</p>
          <p className="truncate typo-body-xs text-[var(--Text-Medium-Emphasis)]">
            manager@example.com
          </p>
        </div>
      )}
    </div>
  </div>
)

// ヘッダーにはページタイトルを複製せず、現在地（パンくず）と全体操作を置く（#254-2）
const HeaderContent = () => (
  <div className="flex w-full items-center justify-between gap-4">
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href="#main-content">運営</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>注文管理</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
    <Button variant="secondary" size="sm">
      エクスポート
    </Button>
  </div>
)

/** 開閉状態は利用側が持つ。折りたたみ時は w-16 のアイコンレールにする。 */
const CollapsibleAdminShell = ({
  withHeader = true,
  description,
}: {
  withHeader?: boolean
  description: string
}) => {
  const [collapsed, setCollapsed] = React.useState(false)

  return (
    <AdminShell
      sidebarWidth={collapsed ? "w-16" : "w-64"}
      sidebar={<SidebarContent collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} />}
      header={withHeader ? <HeaderContent /> : undefined}
    >
      {/* ページ名の正はここ 1 か所だけ。ヘッダーと同じ Container gutter で左の面が揃う（#254-3） */}
      <SectionHeader title="注文一覧" description={description} />
    </AdminShell>
  )
}

export const Default: Story = {
  render: () => <CollapsibleAdminShell description="ページタイトルは本文側で 1 回だけ配置する。" />,
}

/** header に置くものが無ければヘッダーバー自体を省略してよい（#254-2）。 */
export const WithoutHeader: Story = {
  render: () => (
    <CollapsibleAdminShell
      withHeader={false}
      description="グローバル操作もパンくずも無い画面では header を渡さない。"
    />
  ),
}

/**
 * lg（1024px）未満のモバイルドロワー（issue #705）。`mobileDrawer` でヘッダー左端にメニューボタンを出し、
 * 左からの Sheet に同じ `sidebar` を開く。ナビ項目（リンク / SidebarNav の項目）を押すと閉じる
 * （`closeMobileDrawerOnNavigate` を true にした例。既定は false）。lg 以上の見た目は Default と同じ。
 * 狭い幅（Storybook の viewport をスマホ）で確認する。
 */
export const MobileDrawer: Story = {
  render: () => (
    <AdminShell
      mobileDrawer
      closeMobileDrawerOnNavigate
      sidebar={<SidebarContent collapsed={false} onToggle={() => {}} />}
      header={<HeaderContent />}
    >
      <SectionHeader title="注文一覧" description="狭い幅ではヘッダーのメニューボタンからナビを開く。" />
    </AdminShell>
  ),
}

/**
 * アプリ内で全画面に重ねて出す管理画面（issue #724）。`safeAreaTop` でヘッダー（と lg 以上のサイドバー）の上に
 * 上端の safe-area を空け、帯はそれぞれの面の色になる。高さは `className="h-full"`。外枠は fixed と重ね順だけにし、
 * safe-area と背景を書かない。ここでは --Safe-Area-Inset-Top を 24px に固定して確認する。
 */
export const SafeAreaTopOverlay: Story = {
  tags: ["interaction-demo"],
  render: () => (
    <div className="h-[480px]" style={{ "--Safe-Area-Inset-Top": "24px" } as React.CSSProperties}>
      <AdminShell
        className="h-full"
        safeAreaTop
        mobileDrawer
        sidebar={<SidebarContent collapsed={false} onToggle={() => {}} />}
        header={<HeaderContent />}
      >
        <SectionHeader title="注文一覧" description="上端の帯はヘッダーの面の色になる。" />
      </AdminShell>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const header = canvasElement.querySelector<HTMLElement>('[data-slot="admin-header"]')!
    await expect(getComputedStyle(header).paddingTop).toBe("24px")
    // 下線込みで従来の 64px + 安全領域
    await expect(Math.round(header.getBoundingClientRect().height)).toBe(64 + 24)
    const shell = canvasElement.querySelector<HTMLElement>('[data-slot="admin-shell"]')!
    await expect(Math.round(shell.getBoundingClientRect().height)).toBe(480)
  },
}

/**
 * overlay（issue #737）: アプリ内で全画面に重ねる。`fixed inset-0 z-[var(--Z-Overlay)] h-full` は DS が持つので（Sheet / Dialog の overlay と同じ層。後に開いたものが暗転ごと上に出る。背景の inert は重ねる側が付ける）
 * className で書かない。ここでは transform した枠（fixed の基準になる）の中で確認する。
 */
export const Overlay: Story = {
  tags: ["interaction-demo"],
  render: () => (
    <div className="relative h-[480px]" style={{ transform: "translateZ(0)", "--Safe-Area-Inset-Top": "24px" } as React.CSSProperties}>
      <AdminShell
        overlay
        safeAreaTop
        sidebar={<SidebarContent collapsed={false} onToggle={() => {}} />}
        header={<HeaderContent />}
      >
        <SectionHeader title="注文一覧" description="アプリの上に全画面で重ねる。" />
      </AdminShell>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const shell = canvasElement.querySelector<HTMLElement>('[data-slot="admin-shell"]')!
    await expect(getComputedStyle(shell).position).toBe("fixed")
    await expect(Math.round(shell.getBoundingClientRect().height)).toBe(480)
    await expect(getComputedStyle(shell).zIndex).toBe("50")
  },
}
