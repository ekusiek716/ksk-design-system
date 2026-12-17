/**
 * @file Banner のストーリー
 * @description フィードバックバナーコンポーネント。4つのバリアント（info / success / warning / caution）にタイトルと説明を表示
 */
import type { Meta, StoryObj } from "@storybook/react"
import { expect, fn, userEvent, within } from "storybook/test"
import { Banner } from "./banner"
import { Button } from "../ui/button"

const meta: Meta<typeof Banner> = {
  title: "Components/Banner",
  component: Banner,
  argTypes: {
    variant: {
      control: "select",
      options: ["info", "success", "warning", "caution"],
    },
  },
}
export default meta

type Story = StoryObj<typeof Banner>

export const Info: Story = {
  args: {
    variant: "info",
    title: "お知らせ",
    description: "システムメンテナンスを 2026/4/10 に実施予定です。",
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5" /><path d="M10 9V14M10 6V6.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
    ),
  },
}

export const Success: Story = {
  args: {
    variant: "success",
    title: "保存完了",
    description: "プロジェクトの設定が正常に保存されました。",
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5" /><path d="M7 10L9.5 12.5L13.5 7.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
    ),
  },
}

export const Warning: Story = {
  args: {
    variant: "warning",
    title: "注意",
    description: "ストレージの使用量が上限の80%に達しています。",
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 3L18 17H2L10 3Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M10 8V12M10 14V14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
    ),
  },
}

export const Caution: Story = {
  args: {
    variant: "caution",
    title: "エラー",
    description: "データの取得に失敗しました。しばらくしてからお試しください。",
    icon: (
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5" /><path d="M7 7L13 13M13 7L7 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
    ),
  },
}

export const WithAction: Story = {
  render: () => (
    <Banner
      variant="info"
      title="新機能のお知らせ"
      description="ダッシュボードにダークモードが追加されました。"
      icon={
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.5" /><path d="M10 9V14M10 6V6.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      }
      action={<Button variant="ghost" size="sm">詳細を見る</Button>}
    />
  ),
}

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <Banner variant="info" title="Info バナー" description="情報メッセージです。" />
      <Banner variant="success" title="Success バナー" description="成功メッセージです。" />
      <Banner variant="warning" title="Warning バナー" description="警告メッセージです。" />
      <Banner variant="caution" title="Caution バナー" description="エラーメッセージです。" />
    </div>
  ),
}

/** density="compact"（issue #683）: 狭い場所・積み重ねるお知らせ向けに余白を詰める。 */
export const Compact: Story = {
  render: () => (
    <div className="flex w-full max-w-md flex-col gap-2">
      <Banner density="compact" variant="info" title="メールアドレスを登録しましょう" description="ログインできなくなったときに復元できます" />
      <Banner density="compact" variant="warning" description="サンプルデータを表示しています" />
    </div>
  ),
}

/** layout="bar"（issue #683）: 画面上端に敷く全幅の帯。角丸なし・下線のみ。 */
export const Bar: Story = {
  render: () => (
    <div className="w-full max-w-md border border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)]">
      <Banner layout="bar" density="compact" variant="warning" description="サンプルモードです。入力した内容は保存されません" />
      <div className="p-4 typo-body-sm text-[var(--Text-Medium-Emphasis)]">画面の本文</div>
    </div>
  ),
}

/** onDismiss（issue #735）: 右端の閉じるボタン。読み上げ名は dismissLabel（既定は KskLabels の close）。 */
export const Dismissible: Story = {
  tags: ["interaction-demo"],
  args: { onDismiss: fn() },
  render: (args) => (
    <div className="flex w-full max-w-md flex-col gap-3">
      <Banner variant="info" density="compact" description="新しいお知らせがあります" onDismiss={args.onDismiss} />
      <Banner variant="warning" title="保存できませんでした" description="通信状態を確認してください" onDismiss={args.onDismiss} dismissLabel="お知らせを閉じる" />
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "閉じる" }))
    await expect(args.onDismiss).toHaveBeenCalledTimes(1)
    await userEvent.click(canvas.getByRole("button", { name: "お知らせを閉じる" }))
    await expect(args.onDismiss).toHaveBeenCalledTimes(2)
    // onDismiss が無ければ出さない
  },
}

/**
 * live（issue #740）: 読み上げの割り込み方。既定は variant から決まる
 * （warning / caution = role="alert" で割り込む、info / success = role="status" で待つ）。
 * 画面を開いたときから出ている静的な説明は live="off"（role なし）。
 */
export const LiveRegions: Story = {
  tags: ["interaction-demo"],
  render: () => (
    <div className="flex w-full max-w-md flex-col gap-3">
      <Banner data-testid="info" variant="info" density="compact" description="サンプルデータを表示しています" />
      <Banner data-testid="warning" variant="warning" density="compact" description="保存できませんでした" />
      <Banner data-testid="off" variant="caution" density="compact" live="off" description="この画面の内容は 24 時間で消えます" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const role = (id: string) => canvasElement.querySelector(`[data-testid="${id}"]`)!.getAttribute("role")
    await expect(role("info")).toBe("status")
    await expect(role("warning")).toBe("alert")
    await expect(role("off")).toBeNull()
  },
}
