import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Dialog, type DialogPosition } from "../src/native/components/Dialog"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { getTheme, themeNames, type ColorMode } from "../src/tokens/native"

// RN hosts only are replaced: the real Dialog, provider and resolved tokens run.
// Capturing host props verifies what RN receives, not a source-code spelling.
const hosts = vi.hoisted(() => ({
  styles: [] as Record<string, unknown>[],
  keyboardAvoiders: [] as Record<string, unknown>[],
  platform: { OS: "ios" as string },
  transparent: undefined as boolean | undefined,
}))
vi.mock("react-native", () => ({
  Modal: ({ children, transparent }: { children: React.ReactNode; transparent: boolean }) => {
    hosts.transparent = transparent
    return children
  },
  Pressable: ({ children, style }: { children: React.ReactNode; style: Record<string, unknown> }) => {
    hosts.styles.push(style)
    return children
  },
  View: ({ children }: { children: React.ReactNode }) => children,
  Text: ({ children }: { children: React.ReactNode }) => children,
  // 見出し・説明・children を包むスクロール（issue #1024）。面の色の検査には関係しない
  ScrollView: ({ children }: { children: React.ReactNode }) => children,
  // Modal の中身全体を包むキーボードの回避（issue #1032）。背景の色はこの包みが持つ
  KeyboardAvoidingView: ({ children, ...props }: { children: React.ReactNode }) => {
    hosts.keyboardAvoiders.push(props)
    return children
  },
  Platform: hosts.platform,
  useWindowDimensions: () => ({ width: 393, height: 852, scale: 3, fontScale: 1 }),
}))

beforeEach(() => {
  hosts.styles = []
  hosts.keyboardAvoiders = []
  hosts.platform.OS = "ios"
  hosts.transparent = undefined
})

describe.each(themeNames)("native Dialog surface — %s (#529)", (name) => {
  for (const mode of ["light", "dark"] as const satisfies readonly ColorMode[]) {
    it.each<DialogPosition>(["center", "top", "fullscreen"])(`${mode} / %s`, (position) => {
      renderToStaticMarkup(
        <ThemeProvider initialName={name} initialMode={mode}>
          <Dialog open onClose={() => {}} position={position} title="提出しますか？" />
        </ThemeProvider>,
      )
      expect(hosts.styles).toHaveLength(2)
      const [backdrop, panel] = hosts.styles
      const theme = getTheme(name, mode)
      // 背景の色（暗い幕・fullscreen の面）は Modal の中身全体を包む KeyboardAvoidingView が持つ（issue #1032。
      // キーボードの裏まで色が続く）。背景を押す Pressable は色を持たない（幕を 2 枚重ねて濃くしない）
      expect(hosts.keyboardAvoiders).toHaveLength(1)
      const [wrapper] = hosts.keyboardAvoiders
      expect(backdrop).not.toHaveProperty("backgroundColor")

      if (position === "fullscreen") {
        expect(hosts.transparent).toBe(false)
        expect(wrapper.style).toMatchObject({ flex: 1, backgroundColor: theme.surface.primary })
        expect(backdrop).toMatchObject({ flex: 1, padding: 0 })
        expect(panel).toMatchObject({ backgroundColor: theme.surface.primary, borderRadius: 0, flex: 1 })
        expect(panel).not.toHaveProperty("maxWidth")
      } else {
        expect(hosts.transparent).toBe(true)
        expect(wrapper.style).toMatchObject({ flex: 1, backgroundColor: theme.overlay.dark })
        expect(backdrop).toMatchObject({ flex: 1, padding: 16 })
        expect(panel).toMatchObject({ width: "100%", maxWidth: 480, borderRadius: 22, padding: 20 })
        if (mode === "dark") {
          // A primary-colored screen underneath the dark scrim must not merge with the panel.
          expect(panel.backgroundColor).not.toBe(theme.surface.primary)
          expect(panel.backgroundColor).toBe(theme.surface.secondary)
        } else {
          expect(panel.backgroundColor).toBe(theme.surface.primary)
        }
      }
    })
  }
})

describe("native Dialog のキーボードの回避（#1032）", () => {
  it.each<DialogPosition>(["center", "top", "fullscreen"])(
    "iOS / %s: Modal の中身全体を KeyboardAvoidingView（padding）で包む",
    (position) => {
      renderToStaticMarkup(
        <ThemeProvider>
          <Dialog open onClose={() => {}} position={position} title="名前を変える" />
        </ThemeProvider>,
      )
      expect(hosts.keyboardAvoiders).toHaveLength(1)
      const [wrapper] = hosts.keyboardAvoiders
      expect(wrapper).toMatchObject({ behavior: "padding", enabled: true })
      // 包みは Modal の左上に置くので、キーボードの位置と同じ座標で比べられる（ずらす量は渡さない）
      expect(wrapper).not.toHaveProperty("keyboardVerticalOffset")
    },
  )

  it.each<DialogPosition>(["center", "top", "fullscreen"])(
    "Android / %s: Sheet（#791）と同じく Modal の adjustResize に任せ、包みは何もしない",
    (position) => {
      hosts.platform.OS = "android"
      renderToStaticMarkup(
        <ThemeProvider>
          <Dialog open onClose={() => {}} position={position} title="名前を変える" />
        </ThemeProvider>,
      )
      expect(hosts.keyboardAvoiders).toHaveLength(1)
      expect(hosts.keyboardAvoiders[0]).toMatchObject({ enabled: false, behavior: undefined })
    },
  )
})
