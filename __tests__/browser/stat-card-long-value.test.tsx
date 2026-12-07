import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { StatCard } from "@/components/patterns/stat-card"
import "@/index.css"

/**
 * StatCard の値（typo-heading-2xl・数字と記号だけで折り返す位置が無い）が、2 列のグリッドに
 * 並べた狭いカードからはみ出さないことを実ブラウザで固定する。
 *
 * belle-todo のホーム（左右の余白 16px・grid-cols-2 gap-2）で予算「¥3,000,000」を出すと、
 * 幅 360px の画面で値がカードの枠の外へ約 4px はみ出していた。
 * 直し方は「狭いカードのときだけ値を一段小さくする（コンテナクエリ）」。数字の途中では割らず、
 * 広いカードの値の文字サイズは変えない。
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

async function mount(node: React.ReactElement, width: number) {
  await page.viewport(width, 800)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

// span の箱ではなく文字そのものの位置で測る。カードの枠（border-box）からはみ出した量の最大を返す。
function overflowOf(card: HTMLElement) {
  const box = card.getBoundingClientRect()
  let worst = 0
  card.querySelectorAll<HTMLElement>("[data-slot^='stat-card-']").forEach((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    for (const r of Array.from(range.getClientRects())) {
      worst = Math.max(worst, r.right - box.right, box.left - r.left)
    }
  })
  return worst
}

function lineCount(el: HTMLElement) {
  const lh = parseFloat(getComputedStyle(el).lineHeight)
  return Math.round(el.getBoundingClientRect().height / lh)
}

/** typo-* クラスを付けた見本の font-size（px）。トークンの値を直書きせずに比べるため */
function fontSizeOf(typoClass: string) {
  const probe = document.createElement("span")
  probe.className = typoClass
  probe.textContent = "0"
  document.body.appendChild(probe)
  const size = parseFloat(getComputedStyle(probe).fontSize)
  probe.remove()
  return size
}

function target() {
  const card = document.querySelector<HTMLElement>("[data-testid='target']")!
  const value = card.querySelector<HTMLElement>("[data-slot='stat-card-value']")!
  return { card, value }
}

/** belle-todo のホームと同じ並べ方（左右の余白 16px・2 列・gap 8px） */
function Grid({ value, unit, interactive }: { value: string; unit?: string; interactive?: boolean }) {
  return (
    <div style={{ padding: "0 16px" }}>
      <div className="grid grid-cols-2 gap-2">
        <StatCard
          data-testid="target"
          label="予算"
          value={value}
          unit={unit}
          interactive={interactive}
          onClick={interactive ? () => {} : undefined}
        />
        <StatCard label="ゲスト" value="12人" />
      </div>
    </div>
  )
}

describe("StatCard の長い値（狭いカード）", () => {
  for (const width of [360, 390]) {
    for (const interactive of [false, true]) {
      it(`幅 ${width}px・2 列・${interactive ? "button" : "div"} で ¥3,000,000 がカードの枠を越えず、1 行のまま`, async () => {
        await mount(<Grid value="¥3,000,000" interactive={interactive} />, width)
        const { card, value } = target()
        expect(overflowOf(card)).toBeLessThanOrEqual(0.5)
        // 数字の途中で割らない
        expect(lineCount(value)).toBe(1)
        // カードが列の幅を超えて広がらない（隣のカードに重ならない）
        expect(card.getBoundingClientRect().width).toBeLessThanOrEqual((width - 32 - 8) / 2 + 0.5)
      })
    }

    it(`幅 ${width}px・2 列では値が一段小さい文字（typo-heading-xl）になる`, async () => {
      await mount(<Grid value="¥3,000,000" />, width)
      const { value } = target()
      expect(parseFloat(getComputedStyle(value).fontSize)).toBe(fontSizeOf("typo-heading-xl"))
    })
  }
})

describe("StatCard の値（広いカード）は文字サイズを変えない", () => {
  it("幅 960px・2 列では値は typo-heading-2xl のまま", async () => {
    await mount(<Grid value="¥3,000,000" />, 960)
    const { card, value } = target()
    expect(parseFloat(getComputedStyle(value).fontSize)).toBe(fontSizeOf("typo-heading-2xl"))
    expect(lineCount(value)).toBe(1)
    expect(overflowOf(card)).toBeLessThanOrEqual(0.5)
  })

  it("幅 390px・1 列（カード 1 枚の幅いっぱい）では値は typo-heading-2xl のまま", async () => {
    await mount(
      <div style={{ padding: "0 16px" }}>
        <StatCard data-testid="target" label="予算" value="¥3,000,000" />
      </div>,
      390,
    )
    const { value } = target()
    expect(parseFloat(getComputedStyle(value).fontSize)).toBe(fontSizeOf("typo-heading-2xl"))
  })
})
