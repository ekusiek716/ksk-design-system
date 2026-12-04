/**
 * product theme override API（issue #364）の**非破壊性**を固定する。
 *
 * Button / Input / Textarea / SelectTrigger / Card の内寸を固定 Tailwind クラス
 * （`h-10` / `px-4` / `rounded-lg` …）から公開 CSS 変数（`--Control-*` /
 * `--Field-*` / `--Product-Card-*`）参照へ移した。変数を上書きしない限り
 * **1px も変わってはいけない**のがこの変更の絶対条件なので、
 *
 *   1. origin/main（v1.57.0）が出していた固定クラスの実寸
 *   2. src/styles/product-theme.css が宣言する既定値
 *
 * を Tailwind v4 に実際にコンパイルさせて突き合わせる。クラス名の目視ではなく
 * **生成 CSS の数値**で比較するので、`--spacing` スケールの解釈違いや
 * arbitrary value の記法ミスもここで落ちる。
 *
 * 併せて、各コンポーネントが実際にトークン参照クラスを出力していること
 * （＝配線が外れていないこと）も固定する。
 */
import { describe, expect, it, beforeAll } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { createRequire } from "node:module"

const ROOT = process.cwd()
const PX_PER_REM = 16

/** src/styles/product-theme.css が :root に宣言する既定値（変数名 → 値の文字列） */
function productThemeDefaults(): Map<string, string> {
  const css = readFileSync(join(ROOT, "src/styles/product-theme.css"), "utf8")
  const map = new Map<string, string>()
  for (const match of css.matchAll(/^\s*(--[A-Za-z0-9-]+)\s*:\s*([^;]+);/gm)) {
    map.set(match[1], match[2].trim())
  }
  return map
}

let build: (candidates: string[]) => string

beforeAll(async () => {
  const { compile } = await import("tailwindcss")
  const compiled = await compile(`@import "tailwindcss";`, {
    base: ROOT,
    loadStylesheet: async (id: string, base: string) => {
      const require = createRequire(`${base}/`)
      const path = require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id)
      return { path, base, content: readFileSync(path, "utf8") }
    },
  })
  build = (candidates) => compiled.build(candidates)
})

/**
 * 1 クラスをコンパイルし、指定プロパティの宣言値を取り出す。
 *
 * Tailwind の compiler は build() の候補を**累積**するため、CSS 全体から
 * 最初の宣言を拾うと過去の候補にヒットする。セレクタを厳密に一致させること。
 */
