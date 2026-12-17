import type { Meta, StoryObj } from "@storybook/react"
import * as React from "react"
import { Home2, Notification, Setting2, TaskSquare, User } from "iconsax-reactjs"
import { expect } from "storybook/test"
import { MobileTabBar } from "./mobile-tab-bar"
import { Input } from "../../ui/input"
import { FormField } from "../form-field"

const meta: Meta<typeof MobileTabBar> = {
  title: "Components/MobileTabBar",
  component: MobileTabBar,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
}
export default meta
type Story = StoryObj<typeof MobileTabBar>

type TabKey = "home" | "tasks" | "notifications" | "profile" | "settings"

const TABS = [
  { key: "home" as const, label: "ホーム", Icon: Home2 },
  { key: "tasks" as const, label: "タスク", Icon: TaskSquare },
  { key: "notifications" as const, label: "通知", Icon: Notification },
  { key: "profile" as const, label: "プロフィール", Icon: User },
  { key: "settings" as const, label: "設定", Icon: Setting2 },
]

// ─── 基本形（addAction なし） ─────────────────────────────────────────────────

export const Default: Story = {
  render: () => {
    const [active, setActive] = React.useState<TabKey>("home")
    return (
      <div className="relative w-full min-h-screen flex flex-col items-center justify-center bg-[var(--Surface-Secondary)]">
        <p className="text-[var(--Text-High-Emphasis)] typo-heading-xl">現在のタブ: {active}</p>
        <p className="text-[var(--Text-Low-Emphasis)] typo-body-md mt-2">iconsax Linear / Bulk が選択状態に応じて自動切替</p>
        <MobileTabBar tabs={TABS.slice(0, 4)} activeTab={active} onSelect={setActive} />
      </div>
    )
  },
}

// ─── addAction 付き（中央 CTA） ────────────────────────────────────────────────

export const WithAddAction: Story = {
  name: "With addAction (center CTA)",
  render: () => {
    const [active, setActive] = React.useState<TabKey>("tasks")
    const [count, setCount] = React.useState(0)
    return (
      <div className="relative w-full min-h-screen flex flex-col items-center justify-center bg-[var(--Surface-Secondary)]">
        <p className="text-[var(--Text-High-Emphasis)] typo-heading-xl">現在のタブ: {active}</p>
        <p className="text-[var(--Text-Low-Emphasis)] typo-body-md mt-2">作成タップ回数: {count}</p>
        <MobileTabBar
          tabs={[TABS[0], TABS[1], TABS[3], TABS[4]]}
          activeTab={active}
          onSelect={setActive}
          addAction={{ label: "作成", ariaLabel: "新規作成", onClick: () => setCount((c) => c + 1) }}
        />
      </div>
    )
  },
}

// ─── floatingPosition 併用（左寄せ + FAB は別コンポーネントで併置） ───────────────

export const FloatingPositionLeft: Story = {
  name: "floatingPosition='left' passthrough",
  render: () => {
    const [active, setActive] = React.useState<TabKey>("home")
    return (
      <div className="relative w-full min-h-screen flex flex-col items-center justify-center bg-[var(--Surface-Secondary)]">
        <p className="text-[var(--Text-High-Emphasis)] typo-heading-xl">左寄せフロート</p>
        <p className="text-[var(--Text-Low-Emphasis)] typo-body-md mt-2">
          floatingPosition は BottomTabBar へパススルーされる
        </p>
        <MobileTabBar
          tabs={TABS.slice(0, 3)}
          activeTab={active}
          onSelect={setActive}
          floatingPosition="left"
        />
      </div>
    )
  },
}

// ─── 消費プロダクトのカスタマイズ（issue #471） ──────────────────────────────

/**
 * 5 アイテム + 56px の中央アクション。
 *
 * `!important` も `:has()` も `span:first-child` も使わず、公開 CSS 変数
 * （`--Nav-*`）の上書きだけで作る。ここではデモのためスコープを親要素に
 * 限定しているが、実プロダクトでは `:root` に置く:
 *
 * ```css
 * :root {
 *   --Nav-Pill-Min-Height: 4.5rem;
 *   --Nav-Center-Action-Size: 3.5rem;
 *   --Nav-Center-Action-Radius: 1.25rem;
 *   --Nav-Center-Action-Surface: var(--Brand-Primary);
 *   --Nav-Center-Action-Shadow: 0 8px 24px rgb(0 0 0 / 0.18);
 *   --Nav-Selected-Surface: var(--Surface-Accent-Primary-Light);
 *   --Nav-Selected-Shadow: none;
 * }
 * ```
 */
export const ProductCustomization: Story = {
  render: () => {
    const [active, setActive] = React.useState<TabKey>("home")
    return (
      <div
        className={[
          "relative w-full min-h-screen flex flex-col items-center justify-center gap-2",
          "bg-[var(--Surface-Secondary)]",
          // 寸法
          "[--Nav-Pill-Min-Height:4.5rem]",
          "[--Nav-Pill-Padding-X:0.75rem]",
          "[--Nav-Center-Action-Size:3.5rem]",
          "[--Nav-Center-Action-Radius:1.25rem]",
          // 面（宣言したときだけ DS 既定を置き換える）
          "[--Nav-Center-Action-Surface:var(--Brand-Primary)]",
          "[--Nav-Center-Action-Shadow:0_8px_24px_rgb(0_0_0/0.18)]",
          "[--Nav-Selected-Surface:var(--Surface-Accent-Primary-Light)]",
          "[--Nav-Selected-Shadow:none]",
        ].join(" ")}
      >
        <p className="text-[var(--Text-High-Emphasis)] typo-heading-xl">現在のタブ: {active}</p>
        <p className="text-[var(--Text-Low-Emphasis)] typo-body-md text-center max-w-[22rem]">
          5 アイテム + 56px 角丸中央アクション。DS の内部マークアップを
          <code>!important</code> で叩かず、<code>--Nav-*</code> の上書きだけで実装している。
        </p>
        <MobileTabBar
          tabs={TABS}
          activeTab={active}
          onSelect={setActive}
          addAction={{ label: "作成", onClick: () => {} }}
        />
      </div>
    )
  },
}

