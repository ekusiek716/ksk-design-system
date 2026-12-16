#!/usr/bin/env node
/**
 * ブラウザテスト（vitest browser mode）を「時間で打ち切り、インフラ起因の失敗だけ 1 回やり直す」
 * ための薄いラッパー。CI の interaction / a11y / forced-colors / WebKit の各ステップが使う。
 *
 * 背景: 他社の DS で、ブラウザテストが全件通ったあとに Chromium の共有メモリが /tmp を
 * 使い切り、45 分以上止まったまま終わらなかった。ステップに上限が無いと、ジョブ全体の上限
 * （ci.yml の timeout-minutes）まで待ってから落ちるうえ、原因の切り分けもできない。
 *
 * 使い方:
 *   node scripts/run-browser-test.mjs [--timeout-ms N] [--label 名前] -- <コマンド> [引数...]
 *   例: node scripts/run-browser-test.mjs --label a11y -- npm run test:a11y
 *
 * 振る舞い:
 *   - 1 回の実行を --timeout-ms（既定 360000 = 6 分）で打ち切る。子プロセスはプロセスグループごと
 *     止める（vitest 本体と、その下の chromium / webkit を取り残さない）。
 *   - 失敗の種類を {@link classifyFailure} で分ける。やり直すのは次の 2 つだけ（最大 1 回）。
 *       timeout … 時間切れ（ハング）
 *       infra   … ブラウザへの接続エラー・ブラウザの異常終了・シグナルによる強制終了
 *     テストの本物の失敗（assertion・axe の violation 等）は、やり直さずそのまま落とす。
 *   - 各回の所要時間・子プロセス全体の RSS の合計の最大値（共有ページは重複して数える）・/dev/shm と /tmp の使用量のピークを
 *     標準エラーに 1 行で出す（shm / tmp は開始時からの増加分。ブラウザのメモリ対策の効果を CI のログで比べるため）。
 *
 * 終了コード: 最後の実行の終了コード（時間切れは 124）。
 */
import { spawn, spawnSync } from "node:child_process"
import { statfsSync } from "node:fs"
import { pathToFileURL } from "node:url"

const DEFAULT_TIMEOUT_MS = 360_000
const KILL_GRACE_MS = 5_000
const SAMPLE_INTERVAL_MS = 2_000
/** 出力の末尾だけ保持する（ログ全体は流しっぱなしにして、メモリを食わない。本物の失敗の有無は別に流し見する） */
const TAIL_LIMIT = 256 * 1024
/** 本物の失敗の流し見で、チャンクの境目をまたぐ文言のために持ち越す文字数 */
const SCAN_CARRY = 1024

/** 実行中の子プロセス。ラッパー自身が止められたとき、グループごと止めるために覚えておく。 */
let activeChild = null

/**
 * ブラウザ・接続まわりの「インフラ起因」を示す出力。テストの中身とは無関係に起きる。
 * 日本語ではなく Playwright / vitest が実際に吐く英語の文言に合わせている。
 */
const INFRA_PATTERNS = [
  /Target page, context or browser has been closed/i,
  /Browser has been closed/i,
  /browser(?:Type)?\.launch/i,
  /Failed to launch/i,
  /Page crashed/i,
  /Target closed/i,
  /\bECONNRESET\b/,
  /\bECONNREFUSED\b/,
  /WebSocket (?:connection )?(?:closed|error)/i,
  /Protocol error/i,
  /Browser connection (?:was )?(?:lost|closed)/i,
  /Failed to connect to (?:the )?(?:browser|server)/i,
  /Test runner was disconnected/i,
]

/**
 * テストが本当に失敗したことを示す出力。これが 1 つでもあれば、接続エラー風の文言が
 * 混じっていてもやり直さない（本物の失敗を「再実行で通った」ことにしない）。
 */
const STRONG_FAILURE_PATTERNS = [
  /AssertionError/,
  /\bAssertion failed\b/i,
  /TestingLibraryElementError/,
  /\b(?:TypeError|ReferenceError|SyntaxError)\b/,
  // vitest の集計行（失敗したテスト・ファイルがある）
  /\bTests\s+\d+ failed\b/,
  /\bTest Files\s+\d+ failed\b/,
]
/** 文言が広いので、出力の末尾（失敗の要約が出る場所）だけで使う。流し見には使わない（無関係なログに当たるため）。 */
const LOOSE_FAILURE_PATTERNS = [/\bExpected\b/, /\bReceived\b/, /violations?\b/i]
const REAL_FAILURE_PATTERNS = [...STRONG_FAILURE_PATTERNS, ...LOOSE_FAILURE_PATTERNS]

