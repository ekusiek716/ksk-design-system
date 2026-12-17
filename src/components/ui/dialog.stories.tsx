/**
 * @file Dialog のストーリー
 * @description モーダルダイアログコンポーネント。トリガーボタン、ヘッダー、説明、フッターアクション付き
 */
import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react"
import { expect, fn, userEvent, waitFor, within } from "storybook/test"
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogClose } from "./dialog"
import { Button } from "./button"
import { Checkbox } from "./checkbox"
import { Input } from "./input"
import { Label } from "./label"
import { RadioGroup, RadioGroupItem } from "./radio-group"
import { Sheet, SheetContent, SheetTitle } from "./sheet"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select"
import { ConfirmDialog } from "../patterns/confirm-dialog"
import { SemanticIcon } from "./semantic-icon"

const meta: Meta<typeof Dialog> = {
  title: "Components/Dialog",
  component: Dialog,
}
export default meta

type Story = StoryObj<typeof Dialog>

export const WithTrigger: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>ダイアログを開く</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>確認</DialogTitle>
          <DialogDescription>
            この操作を実行してもよろしいですか？この操作は取り消せません。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">キャンセル</Button>
          </DialogClose>
          <Button variant="destructive">削除する</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
}

export const WithForm: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>プロジェクトを作成</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>新規プロジェクト</DialogTitle>
          <DialogDescription>
            プロジェクトの基本情報を入力してください。
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="project-name">プロジェクト名</Label>
            <Input id="project-name" placeholder="プロジェクト名を入力" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="project-desc">説明</Label>
            <Input id="project-desc" placeholder="プロジェクトの説明" />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">キャンセル</Button>
          </DialogClose>
          <Button>作成する</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
}

export const FocusOptions: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>フォーカス制御を開く</Button>
      </DialogTrigger>
      <DialogContent
        autoFocus="first-input"
        closeOnEsc={false}
        restoreFocusOnClose
        bodyScrollLock
        description="初期フォーカスと閉じた後のフォーカス復帰を指定したダイアログです。"
      >
        <DialogHeader>
          <DialogTitle>招待メールを送信</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="invite-email">メールアドレス</Label>
          <Input id="invite-email" type="email" placeholder="name@example.com" />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">キャンセル</Button>
          </DialogClose>
          <Button>送信する</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
}

