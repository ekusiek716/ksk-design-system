import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ActionTile } from "../src/native/components/QuickActionGrid"
import { SettingsListRow } from "../src/native/components/SettingsSection"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { getTheme } from "../src/tokens/native"
import { resolveTypo } from "../src/native/typography"

/**
 * native で文字を大きくしても読めるようにする（issue #1019）。
 *
 * - ActionTile: 説明（description）と meta が 1 行に並ばないときは meta を次の行へ送る。
 *   以前は下段が折り返さず、meta が行の幅を取って説明が縦に細く潰れた。
 * - SettingsListRow: 文字列の title を `numberOfLines={1}` で「…」に省略しない。
 *
 * RN の host（View / Text / Pressable）だけを差し替え、本物の部品・ThemeProvider・トークンを
 * 動かして、RN が受け取る props を確かめる。実寸（文字の倍率ごとの折り返し・高さ）は
 * `__tests__/browser/native-font-scale-wrap.test.tsx` が react-native-web で測る。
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
const textOf = (text: string) => hosts.records.find((r) => r.host === "Text" && r.children === text)
/** 子に指定のテキストの host を直接持つ View（= その Text の親の行） */
const rowOf = (text: string) =>
  hosts.records.find(
    (r) =>
      r.host === "View" &&
      React.Children.toArray(r.children as React.ReactNode).some(
        (c) => React.isValidElement<{ children?: unknown }>(c) && c.props.children === text,
      ),
  )

describe("native ActionTile の説明と meta（#1019）", () => {
  const description = "用語と説明をペアで消す"
  const meta = "8回プレイ・ベスト お手つき 3回"

  it("下段は折り返す（1 行に並ばないときは meta を次の行へ送る）", () => {
    render(<ActionTile label="用語マッチング" description={description} meta={meta} />)
    const row = rowOf(description)
    expect(row).toBeDefined()
    expect(row!.style).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-end",
      columnGap: 8,
      rowGap: 4,
    })
    // 説明と meta が同じ行の子のまま（読み上げの順番は変わらない）
    expect(rowOf(meta)).toBe(row)
  })

  it("説明は中身の幅で並べる（flexBasis: 0 の flex: 1 だと、meta の残りの幅まで潰れる）", () => {
    render(<ActionTile label="用語マッチング" description={description} meta={meta} />)
    const theme = getTheme("default", "light")
    expect(textOf(description)!.style).toEqual({
      ...resolveTypo("body.sm"),
      color: theme.text["medium-emphasis"],
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: "auto",
    })
  })

  it("meta は従来どおり右端に寄せる（label.sm・弱い文字色）", () => {
    render(<ActionTile label="用語マッチング" description={description} meta={meta} />)
    const theme = getTheme("default", "light")
    expect(textOf(meta)!.style).toEqual({
      ...resolveTypo("label.sm"),
      color: theme.text["low-emphasis"],
      marginLeft: "auto",
    })
  })
})

describe("native SettingsListRow の見出し（#1019）", () => {
  const title = "見守り端末 1（アプリ）"

  it("文字列の title を 1 行に固定せず、「…」で省略しない", () => {
    render(<SettingsListRow title={title} rightSlot={<></>} />)
    const t = textOf(title)
    expect(t).toBeDefined()
    expect(t!.props.numberOfLines).toBeUndefined()
    expect(t!.props.ellipsizeMode).toBeUndefined()
  })

  it("見出しの文字の見た目（label.md・強い文字色 / destructive は注意の色）は変えない", () => {
    const theme = getTheme("default", "light")
    render(<SettingsListRow title={title} />)
    expect(textOf(title)!.style).toEqual({ ...resolveTypo("label.md"), color: theme.text["high-emphasis"] })
    hosts.records = []
    render(<SettingsListRow title="ログアウト" destructive />)
    expect(textOf("ログアウト")!.style).toEqual({ ...resolveTypo("label.md"), color: theme.text.caution })
  })

  it("見出しの列は従来どおり残りの幅いっぱい（flex: 1・minWidth: 0）", () => {
    render(<SettingsListRow title={title} />)
    expect(rowOf(title)!.style).toEqual({ flex: 1, minWidth: 0 })
  })
})
