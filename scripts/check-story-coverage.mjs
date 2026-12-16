#!/usr/bin/env node
// =============================================================
// KSK Design System — 公開部品に story があるかの検査
//
// story が無い部品は、story 全件にかけている axe（npm run test:a11y）・interaction・
// 視覚監査から静かに外れる。ui/ と patterns/ の部品（COMPONENT_LOOKUP.md の元の一覧）を
// 走査し、story の無いものを落とす。今無いものは test/known-exceptions.json の
// `stories` 区分に理由・issue・見直し期限つきで登録する。定義と対象外は scripts/lib/story-coverage.mjs。
//
// 実行: node scripts/check-story-coverage.mjs（npm run check に組み込み済み）
// =============================================================
import { existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { processDirectory } from "./generate-component-lookup.mjs"
import { loadKnownExceptions } from "./lib/known-exceptions.mjs"
import { collectDeclaredStoryComponents, crossCheckStories, findStoryGaps } from "./lib/story-coverage.mjs"

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
const components = [
  ...processDirectory(path.join(root, "src/components/ui"), "ui"),
  ...processDirectory(path.join(root, "src/components/patterns"), "patterns"),
]
// src/native の story は読まない（native の `component: Button` が web の Button の story とみなされないように）
const declared = collectDeclaredStoryComponents(["src/components", "src/stories", "test/visual"].map((dir) => path.join(root, dir)))
const hasStoryFile = (importPath) => existsSync(path.join(root, "src", importPath.replace(/^@\//, "") + ".stories.tsx"))

const gaps = findStoryGaps(components, declared, hasStoryFile)
const ledger = loadKnownExceptions(root).stories
const errors = crossCheckStories(gaps, ledger)

if (errors.length) {
  console.error(`✗ story の無い部品の検査で ${errors.length} 件の問題:`)
  for (const error of errors) console.error(`  - ${error}`)
  process.exit(1)
}
console.log(`✓ 部品の story OK（部品 ${components.length} 件・story 無しで台帳に登録済み ${gaps.length} 件）`)
