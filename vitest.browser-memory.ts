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
