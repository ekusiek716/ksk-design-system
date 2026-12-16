import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import path from "path"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// native の optional peer。external に置いたうえで、出力でも素の require("…") を残す。
const NATIVE_OPTIONAL_PEERS = ["react-native-svg", "expo-blur", "expo-glass-effect"]

/**
 * サブパス（`react-day-picker/locale` 等）ごと external にする dependencies（issue #828）。
 *
 * - react-hook-form: Context（FormProvider / useFormContext）を持つ。同梱すると consumer の
 *   react-hook-form と別インスタンスになり、DS の <Form> 配下で consumer の
 *   useFormContext() が null を返す・consumer の <FormProvider> 配下で DS の FormLabel 等が
 *   TypeError で落ちる（radix-ui/internal を external にした #504 と同じ理由）。
 * - react-day-picker: 同梱すると元パッケージの sideEffects: false が失われ、Calendar を
 *   使わない consumer にも date-fns・ロケールが届く。配下の date-fns / @date-fns/tz は
 *   react-day-picker 経由で consumer 側に解決させる。
 *
 * どちらも dependencies のままなので consumer の install 手順は変わらない。
 * 同梱の再発は scripts/check-published-deps.mjs が `//#region node_modules/<dep>/` で検出する。
 */
const EXTERNAL_DEPENDENCIES_WITH_SUBPATHS = ["react-hook-form", "react-day-picker"]

const EXTERNAL_IDS = new Set([
  "react",
  "react-dom",
  "react-dom/client",
  "react/jsx-runtime",
  "react-native",
  "iconsax-reactjs",
  "lucide-react",
  "class-variance-authority",
  "clsx",
  "tailwind-merge",
  "radix-ui",
  // FocusScope（radix-ui/internal）は Radix のフォーカススコープ・スタックを
  // 共有する必要があるため必ず external に置く。バンドルすると DS 側と
  // Dialog 側で別インスタンスになり、入れ子時の pause/resume が壊れる（#504）。
  "radix-ui/internal",
  "@radix-ui/react-slot",
  // native の optional peer は external に置く。external に無いと Vite が
  // 「必ず例外を投げるスタブ」へ差し替えてしまい、利用側が実際に
  // インストールしていても require が失敗する（#540/#559 の SVG 描画が
  // どの consumer でも動かず、常にフォールバック描画になっていた）。
  ...NATIVE_OPTIONAL_PEERS,
])

/** lib ビルドで bundle せず bare import として残すモジュールか */
export function isLibExternal(id: string): boolean {
  if (EXTERNAL_IDS.has(id)) return true
  return EXTERNAL_DEPENDENCIES_WITH_SUBPATHS.some((dep) => id === dep || id.startsWith(`${dep}/`))
}

/**
 * ESM 出力では bundler が require("x") を独自の補助関数 n("x") へ書き換える。
 * Metro は素の require 呼び出ししか依存として拾わないため、書き換え後は
 * 利用側に peer が入っていても bundle に含まれず、実行時に unknown module で
 * 致命エラー（dev は赤画面、release はクラッシュ）になる。optional peer に限り
 * 素の require へ戻す。try/catch 内なので Metro は optional 依存として扱い、
 * 未インストールでも bundle は失敗しない。
 */
function keepLiteralOptionalPeerRequire() {
  const pattern = new RegExp(
    `\\b[A-Za-z_$][\\w$]*\\((["'])(${NATIVE_OPTIONAL_PEERS.join("|")})\\1\\)`,
    "g",
  )
  return {
    name: "keep-literal-optional-peer-require",
    renderChunk(code: string) {
      if (!NATIVE_OPTIONAL_PEERS.some((peer) => code.includes(peer))) return null
      const next = code.replace(pattern, (_m, q, peer) => `require(${q}${peer}${q})`)
      return next === code ? null : { code: next, map: null }
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), keepLiteralOptionalPeerRequire()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    lib: {
      // Multi-entry build:
      //   index       → 全コンポーネント（"use client" 付きの Client Module）
      //   class-names → Server-safe な cva variants 集（バナーなし、RSC から import 可）
      entry: {
        index: path.resolve(__dirname, "src/index.ts"),
        "class-names": path.resolve(__dirname, "src/class-names.ts"),
        // native → RN/Expo 向け解決済みトークン（React/DOM 非依存の純データ）。
        native: path.resolve(__dirname, "src/tokens/native/index.ts"),
        // native/ui → RN コンポーネント + ThemeProvider（react / react-native は external）。
        "native/ui": path.resolve(__dirname, "src/native/index.ts"),
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    cssFileName: "styles",
    rollupOptions: {
      // external: ソース内で実際に直接 import している peer のみを列挙。
      // 個別 @radix-ui/react-* パッケージは radix-ui namespace package 経由で
      // 参照する方針に統一済み（v1.37.4 以降）。例外は @radix-ui/react-slot
      // のみで、これは webpack の静的解析が radix-ui の `export * as Slot`
      // 名前空間 re-export を辿れない既知問題を回避するため direct import
      // を維持している（src/components/ui/form.tsx）。
      // 一覧と理由は上の EXTERNAL_IDS / EXTERNAL_DEPENDENCIES_WITH_SUBPATHS（#504 / #828）。
      external: isLibExternal,
      output: {
        // src/lib/server-variants/* に置いた pure cva 定義を独立チャンクに
        // 切り出す。class-names エントリと index エントリの両方から参照される
        // 共通モジュールとして、deterministic な名前で chunk 化することで
        // banner 制御を予測可能にする。
        manualChunks: (id) => {
          if (id.includes("/src/lib/server-variants/")) {
            return "server-variants"
          }
          // さわり心地の土台（ばね・速度など）は index と native/ui の両方から使う純粋な関数。
          // 名前を固定した独立チャンクにして、既存の共通チャンク（prompt-coordinator 等）の名前を変えない
          if (id.includes("/src/lib/motion/")) {
            return "motion"
          }
          return undefined
        },
        // Mark the main bundle as a Client Module so it can be imported
        // from Next.js App Router Server Components without triggering
        // `React.createContext is not a function` (the bundle pulls in Radix
        // primitives that call createContext at module load).
        // class-names / server-variants / motion は React に依存しないので banner を
        // 付けず、RSC から import 可能にする。
        banner: (chunk) => {
          if (
            chunk.name === "class-names" ||
            chunk.name === "server-variants" ||
            chunk.name === "motion" ||
            chunk.name === "native" ||
            chunk.name === "native/ui"
          ) {
            return ""
          }
          return '"use client";'
        },
      },
    },
    outDir: "dist",
    emptyOutDir: true,
    copyPublicDir: false,
  },
})
