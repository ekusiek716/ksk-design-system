/**
 * @file Chip のストーリー
 * @description フィルター / キーワード用チップコンポーネント。全バリアント、サイズ、選択状態、削除可能を網羅
 */
import * as React from "react"
import type { Meta, StoryObj } from "@storybook/react"
import { expect, userEvent, within } from "storybook/test"
import { Button } from "../ui/button"
import { Chip } from "./chip"

const meta: Meta<typeof Chip> = {
  title: "Components/Chip",
  component: Chip,
  argTypes: {
    variant: {
      control: "select",
      options: ["filled", "accent", "outline"],
    },
    size: {
      control: "select",
      options: ["xs", "sm", "md", "lg", "tile"],
    },
    shape: {
      control: "select",
      options: ["pill", "rounded", "square"],
    },
    selected: { control: "boolean" },
    selectedAppearance: { control: "inline-radio", options: ["primary", "subtle"] },
    removable: { control: "boolean" },
    soldOut: { control: "boolean" },
    href: { control: "text" },
    count: { control: "number" },
  },
}
export default meta

type Story = StoryObj<typeof Chip>

const TOUCH_FILTERS = ["すべて", "未完了", "今日", "重要"]

export const Filled: Story = {
  args: { children: "Filled", variant: "filled" },
}

export const Accent: Story = {
  args: { children: "Accent", variant: "accent" },
}

export const Outline: Story = {
  args: { children: "Outline", variant: "outline" },
}

export const AllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Chip variant="filled">Filled</Chip>
      <Chip variant="accent">Accent</Chip>
      <Chip variant="outline">Outline</Chip>
    </div>
  ),
}

export const AllSizes: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Chip size="sm">Small</Chip>
      <Chip size="md">Medium</Chip>
      <Chip size="lg">Large</Chip>
    </div>
  ),
}

export const Selected: Story = {
  render: () => (
    <div className="flex gap-2">
      <Chip selected>選択済み</Chip>
      <Chip>未選択</Chip>
      <Chip>未選択</Chip>
    </div>
  ),
}

/**
 * 選択中の見た目（issue #858）。既定の `primary` は Button の default と同じ Brand 色の塗り、
 * `subtle` は Button の secondary-switch と同じ面・文字・枠。primary ボタンのある画面の絞り込みは
 * `subtle` にして、目立つ塗りを主な操作 1 つに保つ（ctaHierarchy）。
 */
export const SelectedSubtle: Story = {
  tags: ["interaction-demo"],
  render: function Render() {
    const [on, setOn] = React.useState(false)
    return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm">すべて再生</Button>
        <Button size="sm" variant="secondary-switch">参考: secondary-switch</Button>
      </div>
      <div className="flex flex-wrap gap-x-2">
        <Chip selected selectedAppearance="subtle" data-testid="subtle">動画</Chip>
        <Chip selected selectedAppearance="subtle" count={12} variant="outline">Shorts</Chip>
        <Chip selected selectedAppearance="subtle" removable onRemove={() => {}}>削除できる</Chip>
        <Chip selectedAppearance="subtle">未選択</Chip>
        <Chip selected data-testid="primary">primary（既定）</Chip>
        <Chip selected={on} selectedAppearance="subtle" onClick={() => setOn((v) => !v)} data-testid="toggle">切り替え</Chip>
      </div>
    </div>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const subtle = canvas.getByTestId("subtle")
    const primary = canvas.getByTestId("primary")
    const reference = canvas.getByRole("button", { name: "参考: secondary-switch" })
    const defaultButton = canvas.getByRole("button", { name: "すべて再生" })
    const bg = (el: Element) => getComputedStyle(el).backgroundColor
    const color = (el: Element) => getComputedStyle(el).color
    const border = (el: Element) => getComputedStyle(el).borderTopColor
    // subtle は secondary-switch と同じ面・文字・枠で、primary ボタンの塗りとは別
    await expect(bg(subtle)).toBe(bg(reference))
    await expect(color(subtle)).toBe(color(reference))
    await expect(border(subtle)).toBe(border(reference))
    await expect(bg(subtle)).not.toBe(bg(defaultButton))
    // 既定（primary）は従来どおり default ボタンと同じ塗り
    await expect(bg(primary)).toBe(bg(defaultButton))
    await expect(subtle).toHaveAttribute("aria-pressed", "true")
    // 既定の variant（filled）のままでも、選択を切り替えて幅が動かない（未選択のうちから透明の枠を持つ）
    const toggle = canvas.getByTestId("toggle")
    const before = toggle.getBoundingClientRect().width
    await userEvent.click(toggle)
    await expect(toggle).toHaveAttribute("aria-pressed", "true")
    await expect(toggle.getBoundingClientRect().width).toBe(before)
  },
}

