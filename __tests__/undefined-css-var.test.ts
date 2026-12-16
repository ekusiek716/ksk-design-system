import { describe, expect, it } from "vitest"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { spawnSync } from "node:child_process"
import {
  collectConsumerDefinedVariables,
  collectDefinitionsFromSource,
  collectKnownCssVariables,
  inspectUndefinedVariableRefs,
} from "../bin/undefined-css-var.js"

const pkgRoot = process.cwd()
const known = collectKnownCssVariables(pkgRoot).names
const namespaces = ["--Surface-", "--Text-", "--Border-", "--Brand-", "--Primitive-"]

function inspect(source: string, defined = new Set<string>(), isCss = true) {
  return inspectUndefinedVariableRefs(source, { known, defined, namespaces, isCss })
}

function project(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "ksk-ds-p055-"))
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "fixture" }))
  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), source)
  }
  return dir
}

function lint(dir: string, ...targets: string[]) {
  return spawnSync("node", [join(pkgRoot, "bin/init.js"), "lint", ...targets], { cwd: dir, encoding: "utf8" })
}

describe("P055: DS が知っている名前", () => {
  it("DS の CSS の宣言・tokens.json・DS が読む公開フックを含む", () => {
    expect(known.has("--Surface-Primary")).toBe(true)
    expect(known.has("--Primitive-Brand-500")).toBe(true)
    // bottom-nav.css が var(--Nav-Pill-Surface, …) で読むだけで :root には置かない公開フック（#471）
    expect(known.has("--Nav-Pill-Surface")).toBe(true)
  })
})

describe("P055: 参照の判定", () => {
  it("DS の命名で DS に無い名前は「DS に無いトークン名」、予備の値の有無も返す", () => {
    const [hit] = inspect(".a { color: var(--Surfce-Primary, #fff) }")
    expect(hit).toMatchObject({ name: "--Surfce-Primary", hasFallback: true, dsLike: true, line: 1 })
  })

  it("DS の名前・利用側が定義した名前・--tw-* / --radix-* は報告しない", () => {
    const defined = new Set(["--my-own"])
    expect(inspect(".a { color: var(--Surface-Primary); width: var(--my-own); --x: var(--tw-ring-shadow); top: var(--radix-popover-trigger-width) }", defined)).toEqual([])
  })

  it("DS の命名でない未定義の名前も報告する（dsLike=false）", () => {
    expect(inspect(".a { color: var(--brand-x, #123) }")).toEqual([{ line: 1, name: "--brand-x", hasFallback: true, dsLike: false }])
  })

  it("Tailwind v4 の bg-(--X) も参照として見る", () => {
    expect(inspect('<div className="bg-(--Text-Hgh)" />', new Set(), false)).toMatchObject([{ name: "--Text-Hgh", hasFallback: false }])
  })

  it("名前の途中にテンプレート式がある参照は見ない", () => {
    expect(inspect("const c = `var(--Border-${tone})`; const d = `var(--Typo-H${n}-Emph)`", new Set(), false)).toEqual([])
  })

  it("CSS のコメント中の参照は見ない", () => {
    expect(inspect("/* var(--Nope-Token) */ .a { color: red }")).toEqual([])
  })
})

describe("P055: 利用側の定義の集め方", () => {
  it("CSS の宣言・@property・style のキー・setProperty・[--X:v]・定数を定義として数える", () => {
    const css = collectDefinitionsFromSource(":root { --a: 1 } @property --b { syntax: '*'; inherits: false }")
    expect([...css]).toEqual(expect.arrayContaining(["--a", "--b"]))
    const tsx = collectDefinitionsFromSource(
      'el.style.setProperty("--c", "1"); const V = "--d"; <div style={{ "--e": 1 }} className="[--f:2px]" />',
      new Set(),
      { script: true },
    )
    expect([...tsx]).toEqual(expect.arrayContaining(["--c", "--d", "--e", "--f"]))
  })

  it("TS の [\"--X\" as string] と next/font の variable: \"--font-x\" も定義（名前だけの文字列）", () => {
    const tsx = collectDefinitionsFromSource(
      'const s = { ["--confetti-drift" as string]: "1px" }; const f = Inter({ variable: "--font-inter" })',
      new Set(),
      { script: true },
    )
    expect([...tsx]).toEqual(expect.arrayContaining(["--confetti-drift", "--font-inter"]))
  })

  it("名前をテンプレートで組み立てる定義（--g-s${i}:）は頭の一致で定義済みにする", () => {
    const defined = collectDefinitionsFromSource("const css = scale.map((v, i) => `--g-s${i}:${v}px`).join(';')", new Set(), { script: true })
    expect(inspect(".a { gap: var(--g-s4) }", defined)).toEqual([])
    // var(--X${…}) の参照は定義として数えない
    const notDefined = collectDefinitionsFromSource("const v = `var(--g-t${i})`", new Set(), { script: true })
    expect(inspect(".a { gap: var(--g-t4) }", notDefined)).toHaveLength(1)
    // Tailwind の bg-(--Surface-${t}) も参照なので、--Surface-* 全体を定義済みにしない
    const twRef = collectDefinitionsFromSource("const c = `bg-(--Surface-${t}) bg-(color:--Text-${t})`", new Set(), { script: true })
    expect(inspect(".a { color: var(--Surface-Typo) }", twRef)).toHaveLength(1)
  })

  it("定義は node_modules / dist を除いたプロジェクト全体から探す", () => {
    const dir = project({
      "src/styles/vars.css": ":root { --app-gap: 8px }",
      "node_modules/x/a.css": ":root { --from-dependency: 1 }",
      "dist/a.css": ":root { --from-dist: 1 }",
    })
    const defined = collectConsumerDefinedVariables(dir)
    expect(defined.has("--app-gap")).toBe(true)
    expect(defined.has("--from-dependency")).toBe(false)
    expect(defined.has("--from-dist")).toBe(false)
  })
})

describe("P055: ksk-ds lint", () => {
  it("CSS と TSX の DS に無い参照を warning にし、対象を絞っても別ディレクトリの定義を見つける", () => {
    const dir = project({
      "src/styles/app.css": ":root { --app-gap: 8px }\n.a { color: var(--Surfce-Primary, #fff); gap: var(--app-gap) }\n",
      "src/components/Card.tsx": 'export const C = () => <div className="bg-[var(--Surface-Primary)] p-[var(--app-gap)] text-[var(--Text-Hgh)]" />\n',
    })
    const result = lint(dir, "src/components")
    expect(result.status).toBe(0)
    expect(result.stdout).toContain("src/components/Card.tsx:1 warning P055 --Text-Hgh は DS に無いトークン名です")
    expect(result.stdout).not.toContain("--app-gap")
    const all = lint(dir, "src")
    expect(all.stdout).toContain("src/styles/app.css:2 warning P055 --Surfce-Primary")
  })

  it("ksk-ds-lint-ignore P055 で外せる", () => {
    const dir = project({
      "src/a.css": "/* ksk-ds-lint-ignore P055 -- 殻アプリが実行時に注入する高さ */\n.a { height: var(--Shell-Injected-Height, 0px) }\n",
    })
    const result = lint(dir, "src")
    expect(result.stdout).not.toContain("P055")
  })
})
