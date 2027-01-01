import type { Meta, StoryObj } from "@storybook/react"
import * as React from "react"
import { expect, userEvent, waitFor, within } from "storybook/test"
import { FormField } from "../patterns/form-field"
import { TimePicker } from "./time-picker"

const meta: Meta<typeof TimePicker> = {
  title: "Components/TimePicker",
  component: TimePicker,
  tags: ["autodocs"],
}
export default meta
type Story = StoryObj<typeof TimePicker>

export const Default: Story = {
  render: () => {
    const [value, setValue] = React.useState("09:00")
    return (
      <div className="w-48">
        <TimePicker value={value} onChange={setValue} />
        <p className="mt-2 typo-body-sm text-[var(--Text-Medium-Emphasis)]">選択: {value}</p>
      </div>
    )
  },
}

export const Step15min: Story = {
  name: "15分刻み",
  render: () => {
    const [value, setValue] = React.useState("10:00")
    return (
      <div className="w-48">
        <TimePicker value={value} onChange={setValue} minuteStep={15} />
      </div>
    )
  },
}

// --Border-Caution の解決後の色（FormField の error で出るエラー枠の期待色）
const cautionBorderColor = () => {
  const probe = document.createElement("div")
  probe.style.cssText = "border: 1px solid var(--Border-Caution); position: absolute;"
  document.body.appendChild(probe)
  const color = getComputedStyle(probe).borderTopColor
  probe.remove()
  return color
}

/** FormField の error がトリガーに届き、エラー枠（赤枠）になる。 */
export const InvalidInFormField: Story = {
  tags: ["interaction-demo"],
  render: () => (
    <div className="w-72">
      <FormField label="時刻を" error="入力してください">
        <TimePicker />
      </FormField>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole("button", { name: "時刻を選択" })
    await expect(trigger).toHaveAttribute("aria-invalid", "true")
    await expect(trigger.getAttribute("aria-describedby")).toBeTruthy()
    await expect(getComputedStyle(trigger).borderTopColor).toBe(cautionBorderColor())
  },
}

/**
 * #1063: キーボードで開くと、選択中の時（09）にフォーカスが入る。そのまま Enter を押しても時刻は変わらない。
 * 以前は見えない位置の「00」にフォーカスが入り、Enter で 00:00 に変わっていた。
 */
export const KeyboardOpenKeepsValue: Story = {
  name: "キーボードで開いて Enter（値が変わらない）",
  tags: ["interaction"],
  render: () => {
    const [value, setValue] = React.useState("09:30")
    return (
      <div className="w-48">
        <TimePicker value={value} onChange={setValue} minuteStep={15} />
        <p className="mt-2 typo-body-sm text-[var(--Text-Medium-Emphasis)]">選択: {value}</p>
      </div>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.tab()
    await expect(canvasElement.querySelector('[data-slot="time-picker-trigger"]')).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    const hours = await within(document.body).findByRole("group", { name: "時" })
    await waitFor(() => expect(document.activeElement?.textContent).toBe("09"))
    await expect(hours).toContainElement(document.activeElement as HTMLElement)
    await expect(document.activeElement).toHaveAttribute("aria-pressed", "true")
    // フォーカスのある「09」が列の見える範囲に入っている（見えない所にフォーカスを置かない）
    const box = hours.getBoundingClientRect()
    const focused = (document.activeElement as HTMLElement).getBoundingClientRect()
    await expect(focused.top).toBeGreaterThanOrEqual(box.top - 1)
    await expect(focused.bottom).toBeLessThanOrEqual(box.bottom + 1)
    await userEvent.keyboard("{Enter}")
    await expect(canvas.getByText("選択: 09:30")).toBeInTheDocument()
    // Tab で次の時（10）へ進む順は変わらない
    await userEvent.tab()
    await expect(document.activeElement?.textContent).toBe("10")
    // Esc で閉じるとトリガーへ戻る（閉じ終わるまで待つ。開いたままの Popover は a11y 検査の対象外）
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(within(document.body).queryByRole("group", { name: "時" })).toBeNull())
    await expect(canvasElement.querySelector('[data-slot="time-picker-trigger"]')).toHaveFocus()
    await expect(canvas.getByText("選択: 09:30")).toBeInTheDocument()
  },
}
