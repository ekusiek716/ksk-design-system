/**
 * @vitest-environment jsdom
 *
 * NumberInput は日本語入力（IME）が ON のまま数字を打つ場面を想定している
 * （ime-composition.test.tsx の「全角数字の変換が中断されない」）。ところが確定時の
 * 解析が半角の 0-9 だけを残していたため、全角で打った「１２」は空文字になり、
 * 値が黙って元に戻っていた（「1２」なら 1 になる）。
 * 確定時に全角の数字・小数点・マイナスを半角にそろえてから解析する。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { NumberInput } from "../src/components/ui/number-input"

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

function typeInto(input: HTMLInputElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  act(() => {
    setValue.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

function commitTyped(text: string, props: Partial<React.ComponentProps<typeof NumberInput>> = {}) {
  const onChange = vi.fn()
  act(() => root.render(<NumberInput value={3} onChange={onChange} {...props} />))
  const input = host.querySelector<HTMLInputElement>('[data-slot="number-input"] input')!
  act(() => input.focus())
  typeInto(input, text)
  act(() => input.blur())
  return { onChange, input }
}

describe("NumberInput: 全角で打った数字を確定できる", () => {
  it("全角の数字（１２）を 12 として確定する", () => {
    const { onChange } = commitTyped("１２")
    expect(onChange).toHaveBeenLastCalledWith(12)
  })

  it("半角と全角が混ざっても（1２）12 として確定する", () => {
    const { onChange } = commitTyped("1２")
    expect(onChange).toHaveBeenLastCalledWith(12)
  })

  it("全角の小数点（１．５）を 1.5 として確定する", () => {
    const { onChange } = commitTyped("１．５")
    expect(onChange).toHaveBeenLastCalledWith(1.5)
  })

  it("全角のマイナス（－５）・IME の長音（ー５）・数学のマイナス（−５）を負の数として確定する", () => {
    expect(commitTyped("－５").onChange).toHaveBeenLastCalledWith(-5)
    expect(commitTyped("ー５").onChange).toHaveBeenLastCalledWith(-5)
    expect(commitTyped("−５").onChange).toHaveBeenLastCalledWith(-5)
  })

  it("IME の句点（１。５）を小数点として確定する（10 倍の 15 にしない）", () => {
    expect(commitTyped("１。５").onChange).toHaveBeenLastCalledWith(1.5)
    expect(commitTyped("１｡５").onChange).toHaveBeenLastCalledWith(1.5)
  })

  it("全角の桁区切り（１，０００）を 1000 として確定する", () => {
    expect(commitTyped("１，０００").onChange).toHaveBeenLastCalledWith(1000)
  })

  it("丸数字・上付き・分数は数字として扱わず、従来どおり元の値に戻す", () => {
    for (const text of ["①", "²", "½", "㊿"]) {
      const { onChange, input } = commitTyped(text)
      expect(onChange, text).not.toHaveBeenCalled()
      expect(input.value, text).toBe("3")
    }
  })

  it("全角で打っても min / max に丸める", () => {
    const { onChange } = commitTyped("１５０", { min: 0, max: 100 })
    expect(onChange).toHaveBeenLastCalledWith(100)
  })

  it("数字が無い入力は従来どおり確定せず、元の値に戻す", () => {
    const { onChange, input } = commitTyped("あいう")
    expect(onChange).not.toHaveBeenCalled()
    expect(input.value).toBe("3")
  })

  it("半角の入力は従来どおり（1,000 → 1000）", () => {
    expect(commitTyped("1,000").onChange).toHaveBeenLastCalledWith(1000)
    expect(commitTyped("-2.5").onChange).toHaveBeenLastCalledWith(-2.5)
  })
})
