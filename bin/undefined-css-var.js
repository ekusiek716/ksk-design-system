/**
 * P055 — 利用側が「DS にも自分にも無い」CSS 変数を参照していないか
 *
 * `var(--Surfce-Primary, #fff)` のように DS に無い名前を予備の値つきで参照すると、
 * 画面には予備の値がずっと出続け、DS を上げても追従しない。ビルドも型検査も通るので
 * 気付けない（DS 自身の参照は scripts/check-css-vars.mjs が見ているが、利用側は対象外だった）。
 *
 * 判定:
 *   1. DS が知っている名前の一覧を作る
 *      - DS の CSS（src/styles・src/themes・preset*.css）が宣言している変数
 *      - DS の CSS が `var(--X, 既定)` で読んでいる公開フック（--Nav-Pill-Surface 等。宣言は利用側の役目）
 *      - tokens.json から組み立てた名前（semantic / primitive / brand / shadow）
 *      - 利用側の node_modules にある Tailwind の theme.css が宣言している変数（--color-* 等）
 *   2. 利用側のプロジェクト全体から、利用側が自分で定義した変数を集める
 *      （CSS の `--X:`、style={{ "--X": v }}、setProperty("--X")、Tailwind の任意プロパティ `[--X:v]`、HTML の style 属性）
 *   3. どちらにも無い参照（`var(--X` と Tailwind v4 の `bg-(--X)`）を報告する
 *
 * 実行時に外部が注入する変数（Tailwind 内部の --tw-*、Radix の --radix-*）は対象外。
 * 名前の途中にテンプレート式がある `var(--Border-${tone})` は名前が確定しないので見ない。
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { dirname, extname, join, relative, resolve } from "node:path"
import { collectDsDeclaredVariables } from "./product-theme-override.js"
import { DEFAULT_IGNORES, DEFAULT_IGNORE_PATHS } from "./ignore-comment-utils.js"

const NAME = "--[A-Za-z_][A-Za-z0-9_-]*"

/** 実行時に外部が注入する変数。利用側が定義しなくても値が入る */
export const RUNTIME_INJECTED_PREFIXES = ["--tw-", "--radix-"]

/** DS の CSS を置いている場所（product-theme-override.js の collectDsDeclaredVariables と同じ） */
const DS_CSS_DIRS = ["src/styles", "src/themes"]
const DS_CSS_FILES = ["src/preset.css", "src/preset-core.css"]

/** 定義を探すファイル。参照の検査は lint の対象（.css / .js / .jsx / .ts / .tsx）だけ */
const DEFINITION_EXTENSIONS = new Set([
  ".css", ".scss", ".sass", ".less", ".html", ".htm", ".js", ".jsx", ".mjs", ".cjs",
  ".ts", ".tsx", ".mts", ".cts", ".vue", ".svelte", ".astro", ".mdx",
])

/** ビルド済みのバンドル等、巨大なファイルは定義探しでも読まない */
const MAX_DEFINITION_FILE_BYTES = 1024 * 1024

function stripCssComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
}

function listDsCssFiles(pkgRoot) {
  const files = []
  for (const dir of DS_CSS_DIRS) {
    const abs = resolve(pkgRoot, dir)
    if (!existsSync(abs)) continue
    try {
      for (const name of readdirSync(abs)) if (name.endsWith(".css")) files.push(join(abs, name))
    } catch {
      // 読めないディレクトリは飛ばす
    }
  }
  for (const file of DS_CSS_FILES) {
    const abs = resolve(pkgRoot, file)
    if (existsSync(abs)) files.push(abs)
  }
  return files
}

/** tokens.json から CSS 変数名を組み立てる（scripts/check-css-vars.mjs と同じ命名規則） */
function collectTokensJsonVariables(pkgRoot, out) {
  const file = resolve(pkgRoot, "tokens.json")
  if (!existsSync(file)) return
  let tokens
  try {
    tokens = JSON.parse(readFileSync(file, "utf8"))
  } catch {
    return
  }
  const pascal = (key) => key.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("-")
  for (const [family, value] of Object.entries(tokens.colors?.primitive ?? {})) {
    if (typeof value === "string") out.add(`--Primitive-${pascal(family)}`)
    else if (value && typeof value === "object") for (const shade of Object.keys(value)) out.add(`--Primitive-${pascal(family)}-${shade}`)
  }
  for (const shade of Object.keys(tokens.colors?.brand ?? {})) out.add(`--Primitive-Brand-${shade}`)
  for (const semantic of [tokens.colors?.semantic, tokens.colors?.semanticDark]) {
    if (!semantic) continue
    for (const [category, roles] of Object.entries(semantic)) {
      if (category.startsWith("_") || typeof roles !== "object" || roles == null) continue
      for (const role of Object.keys(roles)) if (!role.startsWith("_")) out.add(`--${pascal(category)}-${pascal(role)}`)
    }
  }
  for (const key of Object.keys(tokens.shadows ?? {})) if (!key.startsWith("_")) out.add(`--shadow-${key}`)
}

