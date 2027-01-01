#!/usr/bin/env node
// =============================================================
// KSK Design System — コントラスト自動チェック
//
// tokens.json のカラートークンを解決し、主要な「文字 × 背景」ペアが
// WCAG AA を満たすか検査する。CI で a11y 回帰（トークン変更でコントラストが
// 落ちる）を防ぐ。categorical の Bold（文字用）と semantic テキストが対象。
//
// 文字以外（WCAG 1.4.11 Non-text Contrast・3:1）として、入力欄・チェック
// ボックス・ラジオ・スイッチの「枠 / 地」と背景の組も検査する。基準未達で
// 見た目の変更を別判断にしているものは test/known-exceptions.json の contrast
// 区分に期限付きで登録し、ここでは [例外] として通す。登録の無い新しい未達・
// 期限切れ・使われていない登録（直った組や消えた組）は失敗にする。
//
// 実行: node scripts/check-contrast.mjs
// =============================================================
import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"
import { loadDefaultBrandRamp, parseBrandRamp, resolveTokenColor } from "./lib/resolve-token-color.mjs"
import { LEDGER_PATH, loadKnownExceptions, validateSection } from "./lib/known-exceptions.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const tokens = JSON.parse(readFileSync(join(root, "tokens.json"), "utf8"))
const prim = tokens.colors.primitive
const sem = tokens.colors.semantic
const semDark = tokens.colors.semanticDark
// デフォルトテーマの Brand ランプの正本は src/styles/primitive.css
const brandRamp = loadDefaultBrandRamp(root)

// `var(--Primitive-Gray-900)` / `var(--Primitive-White)` / 生 hex を hex に解決
function resolve(val) {
  return resolveTokenColor(val, prim, brandRamp)
}

// 半透明の値（`var(--Primitive-White-Alpha-300)` 等の primitive、または生の `rgba(...)`。
// ダークの状態色の地 Surface-Caution / Success / Warning / Info が後者）を背景 hex に合成した実色。
// 不透明な値はそのまま resolve に回す。
function resolveOver(val, bgHex) {
  const solid = resolve(val)
  if (solid) return solid
  const m = typeof val === "string" && val.match(/^var\(--Primitive-(White|Gray)-Alpha-(\d+)\)$/)
  const rgba = m ? prim[`${m[1].toLowerCase()}-alpha`]?.[m[2]] : val
  const parts = typeof rgba === "string" && rgba.match(/^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/)
  if (!parts || !bgHex) return null
  const alpha = Number(parts[4])
  const bg = [1, 3, 5].map((i) => parseInt(bgHex.slice(i, i + 2), 16))
  return "#" + [1, 2, 3].map((i, k) => Math.round(Number(parts[i]) * alpha + bg[k] * (1 - alpha)).toString(16).padStart(2, "0")).join("")
}

