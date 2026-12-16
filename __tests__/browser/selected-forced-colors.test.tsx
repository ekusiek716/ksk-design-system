import { afterEach, describe, expect, it } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { cdp, userEvent } from "vitest/browser"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Pagination, PaginationContent, PaginationItem, PaginationLink } from "@/components/ui/pagination"
import { ProgressSteps } from "@/components/patterns/progress-steps"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import "@/index.css"

/**
 * 強制配色（forced-colors / Windows ハイコントラスト）でも「選択中・オン」が見分けられること。
 *
 * 強制配色では背景色が Canvas に、文字・枠の色が CanvasText 等に置き換わる（システム色を直接
 * 指定した値だけ残る）ので、色の違いだけで示した「選択中」は消える。
 * 実ブラウザ（chromium）で forced-colors を有効にし、選択中と非選択の computed style が
 * 実際に違うことを部品ごとに確かめる。通常表示は変えない（選択中に Highlight を当てない）ことも確かめる。
 *
 * 部品ごとの方針:
 * - Switch / Pagination / ProgressSteps: 色だけで示していたので Highlight 系で塗り分ける（このファイルが固定）
 * - Checkbox / RadioGroup: ✓・●（currentColor）の有無で示すので、そのまま見分けられる（回帰を固定）
 * - Breadcrumb: 現在地は文字色（リンクは LinkText）と太さが違うので、そのまま見分けられる（回帰を固定）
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

async function forceColors() {
  await cdp().send("Emulation.setEmulatedMedia", {
    features: [{ name: "forced-colors", value: "active" }],
  })
}

function mount(ui: React.ReactElement) {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(ui))
  return container
}

/** システム色（Highlight 等）が実際に描かれる rgb。 */
function systemColor(name: string, property: "backgroundColor" | "color" = "backgroundColor") {
  const probe = document.createElement("div")
  probe.style[property] = name
  document.body.appendChild(probe)
  const value = getComputedStyle(probe)[property]
  probe.remove()
  return value
}

/** トークン（CSS 変数）が実際に描かれる rgb。 */
function tokenColor(variable: string) {
  const probe = document.createElement("div")
  probe.style.backgroundColor = `var(${variable})`
  document.body.appendChild(probe)
  const value = getComputedStyle(probe).backgroundColor
  probe.remove()
  return value
}

const paint = (el: Element) => {
  const c = getComputedStyle(el as HTMLElement)
  return { background: c.backgroundColor, color: c.color, borderColor: c.borderTopColor, borderWidth: c.borderTopWidth }
}

describe("Switch", () => {
  const render = () =>
    mount(
      <div>
        <Switch checked aria-label="オン" onCheckedChange={() => {}} />
        <Switch checked={false} aria-label="オフ" onCheckedChange={() => {}} />
      </div>,
    )
  const parts = (c: HTMLElement) => {
    const on = c.querySelector<HTMLElement>('[data-slot="switch"][data-state="checked"]')!
    const off = c.querySelector<HTMLElement>('[data-slot="switch"][data-state="unchecked"]')!
    return { on, off, onThumb: on.querySelector<HTMLElement>('[data-slot="switch-thumb"]')!, offThumb: off.querySelector<HTMLElement>('[data-slot="switch-thumb"]')! }
  }

  it("forced-colors: オンの溝は Highlight、オフは別の色。つまみは溝と同じ色にならない", async () => {
    await forceColors()
    const { on, off, onThumb, offThumb } = parts(render())
    expect(paint(on).background).toBe(systemColor("Highlight"))
    expect(paint(off).background).not.toBe(paint(on).background)
    // つまみは溝の色と違う（同化すると位置でしか分からない）
    expect(paint(onThumb).background).not.toBe(paint(on).background)
    expect(paint(offThumb).background).not.toBe(paint(off).background)
    expect(paint(onThumb).background).toBe(systemColor("HighlightText"))
    expect(paint(offThumb).background).toBe(systemColor("CanvasText"))
  })

  it("forced-colors: hover してもオンの溝は Highlight のまま", async () => {
    await forceColors()
    const { on } = parts(render())
    await userEvent.hover(on)
    expect(on.matches(":hover")).toBe(true)
    expect(paint(on).background).toBe(systemColor("Highlight"))
  })

  it("forced-colors: disabled のオンも Highlight のまま", async () => {
    await forceColors()
    const c = mount(<Switch checked disabled aria-label="無効のオン" onCheckedChange={() => {}} />)
    expect(paint(c.querySelector('[data-slot="switch"]')!).background).toBe(systemColor("Highlight"))
  })

  it("通常表示は従来どおりのトークンの色（見た目を変えない）", () => {
    const { on, onThumb } = parts(render())
    // 通常表示は従来どおり: オンの溝は Brand-Primary、つまみは Surface-Primary
    // （システム色の HighlightText は環境によって白と同じ値になるので、システム色との比較ではなくトークンと比べる）
    expect(paint(on).background).toBe(tokenColor("--Brand-Primary"))
    expect(paint(onThumb).background).toBe(tokenColor("--Surface-Primary"))
  })
})