/** 利用側の node_modules にある Tailwind の theme.css（v4）を探す。無ければ null */
export function findTailwindThemeCss(fromDir, stopDir = null) {
  let dir = resolve(fromDir)
  const stop = stopDir ? resolve(stopDir) : null
  for (;;) {
    const candidate = join(dir, "node_modules", "tailwindcss", "theme.css")
    if (existsSync(candidate)) return candidate
    if (stop && dir === stop) return null
    const parent = dirname(dir)
    if (parent === dir) return null
    dir = parent
  }
}

/**
 * DS が知っている CSS 変数名の一覧。
 *
 * @param {string} pkgRoot ksk-design-system パッケージのルート
 * @param {{ cwd?: string }} [options] cwd を渡すと、そこから上の node_modules の Tailwind theme.css も読む
 * @returns {{ names: Set<string>, sources: string[] }}
 */
export function collectKnownCssVariables(pkgRoot, { cwd } = {}) {
  const names = new Set(collectDsDeclaredVariables(pkgRoot) ?? [])
  const sources = []
  if (names.size > 0) sources.push("DS の CSS の宣言")
  const refRe = new RegExp(`var\\(\\s*(${NAME})`, "g")
  for (const file of listDsCssFiles(pkgRoot)) {
    let source
    try {
      source = stripCssComments(readFileSync(file, "utf8"))
    } catch {
      continue
    }
    // DS が読んでいる公開フック（宣言は利用側の役目）も「DS が知っている名前」
    for (const match of source.matchAll(refRe)) if (!match[1].endsWith("-")) names.add(match[1])
  }
  collectTokensJsonVariables(pkgRoot, names)
  if (existsSync(resolve(pkgRoot, "tokens.json"))) sources.push("tokens.json")
  if (cwd) {
    const themeCss = findTailwindThemeCss(cwd)
    if (themeCss) {
      const declRe = new RegExp(`(?:^|[{;\\s])(${NAME})\\s*:`, "g")
      try {
        for (const match of stripCssComments(readFileSync(themeCss, "utf8")).matchAll(declRe)) names.add(match[1])
        sources.push("tailwindcss/theme.css")
      } catch {
        // 読めなければ Tailwind の変数は「未知」のまま（誤検知側に倒れるが、落とさない）
      }
    }
  }
  return { names, sources }
}

// ---------- 利用側の定義 ----------
const DEFINITION_RES = [
  // CSS の宣言・HTML の style 属性・TS のオブジェクトキー（"--X": / '--X': / `--X`:）・Tailwind 任意プロパティ [--X:v]
  new RegExp(`(?:^|[\\s{;"'\`\\[(,])(${NAME})["'\`]?\\s*:`, "gm"),
  // @property --X { … }（登録したカスタムプロパティは initial-value を持つ）
  new RegExp(`@property\\s+(${NAME})`, "g"),
  // style.setProperty("--X", v)
  new RegExp(`setProperty\\(\\s*["'\`](${NAME})["'\`]`, "g"),
  // 名前を定数に束ねて style に渡す書き方（const X_VAR = "--Y"）
  new RegExp(`=\\s*["'\`](${NAME})["'\`]`, "g"),
]

/**
 * TS/JS の中で、文字列リテラルの中身がちょうど変数名だけのもの（"--X"）。
 * `["--X" as string]: v`・next/font の `variable: "--font-x"`・`{ name: "--X" }` など、
 * 書き方を問わず「その名前に値を入れる側」なので定義として数える（参照は var(--X) の形で書く）。
 */
const SCRIPT_NAME_LITERAL_RE = new RegExp(`["'\`](${NAME})["'\`]`, "g")
const SCRIPT_EXTENSIONS = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|mdx)$/

function walkDefinitionFiles(dir, root, excludes, out) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return
  }
  for (const entry of entries) {
    if (DEFAULT_IGNORES.includes(entry)) continue
    const abs = join(dir, entry)
    const rel = relative(root, abs).replaceAll("\\", "/")
    if (DEFAULT_IGNORE_PATHS.some((ignored) => rel.includes(ignored))) continue
    if (excludes.some((exclude) => rel.includes(exclude))) continue
    let stat
    try {
      stat = statSync(abs)
    } catch {
      continue
    }
    if (stat.isDirectory()) walkDefinitionFiles(abs, root, excludes, out)
    else if (stat.isFile() && DEFINITION_EXTENSIONS.has(extname(entry)) && stat.size <= MAX_DEFINITION_FILE_BYTES) out.push(abs)
  }
}

// 名前をテンプレートで組み立てる定義（`--g-s${index}:${value}`）。名前の頭だけが分かる
const DYNAMIC_DEFINITION_RE = new RegExp(`(${NAME})\\$\\{`, "g")

/** 名前の頭だけが分かる定義は、末尾に * を付けて入れる（`--g-s*` = `--g-s` で始まる名前は定義済み） */
const PREFIX_MARK = "*"

