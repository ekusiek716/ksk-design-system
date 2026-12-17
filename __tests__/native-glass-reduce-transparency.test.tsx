/**
 * @vitest-environment jsdom
 *
 * native GlassView が OS の「透明度を下げる」（iOS）に従う。
 * 有効なときは、ぼかし・半透明・上辺の光をやめ、ガラスの明暗（tint）と同じ明暗の不透明な面で描く
 * （Web の glass.css の `prefers-reduced-transparency` と同じ考え方）。
 *
 * react-native-web には isReduceTransparencyEnabled が無いので、テストで差し込む。
 */
import * as React from "react"
import { act } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { mount } from "./helpers"

vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import { AccessibilityInfo, Text } from "react-native"
import { GlassView, isTranslucentColor, resolveOpaqueGlassFill, toOpaqueColor } from "../src/native/components/GlassView"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { themes } from "../src/tokens/native"

type A11yWithTransparency = typeof AccessibilityInfo & {
  isReduceTransparencyEnabled?: () => Promise<boolean>
}
const a11y = AccessibilityInfo as A11yWithTransparency
const original = a11y.isReduceTransparencyEnabled

afterEach(() => {
  a11y.isReduceTransparencyEnabled = original
})

async function render(node: React.ReactNode) {
  const view = mount()
  await act(async () => {
    view.render(<ThemeProvider>{node}</ThemeProvider>)
  })
  return view
}

/** 文字の親で、inline の背景色を持つ最も近い要素（GlassView の外側） */
function hostOf(text: string): HTMLElement {
  const el = [...document.querySelectorAll("div")].find((d) => d.textContent === text && d.children.length === 0)
  let cur = el?.parentElement ?? null
  while (cur && !cur.style.backgroundColor) cur = cur.parentElement
  if (!cur) throw new Error("面が見つからない")
  return cur
}

/** 見えている面。透明度を下げる設定では、外側の 1 枚目の子に敷いた不透明な層 */
function surfaceOf(text: string): HTMLElement {
  const host = hostOf(text)
  const first = host.firstElementChild as HTMLElement | null
  // 上辺の光（高さ 1px）ではなく、外側いっぱいに敷いた層（bottom: 0）
  const isLayer =
    first && first.style.position === "absolute" && first.style.bottom === "0px" && first.style.backgroundColor && first.textContent === ""
  if (first && isLayer) return first
  return host
}