const srgb2lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
function lum(hex) {
  const h = hex.replace("#", "")
  const [r, g, b] = [0, 2, 4].map((i) => srgb2lin(parseInt(h.slice(i, i + 2), 16)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a, b) {
  const L1 = lum(a), L2 = lum(b), hi = Math.max(L1, L2), lo = Math.min(L1, L2)
  return (hi + 0.05) / (lo + 0.05)
}

function readThemeBrandShade(theme, shade) {
  // default テーマの Brand は Blue ランプ（colors.brand alias の参照先）。
  if (theme === "default") return prim.blue[shade]
  const css = readFileSync(join(root, "src/themes", `${theme}.css`), "utf8")
  const match = css.match(new RegExp(`--Primitive-Brand-${shade}:\\s*(#[0-9A-Fa-f]{6})`))
  return match?.[1] ?? null
}

const surface = resolve(sem.surface.primary)        // 白
const surfaceSecondary = resolve(sem.surface.secondary) // 薄灰
const brand = resolve(sem.brand.primary)

// 検査ペア [文字, 背景, ラベル, 閾値]
const pairs = []
const text = sem.text
pairs.push([resolve(text["high-emphasis"]), surface, "Text-High / Surface-Primary", 4.5])
pairs.push([resolve(text["medium-emphasis"]), surface, "Text-Medium / Surface-Primary", 4.5])
pairs.push([resolve(text["low-emphasis"]), surface, "Text-Low / Surface-Primary", 4.5])
pairs.push([resolve(text["accent-primary"]), surface, "Text-Accent / Surface-Primary", 4.5])
pairs.push([resolve(text["high-emphasis"]), surfaceSecondary, "Text-High / Surface-Secondary", 4.5])
// プライマリボタン等のラベル。Brand-Primary=Brand-600 にしたことで白文字が AA(4.5) を満たす。
pairs.push([resolve(text["on-inverse"]), brand, "Text-on-Inverse / Brand-Primary", 4.5])

// テーマごとの Brand-600 も確認する。tokens.json の default 値だけでは、
// theme override による CTA コントラスト低下を検出できない。
// 一覧は src/themes/ から動的に導出する（ハードコードだと新テーマが検証から漏れる）。
const themes = readdirSync(join(root, "src/themes"))
  .filter((f) => f.endsWith(".css") && f !== "default.css")
  .map((f) => f.replace(/\.css$/, ""))
for (const theme of themes) {
  pairs.push([
    resolve(text["on-inverse"]),
    readThemeBrandShade(theme, "600"),
    `Text-on-Inverse / ${theme} Brand-Primary`,
    4.5,
  ])
}

// 状態色・淡いブランド面の「文字 × 面」（Banner / Toast / Tag / StatusActionBadge / Badge subtle /
// Chip accent / SidebarNav 選択行など、面と文字を同じ組で使う部品・issue #830）。light / dark の両方、全テーマで AA。
// ダークで Text-Info / Text-Warning / Text-Accent-Primary / Brand-Primary が 400 だった頃は、Blue-900 / Amber-900 /
// Brand-900 の面の上で 4.07 / 4.01 / 4.07 と AA を割った（ライトだけを見ていて検出できなかった）。
// 淡いブランド面は Brand ランプに依存するので、default 以外は各テーマの Brand ランプで解決し直す。
{
  // 状態色（Info / Warning / Success / Caution）の組は Brand ランプに依存しないので、置かれる面へ
  // 合成して測る下の「状態色の地の上の文字」で検査する（ダークの地は半透明で、ここの resolve では解決できない）。
  const toneOnSurface = [
    ["Text-Accent-Primary", "text", "accent-primary", "Surface-Accent-Primary-Light", "surface", "accent-primary-light"],
    ["Text-Accent-Primary", "text", "accent-primary", "Brand-Ultra-Light", "brand", "ultra-light"],
    ["Text-Accent-Primary", "text", "accent-primary", "Active-Secondary-Button（Native ShareButtons の押下）", "active", "secondary-button", "darkOnly"],
    ["Text-Accent-Primary", "text", "accent-primary", "Hover-Secondary-Button（Chip accent の hover）", "hover", "secondary-button"],
  ]
  const themeRamps = [["default", brandRamp]]
  for (const theme of themes) {
    themeRamps.push([theme, parseBrandRamp(readFileSync(join(root, "src/themes", `${theme}.css`), "utf8"))])
  }
  for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
    for (const [themeName, ramp] of themeRamps) {
      for (const [fgLabel, fgGroup, fgKey, bgLabel, bgGroup, bgKey, darkOnly] of toneOnSurface) {
        if (darkOnly && mode === "light") continue // light の Active-Secondary-Button は既存の別件（4.24）で、今回の対象外
        pairs.push([
          resolveTokenColor(s[fgGroup][fgKey], prim, ramp),
          resolveTokenColor(s[bgGroup][bgKey], prim, ramp),
          `${mode}: ${fgLabel} / ${bgLabel}（${themeName}）`,
          4.5,
        ])
      }
    }
  }
}

// 状態色の地の上の文字（Banner / Toast / Tag / Badge / StatusActionBadge / SyncStatusBadge / カレンダーの予定 /
// Alert inline-caution・inline-warning / StatCard / ProductCard のタグ / DropdownMenu destructive の focus）。
// ダークの地は半透明（Primitive-400 を薄く重ねる）なので、置かれる面（Surface-Primary / Surface-Secondary）へ
// 合成した実色で測る（Surface-Tertiary も）。White-Alpha の文字（Text-High / Medium / Low）も地へ合成して比べる。light / dark で AA。
// 各部品が実際に載せている文字:
//   - Text-<状態> … 全部品（ラベル・本文・アイコン）
//   - Text-High / Text-Medium / Text-Low … Banner のタイトル、StatCard の値・ラベル・単位・補足
//   - Text-Success / Text-Caution … StatCard（success / caution / info の地）の増減表示
// Tertiary は表の行・入れ子のカード・Accordion の中など、Tag / バッジが載りうる一番明るい面。
const STATUS_PLACEMENTS = [["Surface-Primary", "primary"], ["Surface-Secondary", "secondary"], ["Surface-Tertiary", "tertiary"]]
{
  const cap = (k) => k[0].toUpperCase() + k.slice(1)
  const statusTones = ["info", "success", "warning", "caution"]
  const neutralTexts = [["Text-High", "high-emphasis"], ["Text-Medium", "medium-emphasis"], ["Text-Low", "low-emphasis"]]
  const statCardTones = ["success", "caution", "info"]
  const trendTexts = ["success", "caution"]
  for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
    for (const [placeLabel, placeKey] of STATUS_PLACEMENTS) {
      const place = resolve(s.surface[placeKey])
      for (const tone of statusTones) {
        const bg = resolveOver(s.surface[tone], place)
        const where = `（${placeLabel} の上）`
        pairs.push([resolveOver(s.text[tone], bg), bg, `${mode}: Text-${cap(tone)} / Surface-${cap(tone)}${where}`, 4.5])
        for (const [label, key] of neutralTexts) {
          // Text-Low（白 48%）は dark の地へ合成すると AA を割るので、StatCard の補足ラベルは dark だけ
          // Text-Medium にしている（stat-card.tsx の TREND_LABEL_ON_STATUS・下の実装照合で確かめる）。
          if (mode === "dark" && key === "low-emphasis") continue
          pairs.push([resolveOver(s.text[key], bg), bg, `${mode}: ${label} / Surface-${cap(tone)}${where}`, 4.5])
        }
        // StatCard はカード自体なので、ページ・セクションの面（Primary / Secondary）にだけ置く。
        // Tertiary（表の行・入れ子の面）に置く部品ではないため、増減の組は Tertiary では測らない。
        if (statCardTones.includes(tone) && placeKey !== "tertiary") {
          for (const trend of trendTexts) {
            if (trend === tone) continue
            pairs.push([resolveOver(s.text[trend], bg), bg, `${mode}: StatCard の増減 Text-${cap(trend)} / Surface-${cap(tone)}${where}`, 4.5])
          }
        }
      }
    }
  }
}
// 上の前提を実装と照合する（前提が崩れると、検査が通ったまま実物だけ読めなくなる）。
//   - StatCard の補足ラベルは状態色の地の上で、dark だけ Text-Medium にしている
//   - ページや写真の上に浮く Toast / ProductCard のタグは、半透明の地を Surface-Primary の上に重ねて敷く
const statusSourceGuards = []
{
  const statCard = readFileSync(join(root, "src/components/patterns/stat-card.tsx"), "utf8")
  const trendLabelOk =
    statCard.includes('const TREND_LABEL_ON_STATUS = "text-[var(--Text-Low-Emphasis)] [.dark_&]:text-[var(--Text-Medium-Emphasis)]"') &&
    (statCard.match(/trendLabel: TREND_LABEL_ON_STATUS/g) ?? []).length === 4 &&
    statCard.includes("className={styles.trendLabel}")
  if (!trendLabelOk) {
    statusSourceGuards.push("状態色の地: stat-card.tsx の補足ラベルが success / caution / info / accent の地の上で dark だけ Text-Medium になっていません（dark の Text-Low は地の上で AA 未達。accent は issue #1066）")
  }
  // [ファイル, 下地を敷いた状態色の地の数]
  for (const [path, expected] of [
    ["src/components/ui/toast.tsx", 4],
    ["src/components/patterns/commerce/product-card.tsx", 2],
  ]) {
    const source = readFileSync(join(root, path), "utf8")
    const bare = source.match(/bg-\[var\(--Surface-(Info|Success|Warning|Caution)\)\]/g)
    if (bare) statusSourceGuards.push(`状態色の地: ${path} が ${bare.join(", ")} を下地なしで使っています（dark は半透明なので Surface-Primary の上に重ねる）`)
    const layered = source.match(/bg-\[var\(--Surface-Primary\)\] bg-\[image:linear-gradient\(var\(--Surface-(Info|Success|Warning|Caution)\),var\(--Surface-\1\)\)\]/g) ?? []
    if (layered.length !== expected) statusSourceGuards.push(`状態色の地: ${path} で Surface-Primary の上に重ねた状態色の地が ${layered.length} 件です（想定 ${expected} 件）`)
  }
  const social = readFileSync(join(root, "src/components/ui/social-login-button.tsx"), "utf8")
  if (!social.includes("bg-[var(--Surface-Primary)] hover:bg-[image:linear-gradient(var(--Surface-Success),var(--Surface-Success))]")) {
    statusSourceGuards.push("状態色の地: social-login-button.tsx の LINE の hover が Surface-Primary の上に重なっていません（背景色ごと差し替えると dark で下が透ける）")
  }
}