export const TopPositionLongList: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>チェックリストを開く</Button>
      </DialogTrigger>
      <DialogContent
        position="top"
        autoFocus="title"
        description="長いチェックリストを上部寄せで表示します。"
      >
        <DialogHeader>
          <DialogTitle>公開前チェック</DialogTitle>
          <DialogDescription>必要な項目を確認してください。</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          {[
            "画像の表示崩れがない",
            "価格と在庫数が一致している",
            "公開日時が正しい",
            "通知文面を確認した",
            "利用規約リンクが有効",
            "タグとカテゴリが適切",
            "モバイル表示を確認した",
            "管理者コメントを確認した",
          ].map((label) => (
            <label key={label} className="flex items-center gap-3">
              <Checkbox />
              <span className="typo-body-md text-[var(--Text-High-Emphasis)]">{label}</span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">キャンセル</Button>
          </DialogClose>
          <Button>完了</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
}

/**
 * position="fullscreen"（Issue #339）。inset-0 で画面いっぱいに広がり、
 * モバイルのウィザード/エディタ等 Dialog をページ代わりに使う場面向け。
 * 既定 (safeArea=true) で上下に env(safe-area-inset-top/bottom) を確保し、
 * ノッチ・ステータスバー・ホームインジケータの下にコンテンツが潜らない。
 */
export const Fullscreen: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>全画面で開く</Button>
      </DialogTrigger>
      <DialogContent
        position="fullscreen"
        autoFocus="title"
        description="全画面ダイアログのサンプルです。"
      >
        <DialogHeader>
          <DialogTitle>プロフィールを編集</DialogTitle>
          <DialogDescription>
            四辺の余白は safe-area(ノッチ/ステータスバー等)を自動で回避します。
            ルートはスクロールせず、この本文領域だけがスクロールします。
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto">
          <div className="flex flex-col gap-2">
            <Label htmlFor="fullscreen-name">名前</Label>
            <Input id="fullscreen-name" placeholder="山田 太郎" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="fullscreen-bio">自己紹介</Label>
            <Input id="fullscreen-bio" placeholder="自己紹介を入力" />
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">キャンセル</Button>
          </DialogClose>
          <Button>保存する</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
}

/**
 * スマホは全画面、md（768px）以上は中央の大きなモーダル（issue #713）。
 * `centerFrom="md"` + `size="2xl"`（1024px）+ `height="fill"`（画面 - 4rem に固定）。
 * 見出しは `DialogHeader variant="bar"`（下線付きの帯・右に閉じるボタン）、本文だけをスクロールさせる。
 * `!important` で幅・高さを上書きしない。
 */
export const FullscreenUntilMd: Story = {
  tags: ["interaction-demo"],
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>配席表を開く</Button>
      </DialogTrigger>
      <DialogContent position="fullscreen" centerFrom="md" size="2xl" height="fill" padding={false} className="flex flex-col">
        <DialogHeader
          variant="bar"
          trailing={
            <DialogClose asChild>
              <Button variant="ghost" size="icon-lg" aria-label="閉じる">
                <SemanticIcon name="close" size={20} />
              </Button>
            </DialogClose>
          }
        >
          <DialogTitle>配席表</DialogTitle>
          <DialogDescription>卓を押すと席を割り当てられます。</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <p className="typo-body-md text-[var(--Text-High-Emphasis)]">見取り図（本文だけがスクロールする）</p>
          <Input aria-label="卓名で探す" placeholder="卓名で探す" className="mt-4" />
        </div>
      </DialogContent>
    </Dialog>
  ),
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "配席表を開く" }))
    const dialog = await within(document.body).findByRole("dialog")
    await waitFor(() => expect(dialog.getAttribute("data-state")).toBe("open"))
    await expect(dialog.getAttribute("data-center-from")).toBe("md")
    const header = dialog.querySelector<HTMLElement>('[data-slot="dialog-header"]')!
    await expect(header.getAttribute("data-variant")).toBe("bar")
    await expect(header.querySelector('[data-slot="dialog-header-trailing"] button')!.getAttribute("aria-label")).toBe("閉じる")
    // 幅に応じた形（md 以上は中央・幅 1024px 以下・高さ 画面 - 4rem、md 未満は全画面）。
    // 入場の zoom・スライドが終わった後の形を測る。測りたいのは終点の形なので、アニメーションの
    // 時計が進むのを待たず、入場のアニメーションを終点へ進めてから測る（WebKit の CI で、ファイルの
    // 最初の story だけ getAnimations() が 5 秒以上空にならず落ちることがあった。2026-12-08〜17）。
    for (const animation of dialog.getAnimations()) animation.finish()
    await waitFor(() => expect(dialog.getAnimations()).toHaveLength(0))
    const r = dialog.getBoundingClientRect()
    if (window.innerWidth >= 768) {
      await expect(Math.round(r.height)).toBe(window.innerHeight - 64)
      await expect(r.width).toBeLessThanOrEqual(1024)
      await expect(Math.abs(r.left + r.width / 2 - window.innerWidth / 2)).toBeLessThanOrEqual(1)
    } else {
      await expect(Math.round(r.width)).toBe(window.innerWidth)
      await expect(Math.round(r.height)).toBe(window.innerHeight)
    }
    await userEvent.click(within(dialog).getByRole("button", { name: "閉じる" }))
    // 閉じる入退場（境界以上は zoom-out、未満は下へのスライド）の animationend を Radix が待ってから外す。
    // 入場と同じく時計を待たず、退場のアニメーションを終点へ進めて animationend を起こす
    await waitFor(() => expect(dialog.getAttribute("data-state") === "closed" || !dialog.isConnected).toBe(true))
    for (const animation of dialog.getAnimations()) animation.finish()
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull(), { timeout: 5000 })
  },
}

/**
 * 見出しの帯の閉じるボタンを DS が出す（issue #722）。`onClose` に閉じる処理を渡すだけで、
 * 右端に 48px の閉じるボタン（読み上げ名は closeLabel・既定「閉じる」）が出る。
 * DialogClose + Button を trailing に自作しない。
 */
