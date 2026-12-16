import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  candidateNames,
  compareContractProps,
  loadContractEntries,
  propNamesOfKey,
  resolveExportedProps,
} from "../scripts/lib/contract-props.mjs"

/**
 * 契約（components.json）の props 欄と実際の型の照合。
 * 一時ディレクトリに小さな部品を作り、継承・Omit・union・外部ライブラリ由来の props を
 * 型検査器が解決した結果と、契約の文字列がずれたときの検出を確かめる。
 */
let root: string

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "ksk-contract-props-"))
  mkdirSync(join(root, "node_modules", "extlib"), { recursive: true })
  writeFileSync(
    join(root, "node_modules", "extlib", "index.d.ts"),
    "export interface ExtAttributes { id?: string; title?: string }\n",
  )
  writeFileSync(
    join(root, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "bundler", strict: true, noEmit: true, skipLibCheck: true, types: [] }, include: ["index.ts"] }),
  )
  writeFileSync(
    join(root, "index.ts"),
    `import type { ExtAttributes } from "extlib"
interface BaseProps { /** 基底の props */ tone?: "info" | "danger"; disabled?: boolean }
export interface WidgetProps extends BaseProps, ExtAttributes {
  label: string
  /** @internal */
  debugHandle?: string
  size?: "sm" | "md"
  secret?: string
}
export function Widget(props: Omit<WidgetProps, "secret">): null { void props; return null }
export type LinkProps = { href: string; asChild?: false } | { href?: undefined; asChild: true }
export function Link(props: LinkProps): null { void props; return null }
export function Overlay(props: { open: boolean; onClose: () => void }): null { void props; return null }
export function OverlayTitle(props: { titleLabel?: string }): null { void props; return null }
`,
  )
})

afterAll(() => rmSync(root, { recursive: true, force: true }))

const scope = [{ platform: "web", index: "index.ts", tsconfig: "tsconfig.json" }]

describe("resolveExportedProps", () => {
  it("継承・Omit を解決し、DS の宣言と外部ライブラリ由来を分ける", () => {
    const widget = resolveExportedProps(root, scope).get("Widget")!
    expect([...widget.keys()].sort()).toEqual(["debugHandle", "disabled", "id", "label", "size", "title", "tone"])
    expect(widget.has("secret")).toBe(false) // Omit で外した props は無い扱い
    expect(widget.get("tone")?.own).toBe(true) // 基底の型でもこのリポジトリ内の宣言
    expect(widget.get("id")?.own).toBe(false) // node_modules 由来
    expect(widget.get("debugHandle")?.internal).toBe(true) // @internal
  })

  it("union の props は枝ごとに全部拾う（共通の props だけにしない）", () => {
    const link = resolveExportedProps(root, scope).get("Link")!
    expect([...link.keys()].sort()).toEqual(["asChild", "href"])
  })
})

describe("propNamesOfKey", () => {
  it("単独・`/` 区切り・`, ` 区切り・`?` 付きを分ける", () => {
    expect(propNamesOfKey("loading")).toEqual({ kind: "names", names: [{ name: "loading", owner: null }] })
    expect(propNamesOfKey("a / b / aria-label")).toEqual({ kind: "names", names: [{ name: "a", owner: null }, { name: "b", owner: null }, { name: "aria-label", owner: null }] })
    expect(propNamesOfKey("x?")).toEqual({ kind: "names", names: [{ name: "x", owner: null }] })
  })

  it("大文字始まりの部品名の前置は持ち主として返す", () => {
    expect(propNamesOfKey("Toast.Toaster.container")).toEqual({ kind: "names", names: [{ name: "container", owner: "Toaster" }] })
  })

  it("入れ子・関数の引数を指すキーは照合の対象外にする", () => {
    expect(propNamesOfKey("options[].keywords")).toEqual({ kind: "nested" })
    expect(propNamesOfKey("configureToast({ regionLabel? })")).toEqual({ kind: "nested" })
    expect(propNamesOfKey("日本語の見出し")).toEqual({ kind: "unparsed" })
  })
})

describe("candidateNames", () => {
  it("name・exportedAs・aliases・subcomponents と、`A / B` の複合名を拾う", () => {
    expect(candidateNames({ name: "A / B", exportedAs: "C", aliases: ["D"], subcomponents: ["E"] }).sort()).toEqual(["A", "B", "C", "D", "E"])
  })
})

describe("compareContractProps", () => {
  const exported = () => resolveExportedProps(root, scope)

  it("契約にあるが型に無い props を stale にする", () => {
    const result = compareContractProps([{ name: "Widget", props: { tone: "x", renamedAway: "y", secret: "z" } }], exported())
    expect(result.stale.map((s: { prop: string }) => s.prop).sort()).toEqual(["renamedAway", "secret"])
  })

  it("持ち主を前置したキーは、その部品の型で確かめる", () => {
    const entry = { name: "Overlay", props: { "OverlayTitle.titleLabel": "ok", "OverlayTitle.nope": "ng", open: "ok" } }
    const result = compareContractProps([entry], exported())
    expect(result.stale).toEqual([{ entry: "Overlay", prop: "OverlayTitle.nope" }])
  })

  it("DS 自身が宣言した props の書き漏れを missing にし、外部由来・@internal・共通 props は除く", () => {
    const entry = { name: "Widget", props: { tone: "x" }, variants: ["a"], sizes: ["sm"], description: "disabled のときは押せない" }
    const missing = compareContractProps([entry], exported()).missing.sort((a: { prop: string }, b: { prop: string }) => a.prop.localeCompare(b.prop))
    // id / title は外部由来・debugHandle は @internal・size は sizes 欄が説明済み
    expect(missing).toEqual([
      { entry: "Widget", prop: "disabled", inText: true },
      { entry: "Widget", prop: "label", inText: false },
    ])
  })

  it("props 欄の無い部品は対象外・型を引けない部品は unresolved に出す", () => {
    const result = compareContractProps([{ name: "Widget" }, { name: "Ghost", props: { a: "b" } }], exported())
    expect(result).toMatchObject({ checked: 0, skippedNoProps: 1, unresolved: ["Ghost"], stale: [] })
  })
})

describe("実物の契約（contracts/components.json）", () => {
  it("props 欄を持つ部品の型をすべて引ける（export 名の対応が崩れていない）", () => {
    const result = compareContractProps(loadContractEntries(join(__dirname, "..")), resolveExportedProps(join(__dirname, "..")))
    expect(result.unresolved).toEqual([])
    expect(result.checked).toBeGreaterThan(40)
    // 解決の仕組みが壊れて全件ずれる／1 件も見つからない、の両極端を止める（件数そのものは固定しない）
    expect(result.stale.length).toBeLessThan(result.checked)
  }, 60_000)
})
