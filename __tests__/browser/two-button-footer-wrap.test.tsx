import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetTitle } from "@/components/ui/sheet"
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogTitle,
} from "@/components/ui/responsive-dialog"
import { ConfirmDialog } from "@/components/patterns/confirm-dialog"
import { CookieConsent } from "@/components/patterns/cookie-consent"
import "@/index.css"

/**
 * 2 つ並びのボタン（split のフッターと CookieConsent）が、入りきらないときは 2 段に積まれ、
 * 枠・画面の外にはみ出さないことを実ブラウザ（chromium）で固定する（issue #1062）。
 *
 * 背景: split のフッターは `flex flex-row gap-3 [&>*]:flex-1 [&>*]:basis-0`、CookieConsent は `flex gap-2` に
 * `flex-1` の Button を 2 つ並べていた。Button は `whitespace-nowrap` で、flex の子の最小幅（min-width: auto）が
 * 文言の幅のままなので、`flex-1 basis-0` でも縮まない。幅 320 で「キャンセル」「アカウントを削除」の
 * ConfirmDialog は確認ボタンと本文が 15px 右へはみ出し（AlertDialog の中身は grid なので題名・本文も
 * 一緒にずれる）、文字 200% では既定の「削除する」でも画面の外に切れていた（belle-todo の確認ダイアログ・
 * Cookie バナー）。
 *
 * 確かめること:
 * 1. 幅・文字の大きさが足りないときは 2 段になり、ボタン・本文が枠の内側に収まる。
 *    ボタン 1 つの文言だけで中身の幅を越える極端な場合（幅 320・文字 200% の「キャンセル」など）は、
 *    2 段に積まれて左端がそろうところまでを固定する。はみ出しはいちばん長いボタン 1 つの分だけ残り、
 *    その量は字形で変わる（Linux の CI では枠も越える）ので、枠の内側かどうかは見ない。
 * 2. 足りるとき（幅 390・文字 100%・既定の文言）は従来どおり 1 段で、2 つのボタンはほぼ同じ幅。
 * 3. 2 段のときの順は、その部品の stacked と同じ。AlertDialog・Dialog は後のボタン（確定）が上
 *    （stacked の flex-col-reverse・native の AlertDialog #1024 と同じ）、Sheet は DOM の順（stacked の flex-col と同じ）。
 *    CookieConsent は DOM の順（「必要なもののみ」が上）。同意へ誘導する並びにしない。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const html = document.documentElement

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  html.style.removeProperty("font-size")
  html.style.removeProperty("--Product-Type-Unit")
  document.body.innerHTML = ""
})

/** 窓の幅と文字の大きさ（scale 2 = 200%: root 32px・文字が root に追随）を当ててから描画し、開く動きの終わりまで待つ */
async function mount(node: React.ReactElement, { width, scale = 1 }: { width: number; scale?: 1 | 1.5 | 2 }) {
  await page.viewport(width, 720)
  if (scale !== 1) {
    html.style.setProperty("font-size", `${16 * scale}px`)
    html.style.setProperty("--Product-Type-Unit", "0.0625rem")
  }
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
  // CookieConsent の showDelay（0）と、開く動き（zoom-in）の終わりまで待つ。動きの途中は拡大率で位置がずれる
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20))
  })
  await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)))
}