export const HeaderBarOnClose: Story = {
  tags: ["interaction-demo"],
  render: function Render() {
    const [open, setOpen] = useState(false)
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button>ゲスト一覧を開く</Button>
        </DialogTrigger>
        <DialogContent position="fullscreen" centerFrom="md" size="xl" padding={false} className="flex flex-col">
          <DialogHeader variant="bar" onClose={() => setOpen(false)}>
            <DialogTitle>ゲスト一覧</DialogTitle>
            <DialogDescription>見出しの右端の閉じるボタンは DS が出します。</DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-6">
            <p className="typo-body-md text-[var(--Text-High-Emphasis)]">本文</p>
          </div>
        </DialogContent>
      </Dialog>
    )
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "ゲスト一覧を開く" }))
    const dialog = await within(document.body).findByRole("dialog")
    await waitFor(() => expect(dialog.getAttribute("data-state")).toBe("open"))
    const close = dialog.querySelector<HTMLElement>('[data-slot="dialog-header-close"]')!
    await expect(close.getAttribute("aria-label")).toBe("閉じる")
    // 見た目は icon-lg（--Control-Height-Lg。product theme で変わる）のまま、当たり判定は 44px 以上
    const probe = document.createElement("div")
    probe.style.width = "var(--Control-Height-Lg)"
    close.parentElement!.appendChild(probe)
    const lg = probe.getBoundingClientRect().width
    probe.remove()
    await expect(Math.round(close.getBoundingClientRect().width)).toBe(Math.round(lg))
    const hit = getComputedStyle(close, "::before")
    await expect(parseFloat(hit.width)).toBeGreaterThanOrEqual(44)
    await expect(parseFloat(hit.height)).toBeGreaterThanOrEqual(44)
    await userEvent.click(within(dialog).getByRole("button", { name: "閉じる" }))
    // CI の WebKit は退場アニメーションの待ちが既定 1000ms を超えることがあるので 5000ms 待つ
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull(), { timeout: 5000 })
  },
}

/**
 * position="fullscreen" かつ safeArea=false（オプトアウト）。
 * consumer が自前でヘッダー/フッターの safe-area を管理したい場合に使う。
 */
export const FullscreenSafeAreaOptOut: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary">全画面で開く（safeArea無効）</Button>
      </DialogTrigger>
      <DialogContent
        position="fullscreen"
        safeArea={false}
        autoFocus="title"
        description="safeArea を無効化した全画面ダイアログのサンプルです。"
      >
        <DialogHeader>
          <DialogTitle>safeArea={"false"}</DialogTitle>
          <DialogDescription>
            上下の safe-area 回避を無効化しています。consumer 側で管理する場合に使います。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">閉じる</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
}

/**
 * 既定の `orientation="split"`。2 アクションを均等幅（各 flex-1）で横並びにする。
 * モバイルのボトムシートやアプリ風 UI 向け。左=セカンダリ / 右=プライマリ。
 */
export const ReportShop: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>ショップを報告</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>ショップを報告</DialogTitle>
          <DialogDescription>報告する理由を選択してください。</DialogDescription>
        </DialogHeader>
        <RadioGroup defaultValue="misleading">
          <div className="flex items-center gap-3">
            <RadioGroupItem value="misleading" id="report-misleading" />
            <Label htmlFor="report-misleading">誤解を招く内容</Label>
          </div>
          <div className="flex items-center gap-3">
            <RadioGroupItem value="inappropriate" id="report-inappropriate" />
            <Label htmlFor="report-inappropriate">不適切なコンテンツ</Label>
          </div>
          <div className="flex items-center gap-3">
            <RadioGroupItem value="other" id="report-other" />
            <Label htmlFor="report-other">その他</Label>
          </div>
        </RadioGroup>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">キャンセル</Button>
          </DialogClose>
          <Button>次へ</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
}

/**
 * `orientation="stacked"` で旧来のレイアウトに戻す。モバイルは縦積み、
 * デスクトップは右寄せの hug 幅。3 つ以上のアクションや、右寄せにしたい
 * フォーム系ダイアログで使う。
 */
export const StackedFooter: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>ダイアログを開く</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>変更を保存</DialogTitle>
          <DialogDescription>
            編集内容を保存しますか？保存せずに閉じると変更は失われます。
          </DialogDescription>
        </DialogHeader>
        <DialogFooter orientation="stacked">
          <DialogClose asChild>
            <Button variant="secondary">キャンセル</Button>
          </DialogClose>
          <Button>保存する</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
}