// 状態色ボタン（Button variant info / warning / success・issue #598）。
// 文字は Text-on-Inverse。背景・hover・active の全段を light / dark の両方で検査する
// （dark は Text-on-Inverse が濃色になるので、背景を濃くする方向だと AA を割る）。
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const fg = resolve(s.text["on-inverse"])
  for (const kind of ["info", "warning", "success"]) {
    pairs.push([fg, resolve(s[kind].base), `${mode}: Text-on-Inverse / ${kind}-Base`, 4.5])
    pairs.push([fg, resolve(s.hover[`${kind}-button`]), `${mode}: Text-on-Inverse / Hover-${kind}-Button`, 4.5])
    pairs.push([fg, resolve(s.active[`${kind}-button`]), `${mode}: Text-on-Inverse / Active-${kind}-Button`, 4.5])
  }
}

// destructive ボタン（Button variant destructive。背景は Caution-Base、文字は
// Text-on-Inverse・issue #618）。hover/active キーは `destructive-button`
// （caution-button ではない）なので info/warning/success とは別ループにする。
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const fg = resolve(s.text["on-inverse"])
  pairs.push([fg, resolve(s.caution.base), `${mode}: Text-on-Inverse / Caution-Base (destructive)`, 4.5])
  pairs.push([fg, resolve(s.hover["destructive-button"]), `${mode}: Text-on-Inverse / Hover-Destructive-Button`, 4.5])
  pairs.push([fg, resolve(s.active["destructive-button"]), `${mode}: Text-on-Inverse / Active-Destructive-Button`, 4.5])
}

