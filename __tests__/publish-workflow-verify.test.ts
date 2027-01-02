import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

/**
 * publish.yml の「公開したものが配布先に届いたか」の確かめ方を、実際の shell を動かして固定する。
 *
 * 2027-01-02 の v2.26.0（run 53305904436）で、npm publish は成功したのに
 * 「Verify registry metadata and tarball」が 36 回 × 10 秒（6 分）待っても版が見えず失敗し、
 * タグと Release が作られなかった。npm が版を記録したのは publish の受理（13:48:40Z）から
 * 6 分後の 13:54:40Z で、あきらめた 13:54:38.9Z の約 1 秒後だった。v2.6.2・v2.8.0 も 6 分で落ちている。
 * v2.3.0〜v2.26.0 の 28 回の publish で、Verify 開始から npm が版を記録するまでは 56〜386 秒だった
 * （Verify の開始時刻と `npm view ksk-design-system time` の比較。PR 本文に表）。
 *
 * そこで次を固定する:
 * - 待ちの上限は、観測した最長（386 秒）に CDN の保持（max-age=300）を足しても余る長さにする
 * - 版が見えたら、配布先の metadata の sha512（dist.integrity）と、配布先から取った tarball の
 *   sha512 の両方が、build job で作った tarball の sha512 と一致することを確かめる
 *   （今までは tarball の中のファイルの有無だけを見ていた）
 * - 期限までに見えなければ、上限を超えて待たずに落ち、再実行の案内を出す
 * - 公開前にも、artifact の tarball が build job で作ったものと同じかを sha512 で確かめる
 *
 * ネットワークにはつながない。workflow の run: の中身をそのまま bash で動かし、
 * `npm` と `sleep` だけを偽物に差し替える（sleep は実際には眠らず、偽の時計を進める）。
 * YAML パーサは直接の依存に無いので、publish-workflow-permissions.test.ts と同じく
 * この workflow の書式（2 スペースインデント）を前提に行ベースで切り出す。
 */

const WORKFLOW_PATH = join(process.cwd(), ".github/workflows/publish.yml")
const lines = readFileSync(WORKFLOW_PATH, "utf8").split("\n")

/** jobs: 直下の job の行（次の job の見出しまで） */
function jobLines(job: string): string[] {
  const start = lines.findIndex((line) => line === `  ${job}:`)
  if (start === -1) throw new Error(`job ${job} が見つからない`)
  const body: string[] = []
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^ {2}[\w-]+:\s*$/.test(lines[i]) || /^\S/.test(lines[i])) break
    body.push(lines[i])
  }
  return body
}

/** `- name: <name>` の step の行（次の step の `- ` まで） */
function stepLines(job: string, name: string): string[] {
  const body = jobLines(job)
  const start = body.findIndex((line) => line.trim() === `- name: ${name}`)
  if (start === -1) throw new Error(`${job} の step "${name}" が見つからない`)
  const step = [body[start]]
  for (let i = start + 1; i < body.length; i += 1) {
    if (/^ {6}- /.test(body[i])) break
    step.push(body[i])
  }
  return step
}

/** step の `run: |` の中身（YAML の block scalar と同じく、先頭行のインデントを外す） */
function runScript(step: string[]): string {
  const start = step.findIndex((line) => /^ {8}run: \|\s*$/.test(line))
  if (start === -1) throw new Error("run: | が無い")
  const body = step.slice(start + 1)
  const first = body.find((line) => line.trim() !== "")
  const indent = first ? first.search(/\S/) : 0
  const script: string[] = []
  for (const line of body) {
    if (line.trim() !== "" && line.search(/\S/) < indent) break
    script.push(line.slice(indent))
  }
  return `${script.join("\n")}\n`
}