function slot(name: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-slot="${name}"]`)
  if (!el) throw new Error(`not found: [data-slot=${name}]`)
  return el
}

/** 枠の内側（枠線と padding を除いた左右の端） */
function innerBox(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const cs = getComputedStyle(el)
  return {
    left: r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft),
    right: r.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight),
  }
}

/** ボタンが枠の内側に収まり、枠自体も窓の中にある */
function expectButtonsInside(frame: HTMLElement, buttons: HTMLElement[], width: number) {
  const box = innerBox(frame)
  const f = frame.getBoundingClientRect()
  expect(f.left).toBeGreaterThanOrEqual(-0.5)
  expect(f.right).toBeLessThanOrEqual(width + 0.5)
  for (const b of buttons) {
    const r = b.getBoundingClientRect()
    expect(r.left, `${b.textContent} の左端`).toBeGreaterThanOrEqual(box.left - 0.5)
    expect(r.right, `${b.textContent} の右端`).toBeLessThanOrEqual(box.right + 0.5)
  }
}

/**
 * 極端な文字の大きさ用: どのボタンも中身の左端から始まる（横に並んで右へ押し出されていない）。
 * 右端は見ない。ボタン 1 つの文言が中身の幅を越える分のはみ出しは残り、その量は字形で変わる
 */
function expectButtonsStartAtInnerLeft(frame: HTMLElement, buttons: HTMLElement[]) {
  const box = innerBox(frame)
  for (const b of buttons) {
    expect(Math.abs(b.getBoundingClientRect().left - box.left), `${b.textContent} の左端`).toBeLessThan(0.5)
  }
}

const footerButtons = (footer: HTMLElement) => Array.from(footer.children) as HTMLElement[]

function Confirm({ confirmLabel }: { confirmLabel?: string }) {
  return (
    <ConfirmDialog
      open
      onOpenChange={() => {}}
      onConfirm={() => {}}
      variant="destructive"
      title="アカウントを削除しますか？"
      description="この操作は取り消せません。すべてのタスクとゲストの情報が削除されます。"
      confirmLabel={confirmLabel}
    />
  )
}

describe("ConfirmDialog / AlertDialog の split フッター（#1062）", () => {
  const cases: Array<{ label: string; width: number; scale: 1 | 1.5 | 2 }> = [
    { label: "アカウントを削除", width: 320, scale: 1 },
    { label: "Delete account", width: 320, scale: 1 },
    { label: "ローカルデータをクリア", width: 320, scale: 1 },
    { label: "アカウントを削除", width: 390, scale: 1.5 },
    { label: "Delete account", width: 390, scale: 1.5 },
    { label: "削除する", width: 390, scale: 2 },
  ]
  for (const c of cases) {
    it(`幅 ${c.width}・文字 ${c.scale * 100}% の「${c.label}」: ボタンと本文が枠の内側に収まる`, async () => {
      await mount(<Confirm confirmLabel={c.label} />, { width: c.width, scale: c.scale })
      const frame = slot("alert-dialog-content")
      const footer = slot("alert-dialog-footer")
      expectButtonsInside(frame, footerButtons(footer), c.width)
      // AlertDialog の中身は grid。フッターが縮まないと列が広がり、本文まで右へずれていた
      const description = slot("alert-dialog-description").getBoundingClientRect()
      expect(description.right).toBeLessThanOrEqual(innerBox(frame).right + 0.5)
    })
  }

  it("入りきらないときは 2 段になり、stacked と同じく確定が上・取り消しが下", async () => {
    await mount(<Confirm confirmLabel="ローカルデータをクリア" />, { width: 320 })
    const [cancel, confirm] = footerButtons(slot("alert-dialog-footer"))
    expect(cancel.textContent).toBe("キャンセル")
    expect(cancel.getBoundingClientRect().top).toBeGreaterThanOrEqual(confirm.getBoundingClientRect().bottom)
  })

  it("足りるときは従来どおり 1 段で、2 つのボタンはほぼ同じ幅", async () => {
    await mount(<Confirm confirmLabel="削除する" />, { width: 390 })
    const [cancel, confirm] = footerButtons(slot("alert-dialog-footer")).map((b) => b.getBoundingClientRect())
    expect(Math.abs(cancel.top - confirm.top)).toBeLessThan(0.5)
    // 枠線のある secondary は、basis-0 でも枠線の 2px ぶん広い（従来から）。それ以上はずれない
    expect(Math.abs(cancel.width - confirm.width)).toBeLessThanOrEqual(2.5)
  })

  it("AlertDialog の既定の文言（幅 320・文字 200%）: 横に並ばず 2 段に積まれる", async () => {
    await mount(
      <AlertDialog open>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>このタスクを削除しますか？</AlertDialogTitle>
            <AlertDialogDescription>削除すると元に戻せません。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>キャンセル</AlertDialogCancel>
            <AlertDialogAction>削除する</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
      { width: 320, scale: 2 },
    )
    // 幅 320・文字 200% では中身の幅が 160px しかなく、「キャンセル」1 つ（macOS で約 201px・Linux で約 217px）も入らない。
    // 2 段に積んでも、長いボタン 1 つの分のはみ出しは残る（ボタンの中の文字を折り返さない限り直らない限界）。
    // 修正前は 2 つが横に並んだまま、確認ボタンの右端が 356px で画面の外に切れていた
    const frame = slot("alert-dialog-content")
    const [cancel, confirm] = footerButtons(slot("alert-dialog-footer"))
    expect(cancel.getBoundingClientRect().top).toBeGreaterThanOrEqual(confirm.getBoundingClientRect().bottom)
    expectButtonsStartAtInnerLeft(frame, [cancel, confirm])
  })
})

describe("Dialog・Sheet float の split フッター（#1062）", () => {
  it("Dialog（幅 320）の「アカウントを削除」: ボタンがダイアログの内側に収まる", async () => {
    await mount(
      <Dialog open>
        <DialogContent>
          <DialogTitle>アカウントの削除</DialogTitle>
          <DialogDescription>この操作は取り消せません。</DialogDescription>
          <DialogFooter>
            <Button variant="secondary">キャンセル</Button>
            <Button variant="destructive">アカウントを削除</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
      { width: 320 },
    )
    const [cancel, confirm] = footerButtons(slot("dialog-footer"))
    expectButtonsInside(slot("dialog-content"), [cancel, confirm], 320)
    // Dialog の stacked（モバイルは flex-col-reverse）と同じく、後のボタンが上
    expect(cancel.getBoundingClientRect().top).toBeGreaterThanOrEqual(confirm.getBoundingClientRect().bottom)
  })

  it("Dialog（幅 390）の既定の長さの文言: 従来どおり 1 段", async () => {
    await mount(
      <Dialog open>
        <DialogContent>
          <DialogTitle>タスクの削除</DialogTitle>
          <DialogDescription>この操作は取り消せません。</DialogDescription>
          <DialogFooter>
            <Button variant="secondary">キャンセル</Button>
            <Button variant="destructive">削除する</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>,
      { width: 390 },
    )
    const [cancel, confirm] = footerButtons(slot("dialog-footer")).map((b) => b.getBoundingClientRect())
    expect(Math.abs(cancel.top - confirm.top)).toBeLessThan(0.5)
  })

  it("ResponsiveDialog のスマホ幅（320）の「ローカルデータをクリア」: フッターの内側に収まり、先のボタンが上", async () => {
    await mount(
      <ResponsiveDialog open>
        <ResponsiveDialogContent>
          <ResponsiveDialogTitle>データのクリア</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>この端末に保存したデータを消します。</ResponsiveDialogDescription>
          <ResponsiveDialogFooter>
            <Button variant="secondary">キャンセル</Button>
            <Button variant="destructive">ローカルデータをクリア</Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>,
      { width: 320 },
    )
    const footer = slot("sheet-footer")
    const f = footer.getBoundingClientRect()
    const [cancel, confirm] = footerButtons(footer)
    for (const b of [cancel, confirm]) {
      const r = b.getBoundingClientRect()
      expect(r.right, `${b.textContent} の右端`).toBeLessThanOrEqual(f.right + 0.5)
      expect(r.left, `${b.textContent} の左端`).toBeGreaterThanOrEqual(f.left - 0.5)
    }
    // スマホ幅は SheetFooter と同じ（stacked は flex-col）。DOM の順で先のボタンが上
    expect(confirm.getBoundingClientRect().top).toBeGreaterThanOrEqual(cancel.getBoundingClientRect().bottom)
  })

  it("Sheet float（幅 320）の「アカウントを削除」: ボタンがシートの内側に収まる", async () => {
    await mount(
      <Sheet open>
        <SheetContent side="float">
          <SheetTitle>アカウントの削除</SheetTitle>
          <SheetDescription>この操作は取り消せません。</SheetDescription>
          <SheetFooter>
            <Button variant="secondary">キャンセル</Button>
            <Button variant="destructive">アカウントを削除</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>,
      { width: 320 },
    )
    // フッターは本文の幅いっぱいの箱。ボタンがその箱から出ていないこと（＝シートの余白・枠を越えない）
    const footer = slot("sheet-footer")
    const f = footer.getBoundingClientRect()
    expect(f.right).toBeLessThanOrEqual(320 + 0.5)
    for (const b of footerButtons(footer)) {
      const r = b.getBoundingClientRect()
      expect(r.right, `${b.textContent} の右端`).toBeLessThanOrEqual(f.right + 0.5)
      expect(r.left, `${b.textContent} の左端`).toBeGreaterThanOrEqual(f.left - 0.5)
    }
    // Sheet の stacked（flex-col）と同じく DOM の順で、先のボタンが上
    const [cancel, confirm] = footerButtons(footer)
    expect(confirm.getBoundingClientRect().top).toBeGreaterThanOrEqual(cancel.getBoundingClientRect().bottom)
  })
})

describe("CookieConsent のボタン（#1062）", () => {
  const cases: Array<{ essentialOnly: string; accept: string; width: number }> = [
    { essentialOnly: "必要なもののみ", accept: "了解しました", width: 320 },
    { essentialOnly: "必要なもののみ許可", accept: "すべて許可する", width: 320 },
    { essentialOnly: "必要なもののみ許可", accept: "すべて許可する", width: 360 },
  ]
  for (const c of cases) {
    it(`幅 ${c.width} の「${c.essentialOnly}」「${c.accept}」: カードの内側に収まる`, async () => {
      localStorage.removeItem("ksk-test-cookie-1062")
      await mount(
        <CookieConsent
          showDelay={0}
          storageKey="ksk-test-cookie-1062"
          labels={{
            title: "Cookie の利用について",
            description: "サービス改善のために Cookie を使います。",
            essentialOnly: c.essentialOnly,
            accept: c.accept,
          }}
        />,
        { width: c.width },
      )
      const buttons = Array.from(slot("cookie-consent").querySelectorAll<HTMLElement>("button"))
      expect(buttons).toHaveLength(2)
      const card = buttons[0].parentElement!.parentElement as HTMLElement
      expectButtonsInside(card, buttons, c.width)
    })
  }

  it("幅 390・文字 200% の既定の英語: 横に並ばず 2 段に積まれる", async () => {
    // 「Essential only」1 つでカードの中身の幅を越える（その分のはみ出しは残る限界）。修正前は横に並んだまま「Accept」が画面の外に切れていた
    localStorage.removeItem("ksk-test-cookie-1062")
    await mount(<CookieConsent showDelay={0} storageKey="ksk-test-cookie-1062" />, { width: 390, scale: 2 })
    const buttons = Array.from(slot("cookie-consent").querySelectorAll<HTMLElement>("button"))
    const card = buttons[0].parentElement!.parentElement as HTMLElement
    expect(buttons[1].getBoundingClientRect().top).toBeGreaterThanOrEqual(buttons[0].getBoundingClientRect().bottom)
    expectButtonsStartAtInnerLeft(card, buttons)
  })

  it("足りるとき（幅 390・既定の文言）は従来どおり 1 段", async () => {
    localStorage.removeItem("ksk-test-cookie-1062")
    await mount(<CookieConsent showDelay={0} storageKey="ksk-test-cookie-1062" />, { width: 390 })
    const [a, b] = Array.from(slot("cookie-consent").querySelectorAll<HTMLElement>("button")).map((x) =>
      x.getBoundingClientRect(),
    )
    expect(Math.abs(a.top - b.top)).toBeLessThan(0.5)
  })
})
