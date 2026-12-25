import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ActionTile, QuickActionGrid } from "../src/native/components/QuickActionGrid"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { getTheme } from "../src/tokens/native"
import { resolveTypo } from "../src/native/typography"

/**
 * native ActionTile の見出しを省略せず折り返す（issue #1016）。
 *
 * 以前は文字列の label を `numberOfLines={1}` で 1 行に固定していたため、文字を大きくすると
 * 衛生管理者アプリの「第一種衛生管理者 オリジナル模試 第1回（自作問題44問）」が
 * 「第一種衛生管理者 オリジナル模試 …」になり、どの回か画面から消えた。
 * PillToggle（#861）・タブバー（#862）と同じく「…」にしない。
 *
 * RN の host（View / Text / Pressable）だけを差し替え、本物の ActionTile・ThemeProvider・
 * トークンを動かして、RN が受け取る props を確かめる。実寸（折り返し・高さ）は
 * `__tests__/browser/native-action-tile-label-wrap.test.tsx` が react-native-web で測る。
 */

type HostProps = Record<string, unknown> & {
  children?: React.ReactNode | ((state: { pressed: boolean }) => React.ReactNode)
  style?: unknown
}
const hosts = vi.hoisted(() => ({
  records: [] as { host: string; props: Record<string, unknown>; style: Record<string, unknown>; children: unknown }[],
}))

function flattenStyle(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.filter(Boolean).reduce((acc, s) => ({ ...acc, ...flattenStyle(s) }), {})
  return (style as Record<string, unknown>) ?? {}
}

vi.mock("react-native", async () => {
  const R = await import("react")
  const host =
    (name: string) =>
    ({ children, style, ...props }: HostProps) => {
      const resolved = typeof style === "function" ? style({ pressed: false }) : style
      hosts.records.push({ host: name, props, style: flattenStyle(resolved), children })
      return R.createElement(R.Fragment, null, typeof children === "function" ? children({ pressed: false }) : children)
    }
  return {
    View: host("View"),
    Text: host("Text"),
    Pressable: host("Pressable"),
    ActivityIndicator: host("ActivityIndicator"),
  }
})

beforeEach(() => {
  hosts.records = []
})

const render = (node: React.ReactNode) => renderToStaticMarkup(<ThemeProvider>{node}</ThemeProvider>)
const textOf = (label: string) => hosts.records.find((r) => r.host === "Text" && r.children === label)

const EISEI_LABEL = "第一種衛生管理者 オリジナル模試 第1回（自作問題44問）"

describe("native ActionTile の見出し（#1016）", () => {
  it("文字列の label を 1 行に固定せず、「…」で省略しない", () => {
    render(<ActionTile label={EISEI_LABEL} description="44問・本番順" />)
    const label = textOf(EISEI_LABEL)
    expect(label).toBeDefined()
    expect(label!.props.numberOfLines).toBeUndefined()
    expect(label!.props.ellipsizeMode).toBeUndefined()
  })

  it("見出しの文字の見た目（label.md・強い文字色・残りの幅いっぱい）は変えない", () => {
    render(<ActionTile label="フラッシュカード" />)
    const theme = getTheme("default", "light")
    expect(textOf("フラッシュカード")!.style).toEqual({
      ...resolveTypo("label.md"),
      color: theme.text["high-emphasis"],
      flex: 1,
    })
  })

  it("見出しの行は、1 行のときと同じくインジケータ・Spinner を縦の中央にそろえる", () => {
    render(<ActionTile label={EISEI_LABEL} selected loading />)
    // 見出しの行（右端に Spinner / インジケータを持つ行）
    const row = hosts.records.find(
      (r) => r.host === "View" && r.style.flexDirection === "row" && r.style.justifyContent === "space-between",
    )
    expect(row?.style.alignItems).toBe("center")
  })

  it("単体（グリッドの外）のタイルは高さを伸ばさない（縦積みの画面の見た目を変えない）", () => {
    render(<ActionTile label="フラッシュカード" description="めくって覚える" />)
    const tile = hosts.records.find((r) => r.host === "Pressable")!
    expect(tile.style.flexGrow).toBeUndefined()
    expect(tile.style.minHeight).toBe(96)
  })
})

describe("native QuickActionGrid の行の高さ（#1016）", () => {
  it("グリッドの中のタイルはセルの高さいっぱいに伸び、同じ行のタイルの高さがそろう", () => {
    render(
      <QuickActionGrid columns={2}>
        <ActionTile label={EISEI_LABEL} />
        <ActionTile label="短い" />
      </QuickActionGrid>,
    )
    const tiles = hosts.records.filter((r) => r.host === "Pressable")
    expect(tiles).toHaveLength(2)
    for (const tile of tiles) expect(tile.style.flexGrow).toBe(1)
  })

  it("consumer の style はグリッドの既定より優先される", () => {
    render(
      <QuickActionGrid columns={2}>
        <ActionTile label="短い" style={{ flexGrow: 0 }} />
      </QuickActionGrid>,
    )
    expect(hosts.records.find((r) => r.host === "Pressable")!.style.flexGrow).toBe(0)
  })
})
