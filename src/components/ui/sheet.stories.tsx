import type { Meta, StoryObj } from "@storybook/react"
import * as React from "react"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"
import {
  Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter, SheetClose,
} from "./sheet"
import { Button } from "./button"
import { Input } from "./input"
import { Slider } from "./slider"
import { Textarea } from "./textarea"
import { FormField } from "../patterns/form-field"

const meta: Meta<typeof Sheet> = {
  title: "Components/Sheet",
  component: Sheet,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
}
export default meta
type Story = StoryObj<typeof Sheet>

// ─── Standard variants ────────────────────────────────────────────────────────

export const BottomSheet: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button>ボトムシートを開く</Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="mb-4">
          <SheetTitle>シートタイトル</SheetTitle>
          <SheetDescription>下から少しフェードインします。</SheetDescription>
        </SheetHeader>
        <p className="typo-body-md text-[var(--Text-Medium-Emphasis)] mb-6">
          コンテンツ領域です。フォームや一覧など何でも配置できます。
        </p>
        <SheetFooter>
          <SheetClose asChild>
            <Button className="w-full" size="lg">閉じる</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
}

export const FloatSheet: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="secondary">フローティングシートを開く</Button>
      </SheetTrigger>
      <SheetContent side="float" className="px-5 pt-5 pb-5">
        <SheetHeader className="mb-4">
          <SheetTitle>追加する</SheetTitle>
          <SheetDescription>左右・下に余白があるカード型シートです。</SheetDescription>
        </SheetHeader>
        <SheetFooter className="flex-row gap-2">
          <SheetClose asChild>
            <Button variant="secondary" className="flex-1" size="lg">キャンセル</Button>
          </SheetClose>
          <SheetClose asChild>
            <Button className="flex-1" size="lg">追加する</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
}

/**
 * side="top"（Issue #339）。既定 (safeArea=true) で env(safe-area-inset-top)
 * 分の padding-top を確保し、ノッチ・ステータスバーの下にコンテンツが潜らない。
 */
export const TopSheet: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="secondary">上部シートを開く</Button>
      </SheetTrigger>
      <SheetContent side="top">
        <SheetHeader className="mb-4">
          <SheetTitle>お知らせ</SheetTitle>
          <SheetDescription>
            上端は safe-area(ノッチ/ステータスバー等)を自動で回避します。
          </SheetDescription>
        </SheetHeader>
        <SheetFooter className="flex-row gap-2">
          <SheetClose asChild>
            <Button className="flex-1" size="lg">閉じる</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
}

/**
 * side="float" + 背の高いコンテンツ（Issue #339）。既定 (safeArea=true) で
 * キーボード非表示時にも上端が画面外へ抜けない max-height を確保する
 * （キーボード表示時の追従は #337 / FloatSheetKeyboard を参照）。
 */
export const FloatSheetTallContent: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="secondary">背の高いフローティングシートを開く</Button>
      </SheetTrigger>
      <SheetContent side="float" className="px-5 pt-5 pb-5">
        <SheetHeader className="mb-4">
          <SheetTitle>利用規約</SheetTitle>
          <SheetDescription>
            上端が画面外へ抜けないよう既定で max-height が確保されます。
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-3 overflow-y-auto">
          {Array.from({ length: 30 }, (_, i) => (
            <p key={i} className="typo-body-md text-[var(--Text-Medium-Emphasis)]">
              第{i + 1}条 サンプルの規約本文です。背の高いコンテンツでもシートの上端は画面内に収まります。
            </p>
          ))}
        </div>
        <SheetFooter className="flex-row gap-2">
          <SheetClose asChild>
            <Button className="flex-1" size="lg">同意する</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
}

export const RightSheet: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="secondary">右シートを開く</Button>
      </SheetTrigger>
      <SheetContent side="right">
        <SheetHeader className="mb-4">
          <SheetTitle>サイドパネル</SheetTitle>
          <SheetDescription>右から開くシートです。</SheetDescription>
        </SheetHeader>
        <p className="typo-body-md text-[var(--Text-Medium-Emphasis)]">
          詳細情報や設定パネルに使います。
        </p>
      </SheetContent>
    </Sheet>
  ),
}

/**
 * 幅の段（size）。side="left" / "right" のときだけ効く。既定 sm は従来の max-w-sm。
 * 実幅は w-3/4 と max-w の小さい方なので viewport に依存する。play は適用された
 * max-w クラスで固定し、bottom では size が無視されることも確認する。
 */