// ─────────────────────────────────────────────────────────────
// interaction 回帰テスト（issue #256 / `npm run test:interaction`）
// ─────────────────────────────────────────────────────────────

/**
 * 開いた直後にすぐ操作できることの回帰テスト。
 *
 * 由来: v1.48.1 `fix(native): Modal 表示前の入口アニメーションで操作不能`(eba450b)。
 * 入場アニメーションの最中に pointer-events: none が残ると、
 * 「開いているのに押せない」状態になる。
 */
export const OpensAndIsImmediatelyInteractive: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => {
    const onConfirm = fn()
    return (
      <Dialog>
        <DialogTrigger asChild>
          <Button data-testid="open">開く</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>確認</DialogTitle>
            <DialogDescription>入場アニメーション直後の操作性を検証します。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button data-testid="confirm" onClick={onConfirm}>OK</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))

    const dialog = await body.findByRole("dialog")
    // 入場アニメーション中は opacity 0 なので toBeVisible は使わない。
    // ここで見たいのは「描画されているか」ではなく「操作できるか」。
    await expect(dialog).toBeInTheDocument()

    // 入場アニメーションの完了を待たずに操作できること。
    // pointer-events が塞がっていれば userEvent.click がここで失敗する。
    const confirm = within(dialog).getByTestId("confirm")
    await expect(getComputedStyle(dialog).pointerEvents).not.toBe("none")
    await userEvent.click(confirm)
  },
}

/**
 * 幅の段（size）。既定 md は従来どおり 480px。sm / lg / xl は opt-in で、
 * 狭い画面では段に関係なく左右 24px を残す幅が優先される。
 * 実幅は viewport に依存するため、play は適用された max-w クラスで固定する。
 */
export const Sizes: Story = {
  tags: ["interaction-demo"],
  render: () => (
    <div className="flex flex-wrap gap-3">
      {(["sm", "md", "lg", "xl"] as const).map((size) => (
        <Dialog key={size}>
          <DialogTrigger asChild>
            <Button variant="secondary" data-testid={`open-${size}`}>{size}</Button>
          </DialogTrigger>
          <DialogContent size={size}>
            <DialogHeader>
              <DialogTitle>size=&quot;{size}&quot;</DialogTitle>
              <DialogDescription>幅の段を切り替えるデモです。</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary">閉じる</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ))}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)
    const expected = {
      sm: "sm:max-w-[400px]",
      md: "sm:max-w-[480px]",
      lg: "sm:max-w-[640px]",
      xl: "sm:max-w-[800px]",
    } as const
    for (const size of ["sm", "md", "lg", "xl"] as const) {
      await userEvent.click(canvas.getByTestId(`open-${size}`))
      const dialog = await body.findByRole("dialog")
      await expect(dialog.className).toContain(expected[size])
      await userEvent.click(within(dialog).getByRole("button", { name: "閉じる" }))
      await waitFor(() => expect(body.queryByRole("dialog")).toBeNull(), { timeout: 5000 })
    }
  },
}

/** Esc キーで閉じる。 */
export const ClosesOnEscape: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button data-testid="open">開く</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Esc で閉じる</DialogTitle>
          <DialogDescription>Escape キーでダイアログが閉じることを検証します。</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    await expect(await body.findByRole("dialog")).toBeInTheDocument()

    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(body.queryByRole("dialog")).toBeNull())

    // 閉じたあとフォーカスがトリガーに戻ること
    await expect(canvas.getByTestId("open")).toHaveFocus()
  },
}

/** フォーカスがダイアログ内にトラップされる。 */
export const TrapsFocus: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <div>
      <Button data-testid="outside">ダイアログ外のボタン</Button>
      <Dialog>
        <DialogTrigger asChild>
          <Button data-testid="open">開く</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>フォーカストラップ</DialogTitle>
            <DialogDescription>Tab を回してもダイアログ外に出ないことを検証します。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button data-testid="a">A</Button>
            <Button data-testid="b">B</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const dialog = await body.findByRole("dialog")

    // 何度 Tab しても、フォーカスは常にダイアログの内側に留まる
    for (let i = 0; i < 8; i++) {
      await userEvent.tab()
      await expect(
        dialog.contains(document.activeElement),
        `Tab ${i + 1} 回目でフォーカスがダイアログ外（${document.activeElement?.outerHTML?.slice(0, 80)}）に出た`
      ).toBe(true)
    }
  },
}

