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
import { ConfirmDialog } from "@/components/patterns/confirm-dialog"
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

/**
 * #1044: 1 つ目を閉じると同時に 2 つ目を開く作り（「次へ」で別のダイアログへ切り替える等）では、
 * 1 つ目の退場の動きが終わったときの「開いたボタンへ戻す」処理が、開いたままの 2 つ目の外へ
 * フォーカスを持ち出していた。2 つ目の入力欄に autoFocus があると、Radix の閉じ込めの監視
 * （effect で付く）より先にフォーカスが入るので、閉じ込めが引き戻さない。
 */
type ChainFirst = "dialog" | "sheet" | "alert-dialog"
type ChainSecond = "dialog" | "alert-dialog"

function Chain({
  first = "dialog",
  second = "dialog",
  firstAutoFocus,
  secondAutoFocus,
}: {
  first?: ChainFirst
  second?: ChainSecond
  firstAutoFocus: boolean
  secondAutoFocus: boolean
}) {
  const [firstOpen, setFirstOpen] = React.useState(false)
  const [secondOpen, setSecondOpen] = React.useState(false)
  const firstBody = (
    <>
      <Input aria-label="手順 1 の入力" autoFocus={firstAutoFocus} />
      <button
        type="button"
        onClick={() => {
          setFirstOpen(false)
          setSecondOpen(true)
        }}
      >
        次へ
      </button>
    </>
  )
  const secondBody = (
    <>
      <Input aria-label="手順 2 の入力" autoFocus={secondAutoFocus} />
      <button type="button" onClick={() => setSecondOpen(false)}>
        完了
      </button>
    </>
  )
  return (
    <>
      <button type="button" onClick={() => setFirstOpen(true)}>
        手順を始める
      </button>
      {first === "dialog" && (
        <Dialog open={firstOpen} onOpenChange={setFirstOpen}>
          <DialogContent>
            <DialogTitle>手順 1</DialogTitle>
            {firstBody}
          </DialogContent>
        </Dialog>
      )}
      {first === "alert-dialog" && (
        <AlertDialog open={firstOpen} onOpenChange={setFirstOpen}>
          <AlertDialogContent>
            <AlertDialogTitle>手順 1</AlertDialogTitle>
            {firstBody}
          </AlertDialogContent>
        </AlertDialog>
      )}
      {first === "sheet" && (
        <Sheet open={firstOpen} onOpenChange={setFirstOpen}>
          <SheetContent side="bottom">
            <SheetTitle>手順 1</SheetTitle>
            {firstBody}
          </SheetContent>
        </Sheet>
      )}
      {second === "dialog" ? (
        <Dialog open={secondOpen} onOpenChange={setSecondOpen}>
          <DialogContent>
            <DialogTitle>手順 2</DialogTitle>
            {secondBody}
          </DialogContent>
        </Dialog>
      ) : (
        <AlertDialog open={secondOpen} onOpenChange={setSecondOpen}>
          <AlertDialogContent>
            <AlertDialogTitle>手順 2</AlertDialogTitle>
            {secondBody}
          </AlertDialogContent>
        </AlertDialog>
      )}
    </>
  )
}

/** 1 つ目を開いて「次へ」を押し、1 つ目の退場の動きが終わるまで待つ */
async function runChain() {
  await wait(50)
  await openWithKeyboard("手順を始める")
  ;(await button("次へ")).focus()
  await userEvent.keyboard("{Enter}")
  await waitUntilOverlays(1)
  // Radix は退場後の setTimeout の中で閉じたときの戻し処理を呼ぶ
  await wait(100)
}

function secondLayer(): HTMLElement {
  const layers = Array.from(document.querySelectorAll<HTMLElement>("[role='dialog'],[role='alertdialog']"))
  expect(layers).toHaveLength(1)
  return layers[0]
}

