#!/usr/bin/env node
// =============================================================
// KSK Design System — 読みやすさの保証の台帳（contracts/a11y-guarantees.json）の検査
//
// 語彙に無い主張・検証の無い主張・存在しないテストを指す主張を落とす。
// components.json の全部品が「保証を書いた部品」か「pending（期限なし）」のどちらかに入ることも見る。
// 判定の本体は scripts/lib/a11y-guarantees.mjs（__tests__/a11y-guarantees.test.ts が固定）。
//
// 実行: node scripts/check-a11y-guarantees.mjs（npm run check に組み込み済み）
// =============================================================
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { LEDGER_PATH, checkA11yGuarantees } from "./lib/a11y-guarantees.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const { errors, stats } = checkA11yGuarantees(root)
if (errors.length > 0) {
  console.error(`✗ ${LEDGER_PATH} の検査で ${errors.length} 件の問題:`)
  for (const error of errors) console.error(`  - ${error}`)
  process.exit(1)
}
console.log(
  `✓ 読みやすさの保証 OK（語彙 ${stats.vocabulary} 語 / 部品 ${stats.components} 個・主張 ${stats.claims} 件 / 未記入 ${stats.pending} 個）`,
)
