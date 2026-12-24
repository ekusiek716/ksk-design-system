/**
 * @vitest-environment jsdom
 *
 * NumberInput の `unit`（単位）を読み上げにも伝える（issue #1010）。
 *
 * 単位は数の欄の外（右）に文字で出すので、欄の aria-describedby の先頭に単位の id を入れる。
 * 呼び出し側・FormField が付けた aria-describedby（説明文・エラー）はその後ろに残す。
 * unit を渡さないときは aria-describedby に何も足さない（従来どおり）。
 */
import * as React from "react"
import { describe, expect, it } from "vitest"

import { NumberInput } from "../src/components/ui/number-input"
import { FormField } from "../src/components/patterns/form-field"
import { mount } from "./helpers"

function describedByTexts(input: HTMLInputElement) {
  return (input.getAttribute("aria-describedby") ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? `(missing #${id})`)
}

describe("NumberInput: unit の読み上げ", () => {
  it("単位の id が aria-describedby に入り、単位の文字を指す", () => {
    const view = mount(<NumberInput value={1.5} unit="か月" />)
    const input = view.host.querySelector("input")!
    expect(describedByTexts(input)).toEqual(["か月"])
  })

  it("呼び出し側の aria-describedby は単位の後ろに残る", () => {
    const view = mount(
      <>
        <p id="hint">敷金1ヶ月なら 1</p>
        <NumberInput value={1} unit="か月" aria-describedby="hint" />
      </>,
    )
    const input = view.host.querySelector("input")!
    expect(describedByTexts(input)).toEqual(["か月", "敷金1ヶ月なら 1"])
  })

  it("FormField の説明文とエラーも単位の後ろに残る", () => {
    const view = mount(
      <FormField label="敷金" description="家賃の何か月分か" htmlFor="deposit">
        <NumberInput id="deposit" value={1} unit="か月" />
      </FormField>,
    )
    const input = view.host.querySelector("input")!
    expect(describedByTexts(input)).toEqual(["か月", "家賃の何か月分か"])

    view.render(
      <FormField label="敷金" error="0 以上で入れてください" htmlFor="deposit">
        <NumberInput id="deposit" value={-1} unit="か月" />
      </FormField>,
    )
    expect(describedByTexts(input)).toEqual(["か月", "0 以上で入れてください"])
  })

  it("unit なしでは aria-describedby に何も足さない（呼び出し側の値はそのまま）", () => {
    const view = mount(<NumberInput value={1} />)
    expect(view.host.querySelector("input")!.hasAttribute("aria-describedby")).toBe(false)
    expect(view.host.querySelector('[data-slot="number-input-unit"]')).toBeNull()

    view.render(<NumberInput value={1} aria-describedby="hint" />)
    expect(view.host.querySelector("input")!.getAttribute("aria-describedby")).toBe("hint")
  })

  it("単位は欄の値に入らない（フォーカスを外した表示も数だけ）", () => {
    const view = mount(<NumberInput value={0.5} unit="か月" />)
    expect(view.host.querySelector("input")!.value).toBe("0.5")
  })
})