// ─── 広告バナーぶん持ち上げる（issue #681） ─────────────────────────────────────

/**
 * `bottomOffsetExtra` で画面下の広告バナー（AdMob 等）の高さぶんタブバーを持ち上げる。
 * `keyboardBehavior` は BottomTabBar へ素通し（既定 "hide"）。
 */
export const WithBottomOffsetExtra: Story = {
  render: function Render() {
    const [active, setActive] = React.useState<TabKey>("home")
    return (
      <div className="relative w-full min-h-screen flex flex-col items-center justify-center bg-[var(--Surface-Secondary)]">
        <p className="text-[var(--Text-High-Emphasis)] typo-heading-xl">現在のタブ: {active}</p>
        <MobileTabBar
          tabs={TABS.slice(0, 4)}
          activeTab={active}
          onSelect={setActive}
          keyboardBehavior="lift"
          bottomOffsetExtra="50px"
        />
        <div className="fixed inset-x-0 bottom-0 flex h-[50px] items-center justify-center border-t border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Tertiary)] typo-label-sm text-[var(--Text-Medium-Emphasis)]">
          広告バナー（50px）
        </div>
      </div>
    )
  },
}

// ─── タブの高さ・ラベルの縦位置（issue #699） ─────────────────────────────────

/**
 * タブを 48px に固定し、ラベルを 2px 持ち上げる。DS の内部の目印に CSS を当てず、
 * 公開変数 `--Nav-Item-Height` / `--Nav-Item-Label-Offset-Y` だけで組む。
 * アイコン領域は `shrink-0` なので、タブを低くしてもアイコン（28px）は潰れない。
 *
 * ```css
 * :root {
 *   --Nav-Item-Height: 48px;
 *   --Nav-Item-Label-Offset-Y: -2px;
 * }
 * ```
 */
export const FixedItemHeight: Story = {
  tags: ["interaction-demo"],
  render: function Render() {
    const [active, setActive] = React.useState<TabKey>("home")
    return (
      <div className="relative w-full min-h-screen flex flex-col items-center justify-center bg-[var(--Surface-Secondary)] [--Nav-Item-Height:48px] [--Nav-Item-Label-Offset-Y:-2px] [--Nav-Item-Gap:0px] [--Nav-Pill-Min-Height:64px]">
        <p className="text-[var(--Text-High-Emphasis)] typo-heading-xl">現在のタブ: {active}</p>
        <MobileTabBar
          tabs={TABS}
          activeTab={active}
          onSelect={setActive}
          addAction={{ label: "作成", onClick: () => {} }}
          // テストの実行幅（デスクトップ幅）でも寸法を測れるように出し続ける
          showOnDesktop
        />
      </div>
    )
  },
  play: async ({ canvasElement }) => {
    const items = canvasElement.querySelectorAll<HTMLElement>('[data-slot="bottom-nav-item"]')
    await expect(items.length).toBeGreaterThan(0)
    for (const item of items) {
      await expect(Math.round(item.getBoundingClientRect().height)).toBe(48)
      const icon = item.querySelector<HTMLElement>('[data-slot="bottom-nav-item-icon"]')!
      // h-7 = 28px が保たれる（shrink-0）
      await expect(Math.round(icon.getBoundingClientRect().height)).toBe(28)
      const label = item.querySelector<HTMLElement>('[data-slot="bottom-nav-item-label"]')!
      await expect(getComputedStyle(label).top).toBe("-2px")
    }
  },
}

// ─── 入力中は隠す（issue #700） ───────────────────────────────────────────────

/**
 * `keyboardBehavior="hide"`（既定）は、キーボード検知（visualViewport の縮み /
 * `html[data-kb-open]`）に加えて、ソフトキーボードが出る端末（`(pointer: coarse) and (hover: none)`）でテキスト入力欄に
 * フォーカスがある間もタブバーを隠す。visualViewport が縮む前の iOS Safari や、
 * 縮まない Android でもキーボードの上にナビが重ならない。
 * consumer が `html:has(input:focus) [data-slot="bottom-nav-pill"]` の CSS を足す必要は無い。
 * マウス主体の PC ではフォーカスだけでは隠さない（このストーリーはスマホ / タッチ
 * エミュレーションで確認する）。
 */
export const HideWhileTyping: Story = {
  render: function Render() {
    const [active, setActive] = React.useState<TabKey>("home")
    return (
      <div className="relative w-full min-h-screen flex flex-col items-center gap-4 px-6 pt-10 bg-[var(--Surface-Secondary)]">
        <FormField label="メモ" className="w-full max-w-sm">
          <Input placeholder="入力するとタブバーが隠れる" />
        </FormField>
        <MobileTabBar tabs={TABS.slice(0, 4)} activeTab={active} onSelect={setActive} />
      </div>
    )
  },
}