/**
 * Sheet（多段含む）の上に開いた Dialog が最前面に来る回帰テスト（issue #340）。
 *
 * 由来: Dialog が Sheet の「開いた順スタック」に参加しておらず z が --Z-Modal
 * 固定だったため、多段 Sheet（content = 60 + 段数*20）の上では後から開いた
 * Dialog が確実に覆われていた。ここでは z 値ではなく「その座標で実際に最前面に
 * 居るか」（elementFromPoint）を見る。
 */
export const StacksAboveNestedSheets: Story = {
  tags: ["interaction", "!autodocs"],
  render: function DialogOverNestedSheets() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <Sheet open>
          <SheetContent side="bottom">
            <SheetTitle>1 枚目のシート</SheetTitle>
          </SheetContent>
        </Sheet>
        <Sheet open>
          <SheetContent side="bottom">
            <SheetTitle>2 枚目のシート</SheetTitle>
            <Button data-testid="open" onClick={() => setOpen(true)}>
              ダイアログを開く
            </Button>
          </SheetContent>
        </Sheet>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent description="多段シートの上から確認します">
            <DialogHeader>
              <DialogTitle>シートの上のダイアログ</DialogTitle>
            </DialogHeader>
            <DialogFooter>
              <Button data-testid="confirm">確認する</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    )
  },
  play: async () => {
    const body = within(document.body)
    await userEvent.click(await body.findByTestId("open"))

    const confirm = await body.findByTestId("confirm")
    // 入場アニメーションが終わり、実際にその座標の最前面が確認ボタンになること。
    await waitFor(() => {
      const r = confirm.getBoundingClientRect()
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      expect(confirm.contains(top)).toBe(true)
    })
    await userEvent.click(confirm)
  },
}

/**
 * Sheet の上に開いた ConfirmDialog（AlertDialog 基盤）が最前面に来る回帰テスト
 * （issue #340 の元症状）。Alert 層は基底が --Z-Alert-* のまま、スタック段数ぶんを
 * 加算する。
 */
export const ConfirmDialogStacksAboveSheet: Story = {
  tags: ["interaction", "!autodocs"],
  render: function ConfirmOverSheet() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <Sheet open>
          <SheetContent side="bottom">
            <SheetTitle>下地のシート</SheetTitle>
            <Button data-testid="open" onClick={() => setOpen(true)}>
              削除する
            </Button>
          </SheetContent>
        </Sheet>
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title="削除しますか"
          description="この操作は取り消せません。"
          variant="destructive"
          confirmLabel="削除する"
          onConfirm={() => {}}
        />
      </>
    )
  },
  play: async () => {
    const body = within(document.body)
    await userEvent.click(await body.findByTestId("open"))

    const alert = await body.findByRole("alertdialog")
    const confirm = within(alert).getByRole("button", { name: "削除する" })

    await waitFor(() => {
      const r = confirm.getBoundingClientRect()
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      expect(confirm.contains(top)).toBe(true)
    })
    await userEvent.click(confirm)
  },
}

/**
 * #341: DialogTitle の `level`（見出しの役割）。
 * 全画面サーフェス配下では既定が「画面タイトル / H1」相当
 * (typo-heading-2xl) に上がる。値の正本は contracts/composition.json の
 * textHierarchy。
 */
export const TitleLevelFullscreenDefault: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>全画面（level 未指定 = 画面タイトル）</Button>
      </DialogTrigger>
      <DialogContent position="fullscreen" description="全画面配下の既定サイズ。">
        <DialogHeader>
          <DialogTitle>配席表</DialogTitle>
          <DialogDescription>
            level を渡していませんが、全画面サーフェス配下なので
            typo-heading-2xl（画面タイトル / H1）で表示されます。
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),
}

/**
 * #341: 明示した level は文脈より常に優先される。
 * 全画面配下でも level="card" ならカード見出し (typo-heading-md) になる。
 */
