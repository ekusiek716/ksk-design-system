// =============================================================
// 読みやすさの保証（contracts/a11y-guarantees.json）の検査本体
//
// - 部品の主張は vocabulary の語だけ（語彙に無い主張は落とす）
// - 主張ごとに verifiedBy が 1 件以上あり、その kind は語の methods に含まれる
// - verifiedBy が指すテストが実在する
//     unit        … __tests__/ 直下系（__tests__/browser/ 以外）の .test.ts(x)。タイトルの一部が
//                   it / test / describe（it.each(...)( を含む）の第 1 引数にある（コメント・skip・todo は除く）
//     browser     … __tests__/browser/ の .test.tsx。同上
//     interaction … .stories.tsx の export const <story> が tags に "interaction"（見せる story は "interaction-demo"）と play を持つ
//     axe         … .stories.tsx が存在する（vitest.a11y.config.ts が全ストーリーに axe を当てる）
//   どの kind も、ファイルが部品名を含む（別の部品のテストを指していない）
// - components.json の全部品が components か pending のどちらか一方に入る
// =============================================================
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { stripComments } from "./strip-comments.mjs"

export const LEDGER_PATH = "contracts/a11y-guarantees.json"
const GROUPS = ["ui", "patterns", "commerce", "admin", "shells"]
const KINDS = new Set(["unit", "browser", "interaction", "axe"])

export function loadLedger(root) {
  return JSON.parse(readFileSync(join(root, LEDGER_PATH), "utf8"))
}

export function componentNames(root) {
  const contract = JSON.parse(readFileSync(join(root, "contracts/components.json"), "utf8"))
  const names = new Set()
  for (const group of GROUPS) for (const entry of contract[group] ?? []) names.add(entry.name)
  return names
}

/**
 * 実際に回るテストの宣言のタイトル（第 1 引数の文字列リテラル）を集める。
 * コメントを潰してから見て、it.skip / it.todo / .fails / describe.skip は除く（回らない・失敗を期待するテストは検証にならない）。
 * it.each(table)("…") / test.each([...] as const)(\n "…") の形も拾う。
 */
