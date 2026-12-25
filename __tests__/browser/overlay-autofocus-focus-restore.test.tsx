import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page, userEvent } from "vitest/browser"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Input } from "@/components/ui/input"
import { KebabMenu } from "@/components/patterns/admin/kebab-menu"
import { ResponsiveDialog } from "@/components/ui/responsive-dialog"
import { ResponsiveOverlayFrame } from "@/components/patterns/responsive-overlay-frame"
import "@/index.css"

/**
 * #1029: 中の入力欄に React の `autoFocus` がある Dialog / Sheet / ResponsiveDialog / AlertDialog を
 * Trigger を使わずボタンから開くと、閉じた後のフォーカスが開いたボタンへ戻らず body に落ちていた。
 *
 * autoFocus は Content が DOM に入った直後（commit の中）に入力欄へフォーカスを移す。その後に走る
 * Radix の FocusScope のマウント処理は「もう中にフォーカスがある」と見て onOpenAutoFocus を呼ばず、
 * DS の opener の記録（captureOpener）も走らない。Root が描画の時点のフォーカスを控えるようにした。
 *
 * 併せて、開いたボタンが消えた・無効になった・別のシートの上に重ねた・使う側が onCloseAutoFocus で
 * 戻り先を自分で決めている、の場合に今の動きが変わらないことも固定する。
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

/** 退場アニメーションが終わって、指定した数より多いオーバーレイが DOM から消えるまで待つ */
async function waitUntilOverlays(count: number) {
  const selector = "[role='dialog'],[role='alertdialog']"
  for (let i = 0; i < 80 && document.querySelectorAll(selector).length > count; i++) await wait(25)
  await wait(100)
}

async function button(name: string) {
  return (await page.getByRole("button", { name }).element()) as HTMLElement
}

/** ボタンにフォーカスを置いてキーボード（Enter）で開く */
async function openWithKeyboard(name: string) {
  ;(await button(name)).focus()
  await userEvent.keyboard("{Enter}")
  await wait(400)
}

type Kind = "dialog" | "sheet" | "sheet-swipe" | "responsive"
type Close = "escape" | "cancel" | "enter"

function TaskForm({ autoFocus, close }: { autoFocus: boolean; close: () => void }) {
  return (
    <>
      <Input
        aria-label="タスク名"
        autoFocus={autoFocus}
        onKeyDown={(event) => {
          if (event.key === "Enter") close()
        }}
      />
      <button type="button" onClick={close}>
        キャンセル
      </button>
    </>
  )
}

function App({ kind, autoFocus }: { kind: Kind; autoFocus: boolean }) {
  const [open, setOpen] = React.useState(false)
  const form = <TaskForm autoFocus={autoFocus} close={() => setOpen(false)} />
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        タスクを追加
      </button>
      {kind === "dialog" && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent position="top">
            <DialogTitle>新しいタスク</DialogTitle>
            {form}
          </DialogContent>
        </Dialog>
      )}
      {(kind === "sheet" || kind === "sheet-swipe") && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="bottom" swipeToClose={kind === "sheet-swipe"}>
            <SheetTitle>新しいタスク</SheetTitle>
            {form}
          </SheetContent>
        </Sheet>
      )}
      {kind === "responsive" && (
        <ResponsiveDialog open={open} onOpenChange={setOpen}>
          <ResponsiveOverlayFrame preset="mobile-form" swipeToClose>
            <SheetTitle>新しいタスク</SheetTitle>
            {form}
          </ResponsiveOverlayFrame>
        </ResponsiveDialog>
      )}
    </>
  )
}

async function closeBy(how: Close) {
  if (how === "escape") {
    await userEvent.keyboard("{Escape}")
  } else if (how === "enter") {
    ;(document.querySelector("[aria-label='タスク名']") as HTMLElement).focus()
    await userEvent.keyboard("{Enter}")
  } else {
    ;(await button("キャンセル")).focus()
    await userEvent.keyboard("{Enter}")
  }
}

