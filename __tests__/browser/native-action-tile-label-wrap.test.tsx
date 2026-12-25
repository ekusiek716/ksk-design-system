import { afterEach, describe, expect, it } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { View } from "react-native"
import { ActionTile, QuickActionGrid } from "@/native/components/QuickActionGrid"
import { Radio } from "@/native/components/Radio"
import { ThemeProvider } from "@/native/theme/ThemeProvider"
import { resolveTypo } from "@/native/typography"

/**
 * native ActionTile の見出しを省略せず折り返す（issue #1016）を実ブラウザで測る。
 *
 * 衛生管理者アプリの「出題する回を選ぶ」画面（MockIntroScreen。横の余白 20・縦積み・
 * `selectionMode="single"`・装飾の Radio 24・説明「44問・本番順」）と同じ形で描く。
 * 以前は見出しが `numberOfLines={1}` で、幅 335（iPhone SE 375 − 余白 40）だと標準の文字でも
 * 「第一種衛生管理者 オリジナル模試 第1回（…」で切れ、文字を大きくすると回の数字ごと消えた。
 *
 * 文字の倍率（iOS の fontScale）は、見出しの幅を倍率で割った狭い幅で代える（文字と行の高さが
 * 倍率倍になるのと、文字の入る幅が 1/倍率 になるのは、折り返しの位置が同じ）。
 *
 * react-native は react-native-web に差し替えて描く（vitest.forced-colors.config.ts の alias）。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
  container = undefined
})

function mount(node: React.ReactNode, width: number) {
  container = document.createElement("div")
  container.style.cssText = `width:${width}px`
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<ThemeProvider>{node}</ThemeProvider>))
}

const LINE = resolveTypo("label.md").lineHeight as number // 21
const EISEI = [1, 2, 3].map((n) => `第一種衛生管理者 オリジナル模試 第${n}回（自作問題44問）`)

function tile(id: string) {
  const el = container!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  if (!el) throw new Error(`${id} not found`)
  return el
}

/** 見出しの文字の要素（react-native-web の Text = 文字だけを持つ要素） */
function labelEl(scope: HTMLElement, text: string) {
  const el = Array.from(scope.querySelectorAll<HTMLElement>("*")).find(
    (n) => n.children.length === 0 && n.textContent === text,
  )
  if (!el) throw new Error(`label "${text}" not found`)
  return el
}

/** 見出しが全文見えている: 省略の設定が無く、横にはみ出していない */
function expectFullyVisible(el: HTMLElement) {
  const cs = getComputedStyle(el)
  expect(cs.textOverflow).not.toBe("ellipsis")
  expect(cs.whiteSpace).not.toBe("nowrap")
  expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth + 1)
  expect(el.scrollHeight).toBeLessThanOrEqual(el.clientHeight + 1)
}

function MockExamTiles({ selected = 0 }: { selected?: number }) {
  return (
    <View style={{ gap: 12 }} accessibilityRole="radiogroup">
      {EISEI.map((label, i) => (
        <ActionTile
          key={label}
          testID={`exam-${i}`}
          label={label}
          description="44問・本番順"
          selected={i === selected}
          selectionMode="single"
          indicator={<Radio selected={i === selected} decorative size={24} />}
        />
      ))}
    </View>
  )
}

describe("模試の回を選ぶ画面（衛生管理者）", () => {
  // 335 = 標準の文字・幅 375 / 272 ≈ 倍率 1.235（標準から 2 段上）/ 225 ≈ 倍率 1.353 / 170 ≈ 倍率 2.0
  // （見出しの入る幅 = 幅 − 横の余白 24 − 枠 2 − 間 8 − Radio 24 = 幅 − 58 を倍率で割った幅）
  it.each([335, 272, 225, 170])("幅 %s: 見出しを「…」で省略せず全文を表示し、3 枚の高さがそろう", (width) => {
    mount(<MockExamTiles />, width)
    const heights: number[] = []
    for (let i = 0; i < EISEI.length; i++) {
      const t = tile(`exam-${i}`)
      const label = labelEl(t, EISEI[i])
      expectFullyVisible(label)
      // 1 行には入らない長さなので、折り返して 2 行以上になる
      expect(label.getBoundingClientRect().height).toBeGreaterThanOrEqual(LINE * 2)
      // 見出しの行がタイルの枠の中に収まる（説明と重ならない）
      const description = labelEl(t, "44問・本番順")
      expect(description.getBoundingClientRect().top).toBeGreaterThanOrEqual(label.getBoundingClientRect().bottom)
      expect(t.getBoundingClientRect().bottom).toBeGreaterThan(description.getBoundingClientRect().bottom)
      heights.push(Math.round(t.getBoundingClientRect().height))
    }
    expect(new Set(heights).size).toBe(1)
  })

  it("折り返した見出しでも、Radio は見出しの縦の中央にそろう", () => {
    mount(<MockExamTiles />, 225)
    const t = tile("exam-0")
    const label = labelEl(t, EISEI[0]).getBoundingClientRect()
    const radio = t.querySelector<HTMLElement>("[aria-hidden='true']")!.getBoundingClientRect()
    expect(Math.abs((radio.top + radio.bottom) / 2 - (label.top + label.bottom) / 2)).toBeLessThanOrEqual(1)
  })
})