// 文字だけの弱いボタン（Button variant ghost-neutral / ghost-destructive / ghost-success・
// issue #664 / #671）。背景は無く Surface-Primary の上に乗る。hover の面（Hover-Ghost-Button /
// Surface-Caution / Surface-Success は淡い単色）は Surface-Primary に合成した実色で、文字も dark の White-Alpha は
// その上に合成して比べる。light / dark の両方で AA。
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const bg = resolve(s.surface.primary)
  const ghostTones = [
    ["ghost-neutral", s.text["medium-emphasis"], s.hover["ghost-button"]],
    ["ghost-destructive", s.text.caution, s.surface.caution],
    ["ghost-success", s.text.success, s.surface.success],
  ]
  for (const [variant, fgVal, hoverVal] of ghostTones) {
    pairs.push([resolveOver(fgVal, bg), bg, `${mode}: Button ${variant} の文字 / Surface-Primary`, 4.5])
    const hoverBg = resolveOver(hoverVal, bg)
    pairs.push([resolveOver(fgVal, hoverBg), hoverBg, `${mode}: Button ${variant} の文字 / hover の面`, 4.5])
  }
}

// 暗色サイドバー（SidebarNav tone="inverse"・issue #680）。面は Surface-Inverse、hover / 選択中は
// Object-on-Inverse を 10% / 15% 重ねた色（Tailwind の /10・/15 = color-mix と同じ線形合成）。
// 文字: 通常 Text-on-Inverse-Secondary、hover / 選択中 Text-on-Inverse。light / dark で AA。
const mixHex = (fgHex, bgHex, alpha) => {
  const f = [1, 3, 5].map((i) => parseInt(fgHex.slice(i, i + 2), 16))
  const b = [1, 3, 5].map((i) => parseInt(bgHex.slice(i, i + 2), 16))
  return "#" + f.map((c, k) => Math.round(c * alpha + b[k] * (1 - alpha)).toString(16).padStart(2, "0")).join("")
}
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const surfaceInverse = resolve(s.surface.inverse)
  const objectOnInverse = resolve(s.object["on-inverse"])
  const hoverBg = mixHex(objectOnInverse, surfaceInverse, 0.1)
  const selectedBg = mixHex(objectOnInverse, surfaceInverse, 0.15)
  const secondaryOn = (bg) => resolveOver(s.text["on-inverse-secondary"], bg)
  pairs.push([secondaryOn(surfaceInverse), surfaceInverse, `${mode}: SidebarNav inverse の文字 / Surface-Inverse`, 4.5])
  pairs.push([resolve(s.text["on-inverse"]), hoverBg, `${mode}: SidebarNav inverse の hover 文字 / hover の面`, 4.5])
  pairs.push([resolve(s.text["on-inverse"]), selectedBg, `${mode}: SidebarNav inverse の選択中の文字 / 選択の面`, 4.5])
}