/** step の `env:` の値（引用符は外す） */
function stepEnv(step: string[]): Record<string, string> {
  const start = step.findIndex((line) => /^ {8}env:\s*$/.test(line))
  const env: Record<string, string> = {}
  if (start === -1) return env
  for (let i = start + 1; i < step.length; i += 1) {
    if (/^ {10}#/.test(step[i])) continue
    const match = /^ {10}([A-Z_]+):\s*(.*)$/.exec(step[i])
    if (!match) break
    env[match[1]] = match[2].replace(/\s+#.*$/, "").replace(/^"(.*)"$/, "$1")
  }
  return env
}

function integrityOf(path: string): string {
  return `sha512-${createHash("sha512").update(readFileSync(path)).digest("base64")}`
}

const VERSION = "9.9.9"

/**
 * 偽の npm。FAKE_STATE の clock（偽の sleep が足した秒数）で「今」を決める。
 * - view <spec> version / dist.integrity: clock >= FAKE_VISIBLE_AT なら返す（まだなら E404）
 * - pack <spec>: clock >= FAKE_PACK_VISIBLE_AT なら FAKE_REMOTE_TARBALL を置く（まだなら ETARGET）
 * - pack（spec なし＝build job の手元の pack）: FAKE_LOCAL_TARBALL を置く
 * - publish: 呼ばれたことを calls に残す
 */
const FAKE_NPM = `#!/usr/bin/env node
const fs = require("fs")
const path = require("path")
const state = process.env.FAKE_STATE
const args = process.argv.slice(2)
fs.appendFileSync(path.join(state, "calls"), args.join(" ") + "\\n")
const clockFile = path.join(state, "clock")
const now = fs.existsSync(clockFile) ? Number(fs.readFileSync(clockFile, "utf8")) : 0
const at = (name) => (process.env[name] === "never" ? Infinity : Number(process.env[name] || 0))
const visible = now >= at("FAKE_VISIBLE_AT")
const spec = args[1] || ""
const version = spec.includes("@") ? spec.split("@").pop() : process.env.VERSION
const dest = () => args[args.indexOf("--pack-destination") + 1]
if (args[0] === "view") {
  if (!visible) {
    console.error("npm error code E404\\nnpm error 404 No match found for version " + version)
    process.exit(1)
  }
  const fields = args.slice(2).filter((a) => !a.startsWith("--"))
  const values = { version, "dist.integrity": process.env.FAKE_REMOTE_INTEGRITY }
  if (args.includes("--json")) console.log(JSON.stringify(Object.fromEntries(fields.map((f) => [f, values[f]]))))
  else console.log(fields.map((f) => values[f]).join("\\n"))
} else if (args[0] === "pack" && spec.startsWith("ksk-design-system@")) {
  const packAt = process.env.FAKE_PACK_VISIBLE_AT ? at("FAKE_PACK_VISIBLE_AT") : at("FAKE_VISIBLE_AT")
  if (now < packAt) {
    console.error("npm error code ETARGET\\nnpm error notarget No matching version found for " + spec)
    process.exit(1)
  }
  fs.copyFileSync(process.env.FAKE_REMOTE_TARBALL, path.join(dest(), "ksk-design-system-" + version + ".tgz"))
  console.log("ksk-design-system-" + version + ".tgz")
} else if (args[0] === "pack") {
  fs.copyFileSync(process.env.FAKE_LOCAL_TARBALL, path.join(dest(), "ksk-design-system-" + version + ".tgz"))
  console.log("ksk-design-system-" + version + ".tgz")
} else if (args[0] === "publish") {
  console.log("+ ksk-design-system@" + version)
} else {
  console.error("fake npm: unexpected args " + args.join(" "))
  process.exit(2)
}
`

/** 偽の sleep。眠らずに偽の時計を進める */
const FAKE_SLEEP = `#!/usr/bin/env bash
clock="$FAKE_STATE/clock"
now=0
[ -f "$clock" ] && now=$(cat "$clock")
echo $(( now + $1 )) > "$clock"
`

let work: string

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), "publish-verify-"))
  for (const dir of ["bin", "state", "runner-temp", "tmp"]) mkdirSync(join(work, dir))
  writeFileSync(join(work, "bin/npm"), FAKE_NPM)
  writeFileSync(join(work, "bin/sleep"), FAKE_SLEEP)
  chmodSync(join(work, "bin/npm"), 0o755)
  chmodSync(join(work, "bin/sleep"), 0o755)
})

afterEach(() => {
  rmSync(work, { recursive: true, force: true })
})

/** DS の tarball に見える最小の .tgz を作る（marker で中身を変えられる） */
function makeTarball(name: string, marker: string): string {
  const root = join(work, `src-${name}`)
  mkdirSync(join(root, "package/dist/types"), { recursive: true })
  mkdirSync(join(root, "package/src/themes"), { recursive: true })
  writeFileSync(join(root, "package/package.json"), JSON.stringify({ name: "ksk-design-system", version: VERSION }))
  writeFileSync(join(root, "package/dist/types/index.d.ts"), `export declare const marker: "${marker}"\n`)
  writeFileSync(join(root, "package/src/themes/default.css"), `/* ${marker} */\n`)
  const out = join(work, `${name}.tgz`)
  const result = spawnSync("tar", ["-czf", out, "-C", root, "package"])
  expect(result.status, result.stderr?.toString()).toBe(0)
  return out
}

function clock(): number {
  const file = join(work, "state/clock")
  return existsSync(file) ? Number(readFileSync(file, "utf8")) : 0
}

function npmCalls(): string[] {
  const file = join(work, "state/calls")
  return existsSync(file) ? readFileSync(file, "utf8").trim().split("\n") : []
}

