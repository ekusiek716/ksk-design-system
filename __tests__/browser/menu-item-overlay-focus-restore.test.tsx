import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page, userEvent } from "vitest/browser"
import { KebabMenu } from "@/components/patterns/admin/kebab-menu"
import { ConfirmDialog } from "@/components/patterns/confirm-dialog"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import "@/index.css"

/**
 * メニューの項目から開いたオーバーレイを閉じたとき、フォーカスがメニューのトリガーへ戻る。
 *
 * belle-todo / trip-todo の「⋮ → 削除 → 確認ダイアログ」で、キャンセル・Esc で閉じると
 * フォーカスが body へ落ちていた（開いた瞬間のフォーカスはメニューの項目にあり、それを
 * 戻り先として記録するが、項目はメニューが閉じると消えるため）。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  document.body.style.pointerEvents = ""
})

async function mount(node: React.ReactElement) {
  await page.viewport(390, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 退場アニメーションが終わってオーバーレイが DOM から消えるまで待つ */
async function waitUntilGone(selector: string) {
  for (let i = 0; i < 80 && document.querySelector(selector); i++) await wait(25)
  await wait(50)
}

type Overlay = "confirm" | "dialog" | "sheet"

function Overlays({ overlay, open, setOpen }: { overlay: Overlay; open: boolean; setOpen: (v: boolean) => void }) {
  if (overlay === "confirm") {
    return (
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="削除しますか"
        confirmLabel="削除"
        cancelLabel="キャンセル"
        onConfirm={() => {}}
      />
    )
  }
  if (overlay === "dialog") {
    return (
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>編集</DialogTitle>
          <button type="button" onClick={() => setOpen(false)}>キャンセル</button>
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="bottom">
        <SheetTitle>編集</SheetTitle>
        <button type="button" onClick={() => setOpen(false)}>キャンセル</button>
      </SheetContent>
    </Sheet>
  )
}

function KebabInSheet({ overlay }: { overlay: Overlay }) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Sheet open>
        <SheetContent side="bottom">
          <SheetTitle>タスク</SheetTitle>
          <KebabMenu menuLabel="メニュー" items={[{ label: "削除", onClick: () => setOpen(true) }]} />
          <button type="button">ほかのボタン</button>
        </SheetContent>
      </Sheet>
      <Overlays overlay={overlay} open={open} setOpen={setOpen} />
    </>
  )
}

function KebabOnPage({ overlay }: { overlay: Overlay }) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <KebabMenu menuLabel="メニュー" items={[{ label: "削除", onClick: () => setOpen(true) }]} />
      <Overlays overlay={overlay} open={open} setOpen={setOpen} />
    </>
  )
}

async function openFromKebab(how: "keyboard" | "pointer") {
  const trigger = document.querySelector<HTMLElement>("[data-slot='kebab-menu']")!
  if (how === "keyboard") {
    trigger.focus()
    await userEvent.keyboard("{Enter}")
    await wait(50)
    await userEvent.keyboard("{Enter}")
  } else {
    await userEvent.click(trigger)
    await wait(50)
    await userEvent.click(await page.getByRole("menuitem", { name: "削除" }).element())
  }
  await waitUntilGone("[role='menu']")
  return trigger
}

async function closeOverlay(how: "keyboard" | "pointer") {
  if (how === "keyboard") {
    await userEvent.keyboard("{Escape}")
  } else {
    await userEvent.click(await page.getByRole("button", { name: "キャンセル" }).element())
  }
}

