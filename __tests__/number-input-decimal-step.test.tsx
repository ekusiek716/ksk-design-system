/**
 * @vitest-environment jsdom
 *
 * issue #1059: 小数の刻み（step 0.5・0.1）で「−」「＋」・↑↓ を押すと、JS の小数の計算の誤差
 * （1.4 − 0.5 = 0.8999999999999999、0.2 + 0.1 = 0.30000000000000004）がそのまま欄と onChange に
 * 出ていた。増減した結果だけを、起点の値と刻みの小数の桁数で丸める。
 * 打って確定した値・整数の刻み・上限と下限の動きは変えない。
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

function setup(props: Partial<React.ComponentProps<typeof NumberInput>>, initial: number) {
  const onChange = vi.fn()
  act(() => root.render(<Controlled initial={initial} onChange={onChange} {...props} />))
  const input = host.querySelector<HTMLInputElement>('[data-slot="number-input"] input')!
  const inc = host.querySelector<HTMLButtonElement>('button[aria-label="増やす"]')!
  const dec = host.querySelector<HTMLButtonElement>('button[aria-label="減らす"]')!
  return { onChange, input, inc, dec }
}

const click = (button: HTMLButtonElement) => act(() => button.click())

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

describe("NumberInput: 小数の刻みの増減に誤差を出さない (#1059)", () => {
  it("step 0.1 で 0 から「＋」を 3 回押すと 0.3（0.30000000000000004 にしない）", () => {
    const { onChange, input, inc } = setup({ step: 0.1 }, 0)
    click(inc)
    click(inc)
    click(inc)
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([0.1, 0.2, 0.3])
    expect(input.value).toBe("0.3")
  })

  it("step 0.5 で 1.4 から「−」を押すと 0.9（0.8999999999999999 にしない）", () => {
    const { onChange, input, dec } = setup({ step: 0.5 }, 1.4)
    click(dec)
    expect(onChange).toHaveBeenLastCalledWith(0.9)
    expect(input.value).toBe("0.9")
  })

  it("format にも丸めた値が渡る（「0.9年」と出る）", () => {
    const { input, dec } = setup({ step: 0.5, format: (n) => `${n}年` }, 1.4)
    click(dec)
    expect(input.value).toBe("0.9年")
  })

  it("打った 0.7 から ↑（step 0.1）で 0.8、↓ で 0.6 になる", () => {
    const { onChange, input } = setup({ step: 0.1 }, 0)
    act(() => input.focus())
    typeInto(input, "0.7")
    press(input, "ArrowUp")
    expect(onChange).toHaveBeenLastCalledWith(0.8)
    expect(input.value).toBe("0.8")
    typeInto(input, "0.7")
    press(input, "ArrowDown")
    expect(onChange).toHaveBeenLastCalledWith(0.6)
    expect(input.value).toBe("0.6")
  })

  it("起点の値の桁が刻みより多いときは、起点の桁を残す（1.234 + 0.5 = 1.734）", () => {
    const { onChange, inc } = setup({ step: 0.5 }, 1.234)
    click(inc)
    expect(onChange).toHaveBeenLastCalledWith(1.734)
  })

  it("打って確定した値は丸めない（1.23456 のまま）", () => {
    const { onChange, input } = setup({ step: 0.5 }, 0)
    act(() => input.focus())
    typeInto(input, "1.23456")
    act(() => input.blur())
    expect(onChange).toHaveBeenLastCalledWith(1.23456)
  })

  it("上限・下限で止まるときは上限・下限の値そのもの（刻みの桁で丸めない）", () => {
    const up = setup({ step: 0.5, max: 1.234 }, 1)
    click(up.inc)
    expect(up.onChange).toHaveBeenLastCalledWith(1.234)
    act(() => root.render(<></>))
    const down = setup({ step: 0.5, min: 0.123 }, 0.5)
    click(down.dec)
    expect(down.onChange).toHaveBeenLastCalledWith(0.123)
  })

  it("整数の刻み（既定 step=1）の増減は変わらない", () => {
    const { onChange, inc, dec } = setup({}, 3)
    click(inc)
    expect(onChange).toHaveBeenLastCalledWith(4)
    click(dec)
    click(dec)
    expect(onChange).toHaveBeenLastCalledWith(2)
  })
})
