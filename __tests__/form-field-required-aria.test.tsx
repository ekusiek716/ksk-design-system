/** @vitest-environment jsdom */
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { FormField } from "../src/components/patterns/form-field"
import { Input } from "../src/components/ui/input"
import { Textarea } from "../src/components/ui/textarea"
import { AutoGrowTextarea } from "../src/components/ui/auto-grow-textarea"
import { CommitInput } from "../src/components/ui/commit-input"

// FormField の required は「*」「必須」を aria-hidden で描くだけで、入力欄に必須が伝わっていなかった。
// RequiredStyle の JSDoc（"none": required 単独で aria 属性のみ意味を持つ）どおり、
// 中の Input / Textarea が aria-required を自分に付ける（FormFieldRequiredContext）。
const host = (ui: React.ReactElement) => {
  const el = document.createElement("div")
  el.innerHTML = renderToStaticMarkup(ui)
  return el
}

describe("FormField の required を入力欄の aria-required に伝える", () => {
  it.each(["asterisk", "pill", "none"] as const)(
    'required + requiredStyle="%s" で子の入力欄に aria-required="true" が付く',
    (requiredStyle) => {
      const el = host(
        <FormField label="氏名" htmlFor="n" required requiredStyle={requiredStyle}>
          <Input id="n" />
        </FormField>,
      )
      expect(el.querySelector("input")!.getAttribute("aria-required")).toBe("true")
    },
  )

  it("Textarea・horizontal でも付く", () => {
    const el = host(
      <FormField label="内容" htmlFor="m" required orientation="horizontal">
        <Textarea id="m" />
      </FormField>,
    )
    expect(el.querySelector("textarea")!.getAttribute("aria-required")).toBe("true")
  })

  it("required でないときは付けない", () => {
    const el = host(
      <FormField label="氏名" htmlFor="n">
        <Input id="n" />
      </FormField>,
    )
    expect(el.querySelector("input")!.hasAttribute("aria-required")).toBe(false)
  })

  it("呼び出し側の aria-required / required を優先する", () => {
    const el = host(
      <>
        <FormField label="a" htmlFor="a" required>
          <Input id="a" aria-required={false} />
        </FormField>
        <FormField label="b" htmlFor="b" required>
          <Input id="b" required />
        </FormField>
      </>,
    )
    expect(el.querySelector("#a")!.getAttribute("aria-required")).toBe("false")
    const b = el.querySelector<HTMLInputElement>("#b")!
    expect(b.hasAttribute("required")).toBe(true)
    // ネイティブの required で必須が伝わるので、重ねて足さない
    expect(b.hasAttribute("aria-required")).toBe(false)
  })

  it('as="group" の列には付けない（role=group は aria-required を持てない）', () => {
    const el = host(
      <FormField label="カテゴリ" as="group" required>
        <div>chips</div>
      </FormField>,
    )
    const group = el.querySelector('[role="group"]')!
    expect(group.hasAttribute("aria-required")).toBe(false)
    expect(el.querySelector("[aria-required]")).toBeNull()
  })

  it("子が複数（入力欄 + ヒント）でも、自前の部品で包んでいても入力欄に付く", () => {
    // belle-todo の GlobalAddSheet は「タイトル入力 + 自動カテゴリのヒント」の 2 つを入れ、
    // 入力は Input を包んだ自前の TextInput で描いている
    const TextInput = (p: React.ComponentProps<typeof Input>) => <Input {...p} className="h-12" />
    const el = host(
      <FormField label="タイトル" htmlFor="t" required>
        <TextInput id="t" />
        <span>hint</span>
      </FormField>,
    )
    expect(el.querySelector("input")!.getAttribute("aria-required")).toBe("true")
    expect(el.querySelector("span:not([aria-hidden])")!.hasAttribute("aria-required")).toBe(false)
  })

  it("div で包んだ子・checkbox には付けない（div は aria-required を持てない。axe: aria-allowed-attr）", () => {
    const el = host(
      <FormField label="同意" htmlFor="p" required>
        <div data-testid="wrap">
          <Input id="p" type="checkbox" />
        </div>
      </FormField>,
    )
    expect(el.querySelector("[aria-required]")).toBeNull()
  })

  it.each(["date", "datetime-local", "month", "week", "time", "email", "number"])(
    'type="%s" の Input にも付く',
    (type) => {
      const el = host(
        <FormField label="日付" htmlFor="d" required>
          <Input id="d" type={type} />
        </FormField>,
      )
      expect(el.querySelector("input")!.getAttribute("aria-required")).toBe("true")
    },
  )

  it("Input / Textarea を描く AutoGrowTextarea・CommitInput にも付く。明示の undefined は指定なし扱い", () => {
    const el = host(
      <>
        <FormField label="a" htmlFor="a" required>
          <AutoGrowTextarea id="a" />
        </FormField>
        <FormField label="b" htmlFor="b" required>
          <CommitInput id="b" value="" onCommit={() => {}} />
        </FormField>
        <FormField label="c" htmlFor="c" required>
          <Input id="c" aria-required={undefined} />
        </FormField>
      </>,
    )
    expect(el.querySelector("#a")!.getAttribute("aria-required")).toBe("true")
    expect(el.querySelector("#b")!.getAttribute("aria-required")).toBe("true")
    expect(el.querySelector("#c")!.getAttribute("aria-required")).toBe("true")
  })

  it("入れ子の FormField では内側の required だけが効く", () => {
    const el = host(
      <FormField label="外" required>
        <div>
          <FormField label="内" htmlFor="i">
            <Input id="i" />
          </FormField>
        </div>
      </FormField>,
    )
    expect(el.querySelector("#i")!.hasAttribute("aria-required")).toBe(false)
  })

  it("FormField の外の Input には付けない", () => {
    const el = host(<Input />)
    expect(el.querySelector("input")!.hasAttribute("aria-required")).toBe(false)
  })
})
