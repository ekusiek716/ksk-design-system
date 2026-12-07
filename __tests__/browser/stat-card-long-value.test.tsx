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

// 値・単位の文字が、カードの内側の余白（padding）へ食い込んだ量の最大。
// 枠を越えなくても、余白を食い潰すと隣のカードと詰まって見えるため、こちらも測る。
function contentOverflowOf(card: HTMLElement) {
  const box = card.getBoundingClientRect()
  const cs = getComputedStyle(card)
  const right = box.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight)
  let worst = 0
  card.querySelectorAll<HTMLElement>("[data-slot='stat-card-value'],[data-slot='stat-card-unit']").forEach((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    for (const r of Array.from(range.getClientRects())) worst = Math.max(worst, r.right - right)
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
        // 内側の余白への食い込み量はフォントで大きく変わる（macOS の chromium で 1.3px、既定フォントの
        // Linux CI で 15.25px）ため、ここでは測らない。幅 390px の退行（2xl のままで余白へ食い込む）は
        // 下の「一段小さい文字になる」テストが捕まえる。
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

describe("StatCard の幅が中身で決まる置き場所", () => {
  // 値の行に @container を付けると、その中身の幅がカードの幅の計算に入らなくなる。
  // 寸法用の写しで、カードがこれまでどおり値（typo-heading-2xl）＋単位の幅まで広がることを固定する。
  const places: Array<[string, (card: React.ReactElement) => React.ReactElement]> = [
    ["幅の指定が無い flex の子", (card) => <div className="flex gap-2">{card}</div>],
    ["inline-block の中", (card) => <div style={{ display: "inline-block" }}>{card}</div>],
  ]
  for (const [name, wrap] of places) {
    for (const unit of [undefined, "円"]) {
      it(`${name}${unit ? "（単位あり）" : ""}でカードが潰れず、値が枠の内側に収まる`, async () => {
        await mount(
          wrap(<StatCard data-testid="target" label="予算" value="¥3,000,000" unit={unit} trend={{ value: 5, label: "前月比" }} />),
          800,
        )
        const { card, value } = target()
        expect(overflowOf(card)).toBeLessThanOrEqual(0.5)
        expect(contentOverflowOf(card)).toBeLessThanOrEqual(0.5)
        expect(lineCount(value)).toBe(1)
        // カードの中身の幅が、値を typo-heading-2xl で出す幅以上ある（修正前と同じ大きさのカード）
        const probe = document.createElement("span")
        probe.className = "typo-heading-2xl"
        probe.textContent = "¥3,000,000"
        document.body.appendChild(probe)
        const need = probe.getBoundingClientRect().width
        probe.remove()
        const cs = getComputedStyle(card)
        const inner = card.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
          - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth)
        expect(inner).toBeGreaterThanOrEqual(need - 0.5)
      })
    }
  }

  it("寸法用の写しは DOM のテキストに出ない（getByText 等で値が 2 つ見つからない）", async () => {
    await mount(<StatCard data-testid="target" label="予算" value="¥3,000,000" unit="円" />, 800)
    const { card } = target()
    expect(card.textContent?.split("¥3,000,000").length).toBe(2)
    expect(card.textContent?.split("円").length).toBe(2)
  })
})