/** 1 ファイル分の定義を集める（テスト用にも公開） */
export function collectDefinitionsFromSource(source, out = new Set(), { script = false } = {}) {
  const text = stripCssComments(source)
  for (const re of DEFINITION_RES) for (const match of text.matchAll(re)) out.add(match[1])
  if (script) for (const match of text.matchAll(SCRIPT_NAME_LITERAL_RE)) out.add(match[1])
  for (const match of text.matchAll(DYNAMIC_DEFINITION_RE)) {
    // 参照（var(--X${…}) / Tailwind の bg-(--X${…})・bg-(color:--X${…})）は定義として数えない。
    // 数えると `--Surface-*` 全体が定義済み扱いになり、打ち間違いまで黙る
    const before = text.slice(Math.max(0, (match.index ?? 0) - 40), match.index ?? 0)
    if (/(?:var\(\s*|-\(\s*(?:[a-z-]+:)?)$/.test(before)) continue
    if (match[1].length > 3) out.add(`${match[1]}${PREFIX_MARK}`)
  }
  return out
}

const prefixCache = new WeakMap()
function definedPrefixes(defined) {
  let prefixes = prefixCache.get(defined)
  if (!prefixes || prefixes.size !== defined.size) {
    prefixes = { size: defined.size, list: [...defined].filter((name) => name.endsWith(PREFIX_MARK)).map((name) => name.slice(0, -1)) }
    prefixCache.set(defined, prefixes)
  }
  return prefixes.list
}

/**
 * 利用側が自分で定義した CSS 変数を、プロジェクト全体から集める。
 *
 * @param {string} rootDir 走査の起点（lint の cwd / doctor の対象ディレクトリ）
 * @param {{ excludes?: string[], extraFiles?: string[] }} [options]
 * @returns {Set<string>}
 */
export function collectConsumerDefinedVariables(rootDir, { excludes = [], extraFiles = [] } = {}) {
  const files = []
  walkDefinitionFiles(resolve(rootDir), resolve(rootDir), excludes, files)
  const defined = new Set()
  for (const file of new Set([...files, ...extraFiles])) {
    try {
      collectDefinitionsFromSource(readFileSync(file, "utf8"), defined, { script: SCRIPT_EXTENSIONS.test(file) })
    } catch {
      // 走査中に消えたファイルは飛ばす
    }
  }
  return defined
}

// ---------- 参照の検査 ----------
const VAR_REF_RE = new RegExp(`var\\(\\s*(${NAME})\\s*(,)?`, "g")
// Tailwind v4 の括弧記法 `bg-(--X)` / `bg-(color:--X)`。直前が `-` のときだけ
const TW_PAREN_REF_RE = new RegExp(`-\\((?:[a-z-]+:)?(${NAME})\\)`, "g")

/** DS の命名（PascalCase の区切り）に見える名前。DS の打ち間違い・廃止トークンの疑いが強い */
function looksLikeDsName(name, namespaces) {
  if (namespaces.some((prefix) => name.startsWith(prefix))) return true
  return /^--[A-Z][A-Za-z0-9]*(-|$)/.test(name)
}

function lineOf(text, index) {
  let line = 1
  for (let i = 0; i < index; i += 1) if (text.charCodeAt(i) === 10) line += 1
  return line
}

/**
 * 1 ファイル分の参照を調べる。
 *
 * @param {string} source 検査するソース（TS/JS はコメントをマスク済みのものを渡す。CSS は生でよい）
 * @param {{ known: Set<string>, defined: Set<string>, namespaces?: string[], isCss?: boolean }} context
 * @returns {Array<{ line: number, name: string, hasFallback: boolean, dsLike: boolean }>}
 */
export function inspectUndefinedVariableRefs(source, { known, defined, namespaces = [], isCss = false }) {
  const text = isCss ? stripCssComments(source) : source
  const findings = []
  const seen = new Set()
  for (const [re, canHaveFallback] of [[VAR_REF_RE, true], [TW_PAREN_REF_RE, false]]) {
    for (const match of text.matchAll(re)) {
      const name = match[1]
      // `var(--Border-${tone})` のような動的合成は名前が確定しない
      if (name.endsWith("-")) continue
      const end = (match.index ?? 0) + match[0].indexOf(name) + name.length
      if (text.startsWith("${", end)) continue
      if (known.has(name) || defined.has(name)) continue
      if (definedPrefixes(defined).some((prefix) => name.startsWith(prefix))) continue
      if (RUNTIME_INJECTED_PREFIXES.some((prefix) => name.startsWith(prefix))) continue
      const line = lineOf(text, match.index ?? 0)
      const key = `${line}:${name}`
      if (seen.has(key)) continue
      seen.add(key)
      findings.push({ line, name, hasFallback: canHaveFallback && match[2] === ",", dsLike: looksLikeDsName(name, namespaces) })
    }
  }
  return findings.sort((a, b) => a.line - b.line)
}

/** 検査結果を 1 行の説明にする（lint / doctor 共通） */
export function describeUndefinedVariable(finding) {
  const fallback = finding.hasFallback ? "予備の値がずっと使われ、DS を上げても追従しません" : "宣言が無効になり、プロパティが効きません"
  return finding.dsLike
    ? `${finding.name} は DS に無いトークン名です（打ち間違い・廃止の疑い）。${fallback}`
    : `${finding.name} は DS にも、このプロジェクトのどこにも定義がありません。${fallback}`
}