export const Sizes: Story = {
  tags: ["interaction-demo"],
  render: () => (
    <div className="flex flex-wrap gap-3">
      {(["sm", "md", "lg"] as const).map((size) => (
        <Sheet key={size}>
          <SheetTrigger asChild>
            <Button variant="secondary" data-testid={`open-${size}`}>{size}</Button>
          </SheetTrigger>
          <SheetContent side="right" size={size}>
            <SheetHeader>
              <SheetTitle>size=&quot;{size}&quot;</SheetTitle>
              <SheetDescription>幅の段を切り替えるデモです。</SheetDescription>
            </SheetHeader>
            <SheetClose asChild>
              <Button variant="secondary" data-testid="close">閉じる</Button>
            </SheetClose>
          </SheetContent>
        </Sheet>
      ))}
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="secondary" data-testid="open-bottom">bottom + lg</Button>
        </SheetTrigger>
        <SheetContent side="bottom" size="lg">
          <SheetHeader>
            <SheetTitle>bottom は全幅</SheetTitle>
            <SheetDescription>side=&quot;bottom&quot; では size を無視します。</SheetDescription>
          </SheetHeader>
          <SheetClose asChild>
            <Button variant="secondary" data-testid="close">閉じる</Button>
          </SheetClose>
        </SheetContent>
      </Sheet>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)
    const expected = { sm: "max-w-sm", md: "max-w-xl", lg: "max-w-3xl" } as const
    for (const size of ["sm", "md", "lg"] as const) {
      await userEvent.click(canvas.getByTestId(`open-${size}`))
      const dialog = await body.findByRole("dialog")
      await expect(dialog.className).toContain(expected[size])
      await userEvent.click(within(dialog).getByTestId("close"))
      await waitFor(() => expect(body.queryByRole("dialog")).toBeNull(), { timeout: 5000 })
    }
    await userEvent.click(canvas.getByTestId("open-bottom"))
    const bottom = await body.findByRole("dialog")
    await expect(bottom.className).not.toMatch(/max-w-(sm|xl|3xl)/)
    await userEvent.click(within(bottom).getByTestId("close"))
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull(), { timeout: 5000 })
  },
}

export const A11yOptions: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="secondary">アクセシビリティ設定付きシート</Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        autoFocus="title"
        closeOnEsc={false}
        restoreFocusOnClose
        bodyScrollLock
        description="初期フォーカス、Escキー、フォーカス復帰、スクロールロックを明示したシートです。"
      >
        <SheetHeader className="mb-4">
          <SheetTitle>通知設定</SheetTitle>
        </SheetHeader>
        <p className="typo-body-md text-[var(--Text-Medium-Emphasis)]">
          通知の受信方法と配信頻度を確認します。
        </p>
        <SheetFooter className="mt-6">
          <SheetClose asChild>
            <Button className="w-full">完了</Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  ),
}

export const TitleAutoFocusAppearance: Story = {
  tags: ["interaction"],
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button data-testid="title-focus-trigger">タイトルへフォーカス</Button>
      </SheetTrigger>
      <SheetContent
        autoFocus="title"
        description="タイトルへの初期フォーカス表示を確認するシートです。"
      >
        <SheetHeader>
          <SheetTitle>フォーカス表示</SheetTitle>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const trigger = canvas.getByTestId("title-focus-trigger")

    await userEvent.click(trigger)
    await waitFor(() =>
      expect(document.activeElement?.getAttribute("data-slot")).toBe("sheet-title")
    )
    const title = document.activeElement as HTMLElement
    expect(title).toHaveTextContent("フォーカス表示")
    expect(window.getComputedStyle(title).outlineStyle).toBe("none")

    await userEvent.keyboard("{Escape}")
    // フォーカスの復帰は退場アニメーション終了後。Linux の WebKit（CI）では
    // 閉じ切るまでに 1 秒を超えることがあり、既定の 1 秒では偽陽性になる
    await waitFor(() => expect(trigger).toHaveFocus(), { timeout: 5000 })
    await userEvent.keyboard("{Enter}")
    await waitFor(() =>
      expect(document.activeElement?.getAttribute("data-slot")).toBe("sheet-title")
    )
    const reopenedTitle = document.activeElement as HTMLElement
    expect(reopenedTitle).toHaveClass("focus-visible:ring-[3px]")
  },
}

// ─── Liquid Glass variants ────────────────────────────────────────────────────

export const FloatGlass: Story = {
  name: "Float Glass (Liquid Glass)",
  parameters: { layout: "fullscreen" },
  render: () => (
    <div
      // Cap the story container at 720px so the floating sheet at
      // viewport-bottom stays inside Storybook's visible canvas. Without
      // this cap Storybook fills the addon panel area with iframe and
      // `bottom-3` sheet ends up clipped.
      className="relative w-full overflow-hidden flex flex-col items-center justify-center gap-6 p-8"
      style={{
        height: "min(100vh, 720px)",
        background:
          "linear-gradient(160deg, #a8c8f8 0%, #3b82f6 60%, #1e3a8a 100%)",
      }}
    >
      <p className="text-white typo-heading-md opacity-70">背景コンテンツ</p>
      <p className="text-white typo-body-sm opacity-50">ボタンを押してガラスシートを開く</p>
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="secondary" size="lg">ガラスシートを開く</Button>
        </SheetTrigger>
        <SheetContent
          side="float-glass"
          // `absolute` (not `fixed`) so it anchors to the story container
          // (which has `position: relative`) instead of the iframe viewport.
          // This is a Storybook-specific override — in real apps the
          // `float-glass` variant still floats relative to the viewport.
          className="absolute! px-5 pt-5 pb-5"
        >
          <SheetHeader className="mb-4">
            <SheetTitle>Liquid Glass Sheet</SheetTitle>
            <SheetDescription>背景が透けるガラス素材のシートです。</SheetDescription>
          </SheetHeader>
          <SheetFooter className="flex-row gap-2">
            <SheetClose asChild>
              <Button variant="secondary" className="flex-1" size="lg">キャンセル</Button>
            </SheetClose>
            <SheetClose asChild>
              <Button className="flex-1" size="lg">OK</Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  ),
}