describe("Checkbox", () => {
  it("forced-colors: ✓ は選択中だけ見え、✓ の色は箱の背景と違う（indeterminate も同じ）", async () => {
    await forceColors()
    const c = mount(
      <div>
        <Checkbox checked aria-label="選択" onCheckedChange={() => {}} />
        <Checkbox checked={false} aria-label="未選択" onCheckedChange={() => {}} />
        <Checkbox checked="indeterminate" aria-label="一部" onCheckedChange={() => {}} />
      </div>,
    )
    const box = (state: string) => c.querySelector<HTMLElement>(`[data-slot="checkbox"][data-state="${state}"]`)!
    const mark = (state: string) => box(state).querySelector<SVGPathElement>("path")!
    expect(getComputedStyle(mark("checked")).visibility).toBe("visible")
    expect(getComputedStyle(mark("indeterminate")).visibility).toBe("visible")
    expect(getComputedStyle(mark("unchecked")).visibility).toBe("hidden")
    // ✓ は currentColor（CanvasText）で描かれ、箱の背景（Canvas）と違う色
    for (const state of ["checked", "indeterminate"]) {
      expect(getComputedStyle(mark(state)).stroke).not.toBe(paint(box(state)).background)
      expect(getComputedStyle(mark(state)).stroke).not.toMatch(/none|transparent/)
    }
  })
})

describe("RadioGroup", () => {
  it("forced-colors: ● は選択中だけ描かれ、色は背景と違う", async () => {
    await forceColors()
    const c = mount(
      <RadioGroup defaultValue="a" aria-label="選択肢">
        <RadioGroupItem value="a" aria-label="a" />
        <RadioGroupItem value="b" aria-label="b" />
      </RadioGroup>,
    )
    const checked = c.querySelector<HTMLElement>('[role="radio"][data-state="checked"]')!
    const unchecked = c.querySelector<HTMLElement>('[role="radio"][data-state="unchecked"]')!
    const dot = checked.querySelector("circle")!
    expect(dot).not.toBeNull()
    expect(getComputedStyle(dot).fill).not.toMatch(/none|transparent/)
    expect(getComputedStyle(dot).fill).not.toBe(paint(checked).background)
    expect(unchecked.querySelector("circle")).toBeNull()
  })
})

describe("Pagination", () => {
  const render = () =>
    mount(
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationLink href="#1" isActive>1</PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationLink href="#2">2</PaginationLink>
          </PaginationItem>
        </PaginationContent>
      </Pagination>,
    )
  const links = (c: HTMLElement) => ({
    current: c.querySelector<HTMLElement>('[aria-current="page"]')!,
    other: c.querySelector<HTMLElement>('[data-slot="pagination-link"]:not([aria-current])')!,
  })

  it("forced-colors: 現在のページだけ Highlight / HighlightText で反転する", async () => {
    await forceColors()
    const { current, other } = links(render())
    expect(paint(current).background).toBe(systemColor("Highlight"))
    expect(paint(current).color).toBe(systemColor("HighlightText", "color"))
    expect(paint(other).background).not.toBe(paint(current).background)
    expect(paint(other).color).not.toBe(paint(current).color)
  })

  it("forced-colors: 現在のページを hover しても Highlight のまま", async () => {
    await forceColors()
    const { current } = links(render())
    await userEvent.hover(current)
    expect(current.matches(":hover")).toBe(true)
    expect(paint(current).background).toBe(systemColor("Highlight"))
    expect(paint(current).color).toBe(systemColor("HighlightText", "color"))
  })

  it("forced-colors: as=button の現在のページも同じ", async () => {
    await forceColors()
    const c = mount(
      <PaginationLink as="button" isActive>3</PaginationLink>,
    )
    expect(paint(c.querySelector("button")!).background).toBe(systemColor("Highlight"))
  })

  it("通常表示は従来どおりのトークンの色（見た目を変えない）", () => {
    const { current } = links(render())
    expect(paint(current).background).toBe(tokenColor("--Brand-Primary"))
  })
})

