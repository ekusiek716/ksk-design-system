// 日付・時刻の部品の「サーバーとブラウザで時刻帯が違うときの hydration」検査（#956）。
// scripts/test-packed-web-consumer.mjs から呼ぶ。pack した DS を入れた consumer の中で、
//   境界の時刻（日本時間の 0:30 など）× サーバーの時刻帯（UTC / Asia/Tokyo）
// ごとに Node で SSR し、Chromium（Asia/Tokyo・時刻固定）で hydrate して食い違いを数える。
//
// 期待:
//   通常の case ........ どの組み合わせでも食い違わない
//   exception の case ... サーバーとブラウザの時刻帯が同じなら食い違わない。違う（UTC）ときは食い違う。
//                         食い違うあいだは test/known-exceptions.json の hydration 区分に登録が要る。
//                         直って食い違わなくなったら、登録が使われていないとして失敗する（台帳から消す）。
//   control の case ..... サーバーとブラウザの時刻帯が違うときだけ必ず食い違う。検査が時刻帯のずれを
//                         本当に拾えていることの確認（拾えないなら検査が飾りになっている）
import { copyFileSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import assert from "node:assert/strict"
import { loadKnownExceptions, validateSection } from "./known-exceptions.mjs"

const RENDER_SCRIPT = `import React from 'react';
import { renderToString } from 'react-dom/server';
if (typeof window !== 'undefined' || typeof document !== 'undefined') throw new Error('SSR requires real Node without DOM');
// サーバーが描く時刻を固定する（引数なしの new Date() と Date.now() だけ）
const fixed = Date.parse(process.env.KSK_NOW);
const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...args) { if (args.length === 0) super(fixed); else super(...args); }
  static now() { return fixed; }
};
const { CASES } = await import('./src/consumer-hydration-dates.mjs');
const html = {};
for (const c of CASES) html[c.name] = renderToString(c.make(process.env.KSK_NOW));
process.stdout.write(JSON.stringify({ meta: CASES.map(({ name, exception, control }) => ({ name, exception: Boolean(exception), control: Boolean(control) })), html }));
`

const MISMATCH = /hydrat|didn't match|did not match|server rendered/i

export async function runDateHydrationChecks({ root, temp, browser, write, viteBuild, vitePreview, viteOptions }) {
  for (const file of ["consumer-hydration-dates.mjs", "consumer-hydration-dates-client.mjs"]) {
    copyFileSync(join(root, "scripts/fixtures", file), join(temp, "src", file))
  }
  // 時刻と時刻帯の定数は fixture の側が正本。DS を読み込める consumer の中から取り出す。
  write("render-dates.mjs", RENDER_SCRIPT)
  write("meta-dates.mjs", `import { BOUNDARIES, SERVER_TIME_ZONES, CLIENT_TIME_ZONE, HYDRATION_DELAY_MS } from './src/consumer-hydration-dates.mjs';\nprocess.stdout.write(JSON.stringify({ BOUNDARIES, SERVER_TIME_ZONES, CLIENT_TIME_ZONE, HYDRATION_DELAY_MS }));\n`)
  const metaRun = spawnSync(process.execPath, ["meta-dates.mjs"], { cwd: temp, encoding: "utf8" })
  assert.equal(metaRun.status, 0, `date fixture failed to load: ${metaRun.error ?? metaRun.stderr}`)
  const { BOUNDARIES, SERVER_TIME_ZONES, CLIENT_TIME_ZONE, HYDRATION_DELAY_MS } = JSON.parse(metaRun.stdout)

  const renderOnServer = (timeZone, now) => {
    const run = spawnSync(process.execPath, ["render-dates.mjs"], { cwd: temp, encoding: "utf8", env: { ...process.env, TZ: timeZone, KSK_NOW: now } })
    assert.equal(run.status, 0, `date SSR failed (TZ=${timeZone}): ${run.error ?? run.stderr}`)
    assert.equal(run.stderr, "", `date SSR must not emit warnings (TZ=${timeZone})`)
    return JSON.parse(run.stdout)
  }

  // ブラウザ側は開発用ビルドで hydrate する。本番ビルドの React は属性の食い違いを黙って見逃すため、
  // 警告まで出る開発用で検査する。
  write("dates.html", `<!doctype html><html lang="ja"><head><meta charset="utf-8"><link rel="icon" href="data:,"></head><body><div id="root"></div><script type="module" src="/src/consumer-hydration-dates-client.mjs"></script></body></html>`)
  const datesBuild = { build: { outDir: "dist-dates", rollupOptions: { input: join(temp, "dates.html") } }, define: { "process.env.NODE_ENV": JSON.stringify("development") } }
  await viteBuild({ ...viteOptions(), ...datesBuild })
  const template = readFileSync(join(temp, "dist-dates/dates.html"), "utf8")
  assert.ok(template.includes('<div id="root"></div>'), "built dates.html must keep the empty root")
  const script = readFileSync(join(temp, "dist-dates", /src="\/(assets\/[^"]+\.js)"/.exec(template)?.[1] ?? "missing.js"), "utf8")
  assert.match(script, /A tree hydrated but some attributes/, "the dates client must be a development React build (prod hides attribute mismatches)")

  const server = await vitePreview({ root: temp, configFile: false, logLevel: "warn", build: { outDir: "dist-dates" }, preview: { host: "127.0.0.1", port: 0, strictPort: true } })
  const results = []
  const observedExceptionMismatch = new Map()
  let metaCases
  try {
    const address = server.httpServer.address()
    assert.ok(address && typeof address !== "string")
    const base = `http://127.0.0.1:${address.port}`
    for (const [boundaryName, now] of Object.entries(BOUNDARIES)) {
      const context = await browser.newContext({ locale: "ja-JP", timezoneId: CLIENT_TIME_ZONE })
      try {
        for (const serverTimeZone of SERVER_TIME_ZONES) {
          const { meta, html } = renderOnServer(serverTimeZone, now)
          metaCases = meta
          for (const spec of meta) {
            const page = await context.newPage()
            const diagnostics = []
            page.on("pageerror", (error) => diagnostics.push(`pageerror: ${error}`))
            page.on("console", (message) => { if (["warning", "error"].includes(message.type())) diagnostics.push(message.text()) })
            await page.clock.setFixedTime(Date.parse(now) + HYDRATION_DELAY_MS)
            await page.route("**/dates.html*", (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body: template.replace('<div id="root"></div>', `<div id="root">${html[spec.name]}</div>`) }))
            await page.goto(`${base}/dates.html?case=${encodeURIComponent(spec.name)}&iso=${encodeURIComponent(now)}`)
            await page.waitForFunction(() => window.__hydrated === true)
            const recoverable = await page.evaluate(() => window.__recoverable)
            const mismatched = recoverable.length > 0 || diagnostics.some((text) => MISMATCH.test(text))
            const sameZone = serverTimeZone === CLIENT_TIME_ZONE
            const where = `${spec.name} / ${boundaryName} / サーバー ${serverTimeZone} → ブラウザ ${CLIENT_TIME_ZONE}`
            assert.deepEqual(diagnostics.filter((text) => text.startsWith("pageerror")), [], `${where}: page error`)
            if (spec.control) {
              assert.equal(mismatched, !sameZone, `${where}: control must mismatch exactly when the time zones differ (the check would be blind otherwise)`)
            } else if (spec.exception) {
              if (sameZone) assert.equal(mismatched, false, `${where}: a known exception must not mismatch in the same time zone\n${[...recoverable, ...diagnostics].join("\n")}`)
              else observedExceptionMismatch.set(spec.name, (observedExceptionMismatch.get(spec.name) ?? false) || mismatched)
            } else {
              assert.equal(mismatched, false, `${where}: hydration mismatch\n${[...recoverable, ...diagnostics].join("\n")}`)
              assert.deepEqual(diagnostics, [], `${where}: unexpected console warnings/errors`)
            }
            results.push({ where, mismatched })
            await page.close()
          }
        }
      } finally { await context.close() }
    }
  } finally { await server.close() }

  // 台帳との突き合わせ（exception の case ⇔ test/known-exceptions.json の hydration 区分）
  const ledger = loadKnownExceptions(root).hydration
  const ledgerErrors = validateSection("hydration", ledger)
  assert.deepEqual(ledgerErrors, [], `test/known-exceptions.json hydration: ${ledgerErrors.join("; ")}`)
  const exceptionNames = metaCases.filter((c) => c.exception).map((c) => c.name)
  for (const name of exceptionNames) assert.ok(ledger.some((entry) => entry.target === name), `${name}: 食い違うので test/known-exceptions.json の hydration 区分に登録してください（理由・issue・見直し期限が要ります）`)
  for (const entry of ledger) assert.ok(exceptionNames.includes(entry.target), `hydration 台帳の「${entry.target}」に対応する exception の case がありません。消してください`)
  for (const name of exceptionNames) assert.ok(observedExceptionMismatch.get(name), `${name}: もう食い違いません。test/known-exceptions.json の hydration 区分から消し、fixture の exception を外してください`)
  return { runs: results.length, mismatches: results.filter((r) => r.mismatched).length, exceptions: exceptionNames.length }
}
