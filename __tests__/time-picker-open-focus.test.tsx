/**
 * @vitest-environment jsdom
 *
 * TimePicker を開いたときの最初のフォーカスを、選択中の時のボタンに入れる（issue #1063）。
 *
 * 以前は PopoverContent に onOpenAutoFocus が無く、Radix の既定で中の最初の操作子
 * （時の列の先頭「00」）にフォーカスが入っていた。列は選択中の時（例: 9 時）が真ん中に来るよう
 * スクロールするので「00」は見えない位置にあり、そのまま Enter / Space を押すと、
 * 気付かないうちに時刻が 0 時に変わっていた（09:00 → 00:00）。DateTimePicker も中で同じ部品を使う。
 *
 * ここでは次を固定する:
 *   1. 開いた直後のフォーカスは、時の列の選択中のボタン（値が無いときは先頭の「00」）
 *   2. 開いてすぐフォーカスのあるボタンを押しても（Enter / Space 相当）、値は変わらない
 *   3. 開いた直後の選択中へのスクロールは即時（フォーカスとスクロールの位置をずらさない）。
 *      開いたまま値が変わったときは、これまでどおり滑らかに寄せる
 *
 * jsdom はキー入力からボタンの click を合成しないため、2 は「フォーカスのあるボタンの click」で確かめる
 * （ブラウザは Enter / Space の既定動作で click する）。
 */
import * as React from "react"
import { act } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { TimePicker } from "../src/components/ui/time-picker"
import { DateTimePicker } from "../src/components/ui/date-time-picker"
import { mount, stubDomApis } from "./helpers"

let scrollIntoView: ReturnType<typeof vi.fn>

beforeEach(() => {
  scrollIntoView = stubDomApis().scrollIntoView
})

function ControlledTimePicker({ initial, onChange }: { initial?: string; onChange?: (v: string) => void }) {
  const [value, setValue] = React.useState(initial)
  return (
    <>
      <TimePicker
        value={value}
        minuteStep={15}
        onChange={(v) => {
          setValue(v)
          onChange?.(v)
        }}
      />
      <output data-testid="value">{value ?? ""}</output>
    </>
  )
}

function openTimePicker() {
  const trigger = document.querySelector<HTMLElement>('[data-slot="time-picker-trigger"]')
  if (!trigger) throw new Error("trigger not found")
  act(() => {
    trigger.focus()
    trigger.click()
  })
}

function hourGroup(): HTMLElement {
  const content = document.querySelector('[data-slot="popover-content"]')
  if (!content) throw new Error("popover not open")
  const group = content.querySelector<HTMLElement>('[role="group"]')
  if (!group) throw new Error("hour group not found")
  return group
}

function shownValue() {
  return document.querySelector('[data-testid="value"]')?.textContent
}

describe("TimePicker: 開いた直後のフォーカス（#1063）", () => {
  it("選択中の時のボタンにフォーカスが入る（先頭の 00 ではない）", () => {
    mount(<ControlledTimePicker initial="09:00" />)
    openTimePicker()
    const active = document.activeElement as HTMLElement | null
    expect(active?.textContent).toBe("09")
    expect(active?.getAttribute("aria-pressed")).toBe("true")
    expect(hourGroup().contains(active)).toBe(true)
  })

  it("開いてすぐフォーカスのあるボタンを押しても、時刻は変わらない", () => {
    const onChange = vi.fn()
    mount(<ControlledTimePicker initial="09:30" onChange={onChange} />)
    openTimePicker()
    act(() => {
      ;(document.activeElement as HTMLElement).click()
    })
    expect(shownValue()).toBe("09:30")
    for (const [v] of onChange.mock.calls) expect(v).toBe("09:30")
  })

  it("値が無いときは、時の列の先頭（00）にフォーカスが入る", () => {
    mount(<ControlledTimePicker />)
    openTimePicker()
    const active = document.activeElement as HTMLElement | null
    expect(active?.textContent).toBe("00")
    expect(hourGroup().contains(active)).toBe(true)
  })

  it("開いた直後の選択中へのスクロールは即時、開いたまま値が変わったら滑らかに寄せる", () => {
    mount(<ControlledTimePicker initial="09:00" />)
    openTimePicker()
    const onOpen = scrollIntoView.mock.calls.map(([opts]) => (opts as ScrollIntoViewOptions | undefined)?.behavior)
    expect(onOpen.length).toBeGreaterThan(0)
    expect(onOpen.every((b) => b !== "smooth")).toBe(true)

    scrollIntoView.mockClear()
    const ten = Array.from(hourGroup().querySelectorAll("button")).find((b) => b.textContent === "10")!
    act(() => ten.click())
    expect(shownValue()).toBe("10:00")
    const afterChange = scrollIntoView.mock.calls.map(([opts]) => (opts as ScrollIntoViewOptions | undefined)?.behavior)
    expect(afterChange).toContain("smooth")
  })
})

describe("DateTimePicker: 時刻を開いた直後のフォーカス（#1063）", () => {
  it("選択中の時のボタンにフォーカスが入り、押しても時刻は変わらない", () => {
    function Controlled() {
      const [value, setValue] = React.useState<Date | undefined>(new Date(2027, 0, 1, 9, 30))
      return (
        <>
          <DateTimePicker value={value} onChange={setValue} />
          <output data-testid="value">{value ? `${value.getHours()}:${value.getMinutes()}` : ""}</output>
        </>
      )
    }
    mount(<Controlled />)
    openTimePicker()
    const active = document.activeElement as HTMLElement | null
    expect(active?.textContent).toBe("09")
    act(() => active!.click())
    expect(shownValue()).toBe("9:30")
  })
})
