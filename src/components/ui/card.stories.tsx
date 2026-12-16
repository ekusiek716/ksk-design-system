/**
 * @file Card のストーリー
 * @description コンテンツカードコンポーネント。Header / Title / Description / Action / Content / Footer のサブコンポーネントを組み合わせて使用
 */
import type { Meta, StoryObj } from "@storybook/react"
import * as React from "react"
import { expect, userEvent } from "storybook/test"
import { More } from "iconsax-reactjs"
import { Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter } from "./card"
import { Button } from "./button"

const meta: Meta<typeof Card> = {
  title: "Components/Card",
  component: Card,
}
export default meta

type Story = StoryObj<typeof Card>

export const FullCard: Story = {
  tags: ["vrt"],
  render: () => (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>プロジェクト設定</CardTitle>
          <CardDescription>プロジェクトの基本情報を設定します</CardDescription>
        </div>
        <CardAction>
          <Button variant="ghost" size="sm">編集する</Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <p className="typo-body-md text-[var(--Text-Medium-Emphasis)]">
          ここにカードのメインコンテンツが入ります。フォームやリストなど、自由にレイアウトできます。
        </p>
      </CardContent>
      <CardFooter>
        <Button variant="secondary" size="sm">キャンセル</Button>
        <Button size="sm">保存する</Button>
      </CardFooter>
    </Card>
  ),
}

export const MinimalCard: Story = {
  render: () => (
    <Card>
      <CardContent>
        <p className="typo-body-md text-[var(--Text-High-Emphasis)]">
          最小構成のカードです。CardContent のみを使用しています。
        </p>
      </CardContent>
    </Card>
  ),
}

export const HeaderOnly: Story = {
  render: () => (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>タイトルのみ</CardTitle>
          <CardDescription>説明テキストです</CardDescription>
        </div>
      </CardHeader>
    </Card>
  ),
}

/**
 * 地と同色になるケースと `--card-surface` による解決。
 *
 * Card の既定背景は `--Surface-Primary`。`AppShell` / `MarketingShell` の
 * ルートも同じ `--Surface-Primary` なので、その直下の Card は地と完全に同色になり、
 * 区切りは罫線と light の 8% shadow だけになる（dark では暗い shadow がほぼ見えない）。
 *
 * 右のブロックのように、地を描く側が `--card-surface` を宣言すると、
 * 配下の Card が**指定なしで**その色に切り替わる。カード 1 枚ずつ prop を
 * 付けて回る方式と違い、あとからカードを足したときの付け忘れが起きない。
 *
 * dark / light の両方をツールバーの Dark トグルで確認すること。
 */
export const OnSameColorGround: Story = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <div className="grid gap-0 sm:grid-cols-2">
      <div className="bg-[var(--Surface-Primary)] p-6 flex flex-col gap-4">
        <p className="typo-label-sm text-[var(--Text-Medium-Emphasis)]">
          宣言なし（地とカードが同色 / 罫線と影だけが区切り）
        </p>
        <Card>
          <CardContent>
            <p className="typo-body-md text-[var(--Text-High-Emphasis)]">Surface-Primary の地</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="typo-body-md text-[var(--Text-High-Emphasis)]">2 枚目も同色</p>
          </CardContent>
        </Card>
      </div>

      <div className="bg-[var(--Surface-Primary)] p-6 flex flex-col gap-4 [--card-surface:var(--Surface-Secondary)]">
        <p className="typo-label-sm text-[var(--Text-Medium-Emphasis)]">
          地が --card-surface を宣言（Card 側は指定なし）
        </p>
        <Card>
          <CardContent>
            <p className="typo-body-md text-[var(--Text-High-Emphasis)]">指定なしで地から浮く</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="typo-body-md text-[var(--Text-High-Emphasis)]">
              入れ子カードは宣言を引き継がない（階層が潰れない）
            </p>
            <Card className="mt-4">
              <CardContent>
                <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">内側のカード</p>
              </CardContent>
            </Card>
          </CardContent>
        </Card>

        <Card className="bg-[var(--Surface-Primary)]">
          <CardContent>
            <p className="typo-body-md text-[var(--Text-High-Emphasis)]">
              明示指定で地に馴染ませることもできる
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  ),
}

