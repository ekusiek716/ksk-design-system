import * as React from "react"
import { ComponentDocsPage } from "./docs-page"
import type { Preview } from "@storybook/react-vite"
import { configure } from "storybook/test"
import "../src/index.css"
import "./preview.css"

// play 関数の `findBy*` / `waitFor` / `waitForElementToBeRemoved` が待つ上限（既定は 1000ms）。
// CI の WebKit では、閉じる動き（Dialog / Sheet の退場アニメーション）の完了待ちが 1 秒を
// 超えて落ちることがあり、個別に `{ timeout: 5000 }` を付けて凌いでいた。全体で 5 秒にして、
// 新しい play 関数が同じ型で落ちないようにする。個別の指定は引き続き優先される。
// 待ちを伸ばすだけで、条件が満たされなければ従来どおり失敗する（成功までの時間は変わらない）。
configure({ asyncUtilTimeout: 5000 })

// テーマごとの --Primitive-Brand-* 変数定義
const THEMES: Record<string, Record<string, string>> = {
  default: {
    "--Primitive-Brand-50":  "#EFF6FF",
    "--Primitive-Brand-100": "#DBEAFE",
    "--Primitive-Brand-200": "#BFDBFE",
    "--Primitive-Brand-300": "#93C5FD",
    "--Primitive-Brand-400": "#60A5FA",
    "--Primitive-Brand-500": "#3B82F6",
    "--Primitive-Brand-600": "#2563EB",
    "--Primitive-Brand-700": "#1D4ED8",
    "--Primitive-Brand-800": "#1E40AF",
    "--Primitive-Brand-900": "#1E3A8A",
  },
  blue: {
    "--Primitive-Brand-50":  "#EFF6FF",
    "--Primitive-Brand-100": "#DBEAFE",
    "--Primitive-Brand-200": "#BFDBFE",
    "--Primitive-Brand-300": "#93C5FD",
    "--Primitive-Brand-400": "#60A5FA",
    "--Primitive-Brand-500": "#3B82F6",
    "--Primitive-Brand-600": "#2563EB",
    "--Primitive-Brand-700": "#1D4ED8",
    "--Primitive-Brand-800": "#1E40AF",
    "--Primitive-Brand-900": "#1E3A8A",
  },
  // src/themes/orange.css と同値に保つ（600=#C2410C は白文字 AA 対応済みの値。
  // 旧値 #EA580C は 3.55:1 で未達だった）
  orange: {
    "--Primitive-Brand-50":  "#FFF7ED",
    "--Primitive-Brand-100": "#FFEDD5",
    "--Primitive-Brand-200": "#FED7AA",
    "--Primitive-Brand-300": "#FDBA74",
    "--Primitive-Brand-400": "#FB923C",
    "--Primitive-Brand-500": "#F97316",
    "--Primitive-Brand-600": "#C2410C",
    "--Primitive-Brand-700": "#9A3412",
    "--Primitive-Brand-800": "#7C2D12",
    "--Primitive-Brand-900": "#431407",
  },
  green: {
    "--Primitive-Brand-50":  "#F0FDF4",
    "--Primitive-Brand-100": "#DCFCE7",
    "--Primitive-Brand-200": "#BBF7D0",
    "--Primitive-Brand-300": "#86EFAC",
    "--Primitive-Brand-400": "#4ADE80",
    "--Primitive-Brand-500": "#16A34A",
    "--Primitive-Brand-600": "#15803D",
    "--Primitive-Brand-700": "#166534",
    "--Primitive-Brand-800": "#14532D",
    "--Primitive-Brand-900": "#052E16",
  },
  violet: {
    "--Primitive-Brand-50":  "#F5F3FF",
    "--Primitive-Brand-100": "#EDE9FE",
    "--Primitive-Brand-200": "#DDD6FE",
    "--Primitive-Brand-300": "#C4B5FD",
    "--Primitive-Brand-400": "#A78BFA",
    "--Primitive-Brand-500": "#7C3AED",
    "--Primitive-Brand-600": "#6D28D9",
    "--Primitive-Brand-700": "#5B21B6",
    "--Primitive-Brand-800": "#4C1D95",
    "--Primitive-Brand-900": "#3B0764",
  },
  cobalt: {
    "--Primitive-Brand-50":  "#EEF3FF",
    "--Primitive-Brand-100": "#D9E5FE",
    "--Primitive-Brand-200": "#B3CBFD",
    "--Primitive-Brand-300": "#7FAAFB",
    "--Primitive-Brand-400": "#4398F8",
    "--Primitive-Brand-500": "#2053F5",
    "--Primitive-Brand-600": "#163FF4",
    "--Primitive-Brand-700": "#1234EE",
    "--Primitive-Brand-800": "#0B25A4",
    "--Primitive-Brand-900": "#03155A",
  },
}

