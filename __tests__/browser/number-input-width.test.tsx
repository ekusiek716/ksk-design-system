import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page, userEvent } from "vitest/browser"
import { NumberInput } from "@/components/ui/number-input"
import "@/index.css"

/**
 * NumberInput の数の欄が、中身（format の文字列・打った数）を切らずに出すことを実ブラウザで固定する（issue #1010）。
 *
 * 以前は数の欄の幅が sm=32px・md=40px に固定で、format で単位を付けた「0.5か月」「10.5年」や、
 * 通貨の「¥1,000」が欄からはみ出して切れていた（Pawly の初期費用・退去費用の計算で発覚）。
 * 直し方は「欄を中身に合わせて広げる（最小幅は従来の 32px / 40px）」と、単位を数の右に出す任意の `unit`。
 * format なし・短い数の見た目と寸法は変えない。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
})

async function mount(node: React.ReactElement) {
  await page.viewport(390, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

function Controlled(props: Partial<React.ComponentProps<typeof NumberInput>> & { initial: number }) {
  const { initial, ...rest } = props
  const [value, setValue] = React.useState(initial)
  return <NumberInput {...rest} value={value} onChange={setValue} />
}

function parts(scope: ParentNode = document) {
  const wrap = scope.querySelector<HTMLElement>('[data-slot="number-input"]')!
  const input = wrap.querySelector("input")!
  const [dec, inc] = Array.from(wrap.querySelectorAll<HTMLButtonElement>("button"))
  return { wrap, input, dec, inc }
}

function rect(el: Element) {
  return el.getBoundingClientRect()
}

/** 欄の文字そのものの幅（欄と同じ書体で測る） */
function textWidthOf(input: HTMLInputElement) {
  const cs = getComputedStyle(input)
  const probe = document.createElement("span")
  probe.style.fontFamily = cs.fontFamily
  probe.style.fontSize = cs.fontSize
  probe.style.fontWeight = cs.fontWeight
  probe.style.letterSpacing = cs.letterSpacing
  probe.style.fontVariantNumeric = cs.fontVariantNumeric
  probe.style.whiteSpace = "pre"
  probe.textContent = input.value
  document.body.appendChild(probe)
  const w = probe.getBoundingClientRect().width
  probe.remove()
  return w
}

describe("NumberInput: format なし・短い数の寸法は変えない", () => {
  // 直す前（v2.25.0）の実測: sm は枠 112x36・欄 32px・欄の左端は枠の左から 40px（ボタン 32 + 間 8）。
  // md は枠 144x48・欄 40px・欄の左端は 52px（ボタン 40 + 間 12）。
  // 3 桁まで。4 桁（sm「1234」・md「1000」）は欄ぎりぎりで、WebKit では末尾のカーソルの分だけ
  // 横にずれていたので、カーソルの余白を足した分（約 1px）広がる（下の「4 桁」のテスト）。
  const cases = [
    { size: "sm" as const, values: [0, 5, 12, 99, 123, 12.5, -12], wrap: [112, 36], field: 32, left: 40 },
    { size: "md" as const, values: [0, 5, 100, 999], wrap: [144, 48], field: 40, left: 52 },
  ]
  for (const c of cases) {
    for (const value of c.values) {
      it(`${c.size}・${value}: 枠 ${c.wrap.join("x")}・欄 ${c.field}px のまま`, async () => {
        await mount(<NumberInput size={c.size} value={value} />)
        const { wrap, input, dec, inc } = parts()
        const w = rect(wrap)
        const i = rect(input)
        expect(w.width).toBe(c.wrap[0])
        expect(w.height).toBe(c.wrap[1])
        expect(input.clientWidth).toBe(c.field)
        expect(i.left - w.left).toBe(c.left)
        // 欄は枠の上下の真ん中（items-center）。ボタンとも縦の中心がそろう
        expect(Math.abs((i.top + i.bottom) / 2 - (w.top + w.bottom) / 2)).toBeLessThanOrEqual(0.5)
        expect(Math.abs((rect(dec).top + rect(dec).bottom) / 2 - (i.top + i.bottom) / 2)).toBeLessThanOrEqual(0.5)
        expect(rect(inc).left - i.right).toBe(c.size === "sm" ? 8 : 12)
        expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)
      })
    }
  }
})

