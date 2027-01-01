import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { userEvent } from "vitest/browser"
import { computeAccessibleName } from "dom-accessibility-api"
import { TagInput } from "@/components/patterns/tag-input"
import "@/index.css"

/**
 * TagInput で上限（max）まで Enter で足しても、入力欄からフォーカスが外れないことを実ブラウザ（chromium）で固定する
 * （issue #1065）。
 *
 * 以前は上限に達すると入力欄を `disabled` にしていた。フォーカスしている欄を disabled にすると、ブラウザは
 * フォーカスを body へ落とす。そのため 3 つ目（max=3）を Enter で足した瞬間にキーボードの操作位置がページの
 * 先頭へ飛び、欄が空のときに最後のタグを消す Backspace も届かなかった。jsdom はこの「disabled にした要素の
 * フォーカスを外す」動きを持たないので、実ブラウザで確かめる。
 *
 * 確かめること:
 * 1. 上限まで Enter で足した後も、フォーカスは入力欄に残る（読み上げの名前も変わらない）
 * 2. 上限に達した後は文字を打っても増えない（欄は読み取り専用）。Backspace で最後のタグを消せ、消すとまた打てる
 * 3. 上限に達しても Tab の順（入力欄 → 次の要素）は変わらない
 * 4. prop の `disabled` は従来どおり欄を disabled にする
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
})

function Demo({ max, disabled, initial = [] }: { max?: number; disabled?: boolean; initial?: string[] }) {
  const [tags, setTags] = React.useState<string[]>(initial)
  return (
    <div className="w-80">
      <TagInput value={tags} onChange={setTags} max={max} disabled={disabled} inputLabel="タグ" />
      <output data-testid="tags">{tags.join(",")}</output>
      <button type="button">次の操作</button>
    </div>
  )
}

async function mount(node: React.ReactElement) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

const input = () => container!.querySelector<HTMLInputElement>('[data-slot="tag-input"] input')!
const tags = () => container!.querySelector('[data-testid="tags"]')!.textContent

async function addByKeyboard(text: string) {
  await userEvent.keyboard(text)
  await userEvent.keyboard("{Enter}")
}

describe("TagInput: 上限に達してもフォーカスを失わない（#1065）", () => {
  it("max=3 で 3 つ目を Enter で足しても、フォーカスは入力欄に残り、名前も変わらない", async () => {
    await mount(<Demo max={3} />)
    await userEvent.click(input())
    const nameBefore = computeAccessibleName(input())
    await addByKeyboard("a")
    await addByKeyboard("b")
    await addByKeyboard("c")
    expect(tags()).toBe("a,b,c")
    expect(document.activeElement).toBe(input())
    expect(input().disabled).toBe(false)
    expect(computeAccessibleName(input())).toBe(nameBefore)
  })

  it("上限の後は打っても増えず、Backspace で最後のタグを消すと、また打てる", async () => {
    await mount(<Demo max={3} />)
    await userEvent.click(input())
    await addByKeyboard("a")
    await addByKeyboard("b")
    await addByKeyboard("c")
    // 上限では欄は読み取り専用。打った文字は入らず、Enter でも増えない
    await addByKeyboard("d")
    expect(input().value).toBe("")
    expect(tags()).toBe("a,b,c")
    // 欄が空のときの Backspace で最後のタグを消せる
    await userEvent.keyboard("{Backspace}")
    expect(tags()).toBe("a,b")
    expect(document.activeElement).toBe(input())
    // 上限を下回ったので、また打てる
    await addByKeyboard("e")
    expect(tags()).toBe("a,b,e")
    expect(document.activeElement).toBe(input())
  })

  it("上限に達しても Tab で次の要素へ進む（Tab の順は変わらない）", async () => {
    await mount(<Demo max={2} initial={["a"]} />)
    await userEvent.click(input())
    await addByKeyboard("b")
    expect(tags()).toBe("a,b")
    expect(document.activeElement).toBe(input())
    await userEvent.tab()
    expect(document.activeElement?.textContent).toBe("次の操作")
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(input())
  })

  it("prop の disabled は従来どおり欄を disabled にする", async () => {
    await mount(<Demo disabled initial={["a"]} />)
    expect(input().disabled).toBe(true)
  })
})