export const TitleLevelExplicit: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>全画面（level=&quot;card&quot; を明示）</Button>
      </DialogTrigger>
      <DialogContent position="fullscreen" description="明示 level の優先。">
        <DialogHeader>
          <DialogTitle level="card">配席表</DialogTitle>
          <DialogDescription>
            全画面配下でも、明示した level="card"（typo-heading-md）が勝ちます。
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),
}

/**
 * #341: 非全画面（中央ダイアログ）の既定は従来どおり typo-heading-lg。
 * 既存 consumer の見た目を一斉に変えないため、既定を引き上げるのは
 * 全画面級サーフェスの配下だけに限定している。
 */
export const TitleLevelCenterDefault: Story = {
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>中央ダイアログ（level 未指定 = 従来サイズ）</Button>
      </DialogTrigger>
      <DialogContent description="非全画面の既定サイズ。">
        <DialogHeader>
          <DialogTitle>設定を変更</DialogTitle>
          <DialogDescription>
            中央ダイアログの既定は従来どおり typo-heading-lg です。
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),
}

// ─────────────────────────────────────────────────────────────
// aria-describedby 自動紐付けの回帰テスト（issue #485）
// ─────────────────────────────────────────────────────────────

/** 紐付いた説明文のテキストを DOM から解決する。 */
function resolveDescribedBy(dialog: HTMLElement) {
  const id = dialog.getAttribute("aria-describedby")
  if (!id) return null
  return document.getElementById(id)
}

/**
 * 子として置いた `<DialogDescription>` が `aria-describedby` に自動で紐付く。
 *
 * 由来: #485。`description` prop 未指定時に `aria-describedby={undefined}` を
 * 明示する実装が Radix の自動紐付けまで打ち消し、JSDoc の案内どおり子に
 * Description を置いてもスクリーンリーダーへ説明が届かなかった。
 */
export const ChildDescriptionIsLinked: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button data-testid="open">開く</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>説明の紐付け</DialogTitle>
          <DialogDescription>子に置いた説明文です。</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const dialog = await body.findByRole("dialog")

    await waitFor(() => {
      const described = resolveDescribedBy(dialog)
      expect(described).not.toBeNull()
      expect(described).toHaveTextContent("子に置いた説明文です。")
    })
    // 紐付け先は実在する要素なので Radix の "Missing Description" 条件には当たらない
    await expect(dialog.contains(resolveDescribedBy(dialog))).toBe(true)
  },
}

/**
 * Description を置かないダイアログでは `aria-describedby` を出さない
 * （Radix の "Missing Description" 警告抑制の回帰テスト）。
 */
export const NoDescriptionLeavesNoDescribedBy: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button data-testid="open">開く</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>説明なし</DialogTitle>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const dialog = await body.findByRole("dialog")
    await waitFor(() => expect(dialog).not.toHaveAttribute("aria-describedby"))
  },
}

/** `description` prop 経由の sr-only 説明も従来どおり紐付く。 */
export const DescriptionPropIsLinked: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button data-testid="open">開く</Button>
      </DialogTrigger>
      <DialogContent description="prop 経由の説明です。">
        <DialogHeader>
          <DialogTitle>prop 経由</DialogTitle>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const dialog = await body.findByRole("dialog")
    await waitFor(() =>
      expect(resolveDescribedBy(dialog)).toHaveTextContent("prop 経由の説明です。")
    )
  },
}

/** 呼び出し側が明示した `aria-describedby` は自動紐付けより優先される。 */
export const ExplicitDescribedByWins: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <div>
      <p id="external-desc-485">ダイアログ外に置いた説明です。</p>
      <Dialog>
        <DialogTrigger asChild>
          <Button data-testid="open">開く</Button>
        </DialogTrigger>
        <DialogContent aria-describedby="external-desc-485">
          <DialogHeader>
            <DialogTitle>明示指定</DialogTitle>
            <DialogDescription>子の説明文（こちらは使われない）。</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const dialog = await body.findByRole("dialog")
    await waitFor(() =>
      expect(dialog).toHaveAttribute("aria-describedby", "external-desc-485")
    )
  },
}

/**
 * 開いたあとに、子孫コンポーネントが自分の state で Description を出し入れしても
 * 紐付けが追随する（#485）。DialogContent 自体は再レンダーされないため、
 * MutationObserver での監視が効いていないとここで落ちる。
 */
