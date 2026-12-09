/**
 * P053 — @layer 外のグローバル CSS が DS 部品の形を変える
 *
 * layer 外の宣言は @layer utilities の DS / Tailwind クラスに詳細度と無関係に勝つ。
 * belle-todo（2026-10-01）で [role="radio"] の min-height・:focus-visible の border-radius・
 * nav の safe-area padding が DS 部品を壊した件の再発防止。layer の中や DS を明示的に
 * 外したセレクタを誤検知しないことも固定する。
 */
import { describe, expect, it } from "vitest"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"

import { inspectUnlayeredGlobalOverrides, splitSelectors } from "../bin/unlayered-global-override.js"

describe("P053 unlayered-global-override: 検出する", () => {
  it.each([
    ["role セレクタの min-height", `[role="radio"] { min-height: 44px; }`, "min-height"],
    [":focus-visible の outline", `:focus-visible { outline: 2px solid red; }`, "outline"],
    ["タグ + 疑似クラスの border-radius", `input:focus-visible { border-radius: 16px; }`, "border-radius"],
    ["タグの padding-bottom", `nav { padding-bottom: env(safe-area-inset-bottom); }`, "padding-bottom"],
    ["@media / @supports の中（layer ではない）", `@supports (padding: 0) { nav { padding: 0; } }`, "padding"],
  ])("%s", (_label, css, property) => {
    const findings = inspectUnlayeredGlobalOverrides(css)
    expect(findings).toHaveLength(1)
    expect(findings[0].property).toBe(property)
  })

  it("行番号はセレクタの行（コメントを挟んでも保つ）", () => {
    const [finding] = inspectUnlayeredGlobalOverrides(`/* a\n   b */\n\na {\n  min-height: 44px;\n}\n`)
    expect(finding.line).toBe(4)
  })
})

describe("P053 unlayered-global-override: CSS の入れ子", () => {
  it("宣言の後ろの入れ子ルールは、宣言文を混ぜずに子のセレクタで 1 件だけ報告する（親に数えない）", () => {
    const css = `[data-design="pop"] {\n  --pop-yellow: #ff0;\n  color: red;\n  h1 { font-size: 20pt; }\n}\n`
    expect(inspectUnlayeredGlobalOverrides(css)).toEqual([{ line: 4, selector: "h1", property: "font-size" }])
  })

  it("& の無い入れ子は、従来どおり書かれたセレクタで判定する（クラス起点なら報告しない）", () => {
    const css = `[data-design="pop"] {\n  --pop-yellow: #ff0;\n  .gl-en { font-size: 9pt; }\n}\n`
    expect(inspectUnlayeredGlobalOverrides(css)).toEqual([])
  })

  it("& は親のセレクタに置き換えて判定する", () => {
    expect(inspectUnlayeredGlobalOverrides(`nav {\n  &:focus-visible { outline: 2px solid red; }\n}`)).toEqual([
      { line: 2, selector: "nav:focus-visible", property: "outline" },
    ])
  })

  it("親自身の宣言は、入れ子の子の宣言と分けて判定する", () => {
    const css = `button {\n  cursor: pointer;\n  svg { padding: 0; }\n}\n`
    // 親 button は形に関わる宣言を持たない。子の svg（タグ起点）だけを報告する
    expect(inspectUnlayeredGlobalOverrides(css)).toEqual([{ line: 3, selector: "svg", property: "padding" }])
  })

  it("入れ子の @media の中の宣言は親のセレクタで報告する（従来どおり）", () => {
    const css = `nav {\n  color: red;\n  @media (min-width: 1px) { padding-bottom: 0; }\n}\n`
    expect(inspectUnlayeredGlobalOverrides(css)).toEqual([
      { line: 1, selector: "nav", property: "padding-bottom" },
    ])
  })

  it("入れ子の @media の中のルールは、そのルールとして報告し、親に重ねて数えない", () => {
    const css = `nav {\n  color: red;\n  @media (min-width: 1px) {\n    a { padding: 0; }\n  }\n}\n`
    expect(inspectUnlayeredGlobalOverrides(css)).toEqual([{ line: 4, selector: "a", property: "padding" }])
  })

  it("@media を挟んだ & も、直近の親のルールに置き換える", () => {
    expect(inspectUnlayeredGlobalOverrides(`.card { @media (hover: hover) { &:hover { padding: 0; } } }`)).toEqual([])
  })

  it("孫の & は、直近の親（書かれたままの子）に置き換える", () => {
    expect(inspectUnlayeredGlobalOverrides(`[data-x] { .a { &:hover { padding: 0; } } }`)).toEqual([])
  })

  it("文字列の中の ; { } では区切らない", () => {
    expect(inspectUnlayeredGlobalOverrides(`@media (x) { .foo[title="a;b"] { padding: 0; } }`)).toEqual([])
    expect(inspectUnlayeredGlobalOverrides(`a::after { content: "}"; padding: 0; }`)).toEqual([
      { line: 1, selector: "a::after", property: "padding" },
    ])
  })

  it("エスケープした引用符（Tailwind の任意値クラス）を文字列の始まりと取り違えない", () => {
    const css = `.before\\:content-\\[\\'\\'\\]:before { content: var(--x); }\nnav { padding: 0; }\n`
    expect(inspectUnlayeredGlobalOverrides(css)).toEqual([{ line: 2, selector: "nav", property: "padding" }])
  })

  it("閉じていない文字列は改行で終わり、後ろのルールを飲み込まない", () => {
    const css = `a::after { content: "x;\n}\nnav { padding: 0; }\n`
    expect(inspectUnlayeredGlobalOverrides(css)).toEqual([{ line: 3, selector: "nav", property: "padding" }])
  })

  it("入れ子でも @layer の中なら報告しない", () => {
    expect(inspectUnlayeredGlobalOverrides(`@layer base { nav { color: red; a { padding: 0; } } }`)).toEqual([])
  })
})

