/**
 * @vitest-environment jsdom
 *
 * NumberInput で数字を打っている途中に ↑↓ を押すと、打った値から増減する。
 *
 * 以前は ↑↓ が props の value（打つ前に確定していた値）から増減していたため、
 * 3 の欄に「15」と打って ↑ を押すと 16 ではなく 4 になり、打った値が黙って捨てられていた。
 * フォーカス中に打った値が数として読めるならそれを起点にし、読めなければ従来どおり value を起点にする。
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

function Controlled({ initial, onChange, ...props }: { initial: number; onChange: (v: number) => void } & Partial<React.ComponentProps<typeof NumberInput>>) {
  const [value, setValue] = React.useState(initial)
  return (
    <NumberInput
      {...props}
      value={value}
      onChange={(v) => {
        setValue(v)
        onChange(v)
      }}
    />
  )
}

function setup(props: Partial<React.ComponentProps<typeof NumberInput>> = {}, initial = 3) {
  const onChange = vi.fn()
  act(() => root.render(<Controlled initial={initial} onChange={onChange} {...props} />))
  const input = host.querySelector<HTMLInputElement>('[data-slot="number-input"] input')!
  act(() => input.focus())
  return { onChange, input }
}

function typeInto(input: HTMLInputElement, value: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!
  act(() => {
    setValue.call(input, value)
    input.dispatchEvent(new Event("input", { bubbles: true }))
  })
}

function press(input: HTMLInputElement, key: string) {
  act(() => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }))
  })
}

describe("NumberInput: 打っている途中の ↑↓", () => {
  it("打った値（15）から ↑ で 16 になる（打つ前の 3 から増やさない）", () => {
    const { onChange, input } = setup()
    typeInto(input, "15")
    press(input, "ArrowUp")
    expect(onChange).toHaveBeenLastCalledWith(16)
    expect(input.value).toBe("16")
  })

  it("打った値（15）から ↓ で 14 になる", () => {
    const { onChange, input } = setup()
    typeInto(input, "15")
    press(input, "ArrowDown")
    expect(onChange).toHaveBeenLastCalledWith(14)
    expect(input.value).toBe("14")
  })

  it("全角で打った値（１５）からも増減する", () => {
    const { onChange, input } = setup()
    typeInto(input, "１５")
    press(input, "ArrowUp")
    expect(onChange).toHaveBeenLastCalledWith(16)
  })

  it("打った値が範囲外なら、範囲に収めてから増減する（max=100 に 150 と打って ↑ → 100）", () => {
    const { onChange, input } = setup({ max: 100 })
    typeInto(input, "150")
    press(input, "ArrowUp")
    expect(onChange).toHaveBeenLastCalledWith(100)
  })

  it("打った値が min より小さければ、min に収めてから減らす（min=0 に -20 と打って ↓ → 0）", () => {
    const { onChange, input } = setup({ min: 0 })
    typeInto(input, "-20")
    press(input, "ArrowDown")
    expect(onChange).toHaveBeenLastCalledWith(0)
  })

  it("打っていなければ、範囲外の value でも従来どおり value から増減する（ボタンと同じ）", () => {
    const { onChange, input } = setup({ min: 0 }, -5)
    press(input, "ArrowUp")
    expect(onChange).toHaveBeenLastCalledWith(-4)
  })

  it("数として読めない入力（abc）なら、従来どおり確定済みの値から増減する", () => {
    const { onChange, input } = setup()
    typeInto(input, "abc")
    press(input, "ArrowUp")
    expect(onChange).toHaveBeenLastCalledWith(4)
  })

  it("打たずに ↑ を続けて押すと、1 ずつ増える（従来どおり）", () => {
    const { onChange, input } = setup()
    press(input, "ArrowUp")
    press(input, "ArrowUp")
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([4, 5])
    expect(input.value).toBe("5")
  })

  it("↑ の後にフォーカスを外すと、増やした値のまま確定する", () => {
    const { onChange, input } = setup()
    typeInto(input, "15")
    press(input, "ArrowUp")
    act(() => input.blur())
    expect(onChange).toHaveBeenLastCalledWith(16)
  })

  it("フォーカス中に親が value を変えたら（打っていなければ）、新しい value から増減する", () => {
    const onChange = vi.fn()
    act(() => root.render(<NumberInput value={3} onChange={onChange} />))
    const input = host.querySelector<HTMLInputElement>('[data-slot="number-input"] input')!
    act(() => input.focus())
    act(() => root.render(<NumberInput value={10} onChange={onChange} />))
    press(input, "ArrowUp")
    expect(onChange).toHaveBeenLastCalledWith(11)
  })

  it("↑ の後に続けて打ち直した値からも増減する", () => {
    const { onChange, input } = setup()
    typeInto(input, "15")
    press(input, "ArrowUp")
    typeInto(input, "40")
    press(input, "ArrowDown")
    expect(onChange).toHaveBeenLastCalledWith(39)
  })

  it("フォーカス中に親が value を変えたら（打っていなければ）、表示も新しい値になり、確定で古い値に戻さない", () => {
    const onChange = vi.fn()
    act(() => root.render(<NumberInput value={3} onChange={onChange} />))
    const input = host.querySelector<HTMLInputElement>('[data-slot="number-input"] input')!
    act(() => input.focus())
    act(() => root.render(<NumberInput value={10} onChange={onChange} />))
    expect(input.value).toBe("10")
    act(() => input.blur())
    expect(onChange).not.toHaveBeenCalledWith(3)
  })

  it("打った後に親が value を変えても、打った値は消さない", () => {
    const onChange = vi.fn()
    act(() => root.render(<NumberInput value={3} onChange={onChange} />))
    const input = host.querySelector<HTMLInputElement>('[data-slot="number-input"] input')!
    act(() => input.focus())
    typeInto(input, "15")
    act(() => root.render(<NumberInput value={10} onChange={onChange} />))
    expect(input.value).toBe("15")
  })

  it("value が NaN でも描画が止まらない", () => {
    const { input } = setup({}, Number.NaN)
    expect(input).toBeTruthy()
  })
})