// ダークでだけ AA を割っていた部品の文字（issue #1066。a11y の axe がライトだけで回っていて見逃した）。
// ダークの Text-Low（白 48%）は色付きの面に重ねると AA に届かないので、部品側でダークだけ Text-Medium に上げている。
//   - StatCard accent の増減の補足・選択中の ActionTile の meta … Surface-Accent-Primary-Light（ダークは Brand-900。全テーマ）
//   - CountdownTimer の終了表示 … Surface-Tertiary
//   - Footer … Surface-Inverse（ダークは白）の上の Text-on-Inverse（ダークは Gray-900）を薄めた文字。見出し・支払い方法の札は
//     ダークだけ 50% / 60% からリンクと同じ 70% に上げている。札の面は Object-on-Inverse を 10% 重ねた色
// 下の実装照合で、部品がこの指定のままかも確かめる。
{
  const themeRamps = [["default", brandRamp]]
  for (const theme of themes) {
    themeRamps.push([theme, parseBrandRamp(readFileSync(join(root, "src/themes", `${theme}.css`), "utf8"))])
  }
  for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
    const lowOrMedium = mode === "dark" ? ["Text-Medium", "medium-emphasis"] : ["Text-Low", "low-emphasis"]
    for (const [themeName, ramp] of themeRamps) {
      const bg = resolveTokenColor(s.surface["accent-primary-light"], prim, ramp)
      pairs.push([resolveOver(s.text[lowOrMedium[1]], bg), bg, `${mode}: StatCard accent の補足・選択中の ActionTile の meta ${lowOrMedium[0]} / Surface-Accent-Primary-Light（${themeName}）`, 4.5])
    }
    const tertiary = resolve(s.surface.tertiary)
    pairs.push([resolveOver(s.text[lowOrMedium[1]], tertiary), tertiary, `${mode}: CountdownTimer の終了表示 ${lowOrMedium[0]} / Surface-Tertiary`, 4.5])

    const inverse = resolve(s.surface.inverse)
    const onInverse = resolve(s.text["on-inverse"])
    const chip = mixHex(resolve(s.object["on-inverse"]), inverse, 0.1)
    const headingAlpha = mode === "dark" ? 0.7 : 0.5
    const chipAlpha = mode === "dark" ? 0.7 : 0.6
    pairs.push([mixHex(onInverse, inverse, headingAlpha), inverse, `${mode}: Footer の見出し Text-on-Inverse ${headingAlpha * 100}% / Surface-Inverse`, 4.5])
    pairs.push([mixHex(onInverse, inverse, 0.7), inverse, `${mode}: Footer のリンク・補足 Text-on-Inverse 70% / Surface-Inverse`, 4.5])
    pairs.push([mixHex(onInverse, chip, chipAlpha), chip, `${mode}: Footer の支払い方法の札 Text-on-Inverse ${chipAlpha * 100}% / 札の面`, 4.5])
    pairs.push([mixHex(onInverse, inverse, 0.6), inverse, `${mode}: Footer の著作権表示 Text-on-Inverse 60% / Surface-Inverse`, 4.5])
  }
  const sourceChecks = [
    ["src/components/patterns/quick-action-grid.tsx", 'variant === "selected" && "[.dark_&]:text-[var(--Text-Medium-Emphasis)]"', 1, "選択中の ActionTile の meta が dark だけ Text-Medium"],
    ["src/components/ui/countdown-timer.tsx", '"bg-[var(--Surface-Tertiary)] text-[var(--Text-Low-Emphasis)] [.dark_&]:text-[var(--Text-Medium-Emphasis)]"', 2, "CountdownTimer の終了表示（日・時刻の 2 か所）が dark だけ Text-Medium"],
    ["src/components/patterns/footer.tsx", "text-[var(--Text-on-Inverse)]/50 [.dark_&]:text-[var(--Text-on-Inverse)]/70", 1, "Footer の見出しが dark だけ 70%"],
    ["src/components/patterns/footer.tsx", "text-[var(--Text-on-Inverse)]/60 [.dark_&]:text-[var(--Text-on-Inverse)]/70", 1, "Footer の支払い方法の札が dark だけ 70%"],
  ]
  for (const [path, needle, expected, what] of sourceChecks) {
    const count = readFileSync(join(root, path), "utf8").split(needle).length - 1
    if (count !== expected) statusSourceGuards.push(`ダークの文字（issue #1066）: ${path} で「${what}」の指定が ${count} 件です（想定 ${expected} 件）`)
  }
}

// IconBadge の tone（issue #684）: アイコン色と淡い面の非テキストコントラスト 3:1（WCAG 1.4.11）。light / dark。
// success / warning は Object-*（Green-500 / Orange-500）だと淡い面で 3:1 を割るため Text-* を使う（icon-badge.tsx と同じ対応）。
const iconBadgeTones = [
  ["accent", "object", "accent-primary", "accent-primary-light"],
  ["info", "object", "info", "info"],
  ["success", "text", "success", "success"],
  ["warning", "text", "warning", "warning"],
  ["caution", "object", "caution", "caution"],
]
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  for (const [placeLabel, placeKey] of STATUS_PLACEMENTS) {
    const place = resolve(s.surface[placeKey])
    for (const [tone, group, fg, surf] of iconBadgeTones) {
      const bg = resolveOver(s.surface[surf], place)
      pairs.push([resolve(s[group][fg]), bg, `${mode}: IconBadge tone=${tone} のアイコン / 面（${placeLabel} の上・非テキスト）`, 3])
    }
  }
}

// 暗色サイドバー（SidebarNav tone="inverse"）のフォーカスリング。issue #680 当時、既定の Focus-High-Emphasis/50 は
// Surface-Inverse 上で 3:1 を割った（light 2.7 / dark 1.6）ため、inverse では Object-on-Inverse の不透明リングを使う。
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const surfaceInverse = resolve(s.surface.inverse)
  pairs.push([resolve(s.object["on-inverse"]), surfaceInverse, `${mode}: SidebarNav inverse・Button inverse / ghost-inverse のフォーカスリング Object-on-Inverse / Surface-Inverse（非テキスト）`, 3])
}