export const BottomGlass: Story = {
  name: "Bottom Glass (Liquid Glass)",
  parameters: { layout: "fullscreen" },
  render: () => (
    <div
      className="w-full min-h-screen flex flex-col items-center justify-center gap-6 p-8"
      style={{ background: "linear-gradient(160deg, #f8a8c8 0%, #e83b82 60%, #8a1e4a 100%)" }}
    >
      <p className="text-white typo-heading-md opacity-70">背景コンテンツ</p>
      <p className="text-white typo-body-sm opacity-50">ボタンを押してガラスシートを開く</p>
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="secondary" size="lg">ガラスボトムシートを開く</Button>
        </SheetTrigger>
        <SheetContent side="bottom-glass" className="px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <SheetHeader className="mb-4">
            <SheetTitle>アクション</SheetTitle>
            <SheetDescription>Liquid Glass ボトムシート。</SheetDescription>
          </SheetHeader>
          <SheetFooter>
            <SheetClose asChild>
              <Button className="w-full" size="lg">実行する</Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  ),
}


// ─── Swipe-to-close (non-snap) ────────────────────────────────────────────────
//
// 内容サイズで開く通常の bottom sheet に swipe-to-close を足す例。
// snap 不要だが「バーを引っ張って閉じたい」用途（ログイン・通知・確認）向け。

export const BottomSheetSwipeToClose: Story = {
  name: "BottomSheet — swipeToClose",
  parameters: { layout: "fullscreen" },
  render: () => {
    const [open, setOpen] = React.useState(false)
    return (
      <div className="w-full min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--Surface-Secondary)] p-8">
        <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">
          シート上のどこでも下にスワイプすると閉じます（ハンドル / 本文どちらでも・30% 以上で dismiss）
        </p>
        <Button onClick={() => setOpen(true)}>シートを開く</Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent
            side="bottom"
            swipeToClose
            className="pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            <SheetHeader className="mb-4">
              <SheetTitle>確認</SheetTitle>
              <SheetDescription>
                バーでも本文でも、下にスワイプすれば閉じられます。スクロール領域は先頭にいるときだけ閉じ操作になります。
              </SheetDescription>
            </SheetHeader>
            <p className="typo-body-md text-[var(--Text-Medium-Emphasis)] mb-4">
              ログイン入力や確認ダイアログのような content-sized なシートに最適。
            </p>
            {/*
              実機（Android Chrome / iOS Safari）で textarea にフォーカスして
              仮想キーボードを開いても、シート上端（タイトル / ドラッグハンドル）
              が画面外へ抜けないことを確認する。
            */}
            <textarea
              className="w-full rounded-lg border border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)] p-3 typo-body-md text-[var(--Text-High-Emphasis)] mb-6"
              rows={3}
              placeholder="ここにフォーカスすると仮想キーボードが開きます"
            />
            <SheetFooter>
              <SheetClose asChild>
                <Button className="w-full" size="lg">確定</Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>
    )
  },
}

// #337: float シートのキーボード追従。実機（iOS Safari / WKWebView）で入力欄に
// フォーカスし、シートがキーボードの直上に収まり上端が画面外へ抜けないことを
// 確認する。背の高いコンテンツを入れてあるのは、補正が無いと上端が抜ける条件を
// 再現するため。
export const FloatSheetKeyboard: Story = {
  name: "Float — 仮想キーボード追従",
  parameters: { layout: "fullscreen" },
  render: () => {
    const [open, setOpen] = React.useState(false)
    return (
      <div className="w-full min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--Surface-Secondary)] p-8">
        <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)] text-center max-w-xs">
          実機で入力欄にフォーカスし、シートがキーボードの直上に収まる（上端が画面外へ抜けない）ことを確認します。
        </p>
        <Button onClick={() => setOpen(true)}>フローティングシートを開く</Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="float" className="p-5">
            <SheetHeader className="mb-4">
              <SheetTitle>タスクを追加</SheetTitle>
              <SheetDescription>
                キーボード表示中もこのタイトルが見えていれば正しい挙動です。
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-3 mb-6">
              {["タイトル", "メモ", "担当", "期日"].map((label, i) => (
                <FormField key={label} label={label} htmlFor={`float-kb-${i}`}>
                  <Input id={`float-kb-${i}`} placeholder={`${label}を入力`} />
                </FormField>
              ))}
            </div>
            <SheetFooter>
              <SheetClose asChild>
                <Button className="w-full" size="lg">保存</Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>
    )
  },
}