describe("#1044 閉じると同時に別のダイアログを開いても、閉じた側がフォーカスを外へ持ち出さない", () => {
  for (const firstAutoFocus of [true, false]) {
    for (const secondAutoFocus of [true, false]) {
      it(`Dialog → Dialog（1 つ目の autoFocus ${firstAutoFocus ? "あり" : "なし"}・2 つ目 ${secondAutoFocus ? "あり" : "なし"}）`, async () => {
        await mount(<Chain firstAutoFocus={firstAutoFocus} secondAutoFocus={secondAutoFocus} />)
        await runChain()
        const layer = secondLayer()
        expect(layer.textContent).toContain("手順 2")
        expect(layer.contains(document.activeElement)).toBe(true)
        if (secondAutoFocus) {
          expect(document.activeElement?.getAttribute("aria-label")).toBe("手順 2 の入力")
          // 打った文字が 2 つ目の入力欄に入る
          await userEvent.keyboard("abc")
          expect((document.activeElement as HTMLInputElement).value).toBe("abc")
        }
      })
    }
  }

  it("Sheet → Dialog（両方に autoFocus）", async () => {
    await mount(<Chain first="sheet" firstAutoFocus secondAutoFocus />)
    await runChain()
    const layer = secondLayer()
    expect(layer.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.getAttribute("aria-label")).toBe("手順 2 の入力")
  })

  it("AlertDialog → Dialog（両方に autoFocus）", async () => {
    await mount(<Chain first="alert-dialog" firstAutoFocus secondAutoFocus />)
    await runChain()
    const layer = secondLayer()
    expect(layer.getAttribute("role")).toBe("dialog")
    expect(layer.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.getAttribute("aria-label")).toBe("手順 2 の入力")
  })

  it("Dialog → AlertDialog（両方に autoFocus）", async () => {
    await mount(<Chain second="alert-dialog" firstAutoFocus secondAutoFocus />)
    await runChain()
    const layer = secondLayer()
    expect(layer.getAttribute("role")).toBe("alertdialog")
    expect(layer.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.getAttribute("aria-label")).toBe("手順 2 の入力")
  })

  it("開いたまま DialogContent の key を替えても（両方に autoFocus）、新しい中身からフォーカスが出ない", async () => {
    function Steps() {
      const [open, setOpen] = React.useState(false)
      const [step, setStep] = React.useState(1)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            手順を始める
          </button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent key={step}>
              <DialogTitle>{`手順 ${step}`}</DialogTitle>
              <Input aria-label={`手順 ${step} の入力`} autoFocus />
              <button type="button" onClick={() => setStep((s) => s + 1)}>
                次へ
              </button>
            </DialogContent>
          </Dialog>
        </>
      )
    }
    await mount(<Steps />)
    await wait(50)
    await openWithKeyboard("手順を始める")
    ;(await button("次へ")).focus()
    await userEvent.keyboard("{Enter}")
    await waitUntilOverlays(1)
    await wait(100)
    const layer = secondLayer()
    expect(layer.contains(document.activeElement)).toBe(true)
    expect(document.activeElement?.getAttribute("aria-label")).toBe("手順 2 の入力")
  })
})

describe("#1044 の直しで #1030 の動きを変えない", () => {
  it("中の入力欄に autoFocus がある Dialog を閉じると、開いたボタンへ戻る", async () => {
    await mount(<App kind="dialog" autoFocus />)
    await wait(50)
    const opener = await button("タスクを追加")
    await openWithKeyboard("タスクを追加")
    expect(document.activeElement?.getAttribute("aria-label")).toBe("タスク名")
    await closeBy("escape")
    await waitUntilOverlays(0)
    expect(document.activeElement).toBe(opener)
  })

  it("同時に開いた 2 つ目（autoFocus あり）を閉じると、すべて閉じ、フォーカスが消えた要素に残らない", async () => {
    await mount(<Chain firstAutoFocus secondAutoFocus />)
    await runChain()
    ;(await button("完了")).focus()
    await userEvent.keyboard("{Enter}")
    await waitUntilOverlays(0)
    expect(document.querySelectorAll("[role='dialog'],[role='alertdialog']")).toHaveLength(0)
    // 2 つ目の戻り先（1 つ目の「次へ」）はもう DOM に無いので、戻し方は #1044 の前と同じ
    //（Radix の既定に任せる）。どこへ落ちても、消えた要素にフォーカスが残っていないことだけを見る
    expect(document.activeElement?.isConnected).toBe(true)
  })

  it("Dialog の上に重ねて開いた Dialog（中に autoFocus）を閉じると上の開いたボタンへ、下を閉じると最初のボタンへ戻る", async () => {
    function Stacked() {
      const [outer, setOuter] = React.useState(false)
      const [inner, setInner] = React.useState(false)
      return (
        <>
          <button type="button" onClick={() => setOuter(true)}>
            タスクを開く
          </button>
          <Dialog open={outer} onOpenChange={setOuter}>
            <DialogContent>
              <DialogTitle>タスク</DialogTitle>
              <Input aria-label="タスクのメモ" autoFocus />
              <button type="button" onClick={() => setInner(true)}>
                サブタスクを追加
              </button>
            </DialogContent>
          </Dialog>
          <Dialog open={inner} onOpenChange={setInner}>
            <DialogContent>
              <DialogTitle>新しいサブタスク</DialogTitle>
              <TaskForm autoFocus close={() => setInner(false)} />
            </DialogContent>
          </Dialog>
        </>
      )
    }
    await mount(<Stacked />)
    await wait(50)
    const outerOpener = await button("タスクを開く")
    await openWithKeyboard("タスクを開く")
    expect(document.activeElement?.getAttribute("aria-label")).toBe("タスクのメモ")
    const innerOpener = await button("サブタスクを追加")
    await openWithKeyboard("サブタスクを追加")
    expect(document.activeElement?.getAttribute("aria-label")).toBe("タスク名")
    await closeBy("escape")
    await waitUntilOverlays(1)
    expect(document.activeElement).toBe(innerOpener)
    await userEvent.keyboard("{Escape}")
    await waitUntilOverlays(0)
    expect(document.activeElement).toBe(outerOpener)
  })

  for (const kind of ["dialog", "sheet"] as const) {
    it(`${kind}: 開いてすぐ閉じる（入場の動きの途中で閉じる）を 3 回続けても、毎回開いたボタンへ戻る`, async () => {
      await mount(<App kind={kind} autoFocus />)
      await wait(50)
      const opener = await button("タスクを追加")
      for (let i = 0; i < 3; i++) {
        opener.focus()
        await userEvent.keyboard("{Enter}")
        await wait(30)
        await userEvent.keyboard("{Escape}")
        await waitUntilOverlays(0)
        expect(document.activeElement).toBe(opener)
      }
    })
  }
})