export const Removable: Story = {
  tags: ["interaction-demo"],
  render: () => (
    <div className="flex gap-2">
      <Chip removable onRemove={() => alert("削除: React")}>React</Chip>
      <Chip removable onRemove={() => alert("削除: TypeScript")}>TypeScript</Chip>
      <Chip removable onRemove={() => alert("削除: Tailwind")}>Tailwind</Chip>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const removeButtons = canvas.getAllByRole("button", { name: /^削除:/ })
    const mouseOnly = window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(any-pointer: coarse)").matches

    for (const button of removeButtons) {
      const bounds = button.getBoundingClientRect()
      await expect(bounds.width).toBe(mouseOnly ? 32 : 44)
      await expect(getComputedStyle(button, "::before").minHeight).toBe("44px")
      // 本体との境界を重ねず、見た目を詰めても選択と削除を独立させる。
      const labelAction = button.previousElementSibling!
      await expect(labelAction.getBoundingClientRect().right).toBeLessThanOrEqual(bounds.left)
      await expect(labelAction.contains(button)).toBe(false)
    }
  },
}

export const SquareShape: Story = {
  render: () => (
    <div className="flex gap-2">
      <Chip shape="square" variant="filled">Filled</Chip>
      <Chip shape="square" variant="accent">Accent</Chip>
      <Chip shape="square" variant="outline">Outline</Chip>
    </div>
  ),
}

/** カウントバッジ：選択時は brand 反転、非選択は淡色 */
export const WithCount: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Chip selected count={156}>すべて</Chip>
      <Chip count={89}>新着</Chip>
      <Chip count={42}>進行中</Chip>
      <Chip count={12}>完了</Chip>
    </div>
  ),
}

/** タイル型サイズ + 売り切れ表示（斜線オーバーレイ） */
export const TileAndSoldOut: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Chip shape="square" size="tile" selected>S</Chip>
      <Chip shape="square" size="tile">M</Chip>
      <Chip shape="square" size="tile" soldOut>L</Chip>
      <Chip shape="square" size="tile" soldOut>XL</Chip>
    </div>
  ),
}

/** href を渡すと `<a>` でレンダリング（リンク化 Chip） */
export const AsLink: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      <Chip href="#react">React</Chip>
      <Chip href="#typescript">TypeScript</Chip>
      <Chip href="#tailwind">Tailwind</Chip>
    </div>
  ),
}

/**
 * リアル UI 寄りストーリー：絞り込みフィルタ + ステータスタブ + サイズ選択。
 * 上段: 削除可能タグ。中段: ステータス別件数。下段: サイズ選択（売り切れ含む）。
 */
export const RealWorldFilters: Story = {
  name: "Real UI — Filters & Status",
  render: () => {
    return (
      <div className="w-full max-w-2xl space-y-4">
        <div>
          <div className="typo-label-sm text-[var(--Text-Medium-Emphasis)] mb-2">
            選択中の絞り込み
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip removable onRemove={() => {}}>正社員</Chip>
            <Chip removable onRemove={() => {}}>東京都</Chip>
            <Chip removable onRemove={() => {}}>年収 600 万円〜</Chip>
            <Chip removable onRemove={() => {}}>リモート可</Chip>
          </div>
        </div>
        <div>
          <div className="typo-label-sm text-[var(--Text-Medium-Emphasis)] mb-2">
            ステータス
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip selected count={156}>すべて</Chip>
            <Chip count={89}>新着</Chip>
            <Chip count={42}>進行中</Chip>
            <Chip count={12}>完了</Chip>
          </div>
        </div>
        <div>
          <div className="typo-label-sm text-[var(--Text-Medium-Emphasis)] mb-2">
            サイズ
          </div>
          <div className="flex flex-wrap gap-2">
            <Chip shape="square" size="tile" selected>S</Chip>
            <Chip shape="square" size="tile">M</Chip>
            <Chip shape="square" size="tile" soldOut>L</Chip>
            <Chip shape="square" size="tile" soldOut>XL</Chip>
          </div>
        </div>
      </div>
    )
  },
}

export const TouchSelectionStable: Story = {
  name: "Touch selection stable",
  render: () => {
    const [selected, setSelected] = React.useState("すべて")

    return (
      <div className="flex flex-wrap gap-2">
        {TOUCH_FILTERS.map((filter) => (
          <Chip
            key={filter}
            selected={selected === filter}
            onClick={() => setSelected(filter)}
          >
            {filter}
          </Chip>
        ))}
      </div>
    )
  },
}

/**
 * tile サイズが flex row 内で潰れないことの回帰テスト。
 *
 * 由来: `size-12` は width を指定するが flex item の既定 `flex-shrink: 1` +
 * `min-width: auto` により min-content 幅（9〜19px）まで潰れ、48px の
 * タッチターゲットが崩れていた（shrink-0 で修正）。
 */
