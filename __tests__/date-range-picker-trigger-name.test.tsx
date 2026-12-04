/**
 * @vitest-environment jsdom
 *
 * DateRangePicker のトリガーは `aria-label={triggerLabel ?? placeholder}` で、期間を選んだ後も
 * 読み上げ名が「期間を選択」のままだった。画面には「2026/10/26 〜 2026/10/28」と出ているのに、
 * 読み上げでは選んだ期間が一度も伝わらない（WCAG 4.1.2 / 2.5.3）。
 * 同じファイルの DatePicker は「triggerLabel 未指定なら、選択済みの日付（未選択なら placeholder）」
 * としていて、DateRangePicker だけが取り残されていた。DatePicker と同じ規則にそろえる。
 */
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { computeAccessibleName } from "dom-accessibility-api"
import { afterEach, describe, expect, it } from "vitest"

import { DatePicker, DateRangePicker } from "../src/components/ui/date-picker"

afterEach(() => {
  document.body.innerHTML = ""
})

function trigger(node: React.ReactElement, slot: string) {
  const container = document.createElement("div")
  container.innerHTML = renderToStaticMarkup(node)
  document.body.appendChild(container)
  return container.querySelector<HTMLButtonElement>(`[data-slot="${slot}"]`)!
}

/** ボタンの読み上げ名（aria-hidden のアイコン等を除いた、本物の名前の計算）。 */
function accessibleName(button: HTMLButtonElement) {
  return computeAccessibleName(button)
}

const from = new Date(2026, 9, 26)
const to = new Date(2026, 9, 28)

describe("DateRangePicker: 選んだ期間を読み上げ名に出す", () => {
  it("期間を選んだら、読み上げ名は見えている期間そのもの", () => {
    const button = trigger(<DateRangePicker value={{ from, to }} />, "date-range-picker-trigger")
    expect(button.hasAttribute("aria-label")).toBe(false)
    expect(accessibleName(button)).toBe("2026/10/26 〜 2026/10/28")
  })

  it("開始日だけ選んだ途中でも、その日が読み上げ名になる", () => {
    const button = trigger(<DateRangePicker value={{ from, to: undefined }} />, "date-range-picker-trigger")
    expect(accessibleName(button)).toBe("2026/10/26")
  })

  it("未選択なら従来どおり placeholder が読み上げ名", () => {
    expect(accessibleName(trigger(<DateRangePicker />, "date-range-picker-trigger"))).toBe("期間を選択")
    expect(
      accessibleName(trigger(<DateRangePicker placeholder="宿泊日" />, "date-range-picker-trigger")),
    ).toBe("宿泊日")
  })

  it("triggerLabel を渡したときは従来どおりそれを使う（DatePicker と同じ）", () => {
    const range = trigger(
      <DateRangePicker value={{ from, to }} triggerLabel="宿泊期間を変更" />,
      "date-range-picker-trigger",
    )
    const single = trigger(<DatePicker value={from} triggerLabel="出発日を変更" />, "date-picker-trigger")
    expect(range.getAttribute("aria-label")).toBe("宿泊期間を変更")
    expect(single.getAttribute("aria-label")).toBe("出発日を変更")
  })

  it("DatePicker と同じ規則（選択済みなら aria-label を付けない）", () => {
    const single = trigger(<DatePicker value={from} />, "date-picker-trigger")
    const range = trigger(<DateRangePicker value={{ from, to }} />, "date-range-picker-trigger")
    expect(single.hasAttribute("aria-label")).toBe(range.hasAttribute("aria-label"))
  })
})