/** workflow の step を GitHub と同じ `bash -e` で動かす。${{ }} を含む env は overrides で置き換える */
function runStep(job: string, name: string, overrides: Record<string, string>) {
  const step = stepLines(job, name)
  const scriptPath = join(work, "step.sh")
  writeFileSync(scriptPath, runScript(step))
  const declared = Object.fromEntries(Object.entries(stepEnv(step)).filter(([, value]) => !value.includes("${{")))
  const result = spawnSync("bash", ["-e", scriptPath], {
    env: {
      PATH: `${join(work, "bin")}:${process.env.PATH}`,
      HOME: work,
      TMPDIR: join(work, "tmp"),
      RUNNER_TEMP: join(work, "runner-temp"),
      GITHUB_OUTPUT: join(work, "github-output"),
      FAKE_STATE: join(work, "state"),
      ...declared,
      ...overrides,
    },
    encoding: "utf8",
  })
  return { status: result.status, output: `${result.stdout}${result.stderr}` }
}

const VERIFY = "Verify registry metadata and tarball"

describe("publish.yml: 配布先に届いたかの確かめ（v2.26.0 の待ち切れ）", () => {
  const verifyEnv = stepEnv(stepLines("publish", VERIFY))
  const maxWait = Number(verifyEnv.VERIFY_MAX_WAIT_SECONDS)
  /**
   * 待つ場面のテストでは、確かめ直す間隔だけを 30 秒に広げて偽の npm の起動回数を減らす
   * （上限は workflow の値のまま。間隔 10 秒だと 1 件 8 秒ほどかかり、CI の混雑でテストの上限に近づく）。
   * 旧 workflow（36 回 × 10 秒の固定）はこの変数を読まないので、再現のテストは旧 workflow では落ちる。
   */
  const SLOW_POLL = { VERIFY_POLL_SECONDS: "30" }

  /** 配布先が「build job の tarball と同じもの」を返す正常な設定 */
  function registry(overrides: Record<string, string> = {}) {
    const tarball = makeTarball("built", "built")
    return {
      VERSION,
      EXPECTED_INTEGRITY: integrityOf(tarball),
      FAKE_REMOTE_TARBALL: tarball,
      FAKE_REMOTE_INTEGRITY: integrityOf(tarball),
      FAKE_VISIBLE_AT: "0",
      ...overrides,
    }
  }

  it("待ちの上限は、観測した最長（386 秒）に CDN の保持（300 秒）を足しても余る長さ（900 秒以上）", () => {
    expect(Number.isInteger(maxWait)).toBe(true)
    expect(maxWait).toBeGreaterThanOrEqual(900)
    expect(Number(verifyEnv.VERIFY_POLL_SECONDS)).toBeGreaterThan(0)
  })

  it("すぐ見えれば待たずに通る", () => {
    const result = runStep("publish", VERIFY, registry())
    expect(result.status, result.output).toBe(0)
    expect(clock()).toBe(0)
  })

  it("v2.26.0 の再現: npm が版を記録したのが 6 分を過ぎてから（362 秒）でも、待ち切って通る", () => {
    const result = runStep("publish", VERIFY, registry({ FAKE_VISIBLE_AT: "362", ...SLOW_POLL }))
    expect(result.status, result.output).toBe(0)
    expect(clock()).toBeGreaterThanOrEqual(362)
  })

  it("観測した最長（386 秒）の後に、配布先の tarball だけさらに 300 秒遅れても通る（v2.6.2 の形）", () => {
    const result = runStep("publish", VERIFY, registry({ FAKE_VISIBLE_AT: "386", FAKE_PACK_VISIBLE_AT: "686", ...SLOW_POLL }))
    expect(result.status, result.output).toBe(0)
    expect(clock()).toBeGreaterThanOrEqual(686)
  })

  it("期限までに見えなければ、上限を超えて待たずに落ち、再実行の案内を出す", () => {
    const result = runStep("publish", VERIFY, registry({ FAKE_VISIBLE_AT: "never", ...SLOW_POLL }))
    expect(result.status).not.toBe(0)
    // 待った合計は上限以下で、上限から 1 間隔分以内（上限を超えて待たない・早すぎてもあきらめない）
    expect(clock()).toBeLessThanOrEqual(maxWait)
    expect(clock()).toBeGreaterThan(maxWait - 30)
    expect(result.output).toMatch(/did not expose 9\.9\.9/)
    expect(result.output).toMatch(/Re-run failed jobs/)
  })

  it("npm の応答が遅く実時間で上限を過ぎたら、試行回数が残っていても上限で落ちる（job の timeout に頼らない）", () => {
    // bash は環境変数の SECONDS を起動時の経過秒数として取り込む。上限ちょうどから始めて、実時間の切り方を確かめる
    const result = runStep("publish", VERIFY, registry({ FAKE_VISIBLE_AT: "never", SECONDS: String(maxWait) }))
    expect(result.status).not.toBe(0)
    expect(clock()).toBe(0)
    expect(result.output).toMatch(/did not expose 9\.9\.9/)
  })

  it("配布先から取った tarball の中身が build job の tarball と違えば落ちる（ファイルの有無だけでは通さない）", () => {
    const other = makeTarball("other", "tampered")
    const result = runStep("publish", VERIFY, registry({ FAKE_REMOTE_TARBALL: other }))
    expect(result.status).not.toBe(0)
    expect(result.output).toMatch(/does not match/)
  })

  it("配布先の metadata の sha512（dist.integrity）が build job の tarball と違えば落ちる", () => {
    const result = runStep("publish", VERIFY, registry({ FAKE_REMOTE_INTEGRITY: `sha512-${"A".repeat(86)}==` }))
    expect(result.status).not.toBe(0)
    expect(result.output).toMatch(/does not match/)
  })

  it("build job の sha512 が渡っていなければ、比べずに通すことはせず落ちる", () => {
    const result = runStep("publish", VERIFY, registry({ EXPECTED_INTEGRITY: "" }))
    expect(result.status).not.toBe(0)
    expect(result.output).toMatch(/integrity/)
  })

  it("比べる基準は build job の出力（Re-run failed jobs で publish job だけ流し直し、公開を飛ばしたときも同じ基準）", () => {
    expect(verifyEnv.EXPECTED_INTEGRITY).toBe("${{ needs.build.outputs.integrity }}")
    expect(stepEnv(stepLines("publish", "Publish tarball")).EXPECTED_INTEGRITY).toBe("${{ needs.build.outputs.integrity }}")
    expect(jobLines("build")).toContain("      integrity: ${{ steps.pack.outputs.integrity }}")
    expect(stepLines("build", "Pack")).toContain("        id: pack")
  })

  it("publish job の上限時間は、待ちの上限に他の step の分（最大約 2.5 分）を足しても余る", () => {
    const timeout = jobLines("publish").find((line) => /^ {4}timeout-minutes:/.test(line))
    const minutes = Number(timeout?.replace(/^ {4}timeout-minutes:\s*/, ""))
    expect(minutes * 60).toBeGreaterThanOrEqual(maxWait + 5 * 60)
  })
})