/** 色のエスケープシーケンス（CI のログには入る）を除く。集計行の判定が色で外れないように。 */
const stripAnsi = (text) => text.replace(/\u001b\[[0-9;]*m/g, "")

/**
 * 1 回の実行結果を分類する。
 * @param {{ timedOut: boolean, exitCode: number | null, signal: string | null, output: string }} run
 * @returns {"success" | "timeout" | "infra" | "real"}
 */
/** 出力を流し見して、本物の失敗を示す強い文言があるか（色のエスケープシーケンスは除いて見る） */
export function hasStrongFailure(text) {
  const plain = stripAnsi(text)
  return STRONG_FAILURE_PATTERNS.some((pattern) => pattern.test(plain))
}

export function classifyFailure({ timedOut, exitCode, signal, output: rawOutput, sawRealFailure = false }) {
  const output = stripAnsi(rawOutput)
  // sawRealFailure: 出力の全体を流し見て、本物の失敗を 1 度でも見たか。output は末尾だけなので、
  // 失敗のあとに大量の出力が続いても（末尾から消えても）失敗を見逃さないための印。
  const realFailure = sawRealFailure || REAL_FAILURE_PATTERNS.some((pattern) => pattern.test(output))
  // 時間切れでも、出力に本物の失敗があればやり直さない（やり直しで不安定なテストが通って、
  // 失敗が「成功」に見えるのを防ぐ）。「全件通ったあとに止まった」ハングはここに当たらない。
  if (timedOut) return realFailure ? "real" : "timeout"
  if (exitCode === 0 && !signal) return "success"
  if (realFailure) return "real"
  // OOM kill などシグナルで落ちた（こちらが止めたわけではない）
  if (signal) return "infra"
  if (INFRA_PATTERNS.some((pattern) => pattern.test(output))) return "infra"
  return "real"
}

/** やり直してよい分類か */
export function isRetryable(kind) {
  return kind === "timeout" || kind === "infra"
}

/** `argv` を `{ timeoutMs, label, command }` に分ける。`--` より後ろは全部コマンド。 */
export function parseArgs(argv) {
  const separator = argv.indexOf("--")
  const own = separator === -1 ? argv : argv.slice(0, separator)
  const command = separator === -1 ? [] : argv.slice(separator + 1)
  let timeoutMs = DEFAULT_TIMEOUT_MS
  let label = ""
  for (let i = 0; i < own.length; i += 1) {
    if (own[i] === "--timeout-ms") {
      timeoutMs = Number(own[(i += 1)])
      if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("--timeout-ms は正の数で指定してください")
    } else if (own[i] === "--label") {
      label = own[(i += 1)] ?? ""
    } else {
      throw new Error(`知らない引数: ${own[i]}`)
    }
  }
  if (command.length === 0) throw new Error("`--` の後ろに実行するコマンドを書いてください")
  return { timeoutMs, label, command }
}

/** `root` pid とその子孫の RSS（KB）の合計。取れなければ 0。 */
function treeRssKb(rootPid) {
  const result = spawnSync("ps", ["-eo", "pid=,ppid=,rss="], { encoding: "utf8" })
  if (result.status !== 0) return 0
  const children = new Map()
  const rss = new Map()
  for (const line of result.stdout.split("\n")) {
    const [pid, ppid, kb] = line.trim().split(/\s+/).map(Number)
    if (!Number.isFinite(pid)) continue
    rss.set(pid, kb)
    if (!children.has(ppid)) children.set(ppid, [])
    children.get(ppid).push(pid)
  }
  let total = 0
  const stack = [rootPid]
  while (stack.length > 0) {
    const pid = stack.pop()
    total += rss.get(pid) ?? 0
    stack.push(...(children.get(pid) ?? []))
  }
  return total
}

/** ファイルシステムの使用量（MB）。存在しない・取れないパスは null。 */
function usedMb(path) {
  try {
    const stats = statfsSync(path)
    return ((stats.blocks - stats.bfree) * stats.bsize) / 1024 / 1024
  } catch {
    return null
  }
}

function killGroup(pid, signal) {
  try {
    process.kill(-pid, signal)
  } catch {
    // すでに無い
  }
}

function runOnce(command, timeoutMs) {
  return new Promise((resolve) => {
    const startedAt = Date.now()
    // detached: 新しいプロセスグループにして、グループごと止められるようにする
    const child = spawn(command[0], command.slice(1), {
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
      env: process.env,
    })
    activeChild = child
    let tail = ""
    let sawRealFailure = false
    // チャンクの境目をまたぐ文言も拾えるよう、直前の少しだけを持ち越して流し見する
    let carry = ""
    const collect = (sink) => (chunk) => {
      sink.write(chunk)
      const text = chunk.toString("utf8")
      tail = (tail + text).slice(-TAIL_LIMIT)
      if (!sawRealFailure && hasStrongFailure(carry + text)) sawRealFailure = true
      carry = text.slice(-SCAN_CARRY)
    }
    child.stdout.on("data", collect(process.stdout))
    child.stderr.on("data", collect(process.stderr))

    // shm / tmp は「開始時からの増え方」で見る（/tmp は他の用途と同じ領域を使っているため、絶対値は比べられない）
    const start = { shmMb: usedMb("/dev/shm") ?? 0, tmpMb: usedMb("/tmp") ?? 0 }
    const peak = { rssKb: 0, shmMb: 0, tmpMb: 0 }
    const sample = () => {
      peak.rssKb = Math.max(peak.rssKb, treeRssKb(child.pid))
      peak.shmMb = Math.max(peak.shmMb, (usedMb("/dev/shm") ?? 0) - start.shmMb)
      peak.tmpMb = Math.max(peak.tmpMb, (usedMb("/tmp") ?? 0) - start.tmpMb)
    }
    sample()
    const sampler = setInterval(sample, SAMPLE_INTERVAL_MS)

    let timedOut = false
    let exited = null
    let finished = false
    const timers = []

    const finish = (result) => {
      if (finished) return
      finished = true
      timers.forEach(clearTimeout)
      clearInterval(sampler)
      // 取り残しがあれば掃除する（正常終了後に残った chromium など）
      killGroup(child.pid, "SIGKILL")
      child.stdout.destroy()
      child.stderr.destroy()
      activeChild = null
      resolve({
        timedOut,
        output: tail,
        sawRealFailure,
        seconds: (Date.now() - startedAt) / 1000,
        peak,
        ...result,
      })
    }

    timers.push(
      setTimeout(() => {
        timedOut = true
        console.error(`\n[run-browser-test] ${Math.round(timeoutMs / 1000)} 秒を超えたので止めます（ハングの疑い）`)
        killGroup(child.pid, "SIGTERM")
        timers.push(setTimeout(() => killGroup(child.pid, "SIGKILL"), KILL_GRACE_MS))
        // SIGKILL でも stdio が閉じない場合に備え、最後は待たずに打ち切る
        timers.push(setTimeout(() => finish({ exitCode: exited?.code ?? null, signal: exited?.signal ?? "SIGKILL" }), KILL_GRACE_MS * 2))
      }, timeoutMs),
    )

    // 直下のプロセスが終わったら、時間切れの計時は止める。子孫が stdout / stderr を握ったまま
    // 残っていても（close が来なくても）、終了コードはここで確定させ、残りは少し待って掃除する。
    child.on("exit", (code, signal) => {
      exited = { code, signal }
      if (!timedOut) timers.push(setTimeout(() => killGroup(child.pid, "SIGKILL"), 1_000))
      timers.push(setTimeout(() => finish({ exitCode: code, signal }), KILL_GRACE_MS))
    })
    child.on("close", (exitCode, signal) => finish({ exitCode, signal }))
    child.on("error", (error) => {
      tail += `\n${error.message}`
      console.error(`[run-browser-test] ${error.message}`)
      finish({ exitCode: 127, signal: null })
    })
  })
}

function summary(label, attempt, kind, run) {
  const mb = (value) => `${Math.round(value)}MB`
  return (
    `[run-browser-test] ${label} 回${attempt}: ${kind} exit=${run.exitCode ?? run.signal} ` +
    `${run.seconds.toFixed(1)}s 合計RSS最大=${mb(run.peak.rssKb / 1024)}（共有分を重複計上） shm+${mb(run.peak.shmMb)} tmp+${mb(run.peak.tmpMb)}`
  )
}

async function main() {
  const { timeoutMs, label: rawLabel, command } = parseArgs(process.argv.slice(2))
  const label = rawLabel || command.join(" ")
  const maxAttempts = 2
  let last
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    last = await runOnce(command, timeoutMs)
    const kind = classifyFailure(last)
    console.error(summary(label, attempt, kind, last))
    if (kind === "success") return 0
    if (!isRetryable(kind) || attempt === maxAttempts) break
    console.error(`[run-browser-test] ${label}: ${kind} なので 1 回だけやり直します`)
  }
  return last.timedOut ? 124 : (last.exitCode ?? 1)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  // GitHub のジョブ中止などでラッパーが止められたら、子のプロセスグループも道連れにする
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      if (activeChild) killGroup(activeChild.pid, "SIGKILL")
      process.exit(signal === "SIGINT" ? 130 : 143)
    })
  }
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`[run-browser-test] ${error.message}`)
      process.exit(2)
    },
  )
}