describe("P053 unlayered-global-override: 検出しない", () => {
  it.each([
    ["@layer base の中", `@layer base { :focus-visible { outline: 2px solid red; } }`],
    ["@layer の中の @media の中", `@layer base { @media (hover: hover) { button { padding: 0; } } }`],
    ["@theme の中", `@theme { --radius-lg: 12px; }`],
    [":not([data-slot]) で DS を外す", `a:not([data-slot]) { min-height: 44px; }`],
    ["data-slot を明示的に狙う", `[data-slot="bottom-nav-item"] { height: 48px; }`],
    [":is() の中のカンマ + data-slot", `[data-slot="bottom-tab-bar"] :is(a, button):focus-visible { outline: none; }`],
    ["クラス起点（消費側の独自クラス）", `.fluid-px { padding-left: 1rem; }`],
    ["html / body / :root / *", `html { font-size: 16px; } body { line-height: 1.5; } :root { --x: 1; } * { outline: none; }`],
    ["keyframes", `@keyframes k { from { height: 0; } to { height: 10px; } }`],
    ["形に関係ないプロパティ", `button { user-select: none; cursor: pointer; }`],
    ["カスタムプロパティの名前に padding を含む", `a { --padding-x: 4px; }`],
  ])("%s", (_label, css) => {
    expect(inspectUnlayeredGlobalOverrides(css)).toEqual([])
  })

  // CSS の入れ子（nesting。Tailwind v4 / Lightning CSS がそのまま通す）。
  // 結婚式/book（2026-12）で、宣言の後ろの入れ子ルールのセレクタに直前の宣言文が
  // 混ざって「--pop-yellow: …; .x」がセレクタとして報告され、クラス起点の親の下の
  // 入れ子ルールや、子の値を拾った親まで重複して報告されていた。
  it.each([
    ["クラス起点の親の下の & 付き入れ子", `.card { &.is-front { height: 10mm; } }`],
    ["宣言の後ろの入れ子（クラス起点の子）", `.card {\n  --x: 1;\n  .sun { height: 68mm; }\n}`],
    ["data-slot の親の下の入れ子", `[data-slot="bottom-tab-bar"] { & > a { min-height: 44px; } }`],
    ["宣言の後ろの入れ子 @media（クラス起点の親）", `.card { color: red; @media (hover: hover) { padding: 0; } }`],
  ])("%s", (_label, css) => {
    expect(inspectUnlayeredGlobalOverrides(css)).toEqual([])
  })

  it("splitSelectors は括弧内のカンマで分けない", () => {
    expect(splitSelectors(`a, [x="1,2"], :is(b, c) d`)).toEqual(["a", `[x="1,2"]`, ":is(b, c) d"])
  })
})

describe("P053 公開 CLI", () => {
  function runLint(css: string) {
    const dir = mkdtempSync(join(tmpdir(), "ksk-ds-p053-"))
    const file = join(dir, "globals.css")
    writeFileSync(file, css)
    return spawnSync("node", [join(process.cwd(), "bin/init.js"), "lint", file], { cwd: dir, encoding: "utf8" })
  }

  it("warning P053 としてセレクタとプロパティを添えて報告する", () => {
    const result = runLint(`[role="radio"] { min-height: 44px; }\n`)
    expect(result.status).toBe(0)
    expect(result.stdout).toContain("warning P053")
    expect(result.stdout).toContain(`[role="radio"] { min-height }`)
  })

  it("ksk-ds-lint-ignore P053 -- 理由 で外せる", () => {
    const result = runLint(`/* ksk-ds-lint-ignore P053 -- 印刷用にタグ単位で余白を消す */\nbutton { padding: 0; }\n`)
    expect(result.status).toBe(0)
    expect(result.stdout).not.toContain("P053")
  })
})
