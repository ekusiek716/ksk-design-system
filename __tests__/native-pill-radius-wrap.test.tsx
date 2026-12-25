/**
 * native のピル（Chip の wrap・Button variant="glass"）が、複数行になって背が高くなっても
 * 角丸が「1 行のときの高さの半分」を超えないことの固定。
 *
 * 文字を最大にした iOS シミュレーターで、Chip（wrap）が 4〜5 行に折り返すとチップ全体がほぼ円・楕円になり、
 * glass の Button が 2 行になると 2 行目の文字が丸い縁の外へはみ出した。原因は角丸が 9999（full）のままで、
 * react-native が「高さの半分」に丸めるため、背が伸びると角丸も一緒に大きくなること。
 *
 * react-native をホスト要素に差し替えて描画し、Pressable / View に渡った style を読む。
 * 実際の折り返し（背の高さ）は描画エンジンが決めるので、ここでは「背がいくつになっても角丸は
 * 1 行の高さの半分で止まる値（数値の上限）が渡っていること」と「1 行のときの寸法が前と同じであること」を見る。
 */
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Button } from "../src/native/components/Button"
import { Chip } from "../src/native/components/Chip"
import { capPillRadius, singleLineHeightOf, verticalPaddingOf } from "../src/native/pill-radius"
import { resolveTypo } from "../src/native/typography"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { scales } from "../src/tokens/native/scales"

type HostProps = Record<string, unknown> & { children?: unknown; style?: unknown }
const hosts = vi.hoisted(() => ({
  pressed: false,
  fontScale: 1,
  records: [] as { host: string; style: Record<string, unknown> }[],
}))
vi.mock("react-native", async () => {
  const R = await import("react")
  const flat = (style: unknown): Record<string, unknown> =>
    Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : (style as Record<string, unknown>) || {}
  const host = (name: string) => ({ children, style }: HostProps) => {
    const resolved = typeof style === "function" ? style({ pressed: hosts.pressed }) : style
    hosts.records.push({ host: name, style: flat(resolved) })
    const kids = typeof children === "function" ? children({ pressed: hosts.pressed }) : children
    return R.createElement(R.Fragment, null, kids as React.ReactNode)
  }
  return {
    View: host("View"), Text: host("Text"), Pressable: host("Pressable"), ActivityIndicator: host("ActivityIndicator"),
    useColorScheme: () => "light",
    useWindowDimensions: () => ({ width: 402, height: 874, scale: 3, fontScale: hosts.fontScale }),
    StyleSheet: { create: <T,>(s: T) => s, flatten: flat, hairlineWidth: 1 },
    Platform: { OS: "ios", select: (o: Record<string, unknown>) => o.ios ?? o.default },
  }
})

beforeEach(() => { hosts.records = []; hosts.pressed = false; hosts.fontScale = 1 })

const FULL = scales.borderRadius.full
const render = (node: React.ReactNode) => {
  hosts.records = []
  renderToStaticMarkup(<ThemeProvider>{node}</ThemeProvider>)
  return hosts.records
}
const pressables = (node: React.ReactNode) => render(node).filter((r) => r.host === "Pressable").map((r) => r.style)
/** 内側のぼかし面（押下 scale の transform を持つ View） */
const glassInner = () => hosts.records.find((r) => r.host === "View" && r.style.transform !== undefined)!.style

describe("capPillRadius", () => {
  it("1 行の高さの半分を上限にする。数値で分からない高さには上限を付けない", () => {
    expect(capPillRadius(FULL, 44)).toBe(22)
    expect(capPillRadius(FULL, 28)).toBe(14)
    expect(capPillRadius(10, 44)).toBe(10)
    expect(capPillRadius(FULL, undefined)).toBe(FULL)
    expect(capPillRadius(FULL, "100%")).toBe(FULL)
    expect(capPillRadius(FULL, 0)).toBe(FULL)
  })
})

describe("singleLineHeightOf / verticalPaddingOf", () => {
  it("最低の高さと、文字 1 行（fontScale 込み）+ 余白の大きい方", () => {
    expect(singleLineHeightOf(44, 21, 1, 0)).toBe(44)
    expect(singleLineHeightOf(44, 21, 3, 0)).toBe(63)
    expect(singleLineHeightOf(28, 18, 1, 8)).toBe(28)
    expect(singleLineHeightOf(28, 18, 2, 8)).toBe(44)
    expect(singleLineHeightOf(44, undefined, 3, 0)).toBe(44)
    expect(singleLineHeightOf(44, 21, Number.NaN, 0)).toBe(44)
  })
  it("縦余白は padding / paddingVertical / paddingTop + paddingBottom を数値だけ足す", () => {
    expect(verticalPaddingOf({})).toBe(0)
    expect(verticalPaddingOf({ padding: 6 })).toBe(12)
    expect(verticalPaddingOf({ paddingVertical: 14 })).toBe(28)
    expect(verticalPaddingOf({ padding: 6, paddingTop: 10 })).toBe(16)
    expect(verticalPaddingOf({ paddingVertical: "10%" })).toBe(0)
  })
})

