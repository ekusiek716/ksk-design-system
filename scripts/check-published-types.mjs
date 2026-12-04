#!/usr/bin/env node
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"
// 書き換えと同じ正規表現・コメント判定を使う（食い違うと、書き換えない形を検査も見逃す）
import { SPECIFIER, commentRanges } from "./fix-published-type-specifiers.mjs"

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..")
const typesDir = join(rootDir, "dist", "types")
const failures = []
const nodeNextFailures = []

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      walk(path)
      continue
    }
    if (!name.endsWith(".d.ts")) continue

    const source = readFileSync(path, "utf8")
    source.split("\n").forEach((line, index) => {
      if (/(?:from\s+|import\()["']@\//.test(line)) {
        failures.push({
          file: relative(rootDir, path),
          line: index + 1,
          source: line.trim(),
        })
      }
    })

    // issue #860: package.json が "type": "module" なので .d.ts は ES モジュール扱い。
    // node16 / nodenext の利用者は、拡張子なし・ディレクトリ指定の相対 import を解決できず型が any になる。
    // 相対 import は「.js で終わり、対応する .d.ts が実在する」ものだけを許す。
    const comments = commentRanges(source)
    for (const match of source.matchAll(SPECIFIER)) {
      if (comments.some(([start, end]) => match.index >= start && match.index < end)) continue
      const specifier = match[3]
      const line = source.slice(0, match.index).split("\n").length
      const target = specifier.endsWith(".js")
        ? join(dirname(path), specifier.slice(0, -".js".length) + ".d.ts")
        : null
      if (target === null || !existsSync(target)) {
        nodeNextFailures.push({ file: relative(rootDir, path), line, specifier })
      }
    }
  }
}

walk(typesDir)

if (failures.length > 0) {
  console.error("✗ 公開型宣言に consumer から解決できない @/ import が残っています")
  for (const failure of failures) {
    console.error(`  ${failure.file}:${failure.line} ${failure.source}`)
  }
  process.exit(1)
}

if (nodeNextFailures.length > 0) {
  console.error("✗ 公開型宣言に、node16 / nodenext の利用者が解決できない相対 import があります（拡張子なし・ディレクトリ指定・実在しない .d.ts。issue #860）")
  for (const failure of nodeNextFailures) {
    console.error(`  ${failure.file}:${failure.line} "${failure.specifier}"`)
  }
  console.error("  build:lib の tsc の後に scripts/fix-published-type-specifiers.mjs を実行してください")
  process.exit(1)
}

console.log("✓ 公開型宣言に repo 内部 @/ import はなく、相対 import は拡張子付きです")