describe("ProgressSteps", () => {
  const render = () => mount(<ProgressSteps steps={["入力", "確認", "完了"]} currentStep={1} />)
  const parts = (c: HTMLElement) => {
    const steps = c.querySelectorAll<HTMLElement>('[data-slot="progress-steps"] > div.shrink-0')
    const circle = (i: number) => steps[i].firstElementChild as HTMLElement
    const label = (i: number) => steps[i].querySelector("span")!
    const lines = Array.from(c.querySelectorAll<HTMLElement>('[data-slot="progress-steps"] > div.flex-1'))
    return { circle, label, lines }
  }

  it("forced-colors: 完了は Highlight の塗り、現在は Highlight の太い枠、これからは GrayText の細い枠", async () => {
    await forceColors()
    const { circle } = parts(render())
    const done = paint(circle(0))
    const current = paint(circle(1))
    const upcoming = paint(circle(2))
    expect(done.background).toBe(systemColor("Highlight"))
    expect(done.color).toBe(systemColor("HighlightText", "color"))
    expect(current.borderColor).toBe(systemColor("Highlight"))
    expect(current.borderWidth).toBe("2px")
    expect(upcoming.borderColor).toBe(systemColor("GrayText"))
    expect(upcoming.borderWidth).toBe("1px")
    // 3 つとも別の見た目
    expect(new Set([done.background + done.borderColor, current.background + current.borderColor, upcoming.background + upcoming.borderColor]).size).toBe(3)
  })

  it("forced-colors: 連結線が消えず、完了側と未到達側で色が違う。これからのラベルも現在と違う色", async () => {
    await forceColors()
    const { lines, label } = parts(render())
    expect(lines).toHaveLength(2)
    const canvas = systemColor("Canvas")
    // 線が背景（Canvas）に溶けない
    expect(paint(lines[0]).background).not.toBe(canvas)
    expect(paint(lines[1]).background).not.toBe(canvas)
    expect(paint(lines[0]).background).toBe(systemColor("Highlight"))
    expect(paint(lines[1]).background).toBe(systemColor("GrayText"))
    expect(paint(label(2)).color).toBe(systemColor("GrayText", "color"))
    expect(paint(label(1)).color).not.toBe(paint(label(2)).color)
    // 完了したステップのラベルは「無効」の色（GrayText）にしない
    expect(paint(label(0)).color).not.toBe(paint(label(2)).color)
  })

  it("通常表示は従来どおりのトークンの色（見た目を変えない）", () => {
    const { circle, lines } = parts(render())
    expect(paint(circle(0)).background).toBe(tokenColor("--Brand-Primary"))
    expect(paint(lines[0]).background).toBe(tokenColor("--Brand-Primary"))
    expect(paint(circle(1)).borderColor).toBe(tokenColor("--Brand-Primary"))
    expect(paint(circle(2)).borderColor).toBe(tokenColor("--Border-Medium-Emphasis"))
  })
})

describe("Breadcrumb", () => {
  it("forced-colors: 現在のページはリンクと文字色も太さも違う", async () => {
    await forceColors()
    const c = mount(
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href="#">ホーム</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem><BreadcrumbPage>設定</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>,
    )
    const link = c.querySelector<HTMLElement>('[data-slot="breadcrumb-link"]')!
    const page = c.querySelector<HTMLElement>('[data-slot="breadcrumb-page"]')!
    expect(paint(page).color).not.toBe(paint(link).color)
    expect(getComputedStyle(page).fontWeight).not.toBe(getComputedStyle(link).fontWeight)
  })
})