/**
 * #1054: Dialog の上に重ねた確認（AlertDialog / ConfirmDialog / Sheet）で、下の Dialog ごと一度に閉じる。
 *
 * 下の Dialog の閉じる動き（tw-animate の既定 150ms）は上の AlertDialog（--Motion-Duration-Base 200ms）
 * より先に終わる。下の Dialog の戻し処理の時点では、上の層はまだ閉じる動きの途中で DOM にあり、
 * フォーカスもその中にある。#1051 はこれを「ほかの開いているモーダル」と数えて戻しを止めていたため、
 * 上の層が外れた後にフォーカスが body に落ちていた。閉じる途中の層（data-state="closed"）は数えない。
 */
type StackedInner = "alert-dialog" | "confirm-dialog" | "sheet"

function EditWithConfirm({ inner, outerAutoFocus = false }: { inner: StackedInner; outerAutoFocus?: boolean }) {
  const [edit, setEdit] = React.useState(false)
  const [confirm, setConfirm] = React.useState(false)
  const discardBoth = () => {
    setConfirm(false)
    setEdit(false)
  }
  return (
    <>
      <button type="button" onClick={() => setEdit(true)}>
        メモを編集
      </button>
      <Dialog open={edit} onOpenChange={setEdit}>
        <DialogContent>
          <DialogTitle>メモ</DialogTitle>
          <Input aria-label="メモの本文" autoFocus={outerAutoFocus} />
          <button type="button" onClick={() => setConfirm(true)}>
            破棄
          </button>
        </DialogContent>
      </Dialog>
      {inner === "alert-dialog" && (
        <AlertDialog open={confirm} onOpenChange={setConfirm}>
          <AlertDialogContent>
            <AlertDialogTitle>変更を破棄しますか？</AlertDialogTitle>
            <AlertDialogCancel>やめる</AlertDialogCancel>
            <button type="button" onClick={discardBoth}>
              破棄する
            </button>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {inner === "confirm-dialog" && (
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="変更を破棄しますか？"
          confirmLabel="破棄する"
          onConfirm={() => setEdit(false)}
        />
      )}
      {inner === "sheet" && (
        <Sheet open={confirm} onOpenChange={setConfirm}>
          <SheetContent side="bottom">
            <SheetTitle>変更を破棄しますか？</SheetTitle>
            <button type="button" onClick={discardBoth}>
              破棄する
            </button>
          </SheetContent>
        </Sheet>
      )}
    </>
  )
}

describe("#1054 Dialog の上に重ねた確認で両方を一度に閉じると、最初に開いたボタンへ戻る", () => {
  const cases: { inner: StackedInner; outerAutoFocus?: boolean; label: string }[] = [
    { inner: "alert-dialog", label: "AlertDialog" },
    { inner: "alert-dialog", outerAutoFocus: true, label: "AlertDialog（下の Dialog の入力欄に autoFocus）" },
    { inner: "confirm-dialog", label: "ConfirmDialog" },
    { inner: "sheet", label: "下からの Sheet（閉じる動きを自前で持つ forceMount の変種）" },
  ]
  for (const { inner, outerAutoFocus, label } of cases) {
    it(label, async () => {
      await mount(<EditWithConfirm inner={inner} outerAutoFocus={outerAutoFocus} />)
      await wait(50)
      const opener = await button("メモを編集")
      await openWithKeyboard("メモを編集")
      await openWithKeyboard("破棄")
      const confirmButton = await button("破棄する")
      confirmButton.focus()
      expect(document.activeElement).toBe(confirmButton)
      await userEvent.keyboard("{Enter}")
      await waitUntilOverlays(0)
      expect(document.querySelectorAll("[role='dialog'],[role='alertdialog']")).toHaveLength(0)
      expect(document.activeElement).toBe(opener)
    })
  }

  it("上の確認だけを閉じると、下の Dialog の「破棄」へ戻る（今の動きを変えない）", async () => {
    await mount(<EditWithConfirm inner="confirm-dialog" />)
    await wait(50)
    await openWithKeyboard("メモを編集")
    const innerOpener = await button("破棄")
    await openWithKeyboard("破棄")
    await userEvent.keyboard("{Escape}")
    await waitUntilOverlays(1)
    expect(document.activeElement).toBe(innerOpener)
  })
})