/**
 * 押せるカード（issue #665）。`onClick`（ボタン）/ `href`（リンク）を渡すとカード全体が 1 つの
 * 操作になる。全面を覆う不可視の button / a を重ねる stretched link 構造で、Enter / Space・
 * フォーカスリング・hover（Surface-Secondary）・押下（0.98）を DS が持つ。名前は CardTitle、
 * 説明は CardDescription に自動で結ばれる。別操作は CardAction に置く（押してもカードは反応せず、
 * button の入れ子にもならない）。`<Button unstyled>` に枠・角丸・影を被せて自作しない。
 */
export const Pressable: Story = {
  tags: ["interaction-demo"],
  render: () => {
    const [opened, setOpened] = React.useState(0)
    const [menu, setMenu] = React.useState(0)
    return (
      <div className="flex max-w-sm flex-col gap-3">
        <Card onClick={() => setOpened((n) => n + 1)} data-testid="task-card">
          <CardHeader>
            <CardTitle className="typo-heading-md">
              <s>式場の見学を予約する</s>
            </CardTitle>
            <CardAction>
              <Button variant="ghost-neutral" size="icon-sm" aria-label="メニュー" onClick={() => setMenu((n) => n + 1)}>
                <More size={16} />
              </Button>
            </CardAction>
          </CardHeader>
          <CardDescription>期限 10/20・担当 ふたり</CardDescription>
        </Card>
        <Card href="#notes" variant="media" aria-label="メモ一覧を開く">
          <div className="p-4 typo-body-md text-[var(--Text-High-Emphasis)]">リンクのカード（variant=media）</div>
        </Card>
        <p className="typo-label-xs text-[var(--Text-Low-Emphasis)]" data-testid="counts">
          カード {opened} / メニュー {menu}
        </p>
      </div>
    )
  },
  play: async ({ canvasElement }) => {
    const card = canvasElement.querySelector<HTMLElement>('[data-testid="task-card"]')!
    const overlay = card.querySelector<HTMLButtonElement>('[data-slot="card-overlay"]')!
    await expect(overlay.tagName).toBe("BUTTON")
    const title = canvasElement.querySelector('[data-slot="card-title"]')!
    await expect(overlay.getAttribute("aria-labelledby")).toBe(title.id)
    await userEvent.click(overlay)
    overlay.focus()
    await userEvent.keyboard("{Enter}")
    // CardAction のボタンは押せる面より前面にあり、押してもカードは反応しない
    await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('[aria-label="メニュー"]')!)
    await expect(canvasElement.querySelector('[data-testid="counts"]')!.textContent).toBe("カード 2 / メニュー 1")
  },
}

/** elevation（issue #689）: 面の中に置くカードは none。`!shadow-none` で消さない。 */
export const Elevation: Story = {
  render: () => (
    <div className="grid w-full max-w-xl grid-cols-2 gap-4">
      {(["none", "sm", "md", "lg"] as const).map((e) => (
        <Card key={e} elevation={e}>
          <CardTitle>elevation=&quot;{e}&quot;</CardTitle>
          <CardDescription>影の強さ</CardDescription>
        </Card>
      ))}
    </div>
  ),
}

/**
 * selected（issue #677）: 押せる Card の選択中。押せる面に aria-pressed が付き、枠が 2px 相当に太くなる。
 */
export const Selectable: Story = {
  tags: ["interaction-demo"],
  render: function Render() {
    const [selected, setSelected] = React.useState("A")
    return (
      <div className="grid w-full max-w-md grid-cols-3 gap-3">
        {["A", "B", "C"].map((t) => (
          <Card key={t} elevation="none" selected={selected === t} onClick={() => setSelected(t)}>
            <CardTitle>卓 {t}</CardTitle>
            <CardDescription>8 席</CardDescription>
          </Card>
        ))}
      </div>
    )
  },
  play: async ({ canvasElement }) => {
    const buttons = canvasElement.querySelectorAll<HTMLButtonElement>('[data-slot="card-overlay"]')
    await expect(buttons[0]).toHaveAttribute("aria-pressed", "true")
    await expect(buttons[1]).toHaveAttribute("aria-pressed", "false")
    await userEvent.click(buttons[1])
    await expect(buttons[1]).toHaveAttribute("aria-pressed", "true")
    await expect(buttons[0]).toHaveAttribute("aria-pressed", "false")
  },
}