describe("native Chip の角丸（wrap）", () => {
  const heights = { sm: 28, md: 32, lg: 36 } as const

  it("wrap なし: 今の高さを下限にする（#1039）。縦の余白・縮みは足さず、角丸 full のまま", () => {
    for (const size of ["sm", "md", "lg"] as const) {
      const [body] = pressables(<Chip size={size}>ラベル</Chip>)
      // 高さ固定だと文字を大きくしたとき文字が面からはみ出す。下限にして、文字が今の高さを超えたときだけ伸ばす
      expect(body.height).toBeUndefined()
      expect(body.minHeight).toBe(heights[size])
      expect(body.paddingVertical).toBeUndefined()
      expect(body.flexShrink).toBeUndefined()
      expect(body.borderRadius).toBe(FULL)
    }
  })

  it("wrap は 1 行の高さの半分で角丸が止まる（背が伸びても大きな半円にならない）", () => {
    for (const size of ["sm", "md", "lg"] as const) {
      const [body] = pressables(<Chip size={size} wrap>ラベル</Chip>)
      expect(body.borderRadius).toBe(heights[size] / 2)
      expect(body.borderRadius).toBeLessThan(FULL)
      // 寸法は従来の wrap と同じ（下限の高さ・縦余白・縮み）
      expect(body).toMatchObject({ minHeight: heights[size], paddingVertical: 4, flexShrink: 1 })
    }
  })

  it("文字を大きくする設定: 1 行の高さが伸びた分だけ上限も伸びる（1 行の wrap がピルのまま）", () => {
    const lh = resolveTypo("label.sm").lineHeight as number
    hosts.fontScale = 2
    const [body] = pressables(<Chip size="sm" wrap>ラベル</Chip>)
    expect(body.borderRadius).toBe(Math.max(28, lh * 2 + 8) / 2)
    expect(body.borderRadius).toBeGreaterThan(14)
    // 選択中は枠 1 + 1 ぶん高い
    const [sel] = pressables(<Chip size="sm" wrap selected>ラベル</Chip>)
    expect(sel.borderRadius).toBe(Math.max(28, lh * 2 + 10) / 2)
  })

  it("wrap + removable: × の右端の角丸も同じ上限（本体の右は 0 のまま）", () => {
    const [body, remove] = pressables(
      <Chip size="md" wrap removable onRemove={() => {}}>ラベル</Chip>,
    )
    expect(body.borderRadius).toBe(16)
    expect(body.borderTopRightRadius).toBe(0)
    expect(body.borderBottomRightRadius).toBe(0)
    expect(remove.borderTopRightRadius).toBe(16)
    expect(remove.borderBottomRightRadius).toBe(16)
  })

  it("removable のみ（wrap なし）は × の右端が full のまま", () => {
    const [, remove] = pressables(<Chip removable onRemove={() => {}}>ラベル</Chip>)
    expect(remove.borderTopRightRadius).toBe(FULL)
    expect(remove.borderBottomRightRadius).toBe(FULL)
  })

  it("shape=square は wrap でも sm のまま", () => {
    const [body] = pressables(<Chip shape="square" wrap>ラベル</Chip>)
    expect(body.borderRadius).toBe(scales.borderRadius.sm)
  })
})

describe("native Button variant=glass の角丸（複数行）", () => {
  it("1 行のときの寸法は前と同じ（minHeight 44・左右余白 20）で、角丸は高さの半分 22 で止まる", () => {
    const [outer] = pressables(<Button variant="glass">始める</Button>)
    const inner = glassInner()
    expect(outer).toMatchObject({ minHeight: 44, overflow: "hidden", opacity: 1, borderRadius: 22 })
    expect(inner).toMatchObject({ minHeight: 44, paddingHorizontal: 20 })
  })

  it("内側のぼかし面（GlassView）の角丸も外側と同じ値（外側のクリップとずれると縁が欠ける）", () => {
    const [outer] = pressables(<Button variant="glass">始める</Button>)
    const glass = hosts.records.filter((r) => r.host === "View" && r.style.borderRadius !== undefined).map((r) => r.style.borderRadius)
    expect(glass.length).toBeGreaterThan(0)
    expect(new Set(glass)).toEqual(new Set([outer.borderRadius]))
  })

  it("consumer の minHeight / height が 1 行の高さとして上限を決める", () => {
    expect(pressables(<Button variant="glass" containerStyle={{ minHeight: 56 }}>A</Button>)[0].borderRadius).toBe(28)
    expect(pressables(<Button variant="glass" containerStyle={{ height: 48 }}>A</Button>)[0].borderRadius).toBe(24)
  })

  it("consumer が数値の borderRadius を渡したらそれを使う（40x40 の丸い補助ボタンなど）", () => {
    const [outer] = pressables(
      <Button variant="glass" containerStyle={{ width: 40, height: 40, paddingHorizontal: 0, borderRadius: 20 }}>A</Button>,
    )
    expect(outer.borderRadius).toBe(20)
  })

  it("文字を大きくする設定・縦余白・height と minHeight の併用でも、1 行の高さの半分で止まる", () => {
    const lh = resolveTypo("label.md").lineHeight as number
    hosts.fontScale = 3
    expect(pressables(<Button variant="glass">A</Button>)[0].borderRadius).toBe(Math.max(44, lh * 3) / 2)
    hosts.fontScale = 1
    expect(
      pressables(<Button variant="glass" containerStyle={{ paddingVertical: 14 }}>A</Button>)[0].borderRadius,
    ).toBe(Math.max(44, lh + 28) / 2)
    expect(
      pressables(<Button variant="glass" containerStyle={{ height: 40, minHeight: 44 }}>A</Button>)[0].borderRadius,
    ).toBe(22)
  })

  it("押下中の外側の角丸も full に戻らない", () => {
    hosts.pressed = true
    const [outer] = pressables(<Button variant="glass">始める</Button>)
    expect(outer.borderRadius).toBe(22)
  })

  it("glass 以外の Button は従来どおり（lg の角丸・ピルにしない）", () => {
    for (const variant of ["primary", "secondary", "tertiary"] as const) {
      const [outer] = pressables(<Button variant={variant}>始める</Button>)
      expect(outer.borderRadius).toBe(scales.borderRadius.lg)
      expect(outer.minHeight).toBe(44)
    }
  })
})