describe("#1029 中の入力欄に autoFocus があっても、閉じると開いたボタンへ戻る", () => {
  for (const kind of ["dialog", "sheet", "sheet-swipe", "responsive"] as const) {
    for (const how of ["escape", "cancel", "enter"] as const) {
      it(`${kind}・${how} で閉じる`, async () => {
        await mount(<App kind={kind} autoFocus />)
        await wait(50)
        const opener = await button("タスクを追加")
        await openWithKeyboard("タスクを追加")
        // 開いた直後は入力欄にフォーカスがある（autoFocus が効いている）
        expect(document.activeElement?.getAttribute("aria-label")).toBe("タスク名")
        await closeBy(how)
        await waitUntilOverlays(0)
        expect(document.activeElement).toBe(opener)
      })
    }

    it(`${kind}・autoFocus なし（従来どおり）`, async () => {
      await mount(<App kind={kind} autoFocus={false} />)
      await wait(50)
      const opener = await button("タスクを追加")
      await openWithKeyboard("タスクを追加")
      await closeBy("escape")
      await waitUntilOverlays(0)
      expect(document.activeElement).toBe(opener)
    })
  }

  it("ResponsiveDialog を開くときにマウントする形（<ResponsiveDialog open> を条件で出す）でも戻る", async () => {
    function MountOnOpen() {
      const [open, setOpen] = React.useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            タスクを追加
          </button>
          {open && (
            <ResponsiveDialog open onOpenChange={setOpen}>
              <ResponsiveOverlayFrame preset="mobile-form" swipeToClose>
                <SheetTitle>新しいタスク</SheetTitle>
                <TaskForm autoFocus close={() => setOpen(false)} />
              </ResponsiveOverlayFrame>
            </ResponsiveDialog>
          )}
        </>
      )
    }
    await mount(<MountOnOpen />)
    await wait(50)
    const opener = await button("タスクを追加")
    await openWithKeyboard("タスクを追加")
    expect(document.activeElement?.getAttribute("aria-label")).toBe("タスク名")
    await closeBy("cancel")
    await waitUntilOverlays(0)
    expect(document.activeElement).toBe(opener)
  })

  for (const kind of ["dialog", "sheet"] as const) {
    it(`${kind}: 行 A で開いて閉じた後、行 B から開き直すと行 B へ戻る（#789 と同じく開くたびに控え直す）`, async () => {
      function Rows() {
        const [open, setOpen] = React.useState(false)
        const close = () => setOpen(false)
        return (
          <>
            <button type="button" onClick={() => setOpen(true)}>
              行 A を編集
            </button>
            <button type="button" onClick={() => setOpen(true)}>
              行 B を編集
            </button>
            {kind === "dialog" ? (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                  <DialogTitle>編集</DialogTitle>
                  <TaskForm autoFocus close={close} />
                </DialogContent>
              </Dialog>
            ) : (
              <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent side="bottom">
                  <SheetTitle>編集</SheetTitle>
                  <TaskForm autoFocus close={close} />
                </SheetContent>
              </Sheet>
            )}
          </>
        )
      }
      await mount(<Rows />)
      await wait(50)
      const rowA = await button("行 A を編集")
      const rowB = await button("行 B を編集")
      await openWithKeyboard("行 A を編集")
      await closeBy("escape")
      await waitUntilOverlays(0)
      expect(document.activeElement).toBe(rowA)
      await openWithKeyboard("行 B を編集")
      await closeBy("cancel")
      await waitUntilOverlays(0)
      expect(document.activeElement).toBe(rowB)
    })
  }

  it("メニューの項目から開いた Dialog（中に autoFocus）を閉じると、メニューのボタンへ戻る", async () => {
    function FromMenu() {
      const [open, setOpen] = React.useState(false)
      return (
        <>
          <KebabMenu menuLabel="メニュー" items={[{ label: "名前を変更", onClick: () => setOpen(true) }]} />
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogTitle>名前を変更</DialogTitle>
              <TaskForm autoFocus close={() => setOpen(false)} />
            </DialogContent>
          </Dialog>
        </>
      )
    }
    await mount(<FromMenu />)
    await wait(50)
    const trigger = document.querySelector<HTMLElement>("[data-slot='kebab-menu']")!
    trigger.focus()
    await userEvent.keyboard("{Enter}")
    await wait(50)
    await userEvent.keyboard("{Enter}")
    for (let i = 0; i < 80 && document.querySelector("[role='menu']"); i++) await wait(25)
    await wait(300)
    expect(document.activeElement?.getAttribute("aria-label")).toBe("タスク名")
    await closeBy("escape")
    await waitUntilOverlays(0)
    expect(document.activeElement).toBe(trigger)
  })

  it("AlertDialog の中の入力欄に autoFocus があっても戻る", async () => {
    function Confirm() {
      const [open, setOpen] = React.useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            削除する
          </button>
          <AlertDialog open={open} onOpenChange={setOpen}>
            <AlertDialogContent>
              <AlertDialogTitle>確認のため「削除」と入力</AlertDialogTitle>
              <Input aria-label="タスク名" autoFocus />
              <AlertDialogCancel>キャンセル</AlertDialogCancel>
            </AlertDialogContent>
          </AlertDialog>
        </>
      )
    }
    await mount(<Confirm />)
    await wait(50)
    const opener = await button("削除する")
    await openWithKeyboard("削除する")
    expect(document.activeElement?.getAttribute("aria-label")).toBe("タスク名")
    await userEvent.keyboard("{Escape}")
    await waitUntilOverlays(0)
    expect(document.activeElement).toBe(opener)
  })
})

