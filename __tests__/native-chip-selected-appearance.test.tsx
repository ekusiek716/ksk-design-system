/**
 * native Chip / ChipSelector / FilterChip の selectedAppearance（issue #858・Web と同じ語彙）。
 *
 * 既定（primary）は Brand 色の塗り。subtle は Button の secondary と同じ面・文字・枠
 * （ダークの文字は Button と同じく high-emphasis）。react-native をホスト要素に差し替えて
 * 描画し、Pressable に渡った style を読む。
 */
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Chip } from "../src/native/components/Chip"
import { ChipSelector } from "../src/native/components/ChipSelector"
import { FilterChip } from "../src/native/components/FilterChip"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { themes } from "../src/tokens/native/themes"

type HostProps = Record<string, unknown> & { children?: unknown; style?: unknown }
const hosts = vi.hoisted(() => ({ records: [] as { host: string; style: Record<string, unknown>; text?: string }[] }))
vi.mock("react-native", async () => {
  const R = await import("react")
  const flat = (style: unknown): Record<string, unknown> =>
    Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : (style as Record<string, unknown>) || {}
  const host = (name: string) => ({ children, style }: HostProps) => {
    const resolved = typeof style === "function" ? style({ pressed: false }) : style
    const kids = typeof children === "function" ? children({ pressed: false }) : children
    hosts.records.push({ host: name, style: flat(resolved), text: typeof kids === "string" ? kids : undefined })
    return R.createElement(R.Fragment, null, kids as React.ReactNode)
  }
  return {
    View: host("View"), Text: host("Text"), Pressable: host("Pressable"), ScrollView: host("ScrollView"),
    useColorScheme: () => "light",
    useWindowDimensions: () => ({ width: 402, height: 874, scale: 3, fontScale: 1 }),
    StyleSheet: { create: <T,>(s: T) => s, flatten: flat, hairlineWidth: 1 },
    Platform: { OS: "ios", select: (o: Record<string, unknown>) => o.ios ?? o.default },
  }
})
beforeEach(() => { hosts.records = [] })

const light = themes.default.light
const dark = themes.default.dark

function pressables(node: React.ReactNode, mode: "light" | "dark" = "light") {
  hosts.records = []
  renderToStaticMarkup(<ThemeProvider initialMode={mode}>{node}</ThemeProvider>)
  return hosts.records.filter((r) => r.host === "Pressable").map((r) => r.style)
}
function labelColor(node: React.ReactNode, label: string, mode: "light" | "dark" = "light") {
  hosts.records = []
  renderToStaticMarkup(<ThemeProvider initialMode={mode}>{node}</ThemeProvider>)
  return hosts.records.find((r) => r.host === "Text" && r.text === label)!.style.color
}

describe("native Chip selectedAppearance (#858)", () => {
  it("既定は primary: Brand 色の塗り + on-inverse 文字", () => {
    const [style] = pressables(<Chip selected>動画</Chip>)
    expect(style.backgroundColor).toBe(light.brand.primary)
    expect(style.borderColor).toBe(light.brand.primary)
    expect(labelColor(<Chip selected>動画</Chip>, "動画")).toBe(light.text["on-inverse"])
  })

  it("subtle: Button secondary と同じ淡い面・枠・ブランド文字で、Brand の塗りを使わない", () => {
    const node = <Chip selected selectedAppearance="subtle">動画</Chip>
    const [style] = pressables(node)
    expect(style.backgroundColor).toBe(light.surface["accent-primary-light"])
    expect(style.borderColor).toBe(light.border["accent-primary"])
    expect(style.borderWidth).toBe(1)
    expect(style.backgroundColor).not.toBe(light.brand.primary)
    expect(labelColor(node, "動画")).toBe(light.text["accent-primary"])
  })

  it("subtle のダークでは文字を high-emphasis にする（Button と同じ・#537）", () => {
    const node = <Chip selected selectedAppearance="subtle">動画</Chip>
    expect(labelColor(node, "動画", "dark")).toBe(dark.text["high-emphasis"])
    expect(pressables(node, "dark")[0].backgroundColor).toBe(dark.surface["accent-primary-light"])
  })

  it("選択していないときは selectedAppearance が見た目に影響しない", () => {
    const [plain] = pressables(<Chip>動画</Chip>)
    const [withAppearance] = pressables(<Chip selectedAppearance="subtle">動画</Chip>)
    expect(withAppearance).toEqual(plain)
    expect(plain.backgroundColor).toBe(light.surface.secondary)
  })

  it("removable の × も本体と同じ subtle の面・枠", () => {
    const styles = pressables(<Chip selected selectedAppearance="subtle" removable onRemove={() => {}}>動画</Chip>)
    expect(styles).toHaveLength(2)
    for (const s of styles) {
      expect(s.backgroundColor).toBe(light.surface["accent-primary-light"])
      expect(s.borderColor).toBe(light.border["accent-primary"])
    }
  })
})

describe("native ChipSelector / FilterChip の selectedAppearance (#858)", () => {
  const options = [{ value: "video", label: "動画" }, { value: "short", label: "Shorts" }]

  it("ChipSelector: 既定は Brand の塗り、subtle は淡い面（未選択は従来どおり）", () => {
    const primary = pressables(<ChipSelector selectionMode="multiple" options={options} values={["video"]} />)
    expect(primary[0].backgroundColor).toBe(light.brand.primary)
    expect(primary[1].backgroundColor).toBe(light.surface.secondary)

    const subtle = pressables(
      <ChipSelector selectionMode="multiple" selectedAppearance="subtle" options={options} values={["video"]} />,
    )
    expect(subtle[0].backgroundColor).toBe(light.surface["accent-primary-light"])
    expect(subtle[1].backgroundColor).toBe(light.surface.secondary)
  })

  it("FilterChip: selected + selectedAppearance=subtle で淡い面", () => {
    const [style] = pressables(<FilterChip selected selectedAppearance="subtle" onPress={() => {}}>Shorts を隠す</FilterChip>)
    expect(style.backgroundColor).toBe(light.surface["accent-primary-light"])
    const [primary] = pressables(<FilterChip selected onPress={() => {}}>Shorts を隠す</FilterChip>)
    expect(primary.backgroundColor).toBe(light.brand.primary)
  })
})