// フォーカスリング（Focus-High-Emphasis）。操作部品のフォーカス表示は WCAG 1.4.11（非テキスト 3:1）で、
// 置かれる面（Surface-Primary / Surface-Secondary）に対して light / dark の両方で検査する。
// リングは不透明で使う前提（半透明にすると実効コントラストが落ちる。bin/lint.js の P054 が警告）。
// default 以外のテーマは、Focus が指す Brand の段（semantic.css の割当）を各テーマのランプから読んで同じ組を検査する。
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const ring = resolve(s.focus["high-emphasis"])
  for (const [surfaceLabel, surfaceVal] of [["Surface-Primary", s.surface.primary], ["Surface-Secondary", s.surface.secondary]]) {
    pairs.push([ring, resolve(surfaceVal), `${mode}: Focus-High-Emphasis / ${surfaceLabel}（フォーカスリング・非テキスト）`, 3])
  }
  const shade = s.focus["high-emphasis"].match(/^var\(--Primitive-Brand-(\d+)\)$/)?.[1]
  for (const theme of shade ? themes : []) {
    for (const [surfaceLabel, surfaceVal] of [["Surface-Primary", s.surface.primary], ["Surface-Secondary", s.surface.secondary]]) {
      pairs.push([readThemeBrandShade(theme, shade), resolve(surfaceVal), `${mode}: ${theme} Focus-High-Emphasis（Brand-${shade}）/ ${surfaceLabel}（フォーカスリング・非テキスト）`, 3])
    }
  }
}

// 入力欄のエラー中のフォーカスリング（aria-invalid:focus-visible:ring-[var(--Caution-Base)]。Input / Textarea /
// Select / DatePicker / TimePicker / Combobox / MultiSelect）。Focus-High-Emphasis の代わりに不透明な Caution-Base を使う
// ため、Focus と同じく Surface-Primary / Surface-Secondary に対して 3:1（WCAG 1.4.11）を light / dark で検査する。
// 20% の赤を重ねていた旧実装は白の上で 1.37:1 だった。
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const caution = resolve(s.caution.base)
  for (const [surfaceLabel, surfaceVal] of [["Surface-Primary", s.surface.primary], ["Surface-Secondary", s.surface.secondary]]) {
    pairs.push([caution, resolve(surfaceVal), `${mode}: エラー中のフォーカスリング Caution-Base / ${surfaceLabel}（非テキスト）`, 3])
  }
}

// inline 入力欄（Input / Textarea の variant="inline"。src/lib/server-variants/inline-field.ts）のエラー枠
// Border-Caution（aria-invalid:ring-2）。透明な欄は置かれた面の上にそのまま出るので、Surface-Primary に加え、
// hover で出る面 Surface-Secondary の上でも 3:1（WCAG 1.4.11）。Surface-Primary 側は下の nonTextControls
// （field-error-border）が検査する。
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const bg = resolve(s.surface.secondary)
  pairs.push([resolveOver(s.border.caution, bg), bg, `${mode}: inline 入力欄（エラー）の枠 Border-Caution / Surface-Secondary（hover の面・非テキスト）`, 3])
}

// 検索一致のハイライト（<mark>・Highlight 部品・issue #692）。light / dark で AA。
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  pairs.push([resolve(s.text["on-highlight"]), resolve(s.surface.highlight), `${mode}: Text-on-Highlight / Surface-Highlight`, 4.5])
}

// LINE の塗りボタン（ShareButtons layout="block"・issue #685）。External Brand は tokens.json に
// 無く semantic.css の固定 hex が正本なので、そこから読む。ライト / ダーク共通。
{
  const semanticCss = readFileSync(join(root, "src/styles/semantic.css"), "utf8")
  const brandHex = (name) => semanticCss.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1]
  const onLine = brandHex("Brand-on-Line")
  for (const bgName of ["Brand-Line", "Brand-Line-Hover", "Brand-Line-Pressed"]) {
    pairs.push([onLine, brandHex(bgName), `Brand-on-Line / ${bgName}（ShareButtons block の LINE）`, 4.5])
  }
}

// Categorical: Bold は文字用 → 白背景 & 自分の Subtle 背景で AA
const cat = sem.categorical || {}
for (const k of Object.keys(cat)) {
  if (k.startsWith("_")) continue
  const c = cat[k]
  if (!c?.bold) continue
  pairs.push([c.bold, "#FFFFFF", `Categorical-${k}-Bold / 白`, 4.5])
  if (c.subtle) pairs.push([c.bold, c.subtle, `Categorical-${k}-Bold / Subtle`, 4.5])
}