describe("#1029 今の動きを変えない場合", () => {
  for (const kind of ["dialog", "sheet"] as const) {
    it(`${kind}: 開いたボタンが開いている間に画面から消えたら、そこへは戻さない`, async () => {
      function Removed() {
        const [open, setOpen] = React.useState(false)
        const [showOpener, setShowOpener] = React.useState(true)
        const close = () => setOpen(false)
        const body = (
          <>
            <Input aria-label="タスク名" autoFocus />
            <button type="button" onClick={() => setShowOpener(false)}>
              開いたボタンを消す
            </button>
            <button type="button" onClick={close}>
              キャンセル
            </button>
          </>
        )
        return (
          <>
            {showOpener && (
              <button type="button" onClick={() => setOpen(true)}>
                タスクを追加
              </button>
            )}
            {kind === "dialog" ? (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                  <DialogTitle>新しいタスク</DialogTitle>
                  {body}
                </DialogContent>
              </Dialog>
            ) : (
              <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent side="bottom">
                  <SheetTitle>新しいタスク</SheetTitle>
                  {body}
                </SheetContent>
              </Sheet>
            )}
          </>
        )
      }
      await mount(<Removed />)
      await wait(50)
      const opener = await button("タスクを追加")
      await openWithKeyboard("タスクを追加")
      ;(await button("開いたボタンを消す")).click()
      await wait(50)
      expect(opener.isConnected).toBe(false)
      await userEvent.keyboard("{Escape}")
      await waitUntilOverlays(0)
      expect(document.activeElement).toBe(document.body)
    })

    it(`${kind}: 開いたボタンが開いている間に無効になったら、そこへは戻さない`, async () => {
      function Disabled() {
        const [open, setOpen] = React.useState(false)
        const [disabled, setDisabled] = React.useState(false)
        const body = (
          <>
            <Input aria-label="タスク名" autoFocus />
            <button type="button" onClick={() => setDisabled(true)}>
              開いたボタンを無効にする
            </button>
          </>
        )
        return (
          <>
            <button type="button" disabled={disabled} onClick={() => setOpen(true)}>
              タスクを追加
            </button>
            {kind === "dialog" ? (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent>
                  <DialogTitle>新しいタスク</DialogTitle>
                  {body}
                </DialogContent>
              </Dialog>
            ) : (
              <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent side="bottom">
                  <SheetTitle>新しいタスク</SheetTitle>
                  {body}
                </SheetContent>
              </Sheet>
            )}
          </>
        )
      }
      await mount(<Disabled />)
      await wait(50)
      const opener = await button("タスクを追加")
      await openWithKeyboard("タスクを追加")
      ;(await button("開いたボタンを無効にする")).click()
      await wait(50)
      expect((opener as HTMLButtonElement).disabled).toBe(true)
      await userEvent.keyboard("{Escape}")
      await waitUntilOverlays(0)
      expect(document.activeElement).not.toBe(opener)
      expect(document.activeElement).toBe(document.body)
    })
  }

  it("シートの上に重ねて開いたシート（中に autoFocus）を閉じると、下のシートの開いたボタンへ戻る", async () => {
    function Stacked() {
      const [inner, setInner] = React.useState(false)
      return (
        <>
          <Sheet open>
            <SheetContent side="bottom">
              <SheetTitle>タスク</SheetTitle>
              <button type="button" onClick={() => setInner(true)}>
                サブタスクを追加
              </button>
            </SheetContent>
          </Sheet>
          <Sheet open={inner} onOpenChange={setInner}>
            <SheetContent side="bottom">
              <SheetTitle>新しいサブタスク</SheetTitle>
              <TaskForm autoFocus close={() => setInner(false)} />
            </SheetContent>
          </Sheet>
        </>
      )
    }
    await mount(<Stacked />)
    await wait(400)
    const opener = await button("サブタスクを追加")
    await openWithKeyboard("サブタスクを追加")
    await closeBy("cancel")
    await waitUntilOverlays(1)
    expect(document.activeElement).toBe(opener)
  })

  for (const kind of ["dialog", "sheet"] as const) {
    it(`${kind}: 使う側が onCloseAutoFocus で戻り先を決めていれば、それに従う`, async () => {
      function Custom() {
        const [open, setOpen] = React.useState(false)
        const targetRef = React.useRef<HTMLButtonElement>(null)
        const onCloseAutoFocus = (event: Event) => {
          event.preventDefault()
          targetRef.current?.focus()
        }
        const body = <TaskForm autoFocus close={() => setOpen(false)} />
        return (
          <>
            <button type="button" onClick={() => setOpen(true)}>
              タスクを追加
            </button>
            <button type="button" ref={targetRef}>
              使う側が選んだ戻り先
            </button>
            {kind === "dialog" ? (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
                  <DialogTitle>新しいタスク</DialogTitle>
                  {body}
                </DialogContent>
              </Dialog>
            ) : (
              <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent side="bottom" onCloseAutoFocus={onCloseAutoFocus}>
                  <SheetTitle>新しいタスク</SheetTitle>
                  {body}
                </SheetContent>
              </Sheet>
            )}
          </>
        )
      }
      await mount(<Custom />)
      await wait(50)
      const target = await button("使う側が選んだ戻り先")
      await openWithKeyboard("タスクを追加")
      await closeBy("escape")
      await waitUntilOverlays(0)
      expect(document.activeElement).toBe(target)
    })
  }

  it("restoreFocusOnClose={false} なら戻さない", async () => {
    function NoRestore() {
      const [open, setOpen] = React.useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            タスクを追加
          </button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent restoreFocusOnClose={false}>
              <DialogTitle>新しいタスク</DialogTitle>
              <TaskForm autoFocus close={() => setOpen(false)} />
            </DialogContent>
          </Dialog>
        </>
      )
    }
    await mount(<NoRestore />)
    await wait(50)
    const opener = await button("タスクを追加")
    await openWithKeyboard("タスクを追加")
    await closeBy("escape")
    await waitUntilOverlays(0)
    expect(document.activeElement).not.toBe(opener)
  })
})
