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
 *   - 各回の所要時間・子プロセス全体の RSS のピーク・/dev/shm と /tmp の使用量のピークを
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
/** 出力の末尾だけ分類用に保持する（ログ全体は流しっぱなしにして、メモリを食わない） */
const TAIL_LIMIT = 256 * 1024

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
const REAL_FAILURE_PATTERNS = [/AssertionError/, /\bAssertion failed\b/i, /\bExpected\b/, /\bReceived\b/, /violations?\b/i]

/**
 * 1 回の実行結果を分類する。
 * @param {{ timedOut: boolean, exitCode: number | null, signal: string | null, output: string }} run
 * @returns {"success" | "timeout" | "infra" | "real"}
 */
export function classifyFailure({ timedOut, exitCode, signal, output }) {
  if (timedOut) return "timeout"
  if (exitCode === 0 && !signal) return "success"
  if (REAL_FAILURE_PATTERNS.some((pattern) => pattern.test(output))) return "real"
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

function runOnce(command, timeoutMs) {
  return new Promise((resolve) => {
    const startedAt = Date.now()
    // detached: 新しいプロセスグループにして、時間切れのときグループごと止められるようにする
    const child = spawn(command[0], command.slice(1), {
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
      env: process.env,
    })
    let tail = ""
    const collect = (sink) => (chunk) => {
      sink.write(chunk)
      tail = (tail + chunk.toString("utf8")).slice(-TAIL_LIMIT)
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
    let killTimer
    const timer = setTimeout(() => {
      timedOut = true
      console.error(`\n[run-browser-test] ${Math.round(timeoutMs / 1000)} 秒を超えたので止めます（ハングの疑い）`)
      try {
        process.kill(-child.pid, "SIGTERM")
      } catch {
        // すでに終わっている
      }
      killTimer = setTimeout(() => {
        try {
          process.kill(-child.pid, "SIGKILL")
        } catch {
          // すでに終わっている
        }
      }, KILL_GRACE_MS)
    }, timeoutMs)

    child.on("close", (exitCode, signal) => {
      clearTimeout(timer)
      clearTimeout(killTimer)
      clearInterval(sampler)
      // 取り残しがあれば掃除する（正常終了後に残った chromium など）
      try {
        process.kill(-child.pid, "SIGKILL")
      } catch {
        // 残っていない
      }
      resolve({
        timedOut,
        exitCode,
        signal,
        output: tail,
        seconds: (Date.now() - startedAt) / 1000,
        peak,
      })
    })
  })
}

function summary(label, attempt, kind, run) {
  const mb = (value) => `${Math.round(value)}MB`
  return (
    `[run-browser-test] ${label} 回${attempt}: ${kind} exit=${run.exitCode ?? run.signal} ` +
    `${run.seconds.toFixed(1)}s peakRSS=${mb(run.peak.rssKb / 1024)} shm+${mb(run.peak.shmMb)} tmp+${mb(run.peak.tmpMb)}`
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
  main().then(
    (code) => process.exit(code),
    (error) => {
      console.error(`[run-browser-test] ${error.message}`)
      process.exit(2)
    },
  )
}
