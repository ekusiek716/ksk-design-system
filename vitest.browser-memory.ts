import path from "node:path"

/**
 * ブラウザテスト（vitest browser mode）のメモリ対策を、環境変数 KSK_BROWSER_GC=1 のときだけ有効にする。
 *
 * 背景: 他社の DS で、ブラウザテストが全件通ったあと Chromium の共有メモリが /tmp を使い切り、
 * 45 分以上止まった。Playwright の chromium は既定で `--disable-dev-shm-usage` を付けるため、
 * 共有メモリは /dev/shm ではなく /tmp 側（ルートのファイルシステム）に作られる。
 * このため CI の run-browser-test.mjs の出力（shm+ / tmp+）で、ステップごとの増加量を見て効果を比べる。
 *
 * - `--js-flags=--expose-gc` で chromium の `window.gc()` を使えるようにする
 * - 各テストファイルの開始時に gc を呼ぶ（test/browser-gc-setup.ts）
 *
 * 実測（CI, 2026-12-17, chromium の 1 ステップあたり。いずれも run-browser-test.mjs の出力）:
 *   gc なし 2 回: interaction RSS 約 4.3〜4.6GB・/tmp 側の増加 12.8〜18.9GB、a11y RSS 約 4.8〜5.0GB・/tmp 13.7〜14.7GB
 *   gc あり    : interaction RSS 約 3.5GB・/tmp 132MB、a11y RSS 約 3.7GB・/tmp 100MB
 *   RSS は約 2 割減り、/tmp 側の増加は約 100 分の 1。代わりにステップの所要時間が伸びる
 *   （interaction 41〜59 秒 → 71 秒、a11y 62〜89 秒 → 109 秒。check ジョブ全体では +1 分強）。
 * GitHub のランナーのルート領域の空きは 20GB 前後なので、gc なしの 13〜19GB はあと一歩の水準。
 * 時間と引き換えに、他社で起きた「/tmp を使い切って止まる」側のリスクを下げる目的で常時オンにしている。
 *
 * WebKit は `--js-flags` を受け付けないので対象外（chromium のときだけ渡す）。
 */
export const browserGcEnabled = process.env.KSK_BROWSER_GC === "1"

export function chromiumLaunchOptions(browser: "chromium" | "webkit") {
  if (!browserGcEnabled || browser !== "chromium") return {}
  return { launchOptions: { args: ["--js-flags=--expose-gc"] } }
}

export function gcSetupFiles(browser: "chromium" | "webkit"): string[] {
  if (!browserGcEnabled || browser !== "chromium") return []
  return [path.resolve(__dirname, "./test/browser-gc-setup.ts")]
}
