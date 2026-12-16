// =============================================================
// KSK Design System — 部品ごとの story の有無（scripts/check-story-coverage.mjs の判定部分）
//
// Storybook の a11y 検査（axe）・interaction・視覚の監査は「story がある部品」しか見ない。
// story が無い公開部品は、検査の対象から静かに外れる。そこで COMPONENT_LOOKUP.md の元になる
// 部品の一覧（scripts/generate-component-lookup.mjs の processDirectory）と story を突き合わせ、
// story の無い部品を落とす。今無いものは test/known-exceptions.json の `stories` 区分に
// 理由・issue・見直し期限つきで載せる（載せない story 無しも、使われていない登録も失敗）。
//
// 「story がある」の定義（どちらか）:
//   1. 同名の `<部品>.stories.tsx` があり、story を 1 つ以上読み取れる
//   2. どれかの `*.stories.tsx` の meta が `component: <この部品の export>` を指している
//      （icons/semantic-icon.stories.tsx のように、部品と別の場所にある story を拾う）
// 「部品」の定義: ui/ と patterns/ のファイルのうち、PascalCase の値を export しているもの。
// 全部大文字の定数（SOCIAL_ICON_DATA 等）だけを export するデータのファイルは対象外。
// native（src/native）は部品ごとの story を持たず、native-components.stories.tsx と
// 各 *-guide.stories.tsx にまとめて載せているため、この検査の対象外。
// =============================================================
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

export const NO_STORY_RULE = "no-story"

/** 部品らしい名前か（PascalCase。`SOCIAL_ICON_DATA` のような全部大文字の定数は除く）。 */
export function isComponentName(name) {
  return /^[A-Z]/.test(name) && /[a-z]/.test(name)
}

/** story を 1 つ以上 export しているか（PascalCase の `export const`。ヘルパーは小文字で書く決まり）。 */
export function hasExportedStory(source) {
  return /^export const [A-Z]\w*/m.test(source)
}

/**
 * story ファイルの meta（インデント 2）の `component: Foo` から部品名を取り出す。
 * story を 1 つも export していないファイル（最後の story を消して meta だけ残った等）は、
 * axe の対象が無いので「ある」とみなさず、空の集合を返す。
 */
export function declaredStoryComponents(source) {
  const names = new Set()
  if (!hasExportedStory(source)) return names
  for (const match of source.matchAll(/^ {2}component\s*:\s*([A-Za-z_$][\w$]*)/gm)) names.add(match[1])
  return names
}

/** ディレクトリの下の `*.stories.ts(x)` を全部読んで、meta が指す部品名の集合を返す。 */
export function collectDeclaredStoryComponents(roots) {
  const names = new Set()
  const walk = (dir) => {
    if (!existsSync(dir)) return
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") walk(full)
      } else if (/\.stories\.tsx?$/.test(entry.name)) {
        for (const name of declaredStoryComponents(readFileSync(full, "utf8"))) names.add(name)
      }
    }
  }
  for (const root of roots) walk(root)
  return names
}

/**
 * story の無い部品を返す。
 * @param {Array<{ importPath: string, exports: string[], stories: string[] }>} components processDirectory の戻り値
 * @param {Set<string>} declared story の meta が `component:` で指している部品名
 * @param {(importPath: string) => boolean} hasStoryFile 同名の stories ファイルがあるか
 */
export function findStoryGaps(components, declared, hasStoryFile) {
  const gaps = []
  for (const component of components) {
    const names = component.exports.filter(isComponentName)
    if (names.length === 0) continue
    if (component.stories.length > 0) continue
    if (names.some((name) => declared.has(name))) continue
    gaps.push({
      target: component.importPath,
      names,
      reason: hasStoryFile(component.importPath)
        ? "同名の stories ファイルはあるが、story を 1 つも読み取れません"
        : "story がありません",
    })
  }
  return gaps
}

/**
 * story の無い部品と台帳（known-exceptions.json の stories 区分）を突き合わせ、エラー文の配列を返す。
 * 台帳に無い story 無し・部品に story が付いたのに残っている登録・存在しない部品の登録、のすべてが失敗。
 */
export function crossCheckStories(gaps, ledgerEntries) {
  const errors = []
  const registered = new Map()
  for (const entry of ledgerEntries) {
    if (entry.rule !== NO_STORY_RULE) errors.push(`stories: ${entry.target} の rule は "${NO_STORY_RULE}" にしてください（${entry.rule}）`)
    registered.set(entry.target, entry)
  }
  const gapTargets = new Set(gaps.map((gap) => gap.target))
  for (const gap of gaps) {
    if (!registered.has(gap.target)) {
      errors.push(
        `${gap.target}（${gap.names.join(", ")}）: ${gap.reason}。axe・interaction の検査から外れます。` +
          `story を足すか、理由つきで test/known-exceptions.json の stories 区分に登録してください`,
      )
    }
  }
  for (const target of registered.keys()) {
    if (!gapTargets.has(target)) errors.push(`stories: ${target} は story があるか、部品ではなくなっています。台帳から削除してください（使われていない登録）`)
  }
  return errors
}