// 全画面 + スクロールありの swipeToClose。実機（SP）で全面スワイプ閉じと
// スクロール保護（途中は閉じない／先頭で下スワイプ→閉じる）を確認する用。
export const BottomSheetSwipeFullHeight: Story = {
  name: "BottomSheet — swipeToClose (full height / scrollable)",
  parameters: { layout: "fullscreen" },
  render: () => {
    const [open, setOpen] = React.useState(false)
    return (
      <div className="w-full min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--Surface-Secondary)] p-8">
        <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)] text-center max-w-xs">
          SP 確認用。本文どこでも下スワイプで閉じる（スクロールが先頭のとき）。スクロール途中は閉じずスクロール優先。
        </p>
        <Button onClick={() => setOpen(true)}>全画面シートを開く</Button>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" swipeToClose className="h-[90dvh]">
            <SheetHeader className="mb-4">
              <SheetTitle>タスク詳細</SheetTitle>
              <SheetDescription>
                バー・本文どちらでも下スワイプで閉じます。下までスクロール→先頭に戻すと再び閉じられます。
              </SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-3">
              {Array.from({ length: 30 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)] p-4 typo-body-md text-[var(--Text-High-Emphasis)]"
                >
                  行 {i + 1} — ここを下スワイプしても（先頭なら）閉じる。スクロール中は閉じない。
                </div>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    )
  },
}

// ─── Snap points ──────────────────────────────────────────────────────────────

