import type { Meta, StoryObj } from "@storybook/react"
import { Alert, AlertTitle, AlertDescription } from "./alert"
import { Button } from "./button"

const meta = {
  title: "Components/Alert",
  component: Alert,
  tags: ["autodocs"],
  argTypes: {
    variant: {
      control: "select",
      options: ["info", "success", "error", "warning", "inline-info", "inline-caution", "inline-warning"],
    },
  },
} satisfies Meta<typeof Alert>

export default meta
type Story = StoryObj<typeof meta>

export const Info: Story = {
  args: { variant: "info" },
  render: (args) => (
    <Alert {...args}>
      <AlertTitle>お知らせ</AlertTitle>
      <AlertDescription>新しいバージョンが利用可能です。</AlertDescription>
    </Alert>
  ),
}

export const Success: Story = {
  args: { variant: "success" },
  render: (args) => (
    <Alert {...args}>
      <AlertTitle>送信完了</AlertTitle>
      <AlertDescription>フォームが正常に送信されました。</AlertDescription>
    </Alert>
  ),
}

export const Error: Story = {
  args: { variant: "error" },
  render: (args) => (
    <Alert {...args}>
      <AlertTitle>エラーが発生しました</AlertTitle>
      <AlertDescription>入力内容を確認してもう一度お試しください。</AlertDescription>
    </Alert>
  ),
}

export const Warning: Story = {
  args: { variant: "warning" },
  render: (args) => (
    <Alert {...args}>
      <AlertTitle>注意が必要です</AlertTitle>
      <AlertDescription>この操作は元に戻せません。</AlertDescription>
    </Alert>
  ),
}

export const InlineInfo: Story = {
  args: { variant: "inline-info" },
  render: (args) => (
    <Alert {...args}>
      <AlertDescription>送料無料の条件：3,000円以上のご注文</AlertDescription>
    </Alert>
  ),
}

export const InlineCaution: Story = {
  args: { variant: "inline-caution" },
  render: (args) => (
    <Alert {...args}>
      <AlertDescription>在庫が残りわずかです。お早めにお求めください。</AlertDescription>
    </Alert>
  ),
}

export const InlineWarning: Story = {
  args: { variant: "inline-warning" },
  render: (args) => (
    <Alert {...args}>
      <AlertDescription>クーポンは本日23:59まで有効です。</AlertDescription>
    </Alert>
  ),
}

export const AllVariants: Story = {
  tags: ["vrt"],
  render: () => (
    <div className="flex flex-col gap-4 max-w-md">
      <Alert variant="success">
        <AlertTitle>成功</AlertTitle>
        <AlertDescription>操作が正常に完了しました。</AlertDescription>
      </Alert>
      <Alert variant="info">
        <AlertTitle>情報</AlertTitle>
        <AlertDescription>新しい機能が追加されました。</AlertDescription>
      </Alert>
      <Alert variant="error">
        <AlertTitle>エラー</AlertTitle>
        <AlertDescription>処理に失敗しました。再試行してください。</AlertDescription>
      </Alert>
      <Alert variant="warning">
        <AlertTitle>警告</AlertTitle>
        <AlertDescription>この操作は取り消せません。</AlertDescription>
      </Alert>
      <Alert variant="inline-info">
        <AlertDescription>インライン情報メッセージ</AlertDescription>
      </Alert>
      <Alert variant="inline-caution">
        <AlertDescription>インライン注意メッセージ</AlertDescription>
      </Alert>
      <Alert variant="inline-warning">
        <AlertDescription>インライン警告メッセージ</AlertDescription>
      </Alert>
    </div>
  ),
}

/**
 * prop ベース API（推奨）。variant に応じてアイコンが自動表示。
 * 旧 Banner の用途はこちらで完全カバー。
 */
export const PropBasedAPI: Story = {
  name: "Prop-based API (auto icon)",
  render: () => (
    <div className="flex flex-col gap-4 max-w-md">
      <Alert variant="success" title="送信完了" description="フォームが送信されました。" />
      <Alert variant="info" title="お知らせ" description="新しい機能が追加されました。" />
      <Alert variant="error" title="エラー" description="処理に失敗しました。再試行してください。" />
      <Alert variant="warning" title="メンテ予定" description="1/1 0:00〜3:00 はサービス停止" />
    </div>
  ),
}

/** action prop で右側にボタン配置（旧 Banner.action 相当）。 */
export const WithAction: Story = {
  name: "Prop-based + action",
  render: () => (
    <div className="flex flex-col gap-4 max-w-2xl">
      <Alert
        variant="warning"
        title="未保存の変更があります"
        description="ページを離れる前に保存してください。"
        action={<Button size="sm">保存</Button>}
      />
      <Alert
        variant="info"
        title="新バージョンが利用可能"
        description="クリックで最新版に更新します。"
        action={<Button size="sm" variant="secondary">更新</Button>}
      />
    </div>
  ),
}

/**
 * inline 系の prop ベース（issue #695）: title / description / icon / action を prop で渡しても描画する。
 * children と併用した場合は children 優先（開発ビルドで警告）。
 */
export const InlinePropBased: Story = {
  render: () => (
    <div className="flex w-full max-w-md flex-col gap-3">
      <Alert variant="inline-info" description="送料無料の条件：3,000円以上のご注文" />
      <Alert variant="inline-caution" title="在庫わずか" description="在庫が残りわずかです。お早めにお求めください。" />
      <Alert variant="inline-warning" description="クーポンは本日23:59まで有効です。" />
    </div>
  ),
}

/**
 * アイコンと 1 行目の文字の縦位置の確認用。
 * タイトルあり / 説明だけ / 複数行 の 3 つを、bordered と inline で並べる。
 */
export const IconAlignment: Story = {
  render: () => (
    <div className="flex w-full max-w-sm flex-col gap-4">
      <Alert variant="warning" title="未保存の変更があります" description="ページを離れる前に保存してください。" />
      <Alert variant="info" description="説明だけのとき、アイコンは 1 行目の文字の高さにそろう。" />
      <Alert
        variant="error"
        title="送信に失敗しました"
        description="通信が不安定なため、入力内容を送れませんでした。電波の良い場所でもう一度お試しください。それでも直らない場合は、お問い合わせフォームからご連絡ください。"
      />
      <Alert variant="inline-caution" title="在庫わずか" description="在庫が残りわずかです。" icon={<span>!</span>} />
    </div>
  ),
}