// 文字以外のコントラスト（WCAG 1.4.11・3:1）。操作部品の境界・状態を示す
// 「枠 / 地」と、その部品が置かれる背景（Surface-Primary）の組。
// dark の枠は White-Alpha（半透明）なので、背景へ合成した実色で比べる。
// 5 番目の要素は台帳（test/known-exceptions.json の contrast）の照合キー。
const nonTextControls = [
  ["input-border", "入力欄の枠（Input / Textarea / SelectTrigger）", s => s.border.control],
  ["checkbox-border", "チェックボックス（未選択）の枠", s => s.border.control],
  ["radio-border", "ラジオ（未選択）の枠", s => s.border.control],
  ["switch-off-track", "スイッチ（オフ）の地 Surface-Switch-Off", s => s.surface["switch-off"]],
  ["switch-off-hover", "スイッチ（オフ・hover）の地", s => s.surface["switch-off-hover"]],
  ["slider-track", "スライダーの溝 Surface-Slider-Track", s => s.surface["slider-track"]],
  ["checkbox-checked-fill", "チェックボックス（選択）の地 Brand-Primary", s => s.brand.primary],
  ["switch-on-track", "スイッチ（オン）の地 Brand-Primary", s => s.brand.primary],
  ["field-focus-border", "入力欄（フォーカス）の枠 Border-Accent-Primary", s => s.border["accent-primary"]],
  ["field-error-border", "入力欄（エラー）の枠 Border-Caution", s => s.border.caution],
]
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const bg = resolve(s.surface.primary)
  for (const [id, label, pick] of nonTextControls) {
    pairs.push([resolveOver(pick(s), bg), bg, `${mode}: ${label} / Surface-Primary（非テキスト）`, 3, `${mode}:${id}`])
  }
}

// 切り替え（PillToggle / Tabs variant="pill"。web・native 共通のロール）の面と文字（issue #863）。
// dark は選んだ側の面と外枠の面を非テキスト 3:1 以上にする（旧: Surface-Primary Gray-900 が外枠
// Surface-Tertiary Gray-700 より暗く 1.70:1 で、light と明暗が逆だった）。light は従来の見た目
// （白 / Gray-100 = 1.10:1 を影で浮かせる）を変えない判断で、選んだ側は文字の太さ（700 / 500）でも
// 示すため、面どうしの組は dark だけを検査する。文字は light / dark とも 4.5:1。
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const track = resolve(s.surface["pill-track"])
  const selected = resolve(s.surface["pill-selected"])
  pairs.push([resolveOver(s.text["high-emphasis"], selected), selected, `${mode}: Text-High / Surface-Pill-Selected（切り替えの選んだ側）`, 4.5])
  pairs.push([resolveOver(s.text["medium-emphasis"], track), track, `${mode}: Text-Medium / Surface-Pill-Track（切り替えの選んでいない側）`, 4.5])
  if (mode === "dark") {
    pairs.push([selected, track, "dark: Surface-Pill-Selected / Surface-Pill-Track（切り替えの面どうし・非テキスト）", 3])
  }
}

// 高コントラスト指定でも操作部品は3:1以上を維持する。既定値にも例外は不要。
const contrastMore = tokens.colors.semanticContrastMore
for (const [mode, s] of [["light", sem], ["dark", semDark]]) {
  const bg = resolve(s.surface.primary)
  const more = contrastMore[mode]
  const moreControls = [
    ["入力欄・チェックボックス・ラジオの枠 Border-Control", more.border.control],
    ["スイッチ（オフ）の地 Surface-Switch-Off", more.surface["switch-off"]],
    ["スイッチ（オフ・hover）の地 Surface-Switch-Off-Hover", more.surface["switch-off-hover"]],
    ["スライダーの溝 Surface-Slider-Track", more.surface["slider-track"]],
  ]
  for (const [label, value] of moreControls) {
    pairs.push([resolveOver(value, bg), bg, `${mode}: prefers-contrast: more の ${label} / Surface-Primary（非テキスト）`, 3])
  }
}

const ledger = loadKnownExceptions(root)
const ledgerErrors = validateSection("contrast", ledger.contrast)
ledgerErrors.push(...statusSourceGuards)
const exceptionByPair = new Map(ledger.contrast.map((entry) => [entry.pair, entry]))
const usedExceptions = new Set()

