import { spawnSync } from "node:child_process"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { classifyFailure, isRetryable, parseArgs } from "../scripts/run-browser-test.mjs"

/**
 * scripts/run-browser-test.mjs（CI のブラウザテストを時間で打ち切り、インフラ起因だけ 1 回やり直す）。
 * 「本物のテスト失敗をやり直して通したことにしない」ことと、ハングを実際に止めることを固定する。
 */

const run = (overrides: Partial<Parameters<typeof classifyFailure>[0]>) =>
  classifyFailure({ timedOut: false, exitCode: 1, signal: null, output: "", ...overrides })

describe("classifyFailure", () => {
  it("終了コード 0 は成功", () => {
    expect(run({ exitCode: 0 })).toBe("success")
  })

  it("時間切れは timeout（やり直す）", () => {
    expect(run({ timedOut: true, exitCode: null, signal: "SIGTERM" })).toBe("timeout")
    expect(isRetryable("timeout")).toBe(true)
  })

  it("ブラウザへの接続エラー・異常終了は infra（やり直す）", () => {
    for (const output of [
      "browserType.launch: Failed to launch chromium",
      "Error: Target page, context or browser has been closed",
      "Error: read ECONNRESET",
      "Error: Page crashed",
    ]) {
      expect(run({ output })).toBe("infra")
    }
    expect(isRetryable("infra")).toBe(true)
  })

  it("シグナルでの強制終了（OOM kill など）は infra", () => {
    expect(run({ exitCode: null, signal: "SIGKILL" })).toBe("infra")
  })

  it("テストの本物の失敗はやり直さない", () => {
    expect(run({ output: "AssertionError: expected 1 to be 2" })).toBe("real")
    expect(run({ output: "Expected the HTML found at $('button') to have no accessibility violations" })).toBe("real")
    expect(isRetryable("real")).toBe(false)
  })

  it("接続エラー風の文言が混じっていても、本物の失敗が出ていれば real", () => {
    expect(run({ output: "AssertionError: expected true to be false\nError: read ECONNRESET" })).toBe("real")
  })

  it("原因が分からない失敗は real（やり直さない）", () => {
    expect(run({ output: "something went wrong" })).toBe("real")
  })
})

describe("parseArgs", () => {
  it("-- の後ろはコマンド、前はこのスクリプトの引数", () => {
    expect(parseArgs(["--timeout-ms", "1000", "--label", "a11y", "--", "npm", "run", "test:a11y"])).toEqual({
      timeoutMs: 1000,
      label: "a11y",
      command: ["npm", "run", "test:a11y"],
    })
  })

  it("コマンドが無い・知らない引数・不正な時間は例外", () => {
    expect(() => parseArgs([])).toThrow()
    expect(() => parseArgs(["--nope", "--", "true"])).toThrow()
    expect(() => parseArgs(["--timeout-ms", "abc", "--", "true"])).toThrow()
  })
})

describe("CLI（実際にプロセスを起動する）", () => {
  const script = join(process.cwd(), "scripts/run-browser-test.mjs")
  const cli = (args: string[]) =>
    spawnSync(process.execPath, [script, ...args], { encoding: "utf8", timeout: 20_000 })

  it("成功したコマンドはそのまま 0", () => {
    expect(cli(["--", process.execPath, "-e", "process.exit(0)"]).status).toBe(0)
  })

  it("本物の失敗はやり直さず、終了コードをそのまま返す", () => {
    const result = cli(["--", process.execPath, "-e", "console.error('AssertionError: x'); process.exit(3)"])
    expect(result.status).toBe(3)
    expect(result.stderr).not.toContain("やり直します")
  })

  it("ハングは時間で止めて 1 回だけやり直し、124 で終わる", () => {
    const result = cli(["--timeout-ms", "700", "--", process.execPath, "-e", "setInterval(() => {}, 1000)"])
    expect(result.status).toBe(124)
    expect(result.stderr.match(/やり直します/g)).toHaveLength(1)
    expect(result.stderr.match(/回\d: timeout/g)).toHaveLength(2)
  })

  it("1 回目が接続エラーで落ち、2 回目で通れば 0", () => {
    // 1 回目: 状態ファイルが無い → 作って接続エラー風の出力で落ちる。2 回目: ある → 成功。
    const script2 =
      "const fs=require('fs');" +
      "const f=process.argv[1];if(fs.existsSync(f)){process.exit(0)}fs.writeFileSync(f,'1');" +
      "console.error('Error: read ECONNRESET');process.exit(1)"
    const marker = join(process.env.TMPDIR ?? "/tmp", `ksk-run-browser-test-${process.pid}-${Date.now()}`)
    const result = cli(["--", process.execPath, "-e", script2, marker])
    try {
      expect(result.status).toBe(0)
      expect(result.stderr).toContain("infra")
    } finally {
      spawnSync("rm", ["-f", marker])
    }
  })
})