export const BottomSheetSnap: Story = {
  name: "BottomSheet — Snap 0.4/0.9",
  parameters: { layout: "fullscreen" },
  render: () => {
    const [open, setOpen] = React.useState(false)
    const [snap, setSnap] = React.useState<number | string | null>(0.9)
    return (
      <div className="w-full min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--Surface-Secondary)] p-8">
        <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">
          現在の snap: <code>{String(snap)}</code>
        </p>
        <Button onClick={() => setOpen(true)}>2段階シートを開く</Button>
        <Sheet
          open={open}
          onOpenChange={setOpen}
          snapPoints={[0.4, 0.9]}
          activeSnapPoint={snap}
          setActiveSnapPoint={setSnap}
        >
          <SheetContent side="bottom" className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <SheetHeader className="mb-4">
              <SheetTitle>2段階ボトムシート</SheetTitle>
              <SheetDescription>
                ドラッグハンドルを上下にドラッグすると 40% / 90% に吸着します。最下段より下にドラッグすると閉じます。
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-3 typo-body-md">
              {Array.from({ length: 20 }).map((_, i) => (
                <p key={i} className="rounded-lg bg-[var(--Surface-Secondary)] p-3">
                  コンテンツ行 {i + 1}
                </p>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    )
  },
}


// ─── Snap: 中身から引く ──────────────────────────────────────────────────────
//
// iOS 標準のシートと同じく、中身（本文）から引いてもシートが動く。
// - 下の段で中身が一番上なら、中身から上へ引くと先にシートが広がる（中身はスクロールしない）
// - 中身が一番上なら、中身から下へ引くとシートが下がる（一番下の段より下へ引くと閉じる）
// - 一番上の段では、上へ引くと中身がスクロールする（シートが一番上の段に着いた後は、指を一度離してから）
// - 押せる部品の上から引いたときは押下にならない。タップなら押せる。入力欄から始めた指は入力欄のもの
// 行は select-none にしてあるので、マウスで行の文字の上から引いても動かせる（文字を選べる段落は別に置いた）。

function SnapBodyPullDemo() {
  const [open, setOpen] = React.useState(false)
  const [snap, setSnap] = React.useState<number | string | null>(0.4)
  const [count, setCount] = React.useState(0)
  const [memo, setMemo] = React.useState("")
  return (
    <div className="w-full min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--Surface-Secondary)] p-8">
      <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">
        現在の snap: <code data-testid="snap-value">{String(snap)}</code> / 押した回数:{" "}
        <code data-testid="count-value">{count}</code>
      </p>
      <Button data-testid="open" onClick={() => setOpen(true)}>
        中身から引けるシートを開く
      </Button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setSnap(0.4)
        }}
        snapPoints={[0.4, 0.9]}
        activeSnapPoint={snap}
        setActiveSnapPoint={setSnap}
      >
        <SheetContent side="bottom" className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <SheetHeader className="mb-4">
            <SheetTitle>中身から引けるシート</SheetTitle>
            <SheetDescription>
              中身のどこからでも上下に引けます。一番上の段では、上へ引くと中身がスクロールします。
            </SheetDescription>
          </SheetHeader>
          <div className="space-y-3 typo-body-md">
            <Button data-testid="count" variant="secondary" className="w-full" onClick={() => setCount((n) => n + 1)}>
              押した回数 {count}
            </Button>
            <FormField label="メモ">
              <Input data-testid="memo" value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="ここに入力" />
            </FormField>
            <p data-testid="selectable-text" className="text-[var(--Text-Medium-Emphasis)]">
              この段落の文字はマウスで選べます（文字の上から始めたマウスのドラッグは文字選択になり、シートは動きません）。
            </p>
            {Array.from({ length: 24 }).map((_, i) => (
              <p
                key={i}
                data-testid={`row-${i + 1}`}
                className="select-none rounded-lg bg-[var(--Surface-Secondary)] p-3 text-[var(--Text-High-Emphasis)]"
              >
                コンテンツ行 {i + 1}
              </p>
            ))}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

export const BottomSheetSnapBodyPull: Story = {
  name: "BottomSheet — Snap 中身から引く",
  parameters: { layout: "fullscreen" },
  render: () => <SnapBodyPullDemo />,
}


// ─── Snap (push-up layout) ────────────────────────────────────────────────────
//
// 上半分が「メディアプレースホルダー」、下半分がスナップ式のシート。
// シート展開に応じてメディア領域の高さを縮め、シートと並ぶように見せる
// "push-up" レイアウト。Sheet 側は `overlay={false}` で背景を出さず、
// `activeSnapPoint` の連続更新を受けて親が `flex` のサイズを動かす。

export const BottomSheetPushUp: Story = {
  name: "BottomSheet — Snap (push-up layout)",
  parameters: { layout: "fullscreen" },
  render: () => {
    const [open, setOpen] = React.useState(true)
    const [snap, setSnap] = React.useState<number | string | null>(0.65)

    // メディア領域の高さ = (1 - 現在の snap) × viewport
    const mediaRatio = React.useMemo(() => {
      if (!open || snap == null) return 1
      const n = typeof snap === "number" ? snap : parseFloat(snap)
      return Math.max(0, Math.min(1, 1 - n))
    }, [open, snap])

    return (
      <div className="w-full h-screen flex flex-col bg-black text-white overflow-hidden">
        {/* メディア領域（snap に追従して縮む） */}
        <div
          className="flex items-center justify-center bg-[linear-gradient(135deg,#1f2937,#4b5563)] transition-[height] duration-150"
          style={{ height: `${mediaRatio * 100}%` }}
        >
          <div className="text-center">
            <p className="typo-heading-md opacity-80">メディアプレースホルダー</p>
            <p className="typo-body-sm opacity-50 mt-1">
              snap に追従して縮みます
            </p>
            {!open && (
              <Button
                className="mt-4"
                onClick={() => {
                  setSnap(0.65)
                  setOpen(true)
                }}
              >
                シートを開く
              </Button>
            )}
          </div>
        </div>

        <Sheet
          open={open}
          onOpenChange={setOpen}
          snapPoints={[0.65, 1]}
          activeSnapPoint={snap}
          setActiveSnapPoint={setSnap}
          overlay={false}
        >
          <SheetContent
            side="bottom"
            className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            <SheetClose asChild>
              <button
                type="button"
                aria-label="閉じる"
                className="absolute top-4 right-4 w-11 h-11 inline-flex items-center justify-center rounded-full bg-[var(--Surface-Secondary)] text-[var(--Text-Medium-Emphasis)] hover:bg-[var(--Surface-Tertiary)] active:opacity-70 transition-opacity"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M4 4L14 14M14 4L4 14"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </SheetClose>
            <SheetHeader className="mb-4 pr-14">
              <SheetTitle>詳細</SheetTitle>
              <SheetDescription>
                ハンドルを上下にドラッグして 65% / 100% に吸い寄せ。下に強くドラッグで閉じる。
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-3 typo-body-md">
              {Array.from({ length: 20 }).map((_, i) => (
                <p
                  key={i}
                  className="rounded-lg bg-[var(--Surface-Secondary)] p-3"
                >
                  項目 {i + 1}
                </p>
              ))}
            </div>
          </SheetContent>
        </Sheet>
      </div>
    )
  },
}

// ─── Nested sheets (#158) ──────────────────────────────────────────────────────
//
// 多段 Sheet: 下のシート（全画面 bottom）の上に、確認用の 2 枚目シートを開く。
// 修正前は overlay z-40 / content z-50 が両インスタンス共通固定だったため、
// 2 枚目の overlay が 1 枚目の全画面 content（同じ z-50）に覆われ暗転しなかった。
// 現在はグローバルスタックの深度に応じて z が繰り上がる
// （1 枚目: overlay 40 / content 50、2 枚目: overlay 60 / content 70）ため、
// 2 枚目の overlay が 1 枚目の content の上に正しく重なって暗転する。
export const NestedSheets: Story = {
  name: "BottomSheet — nested (#158)",
  parameters: { layout: "fullscreen" },
  render: () => {
    const [outerOpen, setOuterOpen] = React.useState(false)
    const [innerOpen, setInnerOpen] = React.useState(false)
    return (
      <div className="w-full min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--Surface-Secondary)] p-8">
        <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)] text-center max-w-sm">
          1 枚目（全画面）を開いてから「確認シートを開く」を押すと 2 枚目が重なる。
          2 枚目の背後（1 枚目の内容）が正しく暗転していれば OK。
        </p>
        <Button onClick={() => setOuterOpen(true)}>1 枚目のシートを開く</Button>
        <Sheet open={outerOpen} onOpenChange={setOuterOpen}>
          <SheetContent side="bottom" className="h-[90dvh]">
            <SheetHeader className="mb-4">
              <SheetTitle>1 枚目（全画面）</SheetTitle>
              <SheetDescription>
                ここから 2 枚目の確認シートを開ける。2 枚目が開いている間、この内容がうっすら暗転して見えるはず。
              </SheetDescription>
            </SheetHeader>
            <Button onClick={() => setInnerOpen(true)} className="mb-4">
              確認シートを開く
            </Button>
            <div className="flex flex-col gap-3">
              {Array.from({ length: 15 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)] p-4 typo-body-md text-[var(--Text-High-Emphasis)]"
                >
                  1 枚目の行 {i + 1}
                </div>
              ))}
            </div>
          </SheetContent>
        </Sheet>
        {/*
          2 枚目は 1 枚目の <SheetContent> の子として開くトリガーだが、
          Portal 先は共に document.body なので DOM 上は兄弟。
          グローバルスタック（Context ではない）で深度を判定する理由の実例。
        */}
        <Sheet open={innerOpen} onOpenChange={setInnerOpen}>
          <SheetContent
            side="bottom"
            swipeToClose
            className="pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            <SheetHeader className="mb-4">
              <SheetTitle>確認</SheetTitle>
              <SheetDescription>
                この確認シートの overlay が 1 枚目のシート全体を正しく覆って暗転していることを確認する。
              </SheetDescription>
            </SheetHeader>
            <SheetFooter>
              <SheetClose asChild>
                <Button variant="secondary" className="w-full">キャンセル</Button>
              </SheetClose>
              <Button className="w-full" onClick={() => setInnerOpen(false)}>
                確定
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      </div>
    )
  },
}