export const DynamicChildDescriptionIsLinked: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => {
    function Step() {
      const [showDesc, setShowDesc] = useState(false)
      return (
        <DialogHeader>
          <DialogTitle>あとから出る説明</DialogTitle>
          {showDesc && <DialogDescription>あとから出した説明文です。</DialogDescription>}
          <Button data-testid="toggle" onClick={() => setShowDesc((v) => !v)}>
            説明を切り替え
          </Button>
        </DialogHeader>
      )
    }
    return (
      <Dialog>
        <DialogTrigger asChild>
          <Button data-testid="open">開く</Button>
        </DialogTrigger>
        <DialogContent>
          <Step />
        </DialogContent>
      </Dialog>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)

    await userEvent.click(canvas.getByTestId("open"))
    const dialog = await body.findByRole("dialog")
    await expect(dialog).not.toHaveAttribute("aria-describedby")

    await userEvent.click(within(dialog).getByTestId("toggle"))
    await waitFor(() =>
      expect(resolveDescribedBy(dialog)).toHaveTextContent("あとから出した説明文です。")
    )

    // 消したら参照も外れる（宙ぶらりんの aria-describedby を残さない）
    await userEvent.click(within(dialog).getByTestId("toggle"))
    await waitFor(() => expect(dialog).not.toHaveAttribute("aria-describedby"))
  },
}

/** Dialog 内の Select を閉じても、外側の操作とフォーカスを失わない。 */
export const NestedSelectKeyboard: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <Dialog>
      <DialogTrigger asChild>
        <Button>カテゴリ設定を開く</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>カテゴリ設定</DialogTitle>
          <DialogDescription>カテゴリを選択してください。</DialogDescription>
        </DialogHeader>
        <Select defaultValue="design">
          <SelectTrigger aria-label="カテゴリ">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="design">デザイン</SelectItem>
            <SelectItem value="development">開発</SelectItem>
          </SelectContent>
        </Select>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">閉じる</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const body = within(document.body)
    const opener = canvas.getByRole("button", { name: "カテゴリ設定を開く" })
    await userEvent.click(opener)
    const dialog = await body.findByRole("dialog", { name: "カテゴリ設定" })
    // 入場 zoom 中の寸法計測と Select の位置調整が競合しないよう、
    // 実際の animation 完了を待ってから複合操作を始める。
    await Promise.all(dialog.getAnimations().map((animation) => animation.finished))
    const trigger = within(dialog).getByRole("combobox", { name: "カテゴリ" })
    trigger.focus()
    await expect(trigger).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await body.findByRole("listbox")
    await waitFor(() => expect(body.getByRole("option", { name: "デザイン" })).toHaveFocus())
    await userEvent.keyboard("{ArrowDown}")
    await waitFor(() => expect(body.getByRole("option", { name: "開発" })).toHaveFocus())
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(body.queryByRole("listbox")).toBeNull())
    await expect(dialog).toBeInTheDocument()
    await expect(trigger).toHaveTextContent("デザイン")
    await waitFor(() => expect(trigger).toHaveFocus())

    await userEvent.keyboard("{Enter}")
    await body.findByRole("listbox")
    await waitFor(() => expect(body.getByRole("option", { name: "デザイン" })).toHaveFocus())
    await userEvent.keyboard("{ArrowDown}")
    await waitFor(() => expect(body.getByRole("option", { name: "開発" })).toHaveFocus())
    await userEvent.keyboard("{Enter}")
    await waitFor(() => expect(body.queryByRole("listbox")).toBeNull())
    await expect(trigger).toHaveTextContent("開発")
    await waitFor(() => expect(trigger).toHaveFocus())

    // この fixture の Tab 順序は Select → 閉じる。到達先と境界の折り返しを
    // 明示し、閉じた Select の focus scope が Tab を止める退行も検出する。
    const close = within(dialog).getByRole("button", { name: "閉じる" })
    await userEvent.tab()
    await expect(close).toHaveFocus()
    await userEvent.tab()
    await expect(trigger).toHaveFocus()
    await userEvent.tab({ shift: true })
    await expect(close).toHaveFocus()
    await userEvent.tab({ shift: true })
    await expect(trigger).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(body.queryByRole("dialog", { name: "カテゴリ設定" })).toBeNull())
    await waitFor(() => expect(opener).toHaveFocus())
  },
}
