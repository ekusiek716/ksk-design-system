import { describe, expect, it, beforeEach, afterEach } from "vitest"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

/**
 * issue #860: dist/types の .d.ts は tsc（moduleResolution: bundler）の出力のままだと
 * 拡張子なし・ディレクトリ指定の相対 import を含み、node16 / nodenext の利用者で型が any に落ちる。
 * build:lib が tsc の後に流す書き換えスクリプトの振る舞いを、小さな fixture で固定する。
 */
const SCRIPT = join(__dirname, "../scripts/fix-published-type-specifiers.mjs")

let dir: string

function write(rel: string, content: string) {
  const path = join(dir, rel)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}
const read = (rel: string) => readFileSync(join(dir, rel), "utf8")
const run = () => spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ksk-fix-dts-"))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

describe("fix-published-type-specifiers", () => {
  it("拡張子なしのファイル import に .js を付ける", () => {
    write("a.d.ts", 'export { X } from "./b";\nimport type { Y } from "./sub/c";\n')
    write("b.d.ts", "export declare const X: number;\n")
    write("sub/c.d.ts", "export type Y = string;\n")
    expect(run().status).toBe(0)
    expect(read("a.d.ts")).toBe('export { X } from "./b.js";\nimport type { Y } from "./sub/c.js";\n')
  })

  it("ディレクトリ指定は /index.js にする（export * も import() 型も）", () => {
    write("a.d.ts", 'export * from "./components";\nexport type T = import("./components").Z;\n')
    write("components/index.d.ts", "export type Z = 1;\n")
    expect(run().status).toBe(0)
    expect(read("a.d.ts")).toBe(
      'export * from "./components/index.js";\nexport type T = import("./components/index.js").Z;\n',
    )
  })

  it("複数行の export { } from も書き換える", () => {
    write("a.d.ts", 'export {\n  X,\n  Y,\n} from "./b";\n')
    write("b.d.ts", "export declare const X: number;\nexport declare const Y: number;\n")
    expect(run().status).toBe(0)
    expect(read("a.d.ts")).toBe('export {\n  X,\n  Y,\n} from "./b.js";\n')
  })

  it("同名のファイルとディレクトリがあるときはファイルを優先する", () => {
    write("a.d.ts", 'export * from "./select";\n')
    write("select.d.ts", "export declare const S: 1;\n")
    write("select/index.d.ts", "export declare const S: 2;\n")
    expect(run().status).toBe(0)
    expect(read("a.d.ts")).toBe('export * from "./select.js";\n')
  })

  it("コメント内の使用例と bare specifier は変えない", () => {
    const source = [
      "/**",
      " * @example",
      ' * import { t } from "./i18n"',
      " */",
      '// import { u } from "./nothing"',
      'import type { C } from "react";',
      'export declare const v: import("react").JSX.Element;',
      "",
    ].join("\n")
    write("a.d.ts", source)
    expect(run().status).toBe(0)
    expect(read("a.d.ts")).toBe(source)
  })

  it("単一引用符・export type・import type・typeof import() も書き換える", () => {
    write("a.d.ts", "export type { X } from './b';\nimport type Y from './b';\nexport type T = typeof import('./b');\n")
    write("b.d.ts", "export type X = 1;\ndeclare const y: 1;\nexport default y;\n")
    expect(run().status).toBe(0)
    expect(read("a.d.ts")).toBe(
      "export type { X } from './b.js';\nimport type Y from './b.js';\nexport type T = typeof import('./b.js');\n",
    )
  })

  it("文字列リテラルの中の /* や // をコメントと取り違えず、その後ろの import も書き換える", () => {
    write("a.d.ts", 'export type S = "a/*"; export * from "./b"; export type U = "*/";\nexport type V = "http://x"; export * from "./b";\n')
    write("b.d.ts", "")
    expect(run().status).toBe(0)
    expect(read("a.d.ts")).toBe(
      'export type S = "a/*"; export * from "./b.js"; export type U = "*/";\nexport type V = "http://x"; export * from "./b.js";\n',
    )
  })

  it("二度流しても結果が変わらない", () => {
    write("a.d.ts", 'export * from "./b";\n')
    write("b.d.ts", "")
    expect(run().status).toBe(0)
    const once = read("a.d.ts")
    expect(run().status).toBe(0)
    expect(read("a.d.ts")).toBe(once)
  })

  it(".js 付きでも対応する .d.ts が無ければ失敗する", () => {
    write("a.d.ts", 'export * from "./nothing.js";\n')
    const result = run()
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain("./nothing.js")
  })

  it("解決できない相対 import が一つでもあれば、何も書き換えずに失敗する", () => {
    write("a.d.ts", 'export * from "./missing";\n')
    write("ok.d.ts", 'export * from "./b";\n')
    write("b.d.ts", "")
    const result = run()
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain("./missing")
    expect(read("a.d.ts")).toBe('export * from "./missing";\n')
    expect(read("ok.d.ts")).toBe('export * from "./b";\n')
  })
})
