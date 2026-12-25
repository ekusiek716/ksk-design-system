import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * native Dialog / AlertDialog が RN に渡す並べ方（issue #1024）。
 *
 * RN の host だけを差し替え、本物の Dialog・AlertDialog・ThemeProvider を動かして、
 * パネルの縮み方・中身のスクロール・footer の並べ方として RN が受け取る props を確かめる
 * （react-native-web で描く実寸の確認は __tests__/browser/native-dialog-large-text.test.tsx）。
 */
const hosts = vi.hoisted(() => ({
  fontScale: 1,
  pressables: [] as Record<string, unknown>[],
  views: [] as Record<string, unknown>[],
  scrolls: [] as Record<string, unknown>[],
}))
vi.mock("react-native", () => ({
  Modal: ({ children }: { children: React.ReactNode }) => children,
  Pressable: ({ children, style }: { children: React.ReactNode; style: unknown }) => {
    hosts.pressables.push(style as Record<string, unknown>)
    return typeof children === "function" ? null : children
  },
  View: ({ children, style }: { children: React.ReactNode; style?: Record<string, unknown> }) => {
    hosts.views.push(style ?? {})
    return children
  },
  Text: ({ children }: { children: React.ReactNode }) => children,
  ScrollView: (props: Record<string, unknown> & { children: React.ReactNode }) => {
    hosts.scrolls.push(props)
    return props.children
  },
  // Modal の中身を包むキーボードの回避（issue #1032）。並べ方の検査には関係しない
  KeyboardAvoidingView: ({ children }: { children: React.ReactNode }) => children,
  useWindowDimensions: () => ({ width: 375, height: 667, scale: 2, fontScale: hosts.fontScale }),
  Platform: { OS: "ios", select: (o: Record<string, unknown>) => o.ios ?? o.default },
  StyleSheet: { flatten: (s: unknown) => s, create: (s: unknown) => s },
}))
vi.mock("../src/native/components/Button", () => ({
  Button: ({ children }: { children: React.ReactNode }) => children,
}))

import { Dialog, type DialogPosition } from "../src/native/components/Dialog"
import { AlertDialog } from "../src/native/components/AlertDialog"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { SafeAreaInsetsProvider } from "../src/native/theme/SafeAreaInsetsProvider"

beforeEach(() => {
  hosts.fontScale = 1
  hosts.pressables = []
  hosts.views = []
  hosts.scrolls = []
})

function render(node: React.ReactNode) {
  renderToStaticMarkup(<ThemeProvider>{node}</ThemeProvider>)
}

const footerRow = () => hosts.views.find((s) => "flexDirection" in s && s.gap === 8)

describe("native Dialog: 画面の高さを超える中身はスクロール、footer は外（#1024）", () => {
  it.each<DialogPosition>(["center", "top"])("%s: パネルは縮み、見出し・説明・children は ScrollView の中（収まっている間はスクロールを止める）", (position) => {
    render(
      <Dialog open onClose={() => {}} position={position} title="提出しますか？" description="説明" footer={<></>}>
        {null}
      </Dialog>,
    )
    const [, panel] = hosts.pressables
    expect(panel).toMatchObject({ flexShrink: 1, maxWidth: 480 })
    expect(hosts.scrolls).toHaveLength(1)
    const scroll = hosts.scrolls[0]
    expect(scroll.style).toMatchObject({ flexGrow: 0, flexShrink: 1 })
    expect(scroll.contentContainerStyle).toMatchObject({ gap: 12 })
    // 測る前（= 標準の文字で収まっている間）はスクロールしない。中のジェスチャと取り合わない
    expect(scroll.scrollEnabled).toBe(false)
    expect(scroll.alwaysBounceVertical).toBe(false)
    // キーボードが出ている間のタップは包む前と同じく中身へ（見出しを押してもキーボードを閉じない）
    expect(scroll.keyboardShouldPersistTaps).toBe("always")
  })

  it("fullscreen は従来どおり ScrollView で包まない（children の flex: 1 を活かす）・パネルに flexShrink を足さない", () => {
    render(<Dialog open onClose={() => {}} position="fullscreen" title="全画面" footer={<></>} />)
    const [, panel] = hosts.pressables
    expect(hosts.scrolls).toHaveLength(0)
    expect(panel).toMatchObject({ flex: 1 })
    expect(panel).not.toHaveProperty("flexShrink")
  })

  it("見出し・説明・children がどれも無いときは ScrollView を置かない（footer の上に余分な gap を作らない）", () => {
    render(<Dialog open onClose={() => {}} footer={<></>} />)
    expect(hosts.scrolls).toHaveLength(0)
  })

  it("center の上下の余白は 16 + 上下の inset の大きい方（中央の位置は変わらない）。未供給なら 16", () => {
    render(<Dialog open onClose={() => {}} title="t" />)
    expect(hosts.pressables[0]).toMatchObject({ padding: 16, paddingVertical: 16 })
    hosts.pressables = []
    render(
      <SafeAreaInsetsProvider insets={{ top: 59, bottom: 34 }}>
        <Dialog open onClose={() => {}} title="t" />
      </SafeAreaInsetsProvider>,
    )
    expect(hosts.pressables[0]).toMatchObject({ padding: 16, paddingVertical: 75 })
    hosts.pressables = []
    render(
      <SafeAreaInsetsProvider insets={{ top: 59, bottom: 34 }}>
        <Dialog open onClose={() => {}} title="t" safeArea={false} />
      </SafeAreaInsetsProvider>,
    )
    expect(hosts.pressables[0]).toMatchObject({ paddingVertical: 16 })
  })

  it("top の上下の余白は 16 + その辺の inset", () => {
    render(
      <SafeAreaInsetsProvider insets={{ top: 47, bottom: 34 }}>
        <Dialog open onClose={() => {}} title="t" position="top" />
      </SafeAreaInsetsProvider>,
    )
    expect(hosts.pressables[0]).toMatchObject({ paddingTop: 63, paddingBottom: 50 })
  })
})

describe("native Dialog: footer の並べ方（#1024）", () => {
  it.each([0.823, 1, 1.235, 1.353])("倍率 %s（標準の文字の範囲）: 従来どおり右寄せの横並び。入りきらないときだけ折り返す", (k) => {
    hosts.fontScale = k
    render(<Dialog open onClose={() => {}} title="t" footer={<></>} />)
    expect(footerRow()).toEqual({ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 })
  })

  it.each([1.5, 1.786, 2.143, 2.643, 3.143, 3.571])("倍率 %s（アクセシビリティの大きさ）: 縦に積んで全幅（後ろの子が上）", (k) => {
    hosts.fontScale = k
    render(<Dialog open onClose={() => {}} title="t" footer={<></>} />)
    expect(footerRow()).toEqual({ flexDirection: "column-reverse", alignItems: "stretch", gap: 8 })
  })
})

describe("native AlertDialog: ボタンの包み（#1024）", () => {
  it("最小幅 100 のまま、1 行に入りきらない長い文言は縮めて折り返せる（横にはみ出さない）", () => {
    render(<AlertDialog open onClose={() => {}} title="t" confirmLabel="提出する" cancelLabel="まだ見直す" />)
    const wrappers = hosts.views.filter((s) => s.minWidth === 100)
    expect(wrappers).toHaveLength(2)
    for (const w of wrappers) expect(w).toEqual({ minWidth: 100, flexShrink: 1 })
  })
})
