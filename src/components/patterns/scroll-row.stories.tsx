/**
 * @file ScrollRow のストーリー
 * @description 任意のカードを横 1 列に並べ、次のカードの端を見せながら送る列（issue #1076）
 */
import type { Meta, StoryObj } from "@storybook/react"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ScrollRow, ScrollRowItem } from "./scroll-row"

const ITEMS = ["朝の散歩", "海辺の町", "古い喫茶店", "山の湖", "夜の市場", "雨の図書館", "坂の上の家", "冬の駅"]

function PlaceCard({ title, action = false }: { title: string; action?: boolean }) {
  return (
    <Card elevation="none" className="h-full gap-2 p-4">
      <p className="typo-label-md text-[var(--Text-High-Emphasis)]">{title}</p>
      <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">写真 12 枚</p>
      {action && (
        <Button variant="secondary" size="sm">
          {title}を見る
        </Button>
      )}
    </Card>
  )
}

const cards = (count: number, className?: string, action?: boolean) =>
  ITEMS.slice(0, count).map((title) => (
    <ScrollRowItem key={title} className={className}>
      <PlaceCard title={title} action={action} />
    </ScrollRowItem>
  ))

const meta: Meta<typeof ScrollRow> = {
  title: "Components/ScrollRow",
  component: ScrollRow,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div className="max-w-sm py-2">
        <Story />
      </div>
    ),
  ],
  args: {
    "aria-label": "おすすめの場所",
    itemWidth: "46%",
    children: cards(8),
  },
}
export default meta

type Story = StoryObj<typeof ScrollRow>

/** 2 枚と、3 枚目の端が見える幅 */
export const Default: Story = {}

/** 列全体は 70%、先頭の 1 枚だけ `ScrollRowItem` の className で広くする。余白と間隔も変えられる */
export const ItemWidths: Story = {
  args: {
    itemWidth: "70%",
    gutter: "default",
    gap: "lg",
    children: [
      <ScrollRowItem key="wide" className="w-[90%]">
        <PlaceCard title="今月の特集" />
      </ScrollRowItem>,
      ...cards(6),
    ],
  },
}

/** 幅を指定しないと中身の幅になる */
export const ContentWidth: Story = {
  args: { itemWidth: undefined },
}

/** 必ずカードの左端で止まる */
export const SnapMandatory: Story = {
  args: { snap: "mandatory" },
}

/** はみ出さない枚数では送りボタンが出ない */
export const FitsWithoutScrolling: Story = {
  args: { children: cards(2) },
}

/** 送りボタンなし */
export const WithoutArrows: Story = {
  args: { showArrows: false },
}

/** カードの中にボタンがある列。列自身は Tab の停止を増やさない */
export const WithActions: Story = {
  args: { children: cards(8, undefined, true) },
}

/** 「次へ」で末尾まで送ると、消えるボタンから列へフォーカスが移り、「前へ」で戻れる */
export const ArrowsMoveFocusAtTheEnd: Story = {
  tags: ["interaction"],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const row = canvas.getByRole("list", { name: "おすすめの場所" })
    // タッチだけの端末ではボタンを出さない（CSS の hover: hover）。その環境では指で送る
    if (!window.matchMedia("(hover: hover)").matches) {
      await expect(canvas.queryByRole("button")).toBeNull()
      return
    }
    await expect(canvas.queryByRole("button", { name: "前へ" })).toBeNull()

    const next = await canvas.findByRole("button", { name: "次へ" })
    const box = next.getBoundingClientRect()
    const rowBox = row.getBoundingClientRect()
    await expect(Math.abs(box.top + box.height / 2 - (rowBox.top + rowBox.height / 2))).toBeLessThanOrEqual(1)
    await expect(getComputedStyle(next, "::before").minHeight).toBe("44px")
    await expect(getComputedStyle(next, "::before").minWidth).toBe("44px")

    next.focus()
    await userEvent.keyboard("{Enter}")
    await canvas.findByRole("button", { name: "前へ" })
    await waitFor(() => expect(row.scrollLeft).toBeGreaterThan(row.clientWidth / 2))

    // 残りは一気に末尾の手前まで進めてから、最後の 1 回を押す
    row.scrollTo({ left: row.scrollWidth - row.clientWidth - 40, behavior: "instant" })
    await expect(document.activeElement).toBe(next)
    await userEvent.keyboard("{Enter}")
    await waitFor(() => expect(canvas.queryByRole("button", { name: "次へ" })).toBeNull())
    await expect(document.activeElement).toBe(row)

    // 末尾のカードの右にも余白が付く
    await waitFor(() =>
      expect(Math.round(row.getBoundingClientRect().right - row.lastElementChild!.getBoundingClientRect().right)).toBe(16),
    )

    await userEvent.click(canvas.getByRole("button", { name: "前へ" }))
    await canvas.findByRole("button", { name: "次へ" })
  },
}

/** 押せるものが無い列は、列自身が Tab で止まり矢印キーで送れる */
export const KeyboardScrollsTextOnlyRow: Story = {
  tags: ["interaction"],
  args: { showArrows: false },
  play: async ({ canvasElement }) => {
    const row = within(canvasElement).getByRole("list", { name: "おすすめの場所" })
    await waitFor(() => expect(row).toHaveAttribute("tabindex", "0"))
    await userEvent.tab()
    await expect(document.activeElement).toBe(row)
    const style = getComputedStyle(row)
    await expect(style.outlineStyle).toBe("solid")
    await expect(style.outlineWidth).toBe("3px")
    await expect(style.outlineOffset).toBe("-3px")
  },
}

/** 右から左の文。「前へ」が右・「次へ」が左に出て、読み進める向き（左）へ送る */
export const RightToLeft: Story = {
  render: (args) => (
    <div dir="rtl">
      <ScrollRow {...args} />
    </div>
  ),
}

/**
 * 検証: Tab / Shift+Tab で一部しか見えていないカード（次のカードの端）へ進むと、そのカードが全部見える所まで送る。
 * Chrome のフォーカスの送りは一部でも見えている要素を送らないので、ScrollRow が送る（WebKit は元から送る）
 */
export const TabRevealsPartlyHiddenCard: Story = {
  tags: ["interaction"],
  args: { children: cards(8, undefined, true) },
  play: async ({ canvasElement }) => {
    const row = within(canvasElement).getByRole("list", { name: "おすすめの場所" })
    const fullyVisible = (element: Element) => {
      const box = row.getBoundingClientRect()
      const rect = element.getBoundingClientRect()
      return rect.left >= box.left - 1 && rect.right <= box.right + 1
    }
    const settle = () =>
      new Promise<void>((resolve) => {
        let last = row.scrollLeft
        let stable = 0
        const tick = () => {
          stable = row.scrollLeft === last ? stable + 1 : 0
          last = row.scrollLeft
          if (stable >= 8) resolve()
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
    const focusedCard = () => (document.activeElement as HTMLElement).closest("li")
    row.querySelector<HTMLButtonElement>("li button")!.focus()
    for (let i = 0; i < 7; i++) {
      await userEvent.tab()
      await settle()
      await expect(focusedCard()).not.toBeNull()
      await expect(fullyVisible(focusedCard()!)).toBe(true)
    }
    for (let i = 0; i < 7; i++) {
      await userEvent.tab({ shift: true })
      await settle()
      await expect(focusedCard()).not.toBeNull()
      await expect(fullyVisible(focusedCard()!)).toBe(true)
    }
  },
}