describe("1 行に収まる見出しは、見え方と高さを変えない", () => {
  it("見出しだけのタイル: 1 行（21）・高さ = 上下の余白 16 × 2 + 21 + 枠 2", () => {
    mount(<ActionTile testID="t" label="フラッシュカード" />, 335)
    const label = labelEl(tile("t"), "フラッシュカード")
    expect(Math.round(label.getBoundingClientRect().height)).toBe(LINE)
    expect(Math.round(tile("t").getBoundingClientRect().height)).toBe(16 * 2 + LINE + 2)
  })

  it("説明つきのタイル: 1 行・高さは下限の 96 のまま", () => {
    mount(<ActionTile testID="t" label="フラッシュカード" description="めくって覚える" />, 335)
    expect(Math.round(labelEl(tile("t"), "フラッシュカード").getBoundingClientRect().height)).toBe(LINE)
    expect(Math.round(tile("t").getBoundingClientRect().height)).toBe(96)
  })

  it("Radio つき: 見出しは 1 行で、Radio と縦の中央がそろう", () => {
    mount(
      <ActionTile
        testID="t"
        label="オリジナル模試 第1回"
        description="44問・本番順"
        selectionMode="single"
        selected
        indicator={<Radio selected decorative size={24} />}
      />,
      335,
    )
    const label = labelEl(tile("t"), "オリジナル模試 第1回").getBoundingClientRect()
    expect(Math.round(label.height)).toBe(LINE)
    const radio = tile("t").querySelector<HTMLElement>("[aria-hidden='true']")!.getBoundingClientRect()
    expect(Math.abs((radio.top + radio.bottom) / 2 - (label.top + label.bottom) / 2)).toBeLessThanOrEqual(1)
    expect(Math.round(tile("t").getBoundingClientRect().height)).toBe(96)
  })
})

describe("QuickActionGrid（横に並べたタイル）", () => {
  it("同じ行で、折り返したタイルと 1 行のタイルの高さがそろう", () => {
    mount(
      <QuickActionGrid columns={2}>
        <ActionTile testID="long" label={EISEI[0]} />
        <ActionTile testID="short" label="短い" />
      </QuickActionGrid>,
      335,
    )
    const long = tile("long").getBoundingClientRect()
    const short = tile("short").getBoundingClientRect()
    expectFullyVisible(labelEl(tile("long"), EISEI[0]))
    expect(Math.round(long.top)).toBe(Math.round(short.top))
    expect(Math.round(long.height)).toBe(Math.round(short.height))
    // 伸びた側の 1 行の見出しは、タイルの縦の中央に置かれる
    const shortLabel = labelEl(tile("short"), "短い").getBoundingClientRect()
    expect(Math.abs((shortLabel.top + shortLabel.bottom) / 2 - (short.top + short.bottom) / 2)).toBeLessThanOrEqual(1)
  })

  it("説明つきと見出しだけを同じ行に並べると、見出しだけのタイルも説明つき（96）に合わせて伸びる（Web の grid と同じ）", () => {
    mount(
      <QuickActionGrid columns={2}>
        <ActionTile testID="with-desc" label="メモ" description="書き留める" />
        <ActionTile testID="label-only" label="写真" />
        <ActionTile testID="keep" label="予定" style={{ flexGrow: 0 }} />
        <ActionTile testID="keep-desc" label="地図" description="場所を見る" />
      </QuickActionGrid>,
      335,
    )
    expect(Math.round(tile("with-desc").getBoundingClientRect().height)).toBe(96)
    expect(Math.round(tile("label-only").getBoundingClientRect().height)).toBe(96)
    // 伸ばしたくないタイルは style の flexGrow: 0 で従来の高さ（55）のまま
    expect(Math.round(tile("keep").getBoundingClientRect().height)).toBe(16 * 2 + LINE + 2)
  })

  it("全部 1 行に収まる行は、高さを変えない（見出しだけ = 55）", () => {
    mount(
      <QuickActionGrid columns={3}>
        <ActionTile testID="a" label="メモ" />
        <ActionTile testID="b" label="写真" />
        <ActionTile testID="c" label="予定" />
      </QuickActionGrid>,
      335,
    )
    for (const id of ["a", "b", "c"]) {
      expect(Math.round(tile(id).getBoundingClientRect().height)).toBe(16 * 2 + LINE + 2)
    }
  })
})