/** 候補名 → Tailwind が出力するセレクタ文字列（`px-2.5` → `px-2\.5`） */
function cssSelector(candidate: string): string {
  return candidate.replace(/[[\]().,:/*#%!]/g, (char) => `\\${char}`)
}

/** 任意の文字列を正規表現リテラルとして扱えるようにする */
function escapeRegExp(source: string): string {
  return source.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function declaration(candidate: string, property: string): string {
  const css = build([candidate])
  const rule = css.match(
    new RegExp(`\\.${escapeRegExp(cssSelector(candidate))}\\s*\\{([^{}]*)\\}`),
  )
  if (!rule) throw new Error(`${candidate} のルールが生成されませんでした:\n${css}`)
  const decl = rule[1].match(new RegExp(`(?:^|;|\\s)${property}:\\s*([^;]+);`))
  if (!decl) throw new Error(`${candidate} に ${property} 宣言がありません: ${rule[1]}`)
  return decl[1].trim()
}

const defaults = productThemeDefaults()

/**
 * 宣言値を px に解決する。
 * - `calc(var(--spacing) * N)` … Tailwind v4 の既定 --spacing = 0.25rem
 * - `var(--Token)` … product-theme.css の既定値
 * - `var(--radius-lg)` … Tailwind v4 の既定 0.5rem
 * - `calc(infinity * 1px)` … ピル（実質無限大）
 */
function toPx(value: string): number {
  const trimmed = value.trim()

  if (/^calc\(\s*infinity\s*\*\s*1px\s*\)$/.test(trimmed)) return Number.POSITIVE_INFINITY

  const spacing = trimmed.match(/^calc\(\s*var\(--spacing\)\s*\*\s*([\d.]+)\s*\)$/)
  if (spacing) return Number(spacing[1]) * 0.25 * PX_PER_REM

  if (trimmed === "var(--radius-lg)") return 0.5 * PX_PER_REM

  // `gap-1` は乗数 1 のとき calc() を挟まず var(--spacing) だけを出す
  if (trimmed === "var(--spacing)") return 0.25 * PX_PER_REM

  const token = trimmed.match(/^var\((--[A-Za-z0-9-]+)\)$/)
  if (token) {
    const resolved = defaults.get(token[1])
    if (!resolved) throw new Error(`${token[1]} が product-theme.css に宣言されていません`)
    return toPx(resolved)
  }

  const rem = trimmed.match(/^(-?[\d.]+)rem$/)
  if (rem) return Number(rem[1]) * PX_PER_REM

  const px = trimmed.match(/^(-?[\d.]+)px$/)
  if (px) return Number(px[1])

  throw new Error(`px に解決できない値です: ${value}`)
}

/**
 * origin/main（v1.57.0）の固定クラス → 現行のトークン参照クラス。
 * 左右が同じ実寸を出すことが「product theme を上書きしなければ見た目が変わらない」
 * の機械的な証明になる。
 */
const EQUIVALENTS: Array<[baseline: string, tokenized: string, property: string]> = [
  // ─── Button: 高さ ───
  ["h-6", "h-[var(--Control-Height-Xs)]", "height"],
  ["h-8", "h-[var(--Control-Height-Sm)]", "height"],
  ["h-10", "h-[var(--Control-Height-Md)]", "height"],
  ["h-12", "h-[var(--Control-Height-Lg)]", "height"],
  ["h-14", "h-[var(--Control-Height-Xl)]", "height"],
  ["min-h-14", "min-h-[var(--Control-Height-Xl)]", "min-height"],
  // ─── Button: 横 padding ───
  ["px-2", "px-[var(--Control-Padding-X-Xs)]", "padding-inline"],
  ["px-3", "px-[var(--Control-Padding-X-Sm)]", "padding-inline"],
  ["px-4", "px-[var(--Control-Padding-X-Md)]", "padding-inline"],
  ["px-6", "px-[var(--Control-Padding-X-Lg)]", "padding-inline"],
  ["px-8", "px-[var(--Control-Padding-X-Xl)]", "padding-inline"],
  // ─── Button: gap / icon サイズ ───
  ["gap-2", "gap-[var(--Control-Gap)]", "gap"],
  ["size-8", "size-[var(--Control-Height-Sm)]", "height"],
  ["size-10", "size-[var(--Control-Height-Md)]", "height"],
  ["size-12", "size-[var(--Control-Height-Lg)]", "height"],
  ["size-8", "size-[var(--Control-Height-Sm)]", "width"],
  // ─── Field: 高さ ───
  ["h-9", "h-[var(--Field-Height-Sm)]", "height"],
  ["h-12", "h-[var(--Field-Height-Md)]", "height"],
  ["h-14", "h-[var(--Field-Height-Lg)]", "height"],
  ["min-h-[80px]", "min-h-[var(--Field-Min-Height)]", "min-height"],
  // ─── Field: padding ───
  ["px-2.5", "px-[var(--Field-Padding-X-Sm)]", "padding-inline"],
  ["px-3", "px-[var(--Field-Padding-X-Md)]", "padding-inline"],
  ["px-4", "px-[var(--Field-Padding-X-Lg)]", "padding-inline"],
  ["py-2", "py-[var(--Field-Padding-Y)]", "padding-block"],
  // ─── Field: 角丸 ───
  ["rounded-lg", "rounded-[var(--Field-Radius)]", "border-radius"],
  // ─── Card ───
  ["p-6", "p-[var(--Product-Card-Padding)]", "padding"],
  ["gap-6", "gap-[var(--Product-Card-Gap)]", "gap"],
  // ─── Tabs（issue #364 追補）───
  ["h-10", "h-[var(--Control-Height-Md)]", "height"],
  ["px-3", "px-[var(--Control-Padding-X-Sm)]", "padding-inline"],
  ["px-4", "px-[var(--Control-Padding-X-Md)]", "padding-inline"],
  ["rounded-lg", "rounded-[var(--Field-Radius)]", "border-radius"],
  // ─── AdminShell（issue #364 追補）───
  ["py-6", "py-[var(--Product-Page-Padding-Y)]", "padding-block"],
  // ─── BottomTabBar / MobileTabBar（issue #471）───
  ["min-h-[66px]", "min-h-[var(--Nav-Pill-Min-Height)]", "min-height"],
  ["px-2", "px-[var(--Nav-Pill-Padding-X)]", "padding-inline"],
  ["py-2", "py-[var(--Nav-Pill-Padding-Y)]", "padding-block"],
  ["gap-1", "gap-[var(--Nav-Pill-Gap)]", "gap"],
  ["gap-0.5", "gap-[var(--Nav-Item-Gap)]", "gap"],
  // ─── Toast viewport（issue #503）───
  ["bottom-4", "bottom-[var(--Toast-Viewport-Offset-Bottom)]", "bottom"],
  // ─── Toast viewport 左右・最大幅（issue #691）───
  ["left-4", "left-[var(--Toast-Viewport-Offset-X)]", "left"],
  ["right-4", "right-[var(--Toast-Viewport-Offset-X)]", "right"],
]

describe("product theme の既定値は origin/main の固定クラスと同一実寸 (issue #364)", () => {
  it.each(EQUIVALENTS)("%s と %s の %s が一致する", (baseline, tokenized, property) => {
    expect(toPx(declaration(tokenized, property))).toBe(toPx(declaration(baseline, property)))
  })

  it("Button の角丸はピルのまま（rounded-full と --Control-Radius はどちらも実質無限大）", () => {
    // `calc(infinity * 1px)` と `9999px` は数値としては別だが、どの Control 高さ
    // （最大 56px）でも border-radius は高さの半分にクランプされるため描画は同一。
    expect(toPx(declaration("rounded-full", "border-radius"))).toBeGreaterThanOrEqual(9999)
    expect(toPx(declaration("rounded-[var(--Control-Radius)]", "border-radius"))).toBeGreaterThanOrEqual(
      9999,
    )
  })

  it("Chip のピル角丸も rounded-full 相当（rounded-full と --Chip-Radius はどちらも実質無限大）", () => {
    expect(toPx(declaration("rounded-full", "border-radius"))).toBeGreaterThanOrEqual(9999)
    expect(toPx(declaration("rounded-[var(--Chip-Radius)]", "border-radius"))).toBeGreaterThanOrEqual(9999)
  })

  it("BottomTabBar の 44px 下限つき寸法は既定値（44px 以上）を素通しする（issue #471）", () => {
    // `max(2.75rem, var(--Nav-*))` は toPx が解けないので、既定値が下限
    // （44px）以上であること＝旧固定クラスと同一実寸になることを直接見る。
    expect(toPx(defaults.get("--Nav-Item-Min-Height")!)).toBe(toPx(declaration("min-h-11", "min-height")))
    expect(toPx(defaults.get("--Nav-Center-Action-Size")!)).toBe(toPx(declaration("size-12", "height")))
    expect(toPx(defaults.get("--Nav-Item-Min-Height")!)).toBeGreaterThanOrEqual(44)
    expect(toPx(defaults.get("--Nav-Center-Action-Size")!)).toBeGreaterThanOrEqual(44)
  })

  it("中央アクションの角丸はピルのまま（rounded-full と --Nav-Center-Action-Radius）", () => {
    expect(
      toPx(declaration("rounded-[var(--Nav-Center-Action-Radius)]", "border-radius")),
    ).toBeGreaterThanOrEqual(9999)
  })

  it("Tabs の pill 高さ（44px）は Control スケールの外に固定してある", () => {
    // 40px(Md) / 48px(Lg) のどちらとも一致しないため、Chip の縦タッチターゲットと
    // 同じ理由で固定値のまま据え置いている（issue #364 追補）。
    expect(toPx(declaration("h-11", "height"))).toBe(44)
  })
})

describe("公開変数の配線", () => {
  it("Button の size バリアントが Control 変数を参照する", async () => {
    const { buttonVariants } = await import("../src/lib/server-variants/button-variants")
    expect(buttonVariants({ size: "default" })).toContain("h-[var(--Control-Height-Md)]")
    expect(buttonVariants({ size: "default" })).toContain("px-[var(--Control-Padding-X-Md)]")
    expect(buttonVariants({ size: "icon" })).toContain("size-[var(--Control-Height-Md)]")
    expect(buttonVariants({})).toContain("gap-[var(--Control-Gap)]")
    expect(buttonVariants({ variant: "default" })).toContain("rounded-[var(--Control-Radius)]")
  })

  it("Tabs の default variant が Control / Field 変数を参照する", async () => {
    // pill の class は PillToggle semantics="radio" と共有する定数へ出した（issue #741）ので両方を読む
    const source =
      readFileSync(join(ROOT, "src/components/ui/tabs.tsx"), "utf8") +
      readFileSync(join(ROOT, "src/lib/pill-segment-classes.ts"), "utf8")
    expect(source).toContain("h-[var(--Control-Height-Md)]")
    expect(source).toContain("rounded-[var(--Field-Radius)]")
    expect(source).toContain("px-[var(--Control-Padding-X-Sm)]")
    expect(source).toContain("px-[var(--Control-Padding-X-Md)]")
    expect(source).toContain("rounded-[var(--Control-Radius)]")
  })

  it("Chip のピル角丸が --Chip-Radius を参照する", async () => {
    const { chipVariants } = await import("../src/components/patterns/chip")
    expect(chipVariants({ shape: "pill" })).toContain("rounded-[var(--Chip-Radius)]")
    expect(chipVariants({ shape: "square" })).toContain("rounded-sm")
  })

  it("AdminShell の本文 padding が --Product-Page-Padding-Y を参照する", async () => {
    const source = readFileSync(join(ROOT, "src/components/patterns/shells/admin-shell.tsx"), "utf8")
    expect(source).toContain("py-[var(--Product-Page-Padding-Y)]")
  })

  it("Toast viewport の最大幅の既定は従来の sm:max-w-sm（--container-sm = 24rem）と同値（issue #691）", () => {
    // max-w-sm は preset-core の @theme（--container-sm: 24rem）で解決されるため toPx の対象外。値を直接見る。
    expect(toPx(defaults.get("--Toast-Viewport-Max-Width")!)).toBe(384)
    const core = readFileSync(join(ROOT, "src/preset-core.css"), "utf8")
    expect(core).toMatch(/--container-sm:\s*24rem/)
  })

  it("Toast の viewport が --Toast-Viewport-Offset-Bottom を参照する（issue #503）", () => {
    // 消費側が [data-slot="toast-viewport"] を CSS で直接狙わずに済むための公開シーム。
    // fire-and-forget の auto-mount viewport も同じ ToastViewport を描画するため、
    // ここが固定クラス（bottom-4）へ差し戻ると両経路が同時に閉じる。
    const source = readFileSync(join(ROOT, "src/components/ui/toast.tsx"), "utf8")
    expect(source).toContain("bottom-[var(--Toast-Viewport-Offset-Bottom)]")
    expect(source).not.toContain('"fixed bottom-4')
  })

  it("固定タップ領域（icon-xl = 44px）は product theme から外してある", async () => {
    const { buttonVariants } = await import("../src/lib/server-variants/button-variants")
    // HIG の最小タップ領域なので、product theme で縮められては困る
    expect(buttonVariants({ size: "icon-xl" })).toContain("size-11")
  })

  it("product-theme.css の全変数が contracts の許可リストに載っている", async () => {
    const contract = JSON.parse(
      readFileSync(join(ROOT, "contracts/product-theme-overrides.json"), "utf8"),
    ) as { allowedVariables: Record<string, string[]> }
    const allowed = new Set(Object.values(contract.allowedVariables).flat())
    const missing = [...defaults.keys()].filter((name) => !allowed.has(name))
    expect(missing).toEqual([])
  })

  it("許可リストの Control / Field / Product 変数はすべて既定値を持つ", async () => {
    const contract = JSON.parse(
      readFileSync(join(ROOT, "contracts/product-theme-overrides.json"), "utf8"),
    ) as { allowedVariables: Record<string, string[]> }
    const owned = [
      ...contract.allowedVariables.controlSize,
      ...contract.allowedVariables.fieldSize,
      ...contract.allowedVariables.productSpacing.filter((n) => n.startsWith("--Product-")),
      "--Control-Radius",
      "--Field-Radius",
    ]
    const missing = owned.filter((name) => !defaults.has(name))
    expect(missing).toEqual([])
  })

  it("preset-core.css が product-theme.css を読み込む（消費側の追加設定なしで既定値が効く）", () => {
    const preset = readFileSync(join(ROOT, "src/preset-core.css"), "utf8")
    expect(preset).toContain(`@import "./styles/product-theme.css";`)
  })
})

/**
 * --Product-Type-Scale（issue #371/#372 の逆輸入）と --Product-Type-Unit（issue #870）の
 * 非破壊性を固定する。
 *
 * jsdom は calc() を評価しないため、Tailwind ビルドで実 px を突き合わせる
 * 他のテストとは違い、ここは **typography.css の CSS 文字列の契約**で固定する
 * （実ブラウザでの計算値は __tests__/browser/type-unit-follow-root.test.tsx）:
 *
 *   1. 全 @utility の font-size が
 *      calc(<数> * var(--Product-Type-Unit, 1px) * var(--Product-Type-Scale, 1))
 *      形式であること（他形式に書き換えられていないか）
 *   2. @utility の個数が 17 のまま変わっていないこと
 *   3. <数> が #870 以前の px 値（下の PINNED_PX）と 1 つも違わないこと
 *   4. calc() を手で評価する resolver で、既定（1px・1）なら従来と同一 px、
 *      0.0625rem を root 16px で解くと同一 px、root 32px で解くと 2 倍になること
 */
describe("--Product-Type-Scale / --Product-Type-Unit（issue #371/#372・#870）", () => {
  const typographyCss = readFileSync(join(ROOT, "src/styles/typography.css"), "utf8")
  const utilityBlocks = [...typographyCss.matchAll(/@utility\s+(typo-[a-z0-9-]+)\s*\{([^}]*)\}/g)]

  // typo-on-image だけは text-shadow 専用で font-size を持たない。
  const blocksWithFontSize = utilityBlocks.filter(([, , body]) => /font-size:/.test(body))

  const CALC_RE = /^calc\((\d+) \* var\(--Product-Type-Unit, 1px\) \* var\(--Product-Type-Scale, 1\)\)$/

  /**
   * #870 以前（origin/main 78cce25）の `calc(<px>px * var(--Product-Type-Scale, 1))` の px 値。
   * 既定の見た目を 1px も変えない約束をここで固定する。値を変える変更はこの表も変えることになり、
   * レビューで既定の見た目が変わることに気付ける。
   */
  const PINNED_PX: Record<string, number> = {
    "typo-heading-3xl": 28,
    "typo-heading-2xl": 24,
    "typo-heading-xl": 21,
    "typo-heading-lg": 18,
    "typo-heading-md": 16,
    "typo-heading-sm": 14,
    "typo-body-lg": 18,
    "typo-body-md": 16,
    "typo-body-sm": 14,
    "typo-body-xs": 12,
    "typo-label-lg": 16,
    "typo-label-md": 14,
    "typo-label-sm": 12,
    "typo-label-xs": 10,
    "typo-display-xl": 48,
    "typo-display-lg": 36,
    "typo-caption": 11,
  }

  it("@utility の個数が 18（うち font-size を持つのは 17）のまま変わっていない", () => {
    expect(utilityBlocks.length).toBe(18)
    expect(blocksWithFontSize.length).toBe(17)
  })

  it("全 typo-* の font-size が calc(<数> * var(--Product-Type-Unit, 1px) * var(--Product-Type-Scale, 1)) 形式", () => {
    for (const [, name, body] of blocksWithFontSize) {
      const decl = body.match(/font-size:\s*([^;]+);/)
      expect(decl, `${name} に font-size 宣言がありません`).not.toBeNull()
      expect(decl![1].trim(), `${name} の font-size が calc() 形式ではありません`).toMatch(CALC_RE)
    }
  })

  it("--Product-Type-Scale の既定値が product-theme.css で 1 に宣言されている", () => {
    expect(defaults.get("--Product-Type-Scale")).toBe("1")
  })

  it("--Product-Type-Unit の既定値が product-theme.css で 1px に宣言されている（既定の見た目を変えない）", () => {
    expect(defaults.get("--Product-Type-Unit")).toBe("1px")
  })

  /** `1px` / `0.0625rem` を px に解く（rem は root の font-size で解く） */
  function unitToPx(unit: string, rootPx: number): number {
    const m = unit.match(/^([\d.]+)(px|rem)$/)
    if (!m) throw new Error(`未対応の単位: ${unit}`)
    return m[2] === "px" ? Number(m[1]) : Number(m[1]) * rootPx
  }

  /** calc(<数> * var(--Product-Type-Unit, 1px) * var(--Product-Type-Scale, 1)) を手で評価する（jsdom 代替） */
  function resolveFontSizePx(
    utilityName: string,
    { scale = 1, unit = "1px", rootPx = 16 }: { scale?: number; unit?: string; rootPx?: number } = {},
  ): number {
    const block = utilityBlocks.find(([, name]) => name === utilityName)
    if (!block) throw new Error(`${utilityName} が見つかりません`)
    const decl = block[2].match(/font-size:\s*([^;]+);/)
    const m = decl?.[1].trim().match(CALC_RE)
    if (!m) throw new Error(`${utilityName} の font-size を解決できません`)
    return Number(m[1]) * unitToPx(unit, rootPx) * scale
  }

  it("既定（Unit 1px・Scale 1）の計算値が #870 以前の px と全 typo-* で一致する", () => {
    const actual = Object.fromEntries(blocksWithFontSize.map(([, name]) => [name, resolveFontSizePx(name)]))
    expect(actual).toEqual(PINNED_PX)
  })

  it("既定の Unit は root の文字サイズを 200% にしても変わらない（px 指定のまま）", () => {
    expect(resolveFontSizePx("typo-body-md", { rootPx: 32 })).toBe(16)
  })

  it("Unit 0.0625rem を有効にしても root 16px なら全 typo-* の計算値が既定と同じ", () => {
    const actual = Object.fromEntries(
      blocksWithFontSize.map(([, name]) => [name, resolveFontSizePx(name, { unit: "0.0625rem", rootPx: 16 })]),
    )
    expect(actual).toEqual(PINNED_PX)
  })

  it("Unit 0.0625rem を有効にして root 200%（32px）なら全 typo-* が 2 倍になる", () => {
    for (const [name, px] of Object.entries(PINNED_PX)) {
      expect(resolveFontSizePx(name, { unit: "0.0625rem", rootPx: 32 }), name).toBe(px * 2)
    }
  })

  it("Unit 0.0625rem と Scale 1.25 は掛け合わさる（root 32px で typo-heading-3xl は 70px）", () => {
    expect(resolveFontSizePx("typo-heading-3xl", { unit: "0.0625rem", rootPx: 32, scale: 1.25 })).toBe(70)
  })

  it("--Product-Type-Scale 未指定（既定 1）なら typo-heading-3xl は 28px のまま", () => {
    expect(resolveFontSizePx("typo-heading-3xl")).toBe(28)
  })

  it("--Product-Type-Scale: 1.25 を当てると typo-heading-3xl は 35px になる", () => {
    expect(resolveFontSizePx("typo-heading-3xl", { scale: 1.25 })).toBe(35)
  })

  it("--Product-Type-Scale / --Product-Type-Unit が contracts の許可リストに載っている", () => {
    const contract = JSON.parse(
      readFileSync(join(ROOT, "contracts/product-theme-overrides.json"), "utf8"),
    ) as { allowedVariables: Record<string, string[]> }
    expect(contract.allowedVariables.productTypography).toEqual(["--Product-Type-Scale", "--Product-Type-Unit"])
  })
})