const rgb = (hex: string) => {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

describe("native GlassView と「透明度を下げる」", () => {
  it("（最初に走らせる）API が無い環境（Android の古い RN・react-native-web）では従来どおり", async () => {
    a11y.isReduceTransparencyEnabled = undefined
    await render(
      <GlassView>
        <Text>API なし</Text>
      </GlassView>,
    )
    expect(surfaceOf("API なし").style.backgroundColor).toMatch(/0\.18\)$/)
  })

  it("無効（既定）なら従来どおり半透明のガラス", async () => {
    a11y.isReduceTransparencyEnabled = () => Promise.resolve(false)
    await render(
      <GlassView>
        <Text>ガラス</Text>
      </GlassView>,
    )
    expect(surfaceOf("ガラス").style.backgroundColor).toMatch(/^rgba\(255, 255, 255, 0\.18\)$/)
  })

  it("有効なら不透明な面（明るいガラス → surface.primary）で描き、半透明にしない", async () => {
    a11y.isReduceTransparencyEnabled = () => Promise.resolve(true)
    await render(
      <GlassView>
        <Text>読みやすい面</Text>
      </GlassView>,
    )
    const surface = surfaceOf("読みやすい面")
    expect(surface.style.backgroundColor).toBe(rgb(themes.default.light.surface.primary))
    expect(surface.style.backdropFilter ?? "").toBe("")
  })

  it("暗いガラス（tint=dark）は暗い面（surface.inverse）にして、白い文字のコントラストを保つ", async () => {
    a11y.isReduceTransparencyEnabled = () => Promise.resolve(true)
    await render(
      <GlassView tint="dark">
        <Text>暗いガラス</Text>
      </GlassView>,
    )
    expect(surfaceOf("暗いガラス").style.backgroundColor).toBe(rgb(themes.default.light.surface.inverse))
  })

  it("色付きのガラス（ブランド色の FAB 等）は、渡された色を不透明にして使う（白い文字が白い面に乗らない）", async () => {
    a11y.isReduceTransparencyEnabled = () => Promise.resolve(true)
    await render(
      <GlassView tintColor="#3B82F6" backgroundFill="rgba(59, 130, 246, 0.92)">
        <Text>ブランド</Text>
      </GlassView>,
    )
    expect(surfaceOf("ブランド").style.backgroundColor).toBe("rgb(59, 130, 246)")
    const surface = { primary: "P", inverse: "I" }
    expect(resolveOpaqueGlassFill("light", "light", surface, { backgroundFill: "rgba(1, 2, 3, 0.5)" })).toBe("rgb(1, 2, 3)")
    expect(resolveOpaqueGlassFill("light", "light", surface, { tintColor: "#112233", backgroundFill: "rgba(1, 2, 3, 0.5)" })).toBe("#112233")
  })

  it("利用側が style で背景を透明にしていても（BottomSheetFrame / KeyboardAwareSheetFooter の glass）、不透明な面にする", async () => {
    a11y.isReduceTransparencyEnabled = () => Promise.resolve(true)
    await render(
      <GlassView style={{ backgroundColor: "transparent", padding: 4 }}>
        <Text>シートの面</Text>
      </GlassView>,
    )
    const surface = surfaceOf("シートの面")
    expect(surface.style.backgroundColor).toBe(rgb(themes.default.light.surface.primary))
    // 背景以外の style（配置・余白）は外側に残る
    expect(hostOf("シートの面").style.padding).toBe("4px")
  })

  it("利用側が style で不透明な色を明示していれば、その色を使う", async () => {
    a11y.isReduceTransparencyEnabled = () => Promise.resolve(true)
    await render(
      <GlassView style={{ backgroundColor: "#123456" }}>
        <Text>明示の色</Text>
      </GlassView>,
    )
    expect(surfaceOf("明示の色").style.backgroundColor).toBe("rgb(18, 52, 86)")
  })

  it("isTranslucentColor: transparent・透明度 1 未満を見分ける", () => {
    expect(isTranslucentColor("transparent")).toBe(true)
    expect(isTranslucentColor("rgba(1, 2, 3, 0.5)")).toBe(true)
    expect(isTranslucentColor("rgba(1, 2, 3, 1)")).toBe(false)
    expect(isTranslucentColor("hsla(1, 2%, 3%, 50%)")).toBe(true)
    expect(isTranslucentColor("#11223380")).toBe(true)
    expect(isTranslucentColor("#112233")).toBe(false)
    expect(isTranslucentColor("red")).toBe(false)
  })

  it("設定を切り替えても、外側の部品を入れ替えず中身を作り直さない（入力中の値・スクロール位置を失わない）", async () => {
    let changed: ((enabled: boolean) => void) | undefined
    const add = AccessibilityInfo.addEventListener.bind(AccessibilityInfo)
    vi.spyOn(AccessibilityInfo, "addEventListener").mockImplementation(((name: string, handler: (enabled: boolean) => void) => {
      if (name === "reduceTransparencyChanged") {
        changed = handler
        return { remove: () => {} }
      }
      return add(name as never, handler as never)
    }) as never)
    a11y.isReduceTransparencyEnabled = () => Promise.resolve(false)
    let mounts = 0
    function Child() {
      React.useEffect(() => {
        mounts += 1
      }, [])
      return <Text>中身</Text>
    }
    await render(
      <GlassView>
        <Child />
      </GlassView>,
    )
    const before = [...document.querySelectorAll("div")].find((d) => d.textContent === "中身" && d.children.length === 0)
    expect(mounts).toBe(1)
    await act(async () => changed?.(true))
    expect(surfaceOf("中身").style.backgroundColor).toBe(rgb(themes.default.light.surface.primary))
    await act(async () => changed?.(false))
    const after = [...document.querySelectorAll("div")].find((d) => d.textContent === "中身" && d.children.length === 0)
    expect(mounts).toBe(1)
    expect(after).toBe(before)
    vi.restoreAllMocks()
  })

  it("toOpaqueColor: rgba / hsla / #RRGGBBAA の透明度を外し、解釈できない色はそのまま", () => {
    expect(toOpaqueColor("rgba(10, 20, 30, 0.4)")).toBe("rgb(10, 20, 30)")
    expect(toOpaqueColor("hsla(200, 50%, 40%, 0.3)")).toBe("hsl(200, 50%, 40%)")
    expect(toOpaqueColor("#11223380")).toBe("rgba(17, 34, 51, 1)")
    expect(toOpaqueColor("#112233")).toBe("#112233")
    expect(toOpaqueColor("red")).toBe("red")
  })

  it("面の選び方: ガラスの明暗と同じ明暗の面", () => {
    const surface = { primary: "P", inverse: "I" }
    expect(resolveOpaqueGlassFill("light", "light", surface)).toBe("P")
    expect(resolveOpaqueGlassFill("dark", "light", surface)).toBe("I")
    expect(resolveOpaqueGlassFill("dark", "dark", surface)).toBe("P")
    expect(resolveOpaqueGlassFill("light", "dark", surface)).toBe("I")
  })

  it("購読をやめても最後の値は残す（全部外れて再び現れたとき、取得し直すまで透けたガラスで描かない）", async () => {
    a11y.isReduceTransparencyEnabled = () => Promise.resolve(true)
    const first = await render(
      <GlassView>
        <Text>一度目</Text>
      </GlassView>,
    )
    first.unmount()
    // 2 度目の取得はまだ返ってこない
    a11y.isReduceTransparencyEnabled = () => new Promise<boolean>(() => {})
    await render(
      <GlassView>
        <Text>二度目</Text>
      </GlassView>,
    )
    expect(surfaceOf("二度目").style.backgroundColor).toBe(rgb(themes.default.light.surface.primary))
  })
})