describe("メニューの項目から開いたオーバーレイを閉じたときのフォーカス", () => {
  for (const overlay of ["confirm", "dialog", "sheet"] as const) {
    for (const how of ["keyboard", "pointer"] as const) {
      it(`Sheet の中の KebabMenu → ${overlay}（${how}）: 閉じるとメニューのボタンへ戻る`, async () => {
        await mount(<KebabInSheet overlay={overlay} />)
        await wait(50)
        const trigger = await openFromKebab(how)
        // 開いたオーバーレイの中にフォーカスがある
        const cancel = await page.getByRole("button", { name: "キャンセル" }).element()
        expect(cancel.closest("[role='dialog'],[role='alertdialog']")?.contains(document.activeElement)).toBe(true)
        await closeOverlay(how)
        // 下に開いたままの Sheet（role=dialog）が 1 つ残る。それ以外が消えるまで待つ
        for (let i = 0; i < 80 && document.querySelectorAll("[role='dialog'],[role='alertdialog']").length > 1; i++) await wait(25)
        await wait(50)
        expect(document.activeElement).toBe(trigger)
      })
    }
  }

  for (const overlay of ["confirm", "dialog"] as const) {
    it(`画面に置いた KebabMenu → ${overlay}（pointer）: 閉じるとメニューのボタンへ戻る`, async () => {
      await mount(<KebabOnPage overlay={overlay} />)
      await wait(50)
      const trigger = await openFromKebab("pointer")
      await closeOverlay("pointer")
      await waitUntilGone("[role='dialog'],[role='alertdialog']")
      expect(document.activeElement).toBe(trigger)
    })
  }

  it("サブメニューの項目から開いたときは、一番外のメニューのボタンへ戻る", async () => {
    function WithSub() {
      const [open, setOpen] = React.useState(false)
      return (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button">操作</button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>その他</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem onSelect={() => setOpen(true)}>削除</DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuContent>
          </DropdownMenu>
          <Overlays overlay="confirm" open={open} setOpen={setOpen} />
        </>
      )
    }
    await mount(<WithSub />)
    await wait(50)
    const trigger = await page.getByRole("button", { name: "操作" }).element()
    ;(trigger as HTMLElement).focus()
    await userEvent.keyboard("{Enter}")
    await wait(50)
    await userEvent.keyboard("{ArrowRight}")
    await wait(100)
    expect(document.activeElement?.textContent).toBe("削除")
    await userEvent.keyboard("{Enter}")
    await waitUntilGone("[role='menu']")
    await closeOverlay("keyboard")
    await waitUntilGone("[role='alertdialog']")
    expect(document.activeElement).toBe(trigger)
  })

  it("メニューの項目から開いた Sheet の Content が開いたまま付け替わっても、メニューのボタンへ戻る", async () => {
    function Swap() {
      const [open, setOpen] = React.useState(false)
      const [swipe, setSwipe] = React.useState(false)
      return (
        <>
          <KebabMenu menuLabel="メニュー" items={[{ label: "削除", onClick: () => setOpen(true) }]} />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetContent side="bottom" swipeToClose={swipe}>
              <SheetTitle>編集</SheetTitle>
              <button type="button" onClick={() => setSwipe(true)}>切り替え</button>
              <button type="button" onClick={() => setOpen(false)}>キャンセル</button>
            </SheetContent>
          </Sheet>
        </>
      )
    }
    await mount(<Swap />)
    await wait(50)
    const trigger = await openFromKebab("pointer")
    const swapButton = await page.getByRole("button", { name: "切り替え" }).element()
    await userEvent.click(swapButton)
    await wait(200)
    // Content が実際に付け替わった（古い Content の中身が DOM から外れた）
    expect(swapButton.isConnected).toBe(false)
    await closeOverlay("pointer")
    await waitUntilGone("[role='dialog']")
    expect(document.activeElement).toBe(trigger)
  })

  it("メニューを開いたまま（onSelect で preventDefault）開いたときは、従来どおり項目へ戻る", async () => {
    function KeepOpen() {
      const [open, setOpen] = React.useState(false)
      return (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button">操作</button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                onSelect={(event) => {
                  event.preventDefault()
                  setOpen(true)
                }}
              >
                編集
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Overlays overlay="dialog" open={open} setOpen={setOpen} />
        </>
      )
    }
    await mount(<KeepOpen />)
    await wait(50)
    await userEvent.click(await page.getByRole("button", { name: "操作" }).element())
    await wait(50)
    const item = await page.getByRole("menuitem", { name: "編集" }).element()
    await userEvent.click(item)
    await wait(100)
    await closeOverlay("keyboard")
    await waitUntilGone("[role='dialog']")
    expect(item.isConnected).toBe(true)
    expect(document.activeElement).toBe(item)
  })

  it("メニューの外のボタンから開いたときは、従来どおりそのボタンへ戻る", async () => {
    function Plain() {
      const [open, setOpen] = React.useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>開く</button>
          <Overlays overlay="confirm" open={open} setOpen={setOpen} />
        </>
      )
    }
    await mount(<Plain />)
    await wait(50)
    const opener = await page.getByRole("button", { name: "開く" }).element()
    await userEvent.click(opener)
    await wait(100)
    await closeOverlay("pointer")
    await waitUntilGone("[role='alertdialog']")
    expect(document.activeElement).toBe(opener)
  })
})
