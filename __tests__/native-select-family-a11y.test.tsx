/**
 * @vitest-environment jsdom
 *
 * native の単一選択の部品（Select / Combobox / DropdownFilter）は、開くためのトリガも
 * 選択肢の行も role・状態を持っていなかった。
 * - トリガ: ボタンと読まれず、文字と「▾」がそのまま読まれる
 * - 選択肢: どれが選択中かは「✓」の文字でしか伝わらない
 * DatePicker / MultiSelect のトリガ（#426）と MultiSelect の行（#799）は対応済みで、
 * 単一選択の 3 部品だけが取り残されていた。
 *
 * react-native を react-native-web に差し替えて実物の DOM で確かめる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.hoisted(() => {
  // react-native-web の AccessibilityInfo / Dimensions が読み込み時に参照する。
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
})
vi.mock("react-native", async () => await vi.importActual("react-native-web"))
// Sheet は Modal / Animated を使うため、開いているときだけ中身をそのまま描く代用品にする
vi.mock("../src/native/components/Sheet", () => ({
  Sheet: ({ open, children }: { open?: boolean; children?: React.ReactNode }) =>
    open ? <div data-testid="sheet">{children}</div> : null,
}))

import { Combobox } from "../src/native/components/Combobox"
import { DropdownFilter } from "../src/native/components/DropdownFilter"
import { Select } from "../src/native/components/Select"
import { TimePicker } from "../src/native/components/TimePicker"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let container: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
})

function render(node: React.ReactElement) {
  act(() => {
    root.render(<ThemeProvider>{node}</ThemeProvider>)
  })
}

const all = (selector: string) => Array.from(container.querySelectorAll<HTMLElement>(selector))
const trigger = () => {
  const found = all('[role="button"]')
  expect(found).toHaveLength(1)
  return found[0]
}
const openSheet = () => {
  act(() => {
    trigger().click()
  })
}
const radio = (label: string) => {
  const el = all('[data-testid="sheet"] [role="radio"]').find((e) => e.getAttribute("aria-label") === label)
  if (!el) throw new Error(`role=radio で名前が「${label}」の行が無い`)
  return el
}

const options = [
  { value: "tokyo", label: "東京" },
  { value: "osaka", label: "大阪" },
]

describe("native Select", () => {
  it("トリガはボタンで、名前は表示中の文字（「▾」は含めない）", () => {
    render(<Select options={options} value="tokyo" />)
    expect(trigger().getAttribute("aria-label")).toBe("東京")
    render(<Select options={options} placeholder="都道府県を選ぶ" />)
    expect(trigger().getAttribute("aria-label")).toBe("都道府県を選ぶ")
  })

  it("accessibilityLabel を渡すと、トリガの名前は欄の名前（#1033）", () => {
    render(<Select options={options} value="tokyo" accessibilityLabel="都道府県" />)
    expect(trigger().getAttribute("aria-label")).toBe("都道府県")
    // react-native-web は accessibilityValue を DOM に出さない（値は iOS / Android の読み上げだけに届く）
    expect(trigger().hasAttribute("aria-valuetext")).toBe(false)
  })

  it("無効のトリガは aria-disabled", () => {
    render(<Select options={options} disabled />)
    expect(trigger().getAttribute("aria-disabled")).toBe("true")
  })

  it("選択肢は radio で、選択中・無効を状態として出す", () => {
    render(
      <Select
        options={[...options, { value: "nagoya", label: "名古屋", disabled: true }]}
        value="osaka"
      />,
    )
    openSheet()
    expect(radio("東京").getAttribute("aria-checked")).toBe("false")
    expect(radio("大阪").getAttribute("aria-checked")).toBe("true")
    expect(radio("名古屋").getAttribute("aria-checked")).toBe("false")
    expect(radio("名古屋").getAttribute("aria-disabled")).toBe("true")
  })

  it("選択肢を押すと onChange する（役割を足しても操作は変わらない）", () => {
    const onChange = vi.fn()
    render(<Select options={options} value="osaka" onChange={onChange} />)
    openSheet()
    act(() => {
      radio("東京").click()
    })
    expect(onChange).toHaveBeenCalledWith("tokyo")
  })
})

describe("native Combobox", () => {
  it("トリガはボタンで、名前は表示中の文字", () => {
    render(<Combobox options={options} value="osaka" />)
    expect(trigger().getAttribute("aria-label")).toBe("大阪")
    render(<Combobox options={options} />)
    expect(trigger().getAttribute("aria-label")).toBe("選択してください")
  })

  it("accessibilityLabel を渡すと、トリガの名前は欄の名前（#1033）", () => {
    render(<Combobox options={options} value="osaka" accessibilityLabel="出発地" />)
    expect(trigger().getAttribute("aria-label")).toBe("出発地")
    expect(trigger().hasAttribute("aria-valuetext")).toBe(false)
  })

  it("候補は radio で、選択中を状態として出す", () => {
    render(<Combobox options={options} value="osaka" />)
    openSheet()
    expect(radio("東京").getAttribute("aria-checked")).toBe("false")
    expect(radio("大阪").getAttribute("aria-checked")).toBe("true")
  })
})

describe("native DropdownFilter", () => {
  it("トリガはボタンで、名前は「ラベル: 選択中の値」", () => {
    render(<DropdownFilter label="地域" options={options} value="tokyo" />)
    expect(trigger().getAttribute("aria-label")).toBe("地域: 東京")
    render(<DropdownFilter label="地域" options={options} />)
    expect(trigger().getAttribute("aria-label")).toBe("地域")
  })

  it("「すべて」と各選択肢は radio。未選択なら「すべて」が選択中", () => {
    render(<DropdownFilter label="地域" options={options} />)
    openSheet()
    expect(radio("すべて").getAttribute("aria-checked")).toBe("true")
    expect(radio("東京").getAttribute("aria-checked")).toBe("false")
  })

  it("件数つきの選択肢は、名前に件数を含める", () => {
    render(
      <DropdownFilter
        label="地域"
        options={[
          { value: "tokyo", label: "東京", count: 12 },
          { value: "osaka", label: "大阪" },
        ]}
        value="tokyo"
      />,
    )
    openSheet()
    expect(radio("すべて").getAttribute("aria-checked")).toBe("false")
    expect(radio("東京 12").getAttribute("aria-checked")).toBe("true")
    expect(radio("大阪").getAttribute("aria-checked")).toBe("false")
  })
})

describe("native TimePicker（#1045）", () => {
  it("開くボタンはボタンで、名前は表示中の時刻（「🕐」は含めない）。未選択なら placeholder", () => {
    render(<TimePicker value={{ hour: 9, minute: 5 }} />)
    expect(trigger().getAttribute("aria-label")).toBe("09:05")
    render(<TimePicker placeholder="開始時刻を選ぶ" />)
    expect(trigger().getAttribute("aria-label")).toBe("開始時刻を選ぶ")
  })

  it("無効の開くボタンは aria-disabled", () => {
    render(<TimePicker disabled />)
    expect(trigger().getAttribute("aria-disabled")).toBe("true")
  })

  it("accessibilityLabel を渡すと、開くボタンの名前は欄の名前（値は iOS / Android の読み上げだけに届く）", () => {
    render(<TimePicker value={{ hour: 9, minute: 5 }} accessibilityLabel="開始時刻" />)
    expect(trigger().getAttribute("aria-label")).toBe("開始時刻")
    expect(trigger().hasAttribute("aria-valuetext")).toBe(false)
  })
})