// ─────────────────────────────────────────────────────────────
// interaction 回帰テスト（issue #256 / `npm run test:interaction`）
// ─────────────────────────────────────────────────────────────

/**
 * 開いた直後にシート内を操作でき、閉じるボタンで閉じることの回帰テスト。
 *
 * 由来: v1.48.1 / v1.48.3 の Modal 入場アニメーション系 fix（eba450b, 69c9bf4）。
 * Web 側では snap の driver が異なるため、ここでは
 * 「入場アニメーション中に pointer-events が塞がらないか」を回帰点として押さえる。
 */
export const OpensAndIsImmediatelyInteractive: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => {
    const onConfirm = fn()
    return (
      <Sheet>
        <SheetTrigger asChild>
          <Button data-testid="open">ボトムシートを開く</Button>
        </SheetTrigger>
        <SheetContent side="bottom" className="px-5 pt-5 pb-6">
          <SheetHeader className="mb-4">
            <SheetTitle>シートタイトル</SheetTitle>
            <SheetDescription>入場アニメーション直後の操作性を検証します。</SheetDescription>
          </SheetHeader>
          <SheetFooter>
            <Button data-testid="confirm" className="w-full" onClick={onConfirm}>確定</Button>
            <SheetClose asChild>
              <Button data-testid="close" variant="secondary" className="w-full">閉じる</Button>
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))

    const sheet = await body.findByRole("dialog")
    // 入場アニメーション中でも操作を受け付けること
    await expect(getComputedStyle(sheet).pointerEvents).not.toBe("none")
    await userEvent.click(within(sheet).getByTestId("confirm"))

    // 閉じるボタンで閉じ、フォーカスがトリガーに戻る
    await userEvent.click(within(sheet).getByTestId("close"))
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull())
    await expect(canvas.getByTestId("open")).toHaveFocus()
  },
}

// ─────────────────────────────────────────────────────────────
// aria-describedby 自動紐付けの回帰テスト（issue #485）
// ─────────────────────────────────────────────────────────────

function resolveSheetDescribedBy(sheet: HTMLElement) {
  const id = sheet.getAttribute("aria-describedby")
  if (!id) return null
  return document.getElementById(id)
}

/**
 * 子として置いた `<SheetDescription>` が `aria-describedby` に自動で紐付く（#485）。
 */
export const ChildDescriptionIsLinked: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button data-testid="open">開く</Button>
      </SheetTrigger>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>説明の紐付け</SheetTitle>
          <SheetDescription>子に置いた説明文です。</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitFor(() =>
      expect(resolveSheetDescribedBy(sheet)).toHaveTextContent("子に置いた説明文です。")
    )
  },
}

/** swipeToClose 版（別の Content 実装）でも同じく紐付く。 */
export const ChildDescriptionIsLinkedWithSwipeToClose: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button data-testid="open">開く</Button>
      </SheetTrigger>
      <SheetContent side="bottom" swipeToClose>
        <SheetHeader>
          <SheetTitle>スワイプで閉じるシート</SheetTitle>
          <SheetDescription>スワイプ版の説明文です。</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitFor(() =>
      expect(resolveSheetDescribedBy(sheet)).toHaveTextContent("スワイプ版の説明文です。")
    )
  },
}

/** Description を置かないシートでは `aria-describedby` を出さない。 */
export const NoDescriptionLeavesNoDescribedBy: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button data-testid="open">開く</Button>
      </SheetTrigger>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>説明なし</SheetTitle>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitFor(() => expect(sheet).not.toHaveAttribute("aria-describedby"))
  },
}

