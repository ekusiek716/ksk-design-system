import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * deprecate.yml（公開済みの版に npm deprecate を付ける手動 workflow）の安全側の作りを固定する。
 * publish.yml の権限分離（publish-workflow-permissions.test.ts）と同じく、YAML パーサは使わず
 * 行ベースで見る。実際の `npm deprecate` はここでは実行しない。
 */

const source = readFileSync(join(process.cwd(), ".github/workflows/deprecate.yml"), "utf8")
const ci = readFileSync(join(process.cwd(), ".github/workflows/ci.yml"), "utf8")
const publish = readFileSync(join(process.cwd(), ".github/workflows/publish.yml"), "utf8")

/** コメント行を除いた本文 */
const code = source
  .split("\n")
  .filter((line) => !line.trimStart().startsWith("#"))
  .join("\n")

describe("deprecate.yml", () => {
  it("手動実行（workflow_dispatch）だけで動く", () => {
    const on = /^on:\n((?: {2}.*\n|\n)+)/m.exec(code)?.[1] ?? ""
    expect(on).toContain("workflow_dispatch:")
    expect(on).not.toMatch(/^ {2}(push|pull_request|schedule):/m)
  })

  it("版は必須、メッセージは任意（空で取り消し）", () => {
    expect(code).toMatch(/version:\n\s+description:.*\n\s+required: true/)
    expect(code).toMatch(/message:\n\s+description:.*\n\s+required: false/)
  })

  it("timeout-minutes は 5", () => {
    expect(code).toContain("timeout-minutes: 5")
  })

  it("リポジトリを checkout せず、依存のインストールも走らせない（id-token を持つため）", () => {
    expect(code).toContain("id-token: write")
    expect(code).not.toContain("actions/checkout")
    expect(code).not.toMatch(/npm (ci|install)\b/)
  })

  it("入力はシェルのコマンド文字列に直接埋め込まず、env 経由で渡す", () => {
    const runBlocks = code.split(/^ {8}run: \|\n/m).slice(1)
    expect(runBlocks.length).toBeGreaterThan(0)
    for (const block of runBlocks) {
      const body = block.split(/\n {6}- /)[0]
      expect(body).not.toContain("${{")
    }
    expect(code).toContain("VERSION: ${{ inputs.version }}")
    expect(code).toContain("MESSAGE: ${{ inputs.message }}")
  })

  it("版は完全一致の X.Y.Z だけ（範囲指定を通さない）", () => {
    expect(code).toContain("'^[0-9]+\\.[0-9]+\\.[0-9]+$'")
  })

  it("main 以外の ref では落とす", () => {
    expect(code).toContain('"$GITHUB_REF" != "refs/heads/main"')
  })

  it("setup-node は publish.yml と同じ固定 SHA", () => {
    const pin = /actions\/setup-node@([0-9a-f]{40})/
    expect(pin.exec(code)?.[1]).toBe(pin.exec(publish)?.[1])
  })
})

describe("CI の止まったまま終わらない対策", () => {
  it("ci.yml の全ジョブに timeout-minutes がある", () => {
    const jobsBlock = ci.split(/^jobs:\n/m)[1] ?? ""
    const jobHeaders = jobsBlock.match(/^ {2}[\w-]+:\n/gm) ?? []
    const timeouts = jobsBlock.match(/^ {4}timeout-minutes: \d+$/gm) ?? []
    expect(jobHeaders.length).toBeGreaterThanOrEqual(3)
    expect(timeouts).toHaveLength(jobHeaders.length)
  })

  it("ブラウザテストの各ステップは run-browser-test.mjs 経由", () => {
    for (const script of ["test:interaction", "test:a11y", "test:forced-colors", "test:interaction:webkit", "test:a11y:webkit"]) {
      expect(ci).toMatch(new RegExp(`run: node scripts/run-browser-test\\.mjs .*-- npm run ${script}$`, "m"))
      expect(ci).not.toMatch(new RegExp(`run: npm run ${script}$`, "m"))
    }
  })

  it("集約ジョブ CI result の名前と needs は変えていない（必須 check の名前を守る）", () => {
    expect(ci).toMatch(/ci-result:\n {4}name: CI result\n/)
    expect(ci).toContain("needs: [check, webkit]")
  })

  it("publish.yml の各ジョブにも timeout-minutes がある", () => {
    expect(publish.match(/^ {4}timeout-minutes: \d+$/gm)).toHaveLength(2)
  })
})