describe("publish.yml: 公開前の tarball の取り違え防止", () => {
  function artifact(tarball: string) {
    mkdirSync(join(work, "runner-temp/package"), { recursive: true })
    writeFileSync(join(work, `runner-temp/package/ksk-design-system-${VERSION}.tgz`), readFileSync(tarball))
  }

  it("artifact の tarball が build job の tarball と同じなら npm publish を 1 回だけ呼ぶ", () => {
    const built = makeTarball("built", "built")
    artifact(built)
    const result = runStep("publish", "Publish tarball", { VERSION, EXPECTED_INTEGRITY: integrityOf(built) })
    expect(result.status, result.output).toBe(0)
    expect(npmCalls().filter((call) => call.startsWith("publish "))).toHaveLength(1)
  })

  it("artifact の tarball が build job の tarball と違えば、npm publish を呼ばずに落ちる", () => {
    const built = makeTarball("built", "built")
    artifact(makeTarball("other", "tampered"))
    const result = runStep("publish", "Publish tarball", { VERSION, EXPECTED_INTEGRITY: integrityOf(built) })
    expect(result.status).not.toBe(0)
    expect(npmCalls().filter((call) => call.startsWith("publish"))).toEqual([])
  })

  it("build job の sha512 が空なら、npm publish を呼ばずに落ちる", () => {
    artifact(makeTarball("built", "built"))
    const result = runStep("publish", "Publish tarball", { VERSION, EXPECTED_INTEGRITY: "" })
    expect(result.status).not.toBe(0)
    expect(npmCalls().filter((call) => call.startsWith("publish"))).toEqual([])
  })
})

describe("publish.yml: build job が tarball の sha512 を出力する", () => {
  it("Pack の出力 integrity は tarball の sha512（npm の dist.integrity と同じ書式）", () => {
    const built = makeTarball("built", "built")
    const result = runStep("build", "Pack", { VERSION, FAKE_LOCAL_TARBALL: built })
    expect(result.status, result.output).toBe(0)
    const output = readFileSync(join(work, "github-output"), "utf8")
    expect(output).toContain(`integrity=${integrityOf(built)}\n`)
    expect(integrityOf(built)).toMatch(/^sha512-[A-Za-z0-9+/]{86}==$/)
  })
})