/** snap モード（SnapBottomSheetContent 実装）でも紐付く。 */
export const ChildDescriptionIsLinkedWithSnapPoints: Story = {
  tags: ["interaction", "!autodocs"],
  render: function SnapDescribedBy() {
    const [open, setOpen] = React.useState(false)
    const [snap, setSnap] = React.useState<number | string | null>(0.9)
    return (
      <div>
        <Button data-testid="open" onClick={() => setOpen(true)}>開く</Button>
        <Sheet
          open={open}
          onOpenChange={setOpen}
          snapPoints={[0.4, 0.9]}
          activeSnapPoint={snap}
          setActiveSnapPoint={setSnap}
        >
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>snap シート</SheetTitle>
              <SheetDescription>snap 版の説明文です。</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      </div>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitFor(() =>
      expect(resolveSheetDescribedBy(sheet)).toHaveTextContent("snap 版の説明文です。")
    )
  },
}

/** swipeToClose のサイドドロワー（SwipeToCloseSideDrawer 実装）でも紐付く。 */
export const ChildDescriptionIsLinkedWithSwipeSideDrawer: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button data-testid="open">開く</Button>
      </SheetTrigger>
      <SheetContent side="right" swipeToClose>
        <SheetHeader>
          <SheetTitle>サイドドロワー</SheetTitle>
          <SheetDescription>ドロワー版の説明文です。</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitFor(() =>
      expect(resolveSheetDescribedBy(sheet)).toHaveTextContent("ドロワー版の説明文です。")
    )
  },
}

/** `description` prop 経由の sr-only 説明も従来どおり紐付く。 */
export const DescriptionPropIsLinked: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button data-testid="open">開く</Button>
      </SheetTrigger>
      <SheetContent side="bottom" description="prop 経由の説明です。">
        <SheetHeader>
          <SheetTitle>prop 経由</SheetTitle>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitFor(() =>
      expect(resolveSheetDescribedBy(sheet)).toHaveTextContent("prop 経由の説明です。")
    )
  },
}

/** 呼び出し側が明示した `aria-describedby` は自動紐付けより優先される。 */
export const ExplicitDescribedByWins: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <div>
      <p id="external-sheet-desc-485">シート外に置いた説明です。</p>
      <Sheet>
        <SheetTrigger asChild>
          <Button data-testid="open">開く</Button>
        </SheetTrigger>
        <SheetContent side="bottom" aria-describedby="external-sheet-desc-485">
          <SheetHeader>
            <SheetTitle>明示指定</SheetTitle>
            <SheetDescription>子の説明文（こちらは使われない）。</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitFor(() =>
      expect(sheet).toHaveAttribute("aria-describedby", "external-sheet-desc-485")
    )
  },
}

// ─────────────────────────────────────────────────────────────
// swipeToClose が子要素の操作を奪わない回帰テスト（issue #787）
// ─────────────────────────────────────────────────────────────

/**
 * 要素の中心からマウスのボタンを押したまま (dx, dy) だけ動かして離す。
 * pointer イベントを直接送る（シートのジェスチャは pointerType / buttons /
 * timeStamp だけを見るため、実機のマウス操作と同じ経路を通る）。
 */
async function mouseDragFrom(el: HTMLElement, dx: number, dy: number) {
  const rect = el.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  const send = (type: string, cx: number, cy: number, buttons: number) =>
    el.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: cx,
        clientY: cy,
        button: 0,
        buttons,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
      })
    )
  const steps = 5
  send("pointerdown", x, y, 1)
  for (let i = 1; i <= steps; i++) {
    await new Promise((r) => setTimeout(r, 16))
    send("pointermove", x + (dx * i) / steps, y + (dy * i) / steps, 1)
  }
  send("pointerup", x + dx, y + dy, 0)
}

/**
 * 開いた直後のシートは、下（横）から入ってくる途中（ばね）。位置を比べる前に、止まるまで
 * （transform が 3 フレーム続けて変わらなくなるまで）待つ。
 */
async function waitForSheetAtRest(sheet: HTMLElement) {
  let last = sheet.style.transform
  let still = 0
  for (let i = 0; i < 180 && still < 3; i++) {
    await new Promise((resolve) => requestAnimationFrame(resolve))
    still = sheet.style.transform === last ? still + 1 : 0
    last = sheet.style.transform
  }
}

/**
 * swipeToClose のボトムシートで、textarea や本文の文字の上からマウスで真下へ
 * ドラッグしてもシートは動かず閉じない。ドラッグハンドルからは従来どおり
 * 閉じられる（#787）。
 */
export const SwipeToCloseKeepsTextareaDrag: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button data-testid="open">開く</Button>
      </SheetTrigger>
      <SheetContent side="bottom" swipeToClose>
        <SheetHeader className="mb-4">
          <SheetTitle>会議メモ</SheetTitle>
        </SheetHeader>
        <Textarea data-testid="memo" aria-label="メモ" rows={3} defaultValue="ここをなぞって文字を選びます" />
        <p data-testid="body-text" className="typo-body-md text-[var(--Text-Medium-Emphasis)] mt-4">
          決まったことは、この下の欄にまとめて残します。
        </p>
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitForSheetAtRest(sheet)

    const rest = sheet.style.transform
    await mouseDragFrom(within(sheet).getByTestId("memo"), 0, 250)
    await expect(sheet).toHaveAttribute("data-state", "open")
    await expect(sheet.style.transform).toBe(rest)

    // 本文の文字の上からマウスで真下へなぞっても、文字選択として扱い動かない
    await mouseDragFrom(within(sheet).getByTestId("body-text"), 0, 250)
    await expect(sheet).toHaveAttribute("data-state", "open")
    await expect(sheet.style.transform).toBe(rest)

    // ハンドルからのスワイプ閉じは変わらない
    const handle = sheet.querySelector<HTMLElement>("[data-sheet-drag-handle]")
    await expect(handle).not.toBeNull()
    await mouseDragFrom(handle!, 0, 400)
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull())
  },
}

