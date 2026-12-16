// =============================================================
// KSK Design System — 契約の props 欄と実際の型の照合（contract props）
//
// contracts/components.json の各部品の `props`（名前 → 説明文字列）は手書きの
// 文字列で、実際の TypeScript の型とずれても気付けない。ここでは公開 export
// から部品の props の型を TypeScript の型検査器で解決し、次の 2 方向を照合する。
//
//   stale   : 契約の props に書かれた名前が、実際の型のどこにも無い（改名・削除・typo）
//   missing : DS 自身が宣言した公開 props が、契約の props 欄にも variants / sizes 等の
//             欄にも出てこない（書き漏れ）。文章（description / rules 等）には出てくるものは
//             inText: true として分けて数える
//
// 型の解決:
//   - src/index.ts（web）と src/native/index.ts（native）の export から、契約の
//     name / exportedAs / aliases / subcomponents と同じ名前を探す
//   - 関数・forwardRef・memo のどれでも、呼び出しシグネチャの第 1 引数を props の型とする
//   - 継承（extends・&）・Omit / Pick / Partial などは型検査器が解決した結果を使う
//   - 契約は web と native の両方を 1 つのエントリで説明するので、web ∪ native を実在とみなす
//   - 「DS 自身の宣言」は、宣言位置が node_modules の外（このリポジトリ内）にある props
//
// 役割分担（scripts/check-prop-vocabulary.mjs との違い）:
//   - prop-vocabulary: 型だけを見る。enum / boolean の props の「名前」が軸ごとに揃っているか
//   - contract-props : 型と契約の文字列を突き合わせる。契約に書いた props が実在するか・抜けていないか
//   tsconfig の読み込み（loadCompilerOptions）は scripts/lib/prop-vocabulary.mjs と共有する。
// =============================================================
import { readFileSync } from "node:fs"
import { join, relative } from "node:path"
import ts from "typescript"
import { loadCompilerOptions } from "./prop-vocabulary.mjs"

export const CONTRACT_PATH = "contracts/components.json"
export const CONTRACT_SECTIONS = ["ui", "patterns", "commerce", "admin", "shells"]

export const ENTRIES = [
  { platform: "web", index: "src/index.ts", tsconfig: "tsconfig.app.json" },
  { platform: "native", index: "src/native/index.ts", tsconfig: "tsconfig.native.json" },
]

// どの部品にもある・契約に書かなくてよい props
const UNIVERSAL = new Set(["className", "children", "style", "ref", "key"])
// 契約の専用の欄（variants / sizes ...）が、同名の props を説明している
const FIELD_COVERS = { variants: "variant", sizes: "size", shapes: "shape", layouts: "layout" }

/** 契約の全エントリを返す。 */
export function loadContractEntries(root) {
  const contract = JSON.parse(readFileSync(join(root, CONTRACT_PATH), "utf8"))
  return CONTRACT_SECTIONS.flatMap((section) => (contract[section] ?? []).map((entry) => ({ section, ...entry })))
}

/** エントリに対応しうる export 名の候補。`A / B` の複合名は分ける。 */
export function candidateNames(entry) {
  const names = new Set()
  const add = (value) => {
    if (typeof value !== "string") return
    for (const part of value.split(/\s*\/\s*/)) if (/^[A-Za-z_$][\w$]*$/.test(part.trim())) names.add(part.trim())
  }
  add(entry.name)
  add(entry.exportedAs)
  for (const alias of entry.aliases ?? []) add(alias)
  for (const sub of entry.subcomponents ?? []) add(typeof sub === "string" ? sub : sub?.name)
  return [...names]
}

/**
 * 契約の props のキーから、props の名前を取り出す。
 *   - `a / b / c`・`a, b` は複数の props をまとめて説明するキー
 *   - `Toaster.container` のように大文字始まりの部品名を前置したキーは、前置を外す
 *   - `options[].keywords`・`configureToast({ ... })` のように入れ子・関数の引数を指すキーは
 *     型から機械的に引けないので kind: "nested" として照合の対象外にする
 * 前置した部品名は owner として返す（その部品の props として照合する）。
 * @returns {{ kind: "names", names: Array<{ name: string, owner: string | null }> } | { kind: "nested" } | { kind: "unparsed" }}
 */
export function propNamesOfKey(key) {
  if (/[[\](){}]/.test(key)) return { kind: "nested" }
  const names = []
  for (const token of key.split(/\s*[/,]\s*/)) {
    const match = /^((?:[A-Z][\w$]*\.)*)([A-Za-z_$][\w$-]*)\??$/.exec(token.trim())
    if (!match) return { kind: "unparsed" }
    // 前置が `Toast.Toaster.` のように複数あるときは、最後の部品名がその props の持ち主
    const owner = match[1] ? match[1].slice(0, -1).split(".").pop() : null
    names.push({ name: match[2], owner })
  }
  return names.length ? { kind: "names", names } : { kind: "unparsed" }
}