export const TileTouchTargetNotShrunk: Story = {
  tags: ["interaction", "!autodocs"],
  // w-40(160px) < tile4枚+gap(216px): shrink-0 が無いと必ず潰れる幅にして回帰を検出する
  render: () => (
    <div className="flex w-40 gap-2">
      <Chip data-testid="tile-s" shape="square" size="tile" selected>S</Chip>
      <Chip data-testid="tile-m" shape="square" size="tile">M</Chip>
      <Chip data-testid="tile-l" shape="square" size="tile" soldOut>L</Chip>
      <Chip data-testid="tile-xl" shape="square" size="tile" soldOut>XL</Chip>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    for (const id of ["tile-s", "tile-m", "tile-l", "tile-xl"]) {
      const chip = canvas.getByTestId(id)
      const rect = chip.getBoundingClientRect()
      await expect(
        rect.width,
        `${id}: flex row 内で幅が潰れている（${rect.width}px）`
      ).toBeGreaterThanOrEqual(44)
      await expect(
        rect.height,
        `${id}: 高さがタッチターゲット未満（${rect.height}px）`
      ).toBeGreaterThanOrEqual(44)
    }
  },
}

/**
 * `size="xs"` は本文行に混ぜる極小ピル（h-5 = 20px）。
 * 見た目は小さいが、当たり判定は縦横とも 44px を維持する。
 * 親が 44px 未満だと before 擬似要素がクリップされるため、
 * 行側に `min-h-11 items-center` を付けること。
 */
export const ExtraSmall: Story = {
  render: () => (
    <div className="flex min-h-11 items-center gap-2">
      <Chip size="xs">新着</Chip>
      <Chip size="xs" variant="accent">残りわずか</Chip>
      <Chip size="xs" variant="outline">送料無料</Chip>
      <Chip size="xs" selected>選択中</Chip>
      <Chip size="xs" removable onRemove={() => {}}>削除可</Chip>
    </div>
  ),
}

/**
 * `shape="rounded"` は pill と square の中間（rounded-lg / 8px）。
 * ピルでは幼く、rounded-sm では硬すぎるカード内タイル向け。
 */
export const RoundedShape: Story = {
  render: () => (
    <div className="flex min-h-11 flex-wrap items-center gap-2">
      <Chip shape="pill">pill</Chip>
      <Chip shape="rounded">rounded</Chip>
      <Chip shape="square">square</Chip>
      <Chip shape="rounded" selected>rounded / selected</Chip>
      <Chip shape="rounded" removable onRemove={() => {}}>rounded / removable</Chip>
    </div>
  ),
}

/**
 * 長い文言を折り返して窓に収める（`wrap`・opt-in）。Button の `wrap` と同じ名前・意味。
 *
 * **文字を大きくする設定に対応する画面**（`--Product-Type-Unit` で文字が root に追随する製品など）で、
 * ラベルが長くなりうるチップ（検索条件・絞り込みの選択肢など）に付ける。既定の Chip は 1 行固定・高さ固定なので、
 * ブラウザの文字を 200% にした幅 390px 等で長いラベルが窓から出て横スクロールになる。`wrap` を付けると
 * ラベルが折り返し（左揃え）、高さは内容に合わせて伸びる（最低の高さは size ごとの今の高さ。縦 44px の
 * 押せる範囲も保つ）。`removable` の × も同じ高さに伸びる。1 行に収まるときは付けても見た目は同じ。
 * 下の 1 つ目は付けない例（従来どおり窓から出る）、2 つ目以降は付けた例。
 */
export const WrapAtNarrowWidth: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <div data-testid="wrap-host" className="flex w-[220px] flex-col items-start gap-1 p-4">
      <Chip data-testid="no-wrap" size="sm">余白が少ない（左右・高さ 20mm 以内）(3)</Chip>
      <Chip data-testid="wrap" size="sm" wrap>余白が少ない（左右・高さ 20mm 以内）(3)</Chip>
      <Chip data-testid="wrap-removable" size="sm" wrap removable onRemove={() => undefined}>
        余白が少ない（左右・高さ 20mm 以内）(3)
      </Chip>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const host = canvasElement.querySelector<HTMLElement>('[data-testid="wrap-host"]')!
    const limit = host.getBoundingClientRect().right
    const noWrap = canvasElement.querySelector<HTMLElement>('[data-testid="no-wrap"]')!
    const wrap = canvasElement.querySelector<HTMLElement>('[data-testid="wrap"]')!
    // removable のとき data-testid は本体のボタンに付く。外側の span（data-slot="chip"）が全体
    const body = canvasElement.querySelector<HTMLElement>('[data-testid="wrap-removable"]')!
    const removable = body.closest<HTMLElement>('[data-slot="chip"]')!
    await expect(noWrap.getBoundingClientRect().right).toBeGreaterThan(limit)
    await expect(wrap.getBoundingClientRect().right).toBeLessThanOrEqual(limit + 0.5)
    await expect(wrap.getBoundingClientRect().height).toBeGreaterThan(28)
    await expect(removable.getBoundingClientRect().right).toBeLessThanOrEqual(limit + 0.5)
    const remove = removable.querySelector<HTMLElement>('[data-slot="chip-remove"]')!
    await expect(Math.round(remove.getBoundingClientRect().height)).toBe(Math.round(body.getBoundingClientRect().height))
  },
}
