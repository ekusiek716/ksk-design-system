import { defineConfig } from "vitest/config"
import path from "node:path"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { playwright } from "@vitest/browser-playwright"
import { chromiumLaunchOptions, gcSetupFiles } from "./vitest.browser-memory"

const browserName = (process.env.KSK_BROWSER ?? "chromium") as "chromium" | "webkit"

/**
 * WebKit（Safari 系）でも回すファイル（`npm run test:browser:webkit`）。
 * この設定のテストの多くは CDP（chromium だけの仕組み）で強制配色・安全域などを再現するので、
 * WebKit では CDP を使わず、WebKit で動きが違ったことのある部品のファイルだけを回す。
 * - カレンダー・日付の欄: WebKit は focus() の送りを次のレイアウトまで遅らせ、ポインタで開いたときだけ
 *   日の並びを送っていた（#1082）。文字を大きくしたときの幅（#1080）も WebKit で確かめた
 */
const webkitFiles = [
  "__tests__/browser/calendar-large-text-fit.test.tsx",
  "__tests__/browser/date-picker-clear-hit-area.test.tsx",
  "__tests__/browser/date-picker-modal-focus.test.tsx",
  "__tests__/browser/date-picker-pointer-open-scroll.test.tsx",
]

/**
 * 強制配色（forced-colors / Windows ハイコントラスト等）モードでの
 * フォーカス表示を実ブラウザで検証する Vitest 設定（issue #620）。
 *
 * interaction / a11y の既存 browser mode 設定（vitest.storybook.config.ts /
 * vitest.a11y.config.ts）は `@storybook/addon-vitest` の storybookTest プラグインで
 * ストーリーからテストを自動生成する専用設定のため、任意の `.test.tsx` を
 * 直接書けない。本設定は Storybook を介さず、CDP (`cdp()`) で
 * `Emulation.setEmulatedMedia` を叩いて forced-colors を有効化し、
 * 実際の computed style（outline）を検証する軽量な browser mode 設定として分離した。
 *
 * 同じ `__tests__/browser/` には、部品の寸法・位置を実ブラウザで固定する
 * `layout-geometry.test.tsx`（画面幅 390 / 960px・敵対的な親・prefers-reduced-motion）も
 * 置いており、この設定でまとめて実行される。
 *
 * native 部品（src/native）の実寸も同じ設定で測る。react-native は Storybook と同じく
 * react-native-web に差し替える（例: `native-quick-action-grid-columns.test.tsx`）。
 *
 * 実行: `npm run test:forced-colors`
 * WebKit: `npm run test:browser:webkit`（環境変数 KSK_BROWSER=webkit で切替。回すのは webkitFiles だけ。
 * 初回のみ `npx playwright install webkit`）
 */
export default defineConfig({
  resolve: {
    dedupe: ["react", "react-dom", "react-native-web"],
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "react-native": "react-native-web",
    },
  },
  plugins: [react(), tailwindcss()],
  test: {
    name: "forced-colors",
    include: browserName === "webkit" ? webkitFiles : ["__tests__/browser/**/*.test.tsx"],
    // KSK_BROWSER_GC=1 のときだけ、各テストファイルの開始時に gc を呼ぶ（vitest.browser-memory.ts）
    setupFiles: gcSetupFiles(browserName),
    browser: {
      enabled: true,
      headless: true,
      // desktopPointer: CI（Linux）でも手元と同じく hover できる PC として測る（vitest.browser-memory.ts）
      provider: playwright(chromiumLaunchOptions(browserName, { desktopPointer: true })),
      instances: [{ browser: browserName }],
    },
  },
})