// 公開 export ごとに、呼び出し（構築）シグネチャの第 1 引数の型を集める。
function exportedPropTypes(checker, source) {
  const map = new Map()
  const moduleSymbol = checker.getSymbolAtLocation(source)
  if (!moduleSymbol) return map
  for (const exp of checker.getExportsOfModule(moduleSymbol)) {
    const resolved = exp.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exp) : exp
    const decl = resolved.valueDeclaration ?? resolved.declarations?.[0]
    if (!decl || !(resolved.flags & ts.SymbolFlags.Value)) continue
    // 部品は大文字始まり。`toast()` や `useToast()` の引数は部品の props ではない
    if (!/^[A-Z]/.test(exp.getName())) continue
    const type = checker.getTypeOfSymbolAtLocation(resolved, decl)
    const signatures = [...type.getCallSignatures(), ...type.getConstructSignatures()]
    const propTypes = []
    for (const signature of signatures) {
      const first = signature.getParameters()[0]
      if (!first) continue
      propTypes.push(checker.getTypeOfSymbolAtLocation(first, first.valueDeclaration ?? decl))
    }
    if (propTypes.length) map.set(exp.getName(), propTypes)
  }
  return map
}

const insideRepo = (root, fileName) => {
  const rel = relative(root, fileName).split("\\").join("/")
  return !rel.startsWith("..") && !rel.includes("node_modules/")
}

/**
 * 公開 export ごとの props 一覧。
 * @returns {Map<string, Map<string, { own: boolean, internal: boolean, platforms: Set<string> }>>}
 */
export function resolveExportedProps(root, entries = ENTRIES) {
  const result = new Map()
  for (const entry of entries) {
    const indexPath = join(root, entry.index)
    const program = ts.createProgram([indexPath], loadCompilerOptions(root, entry.tsconfig))
    const checker = program.getTypeChecker()
    const source = program.getSourceFile(indexPath)
    if (!source) continue
    for (const [name, types] of exportedPropTypes(checker, source)) {
      if (!result.has(name)) result.set(name, new Map())
      const props = result.get(name)
      for (const type of types) {
        // union の props（`A | B`）は共通の props しか返らないので、枝ごとに全部拾う
      const branches = type.isUnion() ? type.types : [type]
      for (const symbol of branches.flatMap((branch) => checker.getPropertiesOfType(branch))) {
          const decls = symbol.declarations ?? []
          const own = decls.some((d) => insideRepo(root, d.getSourceFile().fileName))
          const internal = decls.length > 0 && decls.every((d) => ts.getJSDocTags(d).some((tag) => tag.tagName.text === "internal"))
          const prev = props.get(symbol.getName())
          if (prev) { prev.own ||= own; prev.internal &&= internal; prev.platforms.add(entry.platform) }
          else props.set(symbol.getName(), { own, internal, platforms: new Set([entry.platform]) })
        }
      }
    }
  }
  return result
}

const wordsIn = (entry) => {
  const text = [entry.description, entry.usageNote, ...(entry.rules ?? []), ...(entry.accessibility ?? []), ...(entry.features ?? [])]
    .filter((v) => typeof v === "string").join("\n")
  return new Set(text.match(/[A-Za-z_$][\w$]*/g) ?? [])
}

/**
 * 契約の props 欄を実際の型と照合する。`props` を持つエントリだけが対象。
 * @returns {{ checked: number, skippedNoProps: number, unresolved: string[], unparsedKeys: string[], nestedKeys: string[],
 *             stale: Array<{ entry: string, prop: string }>, missing: Array<{ entry: string, prop: string, inText: boolean, platforms: string[] }> }}
 */
export function compareContractProps(entries, exported) {
  const out = { checked: 0, skippedNoProps: 0, unresolved: [], unparsedKeys: [], nestedKeys: [], stale: [], missing: [] }
  for (const entry of entries) {
    if (!entry.props || typeof entry.props !== "object") { out.skippedNoProps++; continue }
    const names = candidateNames(entry).filter((n) => exported.has(n))
    if (names.length === 0) { out.unresolved.push(entry.name); continue }
    out.checked++
    const actual = new Map()
    for (const n of names) {
      for (const [prop, info] of exported.get(n)) {
        const prev = actual.get(prop)
        if (prev) { prev.own ||= info.own; prev.internal &&= info.internal; for (const platform of info.platforms) prev.platforms.add(platform) }
        else actual.set(prop, { ...info, platforms: new Set(info.platforms) })
      }
    }
    const documented = new Set()
    for (const key of Object.keys(entry.props)) {
      const parsed = propNamesOfKey(key)
      if (parsed.kind === "nested") { out.nestedKeys.push(`${entry.name}.${key}`); continue }
      if (parsed.kind === "unparsed") { out.unparsedKeys.push(`${entry.name}.${key}`); continue }
      for (const { name: prop, owner } of parsed.names) {
        documented.add(prop)
        // 持ち主を前置したキーは、その部品の型で確かめる（持ち主が公開 export でなければ部品全体で）
        const pool = owner && exported.has(owner) ? exported.get(owner) : actual
        if (!pool.has(prop)) out.stale.push({ entry: entry.name, prop: owner ? `${owner}.${prop}` : prop })
      }
    }
    const covered = new Set(UNIVERSAL)
    for (const [field, prop] of Object.entries(FIELD_COVERS)) if (Array.isArray(entry[field]) && entry[field].length) covered.add(prop)
    const words = wordsIn(entry)
    for (const [prop, info] of actual) {
      if (!info.own || info.internal || documented.has(prop) || covered.has(prop)) continue
      if (/^(aria-|data-)/.test(prop)) continue
      out.missing.push({ entry: entry.name, prop, inText: words.has(prop), platforms: [...info.platforms].sort() })
    }
  }
  return out
}
