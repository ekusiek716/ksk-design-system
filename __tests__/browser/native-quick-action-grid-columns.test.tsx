import { afterEach, expect, it } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { ActionTile, QuickActionGrid } from "@/native/components/QuickActionGrid"
import { ThemeProvider } from "@/native/theme/ThemeProvider"

/**
 * native QuickActionGrid が `columns` の数だけ横に並べる（実ブラウザで寸法を測る）。
 *
 * 以前はコンテナに `gap`（行と列の両方）を付け、セルを `width: 100/columns %` +
 * `paddingRight: gap` にしていた。セル columns 個で 100% になるところへ列の gap が
 * (columns - 1) 個足されて幅が足りなくなり、1 列少なく折り返していた
 * （columns=2 で 1 列、3 で 2 列、4 で 3 列）。行の間だけ gap を使う。
 *
 * react-native は react-native-web に差し替えて描く（vitest.forced-colors.config.ts の alias）。
 * Yoga も CSS の flex-wrap と同じく、折り返しの判定に列の gap を含める（RN 0.71 以降）。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
})

function mount(node: React.ReactNode, width = 360) {
  container = document.createElement("div")
  container.style.cssText = `width:${width}px`
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<ThemeProvider>{node}</ThemeProvider>))
}

function rects(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const el = container!.querySelector<HTMLElement>(`[data-testid="tile-${i}"]`)
    if (!el) throw new Error(`tile-${i} not found`)
    return el.getBoundingClientRect()
  })
}

function tiles(count: number) {
  return Array.from({ length: count }, (_, i) => <ActionTile key={i} label={`タイル${i}`} testID={`tile-${i}`} />)
}

it.each([2, 3, 4] as const)("columns=%s: 1 行に columns 個のタイルが並ぶ", (columns) => {
  mount(<QuickActionGrid columns={columns}>{tiles(columns)}</QuickActionGrid>)
  const r = rects(columns)
  expect(new Set(r.map((x) => Math.round(x.top))).size).toBe(1)
  // 左から順に並び、タイルの幅はそろう
  for (let i = 1; i < columns; i++) expect(r[i].left).toBeGreaterThan(r[i - 1].right)
  expect(new Set(r.map((x) => Math.round(x.width))).size).toBe(1)
})

it("columns + 1 個目のタイルは次の行の先頭に来て、行の間は gap だけあく", () => {
  mount(
    <QuickActionGrid columns={3} gap={12}>
      {tiles(4)}
    </QuickActionGrid>,
  )
  const r = rects(4)
  expect(Math.round(r[3].left)).toBe(Math.round(r[0].left))
  expect(Math.round(r[3].top - r[0].bottom)).toBe(12)
})

it("列の間は gap だけあく（セルの paddingRight）", () => {
  mount(
    <QuickActionGrid columns={2} gap={16}>
      {tiles(2)}
    </QuickActionGrid>,
  )
  const r = rects(2)
  expect(Math.round(r[1].left - r[0].right)).toBe(16)
})