function applyTheme(theme: string) {
  const vars = THEMES[theme] ?? THEMES["default"]
  const root = document.documentElement
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value)
  }
}

// ─── Hostile Context（敵対的コンテキスト）───
// DS コンポーネントを「消費側が変な文字色 / 背景を敷いた親」の中に置いて、
// context-independence（文脈非依存）の漏れを炙り出すための診断デコレータ。
// - ink:  実際の消費側を再現（濃い文字色 #1C1A1A）。border は base layer の保険で
//         守られるが、自前で text 色を固定し忘れたコンポーネントは文字/アイコンが黒に化ける。
// - loud: 診断用に毒々しい色。継承漏れがあれば文字/アイコン/枠が即マゼンタ化し、
//         透明な面（bg 未指定のサーフェス）は背景パターンが透けて一目で分かる。
// 漏れていなければ、どのモードでもコンポーネントの見た目は変わらない＝合格。
const HOSTILE: Record<string, React.CSSProperties> = {
  off: {},
  ink: { color: "#1C1A1A" },
  loud: {
    color: "#E5007A",
    background:
      "repeating-linear-gradient(45deg, #FEF9C3, #FEF9C3 12px, #FBCFE8 12px, #FBCFE8 24px)",
  },
}

const preview: Preview = {
  // 全ストーリーで Docs タブを自動生成。
  // 個別ストーリーで opt-out したい場合は story 側で `tags: ['!autodocs']` を指定する。
  tags: ["autodocs"],
  parameters: {
    docs: { page: ComponentDocsPage },
    layout: "fullscreen",
    backgrounds: {
      options: {
        light: { name: "light", value: "#FFFFFF" },
        gray: { name: "gray",  value: "#F7F7F8" }
      }
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },
    // axe-core による機械的 a11y 検査（issue #261）。
    // @storybook/addon-a11y が公開する afterEach フックが、この設定を見て
    // ストーリー描画のたびに axe-core を走らせる。"error" は違反があると
    // テストを fail させる（Storybook 手動閲覧時は A11y パネルへの表示のみで、
    // ブラウザ自体は落ちない）。
    // `npm run test:a11y`（vitest.a11y.config.ts、全ストーリー対象）と
    // `npm run test:interaction`（vitest.storybook.config.ts、
    // tags:["interaction"] のみ）の両方に適用される。
    // 誤検知・意図的なもの（デコレーション目的の装飾要素等）はストーリー単位で
    // `parameters.a11y = { test: "off" }` または `config.rules` で該当ルールのみ
    // 無効化し、理由コメントを残すこと。
    // 無効化した箇所は test/known-exceptions.json の a11y 区分に理由・issue・
    // reviewBy（見直し期限）付きで登録する。未登録・期限切れ・使われていない
    // 登録は npm run check と npm run test:a11y が失敗にする。
    a11y: {
      test: "error",
      // color-contrast も有効（全ストーリー対象）。#261 初回導入時はトークン
      // 債務のため一時無効化していたが、Success-Base/Warning-Base・
      // Text-Caution/Warning・Text-Low-Emphasis の darken（semantic.css）と
      // opacity 減衰の廃止で全違反を解消済み。無効状態（disabled）の見た目
      // デモ等、WCAG 1.4.3 の inactive 例外に該当するストーリーだけ、
      // ストーリー側 parameters.a11y.config.rules で理由コメント付きで除外する。
    },
    options: {
      storySort: {
        order: ["Guides", "Foundation", ["Guidelines", "Showcase", "Gallery", "*"], "Components", "Shells", "*"],
      },
    },
  },
  globalTypes: {
    kskTheme: {
      description: "KSK DS テーマ切替",
      toolbar: {
        title: "Theme",
        icon: "paintbrush",
        items: [
          { value: "default", title: "Default (Blue / 汎用・SaaS)", icon: "circlehollow" },
          { value: "blue",    title: "Blue (BtoB・リクルート)",      icon: "circle" },
          { value: "orange",  title: "Orange (EC・フード)",           icon: "circle" },
          { value: "green",   title: "Green (ヘルスケア・金融)",      icon: "circle" },
          { value: "violet",  title: "Violet (プレミアム・教育)",     icon: "circle" },
          { value: "cobalt",  title: "Cobalt (音楽・エンタメ)",       icon: "circle" },
        ],
        dynamicTitle: true,
      },
    },
    kskDark: {
      description: "ダークモード切替（semantic.css の .dark クラススコープを適用）",
      toolbar: {
        title: "Dark",
        icon: "moon",
        items: [
          { value: "light", title: "Light", icon: "sun" },
          { value: "dark",  title: "Dark",  icon: "moon" },
        ],
        dynamicTitle: true,
      },
    },
    kskHostile: {
      description: "敵対的コンテキスト（文脈非依存の漏れ検出）",
      toolbar: {
        title: "Hostile ctx",
        icon: "alert",
        items: [
          { value: "off",  title: "Off（通常）",                     icon: "circlehollow" },
          { value: "ink",  title: "Ink（濃色テキスト #1C1A1A・実消費側再現）", icon: "contrast" },
          { value: "loud", title: "Loud（毒色＋背景パターン・診断用）",  icon: "flag" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    kskTheme: "default",
    kskDark: "light",
    kskHostile: "off",

    backgrounds: {
      value: "light"
    }
  },
  decorators: [
    // 敵対的コンテキストでラップ（off のときは素通し）
    (Story, context) => {
      const mode = (context.globals.kskHostile as string) || "off"
      if (mode === "off") return Story()
      const style = HOSTILE[mode] ?? HOSTILE.off
      return React.createElement(
        "div",
        { style: { ...style, padding: 24 }, "data-ksk-hostile": mode },
        React.createElement(
          "div",
          { style: { marginBottom: 12, font: "12px/1.4 system-ui, sans-serif", opacity: 0.75 } },
          `⚠ hostile-context: ${mode} — この親の文字色/背景を継承して崩れる要素は context-independence 違反（漏れ）`
        ),
        Story()
      )
    },
    (Story, context) => {
      const theme = (context.globals.kskTheme as string) || "default"
      applyTheme(theme)
      const dark = (context.globals.kskDark as string) === "dark"
      document.documentElement.classList.toggle("dark", dark)
      // backgrounds addon は .dark を知らないため、canvas 背景をダークトークンに追随させる
      // （addon-backgrounds は !important で body 背景を塗るため、同じく !important で上書き）
      if (dark) {
        document.body.style.setProperty("background", "var(--Surface-Primary)", "important")
        document.documentElement.style.setProperty("background", "var(--Surface-Primary)", "important")
      } else {
        document.body.style.removeProperty("background")
        document.documentElement.style.removeProperty("background")
      }
      return Story()
    },
  ],
}

export default preview
