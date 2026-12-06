/**
 * @vitest-environment jsdom
 *
 * RhfFormField 系（ui/form.tsx）の `<FormLabel required>` は「*」を aria-hidden で描くだけで、
 * 入力欄に必須を伝えていなかった（#909 で直した patterns の FormField と同じ型）。読み上げでは
 * 「必須」と読まれない。FormItem の中の DS の Input / Textarea が aria-required="true" を自分に付ける。
 */
import * as React from "react"
import { act, StrictMode } from "react"
import { createRoot, type Root } from "react-dom/client"
import { useForm } from "react-hook-form"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "../src/components/ui/form"
import { Input } from "../src/components/ui/input"
import { Textarea } from "../src/components/ui/textarea"
import { Checkbox } from "../src/components/ui/checkbox"
import { FormField as PatternsFormField } from "../src/components/patterns/form-field"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  // Radix の Checkbox が使う（jsdom には無い）
  if (!("ResizeObserver" in globalThis)) {
    ;(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

type Values = { name: string; note: string; agree: boolean }

function Harness({
  required = true,
  inputProps,
  control = "input",
}: {
  required?: boolean
  inputProps?: React.ComponentProps<typeof Input>
  control?: "input" | "textarea" | "checkbox"
}) {
  const form = useForm<Values>({ defaultValues: { name: "", note: "", agree: false } })
  return (
    <Form {...form}>
      <form>
        <FormField
          control={form.control}
          name={control === "textarea" ? "note" : control === "checkbox" ? "agree" : "name"}
          render={({ field }) => (
            <FormItem>
              <FormLabel required={required}>項目</FormLabel>
              <FormControl>
                {control === "textarea" ? (
                  <Textarea {...field} value={String(field.value)} />
                ) : control === "checkbox" ? (
                  <Checkbox checked={Boolean(field.value)} onCheckedChange={field.onChange} />
                ) : (
                  <Input {...field} value={String(field.value)} {...inputProps} />
                )}
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="note"
          render={({ field }) => (
            <FormItem>
              <FormLabel>メモ</FormLabel>
              <FormControl>
                <Input data-testid="other" {...field} />
              </FormControl>
            </FormItem>
          )}
        />
      </form>
    </Form>
  )
}

function field() {
  return host.querySelector<HTMLElement>('[data-slot="form-control"]')!
}

describe("RhfFormField の FormLabel required", () => {
  it("required の FormLabel の欄の Input に aria-required が付く", () => {
    act(() => root.render(<Harness />))
    expect(field().tagName).toBe("INPUT")
    expect(field().getAttribute("aria-required")).toBe("true")
  })

  it("Textarea にも付く", () => {
    act(() => root.render(<Harness control="textarea" />))
    expect(field().tagName).toBe("TEXTAREA")
    expect(field().getAttribute("aria-required")).toBe("true")
  })

  it("required でない FormLabel の欄・別の FormItem の欄には付かない", () => {
    act(() => root.render(<Harness required={false} />))
    expect(field().hasAttribute("aria-required")).toBe(false)
    act(() => root.render(<Harness />))
    expect(host.querySelector('[data-testid="other"]')!.hasAttribute("aria-required")).toBe(false)
  })

  it("required を外すと aria-required も外れる", () => {
    act(() => root.render(<Harness />))
    expect(field().getAttribute("aria-required")).toBe("true")
    act(() => root.render(<Harness required={false} />))
    expect(field().hasAttribute("aria-required")).toBe(false)
  })

  it("呼び出し側の aria-required={false} / ネイティブの required を優先する", () => {
    act(() => root.render(<Harness inputProps={{ "aria-required": false }} />))
    expect(field().getAttribute("aria-required")).toBe("false")
    act(() => root.render(<Harness inputProps={{ required: true }} />))
    expect(field().hasAttribute("aria-required")).toBe(false)
    expect((field() as HTMLInputElement).required).toBe(true)
  })

  it("aria-required を持てない部品（Checkbox の button）には付けない", () => {
    act(() => root.render(<Harness control="checkbox" />))
    expect(field().tagName).toBe("BUTTON")
    expect(field().hasAttribute("aria-required")).toBe(false)
  })

  it("StrictMode でも付き、required を外すと外れる", () => {
    act(() => root.render(<StrictMode><Harness /></StrictMode>))
    expect(field().getAttribute("aria-required")).toBe("true")
    act(() => root.render(<StrictMode><Harness required={false} /></StrictMode>))
    expect(field().hasAttribute("aria-required")).toBe(false)
  })

  it("FormLabel が複数あるとき、どれか 1 つが required なら付き、その 1 つを外すと外れる", () => {
    function TwoLabels({ first, second }: { first?: boolean; second?: boolean }) {
      const form = useForm<{ name: string }>({ defaultValues: { name: "" } })
      return (
        <Form {...form}>
          <FormField
            control={form.control}
            name="name"
            render={({ field: f }) => (
              <FormItem>
                <FormLabel required={first} className="sr-only">項目（読み上げ用）</FormLabel>
                <FormLabel required={second}>項目</FormLabel>
                <FormControl>
                  <Input {...f} />
                </FormControl>
              </FormItem>
            )}
          />
        </Form>
      )
    }
    act(() => root.render(<TwoLabels first />))
    expect(field().getAttribute("aria-required")).toBe("true")
    act(() => root.render(<TwoLabels first second />))
    expect(field().getAttribute("aria-required")).toBe("true")
    act(() => root.render(<TwoLabels second />))
    expect(field().getAttribute("aria-required")).toBe("true")
    act(() => root.render(<TwoLabels />))
    expect(field().hasAttribute("aria-required")).toBe(false)
  })

  it("FormLabel の無い FormItem は、外側の patterns FormField の required をそのまま流す", () => {
    function Nested({ withLabel }: { withLabel: boolean }) {
      const form = useForm<{ name: string }>({ defaultValues: { name: "" } })
      return (
        <Form {...form}>
          <PatternsFormField label="外側" required>
            <FormField
              control={form.control}
              name="name"
              render={({ field: f }) => (
                <FormItem>
                  {withLabel && <FormLabel>内側</FormLabel>}
                  <FormControl>
                    <Input {...f} />
                  </FormControl>
                </FormItem>
              )}
            />
          </PatternsFormField>
        </Form>
      )
    }
    act(() => root.render(<Nested withLabel={false} />))
    expect(field().getAttribute("aria-required")).toBe("true")
    // 必須でない FormLabel があれば、内側の欄としてその指定に従う
    act(() => root.render(<Nested withLabel />))
    expect(field().hasAttribute("aria-required")).toBe(false)
  })

  it("「*」は読み上げから隠したまま", () => {
    act(() => root.render(<Harness />))
    const star = host.querySelector('[data-slot="form-label"] [aria-hidden]')
    expect(star?.textContent).toBe("*")
  })
})