export function activeTestTitles(source) {
  const code = stripComments(source)
  const titles = []
  // describe.skip / describe.todo の中身は回らないので、その括弧の範囲にある宣言は数えない
  const skippedRanges = []
  for (const match of code.matchAll(/\bdescribe\s*\.\s*(?:skip|todo|skipIf\s*\([^)]*\))\s*\(/g)) {
    const open = (match.index ?? 0) + match[0].length - 1
    let depth = 0
    let end = code.length
    for (let i = open; i < code.length; i++) {
      if (code[i] === "(") depth++
      else if (code[i] === ")" && --depth === 0) {
        end = i
        break
      }
    }
    skippedRanges.push([open, end])
  }
  const re = /\b(it|test|describe)((?:\s*\.\s*[A-Za-z]+)*)\s*(\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)\s*)?\(\s*(["'`])((?:\\.|(?!\4)[^\\])*)\4/g
  for (const match of code.matchAll(re)) {
    const chain = (match[2] ?? "").replace(/\s+/g, "")
    if (/\.(?:skip|todo|fails|skipIf|runIf)\b/.test(chain)) continue
    const isEach = /\.each$/.test(chain)
    // it(...)( は .each のときだけ。.each なのに表が無いものは宣言ではない
    if (Boolean(match[3]) !== isEach) continue
    const at = match.index ?? 0
    if (skippedRanges.some(([from, to]) => at > from && at < to)) continue
    titles.push(match[5])
  }
  return titles
}

/** export const <story> のブロック（次の export まで）に tags: [... "interaction" ...] と play があるか（コメントは除く） */
export function interactionStoryStatus(source, story) {
  const code = stripComments(source)
  const start = code.search(new RegExp(`^export const ${story}\\b`, "m"))
  if (start < 0) return { exists: false }
  const rest = code.slice(start + 1)
  const next = rest.search(/^export /m)
  const block = next < 0 ? rest : rest.slice(0, next)
  return {
    exists: true,
    tagged: /\btags\s*:\s*\[[^\]]*["']interaction(?:-demo)?["']/.test(block),
    // プロパティの位置（行頭・{ や , の直後）の play: / play( / play, だけ（args の "play, pause" のような文字列に反応しない）
    hasPlay: /(?:^|[{,])\s*(?:async\s+)?play\s*[:(,]/m.test(block),
  }
}

function checkVerification(root, component, guarantee, ref, allowedKinds) {
  const at = `${component}.${guarantee}`
  const errors = []
  if (!KINDS.has(ref.kind)) return [`${at}: 検証の種類 "${ref.kind}" は使えません（${[...KINDS].join(" / ")}）`]
  if (!allowedKinds.includes(ref.kind)) {
    errors.push(`${at}: 「${guarantee}」は ${ref.kind} では検証できない語です（使えるのは ${allowedKinds.join(" / ")}）`)
  }
  if (typeof ref.file !== "string" || ref.file.length === 0) return [...errors, `${at}: file がありません`]
  const abs = join(root, ref.file)
  if (!existsSync(abs)) return [...errors, `${at}: ${ref.file} が見つかりません`]
  const source = readFileSync(abs, "utf8")
  if (!new RegExp(`\\b${component}\\b`).test(source)) {
    errors.push(`${at}: ${ref.file} に ${component} が出てきません（別の部品のテストを指していないか）`)
  }

  if (ref.kind === "unit" || ref.kind === "browser") {
    const inBrowserDir = ref.file.startsWith("__tests__/browser/")
    if (!/^__tests__\/.+\.test\.tsx?$/.test(ref.file)) errors.push(`${at}: ${ref.kind} は __tests__/ の .test.ts(x) を指します: ${ref.file}`)
    else if (ref.kind === "unit" && inBrowserDir) errors.push(`${at}: __tests__/browser/ は browser です（unit ではない）: ${ref.file}`)
    else if (ref.kind === "browser" && !inBrowserDir) errors.push(`${at}: browser は __tests__/browser/ を指します: ${ref.file}`)
    if (typeof ref.test !== "string" || ref.test.length < 4) errors.push(`${at}: test（テストのタイトルの一部）がありません`)
    else if (!activeTestTitles(source).some((title) => title.includes(ref.test))) {
      errors.push(`${at}: ${ref.file} にタイトル「${ref.test}」の（skip / todo でない）テストがありません`)
    }
  }
  if (ref.kind === "interaction" || ref.kind === "axe") {
    if (!/^src\/.+\.stories\.tsx$/.test(ref.file)) errors.push(`${at}: ${ref.kind} は src/ の .stories.tsx を指します: ${ref.file}`)
  }
  if (ref.kind === "interaction") {
    if (typeof ref.story !== "string" || !/^[A-Za-z_$][\w$]*$/.test(ref.story)) errors.push(`${at}: story（export 名）がありません`)
    else {
      const story = interactionStoryStatus(source, ref.story)
      if (!story.exists) errors.push(`${at}: ${ref.file} に export const ${ref.story} がありません`)
      else if (!story.tagged || !story.hasPlay) {
        errors.push(`${at}: ${ref.file} の ${ref.story} は tags に "interaction" か "interaction-demo" と play を持つストーリーではありません（npm run test:interaction で回らない）`)
      }
    }
  }
  return errors
}

/**
 * @param {string} root リポジトリのルート
 * @param {{ ledger?: object, names?: Set<string> }} [overrides] テスト用の差し替え
 * @returns {{ errors: string[], stats: { components: number, claims: number, pending: number, vocabulary: number } }}
 */
export function checkA11yGuarantees(root, overrides = {}) {
  const ledger = overrides.ledger ?? loadLedger(root)
  const names = overrides.names ?? componentNames(root)
  const errors = []
  const vocabulary = ledger.vocabulary ?? {}
  for (const [word, entry] of Object.entries(vocabulary)) {
    if (!/^[a-z][a-z0-9-]*$/.test(word)) errors.push(`語彙 ${word}: 語は小文字とハイフンで書きます`)
    if (!entry?.label || !entry?.description) errors.push(`語彙 ${word}: label と description が必要です`)
    const methods = Array.isArray(entry?.methods) ? entry.methods : []
    if (methods.length === 0 || methods.some((method) => !KINDS.has(method))) {
      errors.push(`語彙 ${word}: methods は ${[...KINDS].join(" / ")} から 1 つ以上`)
    }
  }

  let claims = 0
  const components = ledger.components ?? {}
  for (const [component, guarantees] of Object.entries(components)) {
    if (!names.has(component)) errors.push(`${component}: contracts/components.json にない部品です`)
    const entries = Object.entries(guarantees ?? {})
    if (entries.length === 0) errors.push(`${component}: 保証が 1 つもありません（pending へ戻す）`)
    for (const [guarantee, claim] of entries) {
      claims += 1
      const word = vocabulary[guarantee]
      if (!word) {
        errors.push(`${component}.${guarantee}: 語彙に無い主張です（vocabulary に足すか、既存の語で書く）`)
        continue
      }
      const refs = Array.isArray(claim?.verifiedBy) ? claim.verifiedBy : []
      if (refs.length === 0) {
        errors.push(`${component}.${guarantee}: 検証（verifiedBy）の無い主張です`)
        continue
      }
      for (const ref of refs) errors.push(...checkVerification(root, component, guarantee, ref, word.methods ?? []))
    }
  }

  const pending = ledger.pending ?? {}
  if (!pending.reason || String(pending.reason).length < 10) errors.push("pending: reason（10 文字以上）が必要です")
  const pendingNames = Array.isArray(pending.names) ? pending.names : []
  const seenPending = new Set()
  for (const name of pendingNames) {
    if (seenPending.has(name)) errors.push(`pending: ${name} が重複しています`)
    seenPending.add(name)
    if (!names.has(name)) errors.push(`pending: ${name} は contracts/components.json にない部品です（消す）`)
    if (Object.hasOwn(components, name)) errors.push(`pending: ${name} は components にもあります（pending から消す）`)
  }
  for (const name of names) {
    if (!Object.hasOwn(components, name) && !seenPending.has(name)) {
      errors.push(`${name}: components にも pending にもありません（新しい部品は保証を書くか pending に載せる）`)
    }
  }

  return {
    errors,
    stats: { components: Object.keys(components).length, claims, pending: pendingNames.length, vocabulary: Object.keys(vocabulary).length },
  }
}
