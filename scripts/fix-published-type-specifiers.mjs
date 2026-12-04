#!/usr/bin/env node
/**
 * dist/types の .d.ts に残る「拡張子なしの相対 import」を、拡張子付きへ書き換える（issue #860）。
 *
 * 背景:
 *   package.json は "type": "module" なので、TypeScript は配布する .d.ts を ES モジュールとして扱う。
 *   ES モジュールの相対 import は、moduleResolution が node16 / nodenext のとき拡張子もディレクトリの
 *   index も補われない。ところが `tsc --project tsconfig.lib.json`（moduleResolution: bundler）は
 *   src/ のままの `from "./components/ui/accordion"` や `export * from "./components"` を出力する。
 *   そのため node16 / nodenext の利用者側では型が `any` に落ちる（TS2834 / TS2305 / TS7006）。
 *
 * やること（tsc の出力の後に実行する。dist/types を直接編集する手作業はしない）:
 *   - `./x`        → `./x.js`        （`./x.d.ts` があるとき）
 *   - `./dir`      → `./dir/index.js`（`./dir/index.d.ts` があるとき）
 *   - すでに `.js` で `.d.ts` が実在するものはそのまま（二度流しても結果は同じ）
 *   - 解決できない相対 import があれば、書き換えずに失敗させる
 *
 * `.js` 付きの specifier は bundler 解決でも同じ .d.ts に解決される（TypeScript は .js → .d.ts を読み替える）ので、
 * moduleResolution: bundler の利用者の型は変わらない。
 */
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..")
const typesDir = process.argv[2] ?? join(rootDir, "dist", "types")

// `from "./x"` / `import("./x")` / `import "./x"`。相対 specifier（. か .. で始まるもの）だけが対象。
export const SPECIFIER = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])(\.{1,2}(?:\/[^"'\n]*)?)\2/g

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* walk(path)
    else if (name.endsWith(".d.ts")) yield path
  }
}

/** 相対 specifier を、実在する .d.ts に対応する拡張子付きの specifier へ解決する。無ければ null。 */
export function resolveSpecifier(fromFile, specifier) {
  const base = join(dirname(fromFile), specifier)
  if (specifier.endsWith(".js")) {
    return existsSync(base.slice(0, -".js".length) + ".d.ts") ? specifier : null
  }
  const trimmed = specifier.replace(/\/+$/, "")
  if (specifier === "." || specifier === ".." || specifier.endsWith("/")) {
    // `.` `..` `./dir/` はディレクトリ指定。index に解決する。
    const dirBase = join(dirname(fromFile), trimmed || ".")
    return existsSync(join(dirBase, "index.d.ts")) ? `${trimmed || "."}/index.js` : null
  }
  if (existsSync(base + ".d.ts")) return `${specifier}.js`
  if (existsSync(join(base, "index.d.ts"))) return `${specifier}/index.js`
  return null
}

// JSDoc の使用例（`import { t } from "./i18n"` 等）は書き換え対象ではない。コメントの範囲を先に求めて除く。
// 文字列リテラルの中の `//` や `/*`（`type S = "a/*"` など）をコメントと取り違えないよう、
// 文字列とコメントを左から順に一続きで切り出し、コメントだけを範囲として返す。
const STRING_OR_COMMENT = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g

export function commentRanges(source) {
  const ranges = []
  for (const match of source.matchAll(STRING_OR_COMMENT)) {
    if (match[0].startsWith("/")) ranges.push([match.index, match.index + match[0].length])
  }
  return ranges
}

export function rewriteFile(file, source) {
  const unresolved = []
  const comments = commentRanges(source)
  const next = source.replace(SPECIFIER, (match, head, quote, specifier, offset) => {
    if (comments.some(([start, end]) => offset >= start && offset < end)) return match
    const resolved = resolveSpecifier(file, specifier)
    if (resolved === null) {
      unresolved.push(specifier)
      return match
    }
    return `${head}${quote}${resolved}${quote}`
  })
  return { next, unresolved }
}

function main() {
  if (!existsSync(typesDir)) {
    console.error(`✗ ${relative(rootDir, typesDir)} がありません。先に tsc --project tsconfig.lib.json を実行してください`)
    process.exit(1)
  }
  const pending = []
  const failures = []
  for (const file of walk(typesDir)) {
    const source = readFileSync(file, "utf8")
    const { next, unresolved } = rewriteFile(file, source)
    for (const specifier of unresolved) failures.push(`${relative(rootDir, file)}: ${specifier}`)
    if (next !== source) pending.push([file, next])
  }
  // 一つでも解決できなければ、何も書き換えずに失敗する（中途半端な dist を残さない）
  if (failures.length > 0) {
    console.error("✗ 実在する .d.ts に解決できない相対 import があります")
    for (const failure of failures) console.error(`  ${failure}`)
    process.exit(1)
  }
  for (const [file, next] of pending) writeFileSync(file, next)
  const changedFiles = pending.length
  console.log(`✓ 公開型宣言の相対 import に拡張子を付けました（${changedFiles} ファイル）`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
