import { describe, expect, it, afterEach, vi } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import { cdp, userEvent } from "vitest/browser"
import { CheckboxGroup, CheckboxGroupItem } from "@/components/ui/checkbox-group"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import "@/index.css"

/**
 * グループがエラーのときの選択肢の枠（実ブラウザ）。
 * - 未選択の選択肢は枠が Border-Caution になる。選択済みは Brand-Primary のまま。
 * - フォーカス中は赤枠にせず、フォーカスの輪郭（ring / forced-colors の outline）を優先する。
 * - forced-colors（Windows ハイコントラスト）では、赤枠と無関係にフォーカスの outline が出る。
 *   `outline-none` を付けた要素にも preset-core.css の保険が効く。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(async () => {
  await cdp().send("Emulation.setEmulatedMedia", { features: [] })
  if (root) {
    act(() => root!.unmount())
    root = undefined
  }
  container?.remove()
  container = undefined
})

function mount(node: React.ReactElement) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root!.render(node)
  })
}

function resolveColor(variable: string) {
  const probe = document.createElement("i")
  probe.style.color = `var(${variable})`
  container!.appendChild(probe)
  const color = getComputedStyle(probe).color
  probe.remove()
  return color
}

const border = (el: Element) => getComputedStyle(el).borderTopColor

describe("選択肢のエラー枠", () => {
  it("CheckboxGroup: 未選択だけ赤枠。選択済みは Brand-Primary のまま", () => {
    mount(
      <CheckboxGroup label="規約" error="1つ以上選んでください">
        <CheckboxGroupItem>A</CheckboxGroupItem>
        <CheckboxGroupItem defaultChecked>B</CheckboxGroupItem>
      </CheckboxGroup>,
    )
    const [a, b] = Array.from(container!.querySelectorAll('[role="checkbox"]'))
    expect(border(a)).toBe(resolveColor("--Border-Caution"))
    expect(border(b)).toBe(resolveColor("--Brand-Primary"))
  })

  it("CheckboxGroup: エラーが無ければ赤枠にならない", () => {
    mount(
      <CheckboxGroup label="規約">
        <CheckboxGroupItem>A</CheckboxGroupItem>
      </CheckboxGroup>,
    )
    const a = container!.querySelector('[role="checkbox"]')!
    expect(border(a)).not.toBe(resolveColor("--Border-Caution"))
  })

  it("RadioGroup（default）: 未選択だけ赤枠", () => {
    mount(
      <RadioGroup invalid defaultValue="b" aria-label="配送">
        <RadioGroupItem value="a">A</RadioGroupItem>
        <RadioGroupItem value="b">B</RadioGroupItem>
      </RadioGroup>,
    )
    const [a, b] = Array.from(container!.querySelectorAll('[role="radio"]'))
    expect(border(a)).toBe(resolveColor("--Border-Caution"))
    expect(border(b)).toBe(resolveColor("--Brand-Primary"))
  })

  it("RadioGroup（card）: 未選択の行だけ赤枠", () => {
    mount(
      <RadioGroup invalid variant="card" defaultValue="b" aria-label="配送">
        <RadioGroupItem value="a">A</RadioGroupItem>
        <RadioGroupItem value="b">B</RadioGroupItem>
      </RadioGroup>,
    )
    const [a, b] = Array.from(container!.querySelectorAll('[role="radio"]'))
    expect(border(a)).toBe(resolveColor("--Border-Caution"))
    expect(border(b)).toBe(resolveColor("--Brand-Primary"))
  })

  it("キーボードフォーカス中は赤枠にならず、フォーカスの ring が残る", async () => {
    mount(
      <RadioGroup invalid aria-label="配送">
        <RadioGroupItem value="a">A</RadioGroupItem>
        <RadioGroupItem value="b">B</RadioGroupItem>
      </RadioGroup>,
    )
    await userEvent.tab()
    const focused = document.activeElement as HTMLElement
    expect(focused.getAttribute("role")).toBe("radio")
    expect(focused.matches(":focus-visible")).toBe(true)
    // radio は transition-colors を持つので、色の遷移が終わるまで待ってから読む
    await vi.waitFor(() => expect(border(focused)).not.toBe(resolveColor("--Border-Caution")))
    // ring は box-shadow。none でないこと
    expect(getComputedStyle(focused).boxShadow).not.toBe("none")
  })

  it("forced-colors: エラー中の選択肢でも、赤枠がフォーカスの outline を消さない（回帰。outline は Checkbox 自身の outline-hidden 由来。preset の保険の検証は下の describe）", async () => {
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "forced-colors", value: "active" }],
    })
    mount(
      <CheckboxGroup label="規約" error="1つ以上選んでください">
        <CheckboxGroupItem>A</CheckboxGroupItem>
      </CheckboxGroup>,
    )
    await userEvent.tab()
    const box = document.activeElement as HTMLElement
    expect(box.getAttribute("role")).toBe("checkbox")
    expect(getComputedStyle(box).outlineStyle).not.toBe("none")
  })
})

describe("forced-colors のフォーカス輪郭の保険（preset-core.css）", () => {
  it("outline-none を付けた要素でも、forced-colors のときだけ outline が出る", async () => {
    mount(
      <div>
        <button type="button" className="outline-none focus-visible:ring-2">
          保険なしなら輪郭が消える要素
        </button>
      </div>,
    )
    await userEvent.tab()
    const button = document.activeElement as HTMLElement
    // 通常表示: outline-none のまま（保険は forced-colors のときだけ）
    expect(getComputedStyle(button).outlineStyle).toBe("none")

    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "forced-colors", value: "active" }],
    })
    expect(getComputedStyle(button).outlineStyle).toBe("solid")
    expect(getComputedStyle(button).outlineWidth).not.toBe("0px")
  })
})