let fail = 0, skipped = 0, excepted = 0
const rows = []
for (const [fg, bg, label, min, id] of pairs) {
  if (!fg || !bg) { skipped++; continue }
  const ratio = contrast(fg, bg)
  let ok = ratio >= min
  const exception = id ? exceptionByPair.get(id) : undefined
  if (exception) {
    usedExceptions.add(id)
    // 基準を満たしたのに登録が残っている＝直った。登録の削除を促すため失敗にする。
    if (ok) ledgerErrors.push(`contrast: ${id} は ${ratio.toFixed(2)}:1 で基準を満たしています。${LEDGER_PATH} から登録を削除してください`)
  }
  const isException = !ok && Boolean(exception)
  if (isException) { ok = true; excepted++ }
  if (!ok) fail++
  rows.push({ label, ratio: ratio.toFixed(2), min, ok, isException, exception })
}
for (const entry of ledger.contrast) {
  if (!usedExceptions.has(entry.pair)) ledgerErrors.push(`contrast: ${entry.pair} は検査ペアに存在しません。${LEDGER_PATH} から登録を削除してください`)
}

// 写真・ガラス・任意色の上に乗る操作子の二重リング（内側 2px 白 + 外側 2px Gray-900。
// src/lib/server-variants/overlay-focus-ring.ts と glass.css の --glass-focus-ring）。
// 下地の色が分からないので、固定のペアではなく「任意の下地 c について、c と白 / c と濃色のうち
// 大きい方の比」の最悪値を調べる。コントラスト比は相対輝度だけで決まるので、輝度 0〜1 を走査すれば
// 全色を覆える。あわせて sRGB の格子（4096 色）を実色でも検査し、輝度の走査と食い違わないことを確かめる。
// 最悪は中間グレー（相対輝度 約 0.199）の 4.21:1。白と濃色どうし（17.7:1）は二重リングの帯の見分けやすさ。
{
  const ringWhite = resolve("var(--Primitive-White)")
  const ringDark = resolve("var(--Primitive-Gray-900)")
  for (const path of ["src/lib/server-variants/overlay-focus-ring.ts", "src/styles/glass.css"]) {
    const source = readFileSync(join(root, path), "utf8")
    for (const token of ["--Primitive-White", "--Primitive-Gray-900"]) {
      if (!source.includes(token)) ledgerErrors.push(`二重リング: ${path} が ${token} を参照していません（検査対象の色と実装がずれています）`)
    }
  }
  const lWhite = lum(ringWhite)
  const lDark = lum(ringDark)
  const ratioOfLum = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  let worst = Infinity
  let worstL = 0
  for (let i = 0; i <= 100000; i++) {
    const L = i / 100000
    const best = Math.max(ratioOfLum(L, lWhite), ratioOfLum(L, lDark))
    if (best < worst) { worst = best; worstL = L }
  }
  let worstGrid = Infinity
  let worstGridHex = ""
  for (let r = 0; r < 256; r += 17) for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 17) {
    const hex = "#" + [r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")
    const best = Math.max(contrast(hex, ringWhite), contrast(hex, ringDark))
    if (best < worstGrid) { worstGrid = best; worstGridHex = hex }
  }
  const extra = [
    [worst, `二重リング（白 + Gray-900）: 任意の下地 c での max(c/白, c/濃色) の最悪値（輝度 ${worstL.toFixed(3)} の中間グレー・非テキスト）`],
    [worstGrid, `二重リング（白 + Gray-900）: sRGB 格子 4096 色での最悪値（${worstGridHex}・非テキスト）`],
    [contrast(ringWhite, ringDark), "二重リング: 内側の白 / 外側の Gray-900（帯どうしの見分けやすさ・非テキスト）"],
  ]
  for (const [ratio, label] of extra) {
    const ok = ratio >= 3
    if (!ok) fail++
    rows.push({ label, ratio: ratio.toFixed(2), min: 3, ok, isException: false })
  }
}

console.log("🎨 KSK — コントラスト検査 (WCAG AA・文字 4.5 / 非テキスト 3)")
console.log("=======================================")
for (const r of rows) {
  const status = r.isException ? "\x1b[33m[例外]\x1b[0m" : r.ok ? "\x1b[32m[OK]\x1b[0m  " : "\x1b[31m[NG]\x1b[0m  "
  const note = r.isException ? `  → ${r.exception.issue}・見直し ${r.exception.reviewBy}` : ""
  console.log(`${status} ${r.ratio.padStart(6)} : ${r.min} : ${r.label}${note}`)
}
if (skipped) console.log(`(解決不可で skip: ${skipped} ペア — rgba/color-mix 等)`)
console.log("=======================================")
for (const error of ledgerErrors) console.error(`\x1b[31m✗ ${error}\x1b[0m`)
if (fail) console.error(`\x1b[31m✗ ${fail} ペアが基準未満（意図した未達なら ${LEDGER_PATH} に期限付きで登録）\x1b[0m`)
if (fail || ledgerErrors.length) process.exit(1)
console.log(`\x1b[32m✓ 全 ${rows.length} ペア通過（うち台帳の例外 ${excepted}）\x1b[0m`)
