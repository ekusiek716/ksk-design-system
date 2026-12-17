#!/usr/bin/env node
// =============================================================
// KSK Design System — 契約の props 欄と実際の型の照合
//
// contracts/components.json の `props`（手書きの説明文字列）が、実際の TypeScript の
// 型とずれていないかを、型検査器で解決した props と突き合わせる。
//   stale   : 契約に書いた props の名前が、型のどこにも無い（改名・削除・typo）
//   missing : DS が宣言した公開 props が、契約にも文章にも出てこない（書き漏れ）
//
// --strict では、stale（契約にあるが型に無い）が 1 件でもあるか、照合から抜ける契約（型を引けない部品・読めないキー）が
// あれば失敗する（npm run check は --strict で呼ぶ）。
// missing（書き漏れ）は警告だけ。契約の props 欄は「目立つ props だけを書く」運用なので、
// 全部を埋めることは目的にしない。件数は毎回出すので増減を追える。
//   node scripts/check-contract-props.mjs            警告と件数（stale があっても exit 0）
//   node scripts/check-contract-props.mjs --report   ずれの全件を部品ごとに一覧
//   node scripts/check-contract-props.mjs --json     同じ内容を JSON で
//   node scripts/check-contract-props.mjs --strict   上の失敗条件で exit 1（npm run check で使用）
//
// props の「名前の揺れ」は scripts/check-prop-vocabulary.mjs の担当（型だけを見る）。
// こちらは「契約の文字列 ⇔ 型」の食い違いだけを見る。詳細は scripts/lib/contract-props.mjs。
// =============================================================
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { CONTRACT_PATH, compareContractProps, loadContractEntries, resolveExportedProps } from "./lib/contract-props.mjs"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const args = new Set(process.argv.slice(2))

const result = compareContractProps(loadContractEntries(root), resolveExportedProps(root))
const missingUndocumented = result.missing.filter((m) => !m.inText)
const nativeOnly = (items) => items.filter((m) => m.platforms.length === 1 && m.platforms[0] === "native")
const group = (items, pick) => {
  const by = new Map()
  for (const item of items) { if (!by.has(item.entry)) by.set(item.entry, []); by.get(item.entry).push(pick(item)) }
  return [...by.entries()]
}

if (args.has("--json")) {
  console.log(JSON.stringify({ ...result, counts: { stale: result.stale.length, missing: result.missing.length, missingNotInText: missingUndocumented.length } }, null, 2))
  process.exit(0)
}

if (args.has("--report")) {
  console.log(`# 契約の props と型の照合（${CONTRACT_PATH}）\n`)
  console.log(`- props 欄を持つ部品 ${result.checked} 件を照合（props 欄の無い部品 ${result.skippedNoProps} 件は対象外）`)
  console.log(`- 型を引けなかった部品: ${result.unresolved.length ? result.unresolved.join(", ") : "なし"}`)
  console.log(`- 照合できないキー: 入れ子・関数の引数 ${result.nestedKeys.length} 件・読み取れない書式 ${result.unparsedKeys.length} 件\n`)
  console.log(`## stale: 契約にあるが型に無い（${result.stale.length} 件）\n`)
  for (const [entry, props] of group(result.stale, (i) => i.prop)) console.log(`- ${entry}: ${props.join(", ")}`)
  console.log(`\n## missing: 型にあるが契約の props 欄に無い（${result.missing.length} 件。うち文章にも出てこない ${missingUndocumented.length} 件・その中で native にしか無いもの ${nativeOnly(missingUndocumented).length} 件）\n`)
  console.log("（末尾の `[native]` は native にしか無い props。web と native が別物の部品では、契約の書き分けの確認が要る）\n")
  for (const [entry, props] of group(missingUndocumented, (i) => i.platforms.length === 1 && i.platforms[0] === "native" ? `${i.prop}[native]` : i.prop)) console.log(`- ${entry}: ${props.join(", ")}`)
  if (result.unparsedKeys.length) console.log(`\n## 読み取れない書式のキー\n\n${result.unparsedKeys.map((k) => `- ${k}`).join("\n")}`)
  process.exit(0)
}

const shown = result.stale.slice(0, 20)
for (const [entry, props] of group(shown, (i) => i.prop)) console.warn(`⚠ 契約の props が型に無い: ${entry} の ${props.join(", ")}（${CONTRACT_PATH}）`)
if (result.stale.length > shown.length) console.warn(`⚠ ほか ${result.stale.length - shown.length} 件（--report で全件）`)
const strict = args.has("--strict")
console.log(`契約の props と型の照合（${strict ? "stale は失敗・missing は警告のみ" : "警告のみ"}）: 照合 ${result.checked} 部品 / 契約にあるが型に無い ${result.stale.length} 件 / 型にあるが契約に書き漏れ ${missingUndocumented.length} 件（うち native にしか無い ${nativeOnly(missingUndocumented).length} 件。文章には出てくるもの ${result.missing.length - missingUndocumented.length} 件は除く）— 詳細は npm run lint:contract-props -- --report`)
if (strict && result.stale.length > 0) {
  console.error(`✗ 契約の props が型に無い名前が ${result.stale.length} 件ある。契約（${CONTRACT_PATH}）の props 欄を実際の型に合わせて直す（props ではない説明は rules / description へ）`)
  process.exit(1)
}
// 型を引けない部品・読めないキーは照合から黙って抜けるので、strict では失敗にして検査の穴を作らない
if (strict && (result.unresolved.length > 0 || result.unparsedKeys.length > 0)) {
  console.error(`✗ 照合できない契約がある: 型を引けない部品 ${result.unresolved.join(", ") || "なし"} / 読み取れないキー ${result.unparsedKeys.join(", ") || "なし"}（export 名と契約の name / exportedAs / aliases の対応、props のキーの書式を直す）`)
  process.exit(1)
}