describe("NumberInput: format の文字列を切らない", () => {
  // scrollWidth <= clientWidth は「欄の中で文字が横にずれない」こと。WebKit は文字の後ろにカーソルの分
  // （約 1〜2px）を足して測るので、文字がちょうど収まる幅では足りない（Chromium だけで測ると見逃す）。
  const cases = [
    { size: "sm" as const, value: 1234, format: undefined, text: "1234" },
    { size: "md" as const, value: 1000, format: undefined, text: "1000" },
    { size: "sm" as const, value: 0.5, format: (n: number) => `${n}か月`, text: "0.5か月" },
    { size: "sm" as const, value: 12, format: (n: number) => `${n}か月`, text: "12か月" },
    { size: "sm" as const, value: 10.5, format: (n: number) => `${n}年`, text: "10.5年" },
    { size: "md" as const, value: 1000, format: (n: number) => `¥${n.toLocaleString("ja-JP")}`, text: "¥1,000" },
  ]
  for (const c of cases) {
    it(`${c.size}・「${c.text}」が欄に収まる`, async () => {
      await mount(<NumberInput size={c.size} value={c.value} format={c.format} />)
      const { input, inc } = parts()
      expect(input.value).toBe(c.text)
      expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)
      // 文字の後ろにカーソルの分（2px）の余白がある。Chromium の scrollWidth はカーソルを数えないので、
      // 文字の幅で直接確かめる（余白を消すと WebKit だけで落ちる退行を Chromium でも拾う）
      expect(rect(input).width).toBeGreaterThanOrEqual(textWidthOf(input) + 1.5)
      // 広がった欄が「＋」に重ならない
      expect(rect(input).right).toBeLessThanOrEqual(rect(inc).left)
    })
  }

  it("フォーカスで表示が数だけ（「1000」）に変わっても欄が縮まず、「＋」が動かない", async () => {
    await mount(<Controlled size="md" initial={1000} format={(n) => `¥${n.toLocaleString("ja-JP")}`} />)
    const { input, inc } = parts()
    const before = rect(inc).left
    await act(async () => input.focus())
    expect(input.value).toBe("1000")
    expect(rect(inc).left).toBe(before)
  })

  it("打った長い数（123456）も欄に収まる", async () => {
    await mount(<Controlled size="sm" initial={0} />)
    const { input } = parts()
    await userEvent.click(input)
    await userEvent.clear(input)
    await userEvent.type(input, "123456")
    expect(input.value).toBe("123456")
    expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)
  })
})

describe("NumberInput: unit（単位）", () => {
  it("sm・unit=「か月」: 単位は数の右・「＋」の左に同じ行で出て、欄の値と幅は数だけで決まる", async () => {
    await mount(<NumberInput size="sm" value={0.5} unit="か月" />)
    const { wrap, input, inc } = parts()
    const unit = wrap.querySelector<HTMLElement>('[data-slot="number-input-unit"]')
    expect(unit).not.toBeNull()
    expect(unit!.textContent).toBe("か月")
    expect(input.value).toBe("0.5")
    expect(input.clientWidth).toBe(32)
    expect(input.scrollWidth).toBeLessThanOrEqual(input.clientWidth)
    const i = rect(input)
    const u = rect(unit!)
    expect(u.left).toBeGreaterThanOrEqual(i.right)
    expect(u.right).toBeLessThanOrEqual(rect(inc).left)
    expect(Math.abs((u.top + u.bottom) / 2 - (i.top + i.bottom) / 2)).toBeLessThanOrEqual(1)
    // 単位の文字が 1 行で切れずに出る
    expect(unit!.scrollWidth).toBeLessThanOrEqual(unit!.clientWidth)
    expect(u.height).toBeLessThan(i.height * 1.5)
    // 枠の高さは変わらない
    expect(rect(wrap).height).toBe(36)
  })

  it("フォーカス中も単位は出たまま、欄には数だけが入る", async () => {
    await mount(<Controlled size="sm" initial={1.5} unit="か月" />)
    const { wrap, input } = parts()
    await act(async () => input.focus())
    expect(input.value).toBe("1.5")
    expect(wrap.querySelector('[data-slot="number-input-unit"]')!.textContent).toBe("か月")
  })
})
