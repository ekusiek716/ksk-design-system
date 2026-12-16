#!/usr/bin/env node
// =============================================================
// KSK Design System — props の名前の揺れの検査（prop vocabulary）
//
// contracts/prop-vocabulary.json の軸ごとの「正しい名前」と照らし、
// 部品の props（enum / boolean）に別名が新しく増えたら落とす。
// 今ある揺れは同ファイルの knownExceptions に期限なしで固定してあり、
// 台帳に無い揺れ・台帳にあるのに実物が無い登録の両方を失敗にする。
//
// 実行:
//   node scripts/check-prop-vocabulary.mjs            検査（npm run check に組み込み済み）
//   node scripts/check-prop-vocabulary.mjs --report   軸ごとの件数・揺れ・全 enum/boolean props の一覧
//   node scripts/check-prop-vocabulary.mjs --json     同じ内容を JSON で
// =============================================================
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { VOCABULARY_PATH, crossCheck, declarationKey, inventory, loadVocabulary, scanAll, summarize, validateVocabulary } from "./lib/prop-vocabulary.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const args = new Set(process.argv.slice(2))
const vocabulary = loadVocabulary(root)
const formatErrors = validateVocabulary(vocabulary)
if (formatErrors.length) {
  console.error(`✗ ${VOCABULARY_PATH} の形式に ${formatErrors.length} 件の問題:`)
  for (const error of formatErrors) console.error(`  - ${error}`)
  process.exit(1)
}

const declarations = scanAll(root)
const { axes, violations } = summarize(vocabulary, declarations)

if (args.has("--json")) {
  console.log(JSON.stringify({ axes, violations: violations.map((v) => ({ target: declarationKey(v), axis: v.axis, canonical: v.canonical, rule: v.rule })), inventory: inventory(declarations) }, null, 2))
  process.exit(0)
}

if (args.has("--report")) {
  const total = (row) => row.web + row.native
  console.log(`# props の名前の棚卸し（${VOCABULARY_PATH}）\n`)
  console.log(`対象: enum / boolean の props 宣言 ${declarations.length} 件（web ${declarations.filter((d) => d.platform === "web").length}・native ${declarations.filter((d) => d.platform === "native").length}）\n`)
  console.log("## 軸ごと\n")
  console.log("| 軸 | 正しい名前 | 宣言されている名前（web / native） |")
  console.log("|---|---|---|")
  for (const axis of axes) {
    const names = Object.entries(axis.counts).sort((a, b) => total(b[1]) - total(a[1]))
      .map(([name, row]) => `${row.role === "canonical" ? `**${name}**` : name}${row.role === "canonical" ? "" : `（${row.role}）`} ${row.web}/${row.native}`)
    console.log(`| ${axis.label} | \`${axis.canonical}\` | ${names.join("・") || "（なし）"} |`)
  }
  console.log(`\n## 揺れ（${violations.length} 件）\n`)
  for (const v of violations) console.log(`- ${declarationKey(v)} → \`${v.canonical}\`（${v.rule}）`)
  console.log("\n## 全 enum / boolean props（名前ごとの件数）\n")
  console.log("| 名前 | 型 | web | native |")
  console.log("|---|---|---|---|")
  for (const row of inventory(declarations)) console.log(`| ${row.prop} | ${row.kind} | ${row.web} | ${row.native} |`)
  process.exit(0)
}

const errors = crossCheck(vocabulary, violations)
if (errors.length) {
  console.error(`✗ props の名前の検査で ${errors.length} 件の問題（正本: ${VOCABULARY_PATH}）:`)
  for (const error of errors) console.error(`  - ${error}`)
  process.exit(1)
}
console.log(`✓ props の名前 OK（軸 ${vocabulary.axes.length}・宣言 ${declarations.length}・既知の例外 ${vocabulary.knownExceptions.length}）`)