/**
 * swipeToClose の右ドロワーで、Slider のつまみを閉じる方向（右）へドラッグしても
 * ドロワーは動かず閉じない。本文の文字の上からのマウスドラッグも文字選択として
 * 扱う。文字の無い余白からのスワイプ閉じは変わらない（#787）。
 */
export const SwipeToCloseKeepsSliderDrag: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button data-testid="open">開く</Button>
      </SheetTrigger>
      <SheetContent side="right" swipeToClose>
        <SheetHeader className="mb-4">
          <SheetTitle>絞り込み</SheetTitle>
        </SheetHeader>
        <Slider aria-label="価格" defaultValue={[10]} />
        <p data-testid="body-text" className="typo-body-md text-[var(--Text-Medium-Emphasis)] mt-6">
          価格帯を選ぶと、条件に合う商品だけを表示します。
        </p>
        <div data-testid="blank" className="mt-6 h-24" />
      </SheetContent>
    </Sheet>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitForSheetAtRest(sheet)

    const rest = sheet.style.transform
    await mouseDragFrom(within(sheet).getByRole("slider"), 300, 0)
    await expect(sheet).toHaveAttribute("data-state", "open")
    await expect(sheet.style.transform).toBe(rest)

    // 本文の文字の上からのマウスドラッグは文字選択として扱い、ドロワーは動かない
    await mouseDragFrom(within(sheet).getByTestId("body-text"), 300, 0)
    await expect(sheet).toHaveAttribute("data-state", "open")
    await expect(sheet.style.transform).toBe(rest)

    // 文字も除外対象も無い余白からのスワイプ閉じは変わらない
    await mouseDragFrom(within(sheet).getByTestId("blank"), 300, 0)
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull())
  },
}

/**
 * snap のシートを中身から引く（マウス）。下の段で上へ引くと広がる・一番上の段で中身が一番上なら
 * 下へ引くと下がる・押せる部品の上から引いても押下にならずタップなら押せる・入力欄から始めた指では
 * 動かない。実ブラウザのタッチ（ブラウザのスクロールとの取り合い）は
 * __tests__/browser/sheet-interruptible.test.tsx（chromium の本物のタッチ）。
 */
export const SnapBodyPullMouse: Story = {
  tags: ["interaction", "!autodocs"],
  parameters: { layout: "fullscreen" },
  render: () => <SnapBodyPullDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const sheet = await body.findByRole("dialog")
    await waitForSheetAtRest(sheet)
    await expect(sheet).toHaveAttribute("data-snap-active", "0.4")

    // 下の段で中身（行）から上へ引くと、シートが広がる
    await mouseDragFrom(within(sheet).getByTestId("row-1"), 0, -300)
    await waitFor(() => expect(sheet).toHaveAttribute("data-snap-active", "0.9"))
    await waitForSheetAtRest(sheet)

    // 中身が一番上なら、中身から下へ引くとシートが下がる
    await mouseDragFrom(within(sheet).getByTestId("row-1"), 0, 300)
    await waitFor(() => expect(sheet).toHaveAttribute("data-snap-active", "0.4"))
    await waitForSheetAtRest(sheet)

    // 押せる部品の上から引いたら、シートは動くが押下にはならない
    const countButton = within(sheet).getByTestId("count")
    await mouseDragFrom(countButton, 0, -300)
    countButton.click()
    await waitFor(() => expect(sheet).toHaveAttribute("data-snap-active", "0.9"))
    await expect(canvas.getByTestId("count-value")).toHaveTextContent("0")
    await waitForSheetAtRest(sheet)
    // タップなら押せる（引いた直後の click を捨てる時間が過ぎてから）
    await new Promise((r) => setTimeout(r, 450))
    await userEvent.click(countButton)
    await expect(canvas.getByTestId("count-value")).toHaveTextContent("1")

    // 入力欄から始めた指ではシートは動かない（#787）
    const rest = sheet.style.transform
    await mouseDragFrom(within(sheet).getByTestId("memo"), 0, 300)
    await expect(sheet).toHaveAttribute("data-snap-active", "0.9")
    await expect(sheet.style.transform).toBe(rest)
    // 文字の上から始めたマウスのドラッグは文字選択（#787）
    await mouseDragFrom(within(sheet).getByTestId("selectable-text"), 0, 300)
    await expect(sheet).toHaveAttribute("data-snap-active", "0.9")
    await expect(sheet.style.transform).toBe(rest)
  },
}
