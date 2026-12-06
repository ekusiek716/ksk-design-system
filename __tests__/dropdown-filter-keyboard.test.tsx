/**
 * @vitest-environment jsdom
 *
 * Web DropdownFilter（ui/dropdown-filter.tsx）のキー操作と読み上げ。belle-todo のタスク・ゲスト・会場の
 * 絞り込みで使われている。
 *
 * - 選択肢を Enter で選ぶと、一覧ごと選択肢が消え、キーボードのフォーカスが document.body へ落ちていた
 *   （Tab で続けて操作していた人は、ページの先頭からたどり直しになる）。開いたボタンへ戻す
 * - 開いた一覧を Esc で閉じられなかった（aria-haspopup="listbox" の約束）
 * - 一覧（role="listbox"）に読み上げ名が無く、「一覧」とだけ読まれていた
 * - `<li>` が listbox の子になり、listbox が持てない listitem の役割が挟まっていた
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import axe from "axe-core"
import { Dialog, DialogContent, DialogTitle } from "../src/components/ui/dialog"

import { DropdownFilter } from "../src/components/ui/dropdown-filter"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const OPTIONS = [
  { key: "todo", label: "未着手" },
  { key: "done", label: "完了" },
] as const

type Key = (typeof OPTIONS)[number]["key"]

function Harness({ onSelectSpy }: { onSelectSpy?: (k: Key | "all") => void }) {
  const [value, setValue] = React.useState<Key | "all">("all")
  return (
    <>
      <DropdownFilter<Key>
        label="状態"
        value={value}
        options={[...OPTIONS]}
        onSelect={(k) => {
          onSelectSpy?.(k)
          setValue(k)
        }}
      />
      <button type="button">外のボタン</button>
    </>
  )
}

function trigger() {
  return host.querySelector<HTMLButtonElement>('[data-slot="dropdown-filter"] > button[aria-haspopup="listbox"]')!
}

function listbox() {
  return host.querySelector<HTMLElement>('[role="listbox"]')
}

function option(label: string) {
  return Array.from(host.querySelectorAll<HTMLButtonElement>('[role="option"]')).find((b) =>
    (b.textContent ?? "").includes(label),
  )!
}

function openByKeyboard() {
  const t = trigger()
  act(() => t.focus())
  act(() => t.click())
  expect(listbox()).not.toBeNull()
}

function keydown(target: Element, key: string) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
  act(() => {
    target.dispatchEvent(event)
  })
  return event
}

describe("DropdownFilter のキー操作", () => {
  it("選択肢を選んだ後、フォーカスが開いたボタンへ戻る（body へ落ちない）", () => {
    act(() => root.render(<Harness />))
    openByKeyboard()
    const opt = option("完了")
    act(() => opt.focus())
    act(() => opt.click())
    expect(listbox()).toBeNull()
    expect(document.activeElement).toBe(trigger())
    expect(trigger().textContent).toContain("完了")
  })

  it("「すべて」を選んだ後も、フォーカスが開いたボタンへ戻る", () => {
    act(() => root.render(<Harness />))
    openByKeyboard()
    const opt = option("すべて")
    act(() => opt.focus())
    act(() => opt.click())
    expect(document.activeElement).toBe(trigger())
  })

  it("Esc で閉じ、フォーカスは開いたボタンへ戻る（選択は変えない）", () => {
    const calls: Array<Key | "all"> = []
    act(() => root.render(<Harness onSelectSpy={(k) => calls.push(k)} />))
    openByKeyboard()
    const opt = option("未着手")
    act(() => opt.focus())
    const event = keydown(opt, "Escape")
    expect(listbox()).toBeNull()
    expect(document.activeElement).toBe(trigger())
    expect(calls).toEqual([])
    expect(event.defaultPrevented).toBe(true)
  })

  it("開いた直後（フォーカスがボタンのまま）でも Esc で閉じる", () => {
    act(() => root.render(<Harness />))
    openByKeyboard()
    keydown(trigger(), "Escape")
    expect(listbox()).toBeNull()
    expect(document.activeElement).toBe(trigger())
  })

  it("閉じているときの Esc は横取りしない（外側のダイアログ等の Esc を止めない）", () => {
    act(() => root.render(<Harness />))
    const t = trigger()
    act(() => t.focus())
    const event = keydown(t, "Escape")
    expect(event.defaultPrevented).toBe(false)
  })

  it("外側の不可視の「閉じる」ボタンをキーボードで押したときも、開いたボタンへ戻る", () => {
    act(() => root.render(<Harness />))
    openByKeyboard()
    const overlay = host.querySelector<HTMLButtonElement>('button[aria-label="閉じる"]')!
    act(() => overlay.focus())
    act(() => overlay.click())
    expect(listbox()).toBeNull()
    expect(document.activeElement).toBe(trigger())
  })

  it("onSelect の中で呼び出し側がフォーカスを移したときは、それを上書きしない", () => {
    function MovesFocus() {
      const [value, setValue] = React.useState<Key | "all">("all")
      const inputRef = React.useRef<HTMLInputElement>(null)
      return (
        <>
          <DropdownFilter<Key>
            label="状態"
            value={value}
            options={[...OPTIONS]}
            onSelect={(k) => {
              setValue(k)
              inputRef.current?.focus()
            }}
          />
          <input ref={inputRef} aria-label="次の欄" />
        </>
      )
    }
    act(() => root.render(<MovesFocus />))
    openByKeyboard()
    const opt = option("完了")
    act(() => opt.focus())
    act(() => opt.click())
    expect(document.activeElement).toBe(host.querySelector("input"))
  })

  it("マウスで選んだとき（フォーカスが一覧の外）は、フォーカスを動かさない", () => {
    act(() => root.render(<Harness />))
    const t = trigger()
    act(() => t.click())
    const outside = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === "外のボタン")!
    act(() => outside.focus())
    act(() => option("完了").click())
    expect(listbox()).toBeNull()
    expect(document.activeElement).toBe(outside)
  })
})

describe("DropdownFilter を Dialog の中で使う", () => {
  function InDialog({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
    const [value, setValue] = React.useState<Key | "all">("all")
    const [open, setOpen] = React.useState(true)
    return (
      <Dialog
        open={open}
        onOpenChange={(next) => {
          onOpenChange(next)
          setOpen(next)
        }}
      >
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>絞り込み</DialogTitle>
          <DropdownFilter<Key> label="状態" value={value} options={[...OPTIONS]} onSelect={setValue} />
        </DialogContent>
      </Dialog>
    )
  }

  it("一覧を開いて Esc を押すと、一覧だけが閉じ、Dialog は閉じない", () => {
    const calls: boolean[] = []
    act(() => root.render(<InDialog onOpenChange={(o) => calls.push(o)} />))
    const t = document.querySelector<HTMLButtonElement>('[aria-haspopup="listbox"]')!
    act(() => t.focus())
    act(() => t.click())
    const opt = document.querySelector<HTMLButtonElement>('[role="option"]')!
    act(() => opt.focus())
    keydown(opt, "Escape")
    expect(document.querySelector('[role="listbox"]')).toBeNull()
    expect(calls).toEqual([])
    expect(document.activeElement).toBe(t)

    // 一覧が閉じた後の Esc は、これまでどおり Dialog を閉じる
    keydown(t, "Escape")
    expect(calls).toEqual([false])
  })
})

describe("DropdownFilter の一覧の読み上げ", () => {
  it("listbox にラベル（label）の読み上げ名が付く", () => {
    act(() => root.render(<Harness />))
    openByKeyboard()
    expect(listbox()!.getAttribute("aria-label")).toBe("状態")
  })

  it("開いた一覧に axe の違反（listbox の子・li の親）が無い", async () => {
    act(() => root.render(<Harness />))
    openByKeyboard()
    const result = await axe.run(host, {
      runOnly: { type: "rule", values: ["aria-required-children", "aria-required-parent", "listitem", "aria-input-field-name"] },
    })
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([])
  })
})
