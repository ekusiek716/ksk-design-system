// =============================================================
// KSK Design System — props の名前の棚卸し（prop vocabulary）
//
// 部品の props のうち「enum（文字列リテラルの union）」と「boolean」を
// TypeScript の型検査器で全部拾い、軸（見た目の段階・色の意味・形・密度・
// 選択中・有効 など）ごとに、正しい名前 1 つと別名の揺れを数える。
//
// 拾う範囲:
//   - web    : src/components/**/*.tsx（tsconfig.app.json）
//   - native : src/native/components/**/*.tsx（tsconfig.native.json）
//   - stories / test は除外
//   - 名前が `...Props` で終わる interface / type が「直接」宣言したメンバーと、
//     `VariantProps<typeof xxx>`（cva の variants）から来るメンバー
//   - `React.ButtonHTMLAttributes` や `PressableProps` など外部から継承した
//     props は数えない（DS が名前を決めたものではないため）
//
// 正本（正しい名前・別名）: contracts/prop-vocabulary.json
// 例外台帳（今ある揺れを期限なしで固定）: 同ファイルの knownExceptions
// 使う側: scripts/check-prop-vocabulary.mjs（npm run check / lint:prop-vocabulary）
// =============================================================
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { dirname, join, relative } from "node:path"
import ts from "typescript"

export const VOCABULARY_PATH = "contracts/prop-vocabulary.json"

export const SCOPES = [
  { platform: "web", dir: "src/components", tsconfig: "tsconfig.app.json" },
  { platform: "native", dir: "src/native/components", tsconfig: "tsconfig.native.json" },
]

const isTarget = (name) => /\.tsx?$/.test(name) && !/\.(stories|test|spec)\.tsx?$/.test(name) && !name.endsWith(".d.ts")

function walk(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) { if (entry.name !== "node_modules" && entry.name !== "__tests__") walk(full, out) }
    else if (isTarget(entry.name)) out.push(full)
  }
  return out
}

export function loadCompilerOptions(root, tsconfig) {
  const path = join(root, tsconfig)
  const read = ts.readConfigFile(path, ts.sys.readFile)
  if (read.error) throw new Error(`${tsconfig} を読めません: ${ts.flattenDiagnosticMessageText(read.error.messageText, "\n")}`)
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, dirname(path))
  return { ...parsed.options, noEmit: true }
}

/**
 * 型を enum / boolean / それ以外に分ける。undefined / null は無視する。
 * enum は文字列リテラルだけの union（2 つ以上、または 1 つでも alias 経由のもの）。
 * @returns {{ kind: "boolean" } | { kind: "enum", values: string[] } | null}
 */
export function classifyType(type) {
  const parts = type.isUnion() ? type.types : [type]
  const rest = parts.filter((t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void)))
  if (rest.length === 0) return null
  if (rest.every((t) => t.flags & ts.TypeFlags.BooleanLiteral) || (rest.length === 1 && rest[0].flags & ts.TypeFlags.Boolean)) return { kind: "boolean" }
  if (rest.every((t) => t.flags & ts.TypeFlags.StringLiteral)) return { kind: "enum", values: rest.map((t) => t.value).sort() }
  // cva の variants は `true` キーを持つと boolean | "..." 混在になるので、boolean 寄りは boolean 扱い
  const literalish = rest.every((t) => t.flags & (ts.TypeFlags.StringLiteral | ts.TypeFlags.BooleanLiteral))
  if (literalish) return { kind: "boolean" }
  return null
}

// `type FooProps = A & { ... } & VariantProps<...>` の直下にある型の部品を並べる。
function typeNodeParts(node) {
  if (!node) return []
  if (ts.isParenthesizedTypeNode(node)) return typeNodeParts(node.type)
  if (ts.isIntersectionTypeNode(node) || ts.isUnionTypeNode(node)) return node.types.flatMap(typeNodeParts)
  return [node]
}

// 数える型: `...Props` で終わる型と export された型、およびそこから同じファイル内で
// 参照される型（`items: BottomTabBarItem[]` のように、利用側が組み立てて渡す
// 配列要素の形を含む）。どこからも参照されない内部の状態型は数えない。
const isExported = (node) => (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) !== 0
const isShape = (node) => ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)

function publicShapes(source) {
  const byName = new Map()
  const all = []
  const collect = (node) => {
    if (isShape(node)) { all.push(node); if (!byName.has(node.name.text)) byName.set(node.name.text, []); byName.get(node.name.text).push(node) }
    else if (ts.isModuleDeclaration(node) && node.body && ts.isModuleBlock(node.body)) node.body.statements.forEach(collect)
  }
  source.statements.forEach(collect)
  // `interface NavItem {...}; export type { NavItem }` のように、export 一覧で公開した型も含める
  const exportedNames = new Set()
  for (const statement of source.statements) {
    if (!ts.isExportDeclaration(statement) || statement.moduleSpecifier || !statement.exportClause || !ts.isNamedExports(statement.exportClause)) continue
    for (const element of statement.exportClause.elements) exportedNames.add((element.propertyName ?? element.name).text)
  }
  const picked = new Set(all.filter((node) => node.name.text.endsWith("Props") || isExported(node) || exportedNames.has(node.name.text)))
  const queue = [...picked]
  while (queue.length) {
    const node = queue.pop()
    const follow = (child) => {
      const name = ts.isTypeReferenceNode(child) ? child.typeName : ts.isExpressionWithTypeArguments(child) ? child.expression : undefined
      if (name && ts.isIdentifier(name)) for (const target of byName.get(name.text) ?? []) if (!picked.has(target)) { picked.add(target); queue.push(target) }
      ts.forEachChild(child, follow)
    }
    ts.forEachChild(node, follow)
  }
  return all.filter((node) => picked.has(node))
}

// 配列・Array<...>・union・括弧の中にある型リテラルを拾う（関数の引数・戻り値の中は見ない）。
function nestedTypeLiterals(node) {
  if (!node) return []
  if (ts.isTypeLiteralNode(node)) return [node]
  if (ts.isParenthesizedTypeNode(node)) return nestedTypeLiterals(node.type)
  if (ts.isArrayTypeNode(node)) return nestedTypeLiterals(node.elementType)
  if (ts.isTypeOperatorNode(node)) return nestedTypeLiterals(node.type)
  if (ts.isUnionTypeNode(node) || ts.isIntersectionTypeNode(node)) return node.types.flatMap(nestedTypeLiterals)
  if (ts.isTypeReferenceNode(node) && /^(ReadonlyArray|Array)$/.test(node.typeName.getText())) return (node.typeArguments ?? []).flatMap(nestedTypeLiterals)
  return []
}

const isVariantPropsRef = (node) => {
  const name = ts.isTypeReferenceNode(node) ? node.typeName : ts.isExpressionWithTypeArguments(node) ? node.expression : undefined
  if (!name) return false
  const text = name.getText()
  return text === "VariantProps" || text.endsWith(".VariantProps")
}

/**
 * 1 つのスコープ（web / native）を走査して、props の宣言を全部返す。
 * @returns {Array<{ platform, file, owner, prop, kind, values?, source: "own" | "cva" }>}
 */
export function scanScope(root, scope) {
  const files = walk(join(root, scope.dir)).sort()
  const program = ts.createProgram(files, loadCompilerOptions(root, scope.tsconfig))
  const checker = program.getTypeChecker()
  const found = []
  for (const file of files) {
    const source = program.getSourceFile(file)
    if (!source) continue
    const rel = relative(root, file).split("\\").join("/")
    const push = (owner, prop, type, origin) => {
      const kind = classifyType(type)
      if (!kind) return
      found.push({ platform: scope.platform, file: rel, owner, prop, ...kind, source: origin })
    }
    const fromMembers = (owner, members) => {
      for (const member of members) {
        if (!ts.isPropertySignature(member) || !member.name) continue
        if (!(ts.isIdentifier(member.name) || ts.isStringLiteral(member.name))) continue
        if (!member.type) continue
        push(owner, member.name.text, checker.getTypeFromTypeNode(member.type), "own")
        // `items: Array<{ isActive?: boolean }>` のような入れ子の型リテラルも props の一部として数える
        for (const nested of nestedTypeLiterals(member.type)) fromMembers(`${owner}.${member.name.text}`, nested.members)
      }
    }
    const fromVariantProps = (owner, node) => {
      const type = checker.getTypeAtLocation(node)
      for (const symbol of type.getProperties()) push(owner, symbol.getName(), checker.getTypeOfSymbolAtLocation(symbol, node), "cva")
    }
    for (const node of publicShapes(source)) {
      const owner = node.name.text
      if (ts.isInterfaceDeclaration(node)) {
        fromMembers(owner, node.members)
        for (const clause of node.heritageClauses ?? []) for (const t of clause.types) if (isVariantPropsRef(t)) fromVariantProps(owner, t)
      } else {
        for (const part of typeNodeParts(node.type)) {
          if (ts.isTypeLiteralNode(part)) fromMembers(owner, part.members)
          else if (isVariantPropsRef(part)) fromVariantProps(owner, part)
        }
      }
    }
  }
  // 同じ owner・prop が重複（union の各枝・interface の再宣言）したら 1 件にまとめる。
  // enum は全部の枝の値を合わせる（`{ variant: "default" } | { variant: "warning" }` を
  // 最初の枝だけで判定すると、後ろの枝の値が検査をすり抜けるため）。
  const merged = new Map()
  for (const item of found) {
    const key = `${item.file}::${item.owner}::${item.prop}::${item.kind}`
    const prev = merged.get(key)
    if (!prev) merged.set(key, item)
    else if (item.kind === "enum") prev.values = [...new Set([...prev.values, ...item.values])].sort()
  }
  return [...merged.values()]
}

export function scanAll(root, scopes = SCOPES) {
  return scopes.flatMap((scope) => scanScope(root, scope))
}

export function loadVocabulary(root) {
  return JSON.parse(readFileSync(join(root, VOCABULARY_PATH), "utf8"))
}

export const declarationKey = (item) => `${item.file}#${item.owner}.${item.prop}`

/**
 * 正本の形式を検査する。軸の id・canonical・aliases の重複や、
 * 別名と正しい名前の衝突をエラーにする。
 */
export function validateVocabulary(vocabulary) {
  const errors = []
  const axes = vocabulary?.axes
  if (!Array.isArray(axes) || axes.length === 0) return ["axes が空です"]
  const owners = new Map()
  const ids = new Set()
  axes.forEach((axis, index) => {
    const where = `axes[${index}]`
    if (typeof axis?.id !== "string" || !axis.id) errors.push(`${where}: id がありません`)
    else if (ids.has(axis.id)) errors.push(`${where}: id が重複しています（${axis.id}）`)
    else ids.add(axis.id)
    if (typeof axis?.canonical !== "string" || !axis.canonical) errors.push(`${where}: canonical がありません`)
    if (!["enum", "boolean"].includes(axis?.kind)) errors.push(`${where}: kind は enum か boolean です`)
    if (typeof axis?.rationale !== "string" || axis.rationale.trim().length < 10) errors.push(`${where}: rationale（決め方）を 10 文字以上で書いてください`)
    if (!Array.isArray(axis?.aliases)) errors.push(`${where}: aliases は配列です`)
    for (const alias of axis?.aliases ?? []) {
      if (typeof alias === "string") continue
      if (typeof alias?.name !== "string" || !["enum", "boolean"].includes(alias?.kind)) errors.push(`${where}: 別名は文字列か { name, kind: "enum" | "boolean" } で書いてください`)
    }
    for (const overridden of axis?.valueSignature?.overrides ?? []) if (!axes.some((a) => a?.id === overridden)) errors.push(`${where}: valueSignature.overrides の ${overridden} という軸はありません`)
    for (const name of [axis?.canonical, ...(axis?.aliases ?? []).map(aliasName)]) {
      if (typeof name !== "string") continue
      if (owners.has(name)) errors.push(`${where}: ${name} が別の軸（${owners.get(name)}）にも出ています`)
      else owners.set(name, axis.id)
    }
  })
  return errors
}

// `selectedAppearance` → ["selected", "Appearance"]。末尾の語が別名・正しい名前かを見るため。
const lastWord = (name) => {
  const match = /[A-Z][a-z0-9]*$/.exec(name)
  return match && match.index > 0 ? match[0][0].toLowerCase() + match[0].slice(1) : undefined
}

// 別名は文字列（軸と同じ型のときだけ揺れ）か { name, kind }（その型のときだけ揺れ。
// 例: density 軸の compact: boolean）。`rounded: boolean` や `current: "page"` のように
// 同じ語でも型が違う正当な props を落とさないため。
const aliasName = (alias) => (typeof alias === "string" ? alias : alias?.name)
const aliasKind = (axis, alias) => (typeof alias === "string" ? axis.kind : alias?.kind)
const findAlias = (axis, name, kind) => axis.aliases.find((alias) => aliasName(alias) === name && aliasKind(axis, alias) === kind)

/**
 * 名前だけで軸を決める（完全一致 → 末尾一致の順）。
 * 末尾一致（`titleTone` / `selectedAppearance`）は型が軸と同じときだけ。
 * @returns {{ axis, how: "canonical" | "canonical-suffix" | "alias" | "alias-suffix" } | null}
 */
export function matchName(vocabulary, item) {
  for (const axis of vocabulary.axes) {
    if (item.prop === axis.canonical) return { axis, how: "canonical" }
    if (findAlias(axis, item.prop, item.kind)) return { axis, how: "alias" }
  }
  const tail = lastWord(item.prop)
  if (!tail) return null
  for (const axis of vocabulary.axes) {
    if (item.kind !== axis.kind) continue
    if (tail === axis.canonical) return { axis, how: "canonical-suffix" }
    if (findAlias(axis, tail, item.kind)) return { axis, how: "alias-suffix" }
  }
  return null
}

/**
 * 1 件の宣言が、どの軸のどの役割（正しい名前・揺れ）に当たるかを決める。
 *
 * 値で軸が分かる enum（例: `variant: "success" | "warning"` は色の意味）は、名前が
 * 軸に当たらないとき、または当たった軸が valueSignature.overrides に入っているとき
 * （variant は見た目の段階の名前だが、色の意味の値を入れたら tone の揺れ）だけ値で判定する。
 * `state: "success" | "error"` のように別の軸の名前で宣言したものは名前を優先する。
 * @returns {{ axis, role: "canonical" } | { axis, role: "violation", rule: "alias" | "alias-suffix" | "kind" | "values" } | null}
 */
export function classifyDeclaration(vocabulary, item) {
  const named = matchName(vocabulary, item)
  if (item.kind === "enum") {
    for (const axis of vocabulary.axes) {
      const signature = axis.valueSignature
      if (!signature) continue
      if (named && (named.axis === axis || !(signature.overrides ?? []).includes(named.axis.id))) continue
      const fits = item.values.every((v) => signature.allowed.includes(v)) && item.values.some((v) => signature.requiresAny.includes(v))
      if (fits) return { axis, role: "violation", rule: "values" }
    }
  }
  if (!named) return null
  const { axis, how } = named
  if (how === "canonical") return item.kind === axis.kind ? { axis, role: "canonical" } : { axis, role: "violation", rule: "kind" }
  if (how === "canonical-suffix") return { axis, role: "canonical" }
  return { axis, role: "violation", rule: how }
}

/**
 * 宣言を軸ごとに集計し、揺れ（violations）を返す。
 * counts は軸に当たった名前ごとの件数（web / native 別）。
 */
export function summarize(vocabulary, declarations) {
  const axes = vocabulary.axes.map((axis) => ({ id: axis.id, label: axis.label, canonical: axis.canonical, counts: {} }))
  const axisById = new Map(axes.map((a) => [a.id, a]))
  const violations = []
  for (const item of declarations) {
    const hit = classifyDeclaration(vocabulary, item)
    if (!hit) continue
    const bucket = axisById.get(hit.axis.id)
    const row = (bucket.counts[item.prop] ??= { web: 0, native: 0, role: hit.role === "canonical" ? "canonical" : hit.rule })
    row[item.platform] += 1
    if (hit.role === "violation") violations.push({ ...item, axis: hit.axis.id, canonical: hit.axis.canonical, rule: hit.rule })
  }
  return { axes, violations }
}

const RULE_TEXT = {
  alias: (v) => `「${v.axis}」軸の別名です`,
  "alias-suffix": (v) => `末尾が「${v.axis}」軸の別名です`,
  kind: (v) => `「${v.axis}」軸の名前ですが型が違います（${v.kind}）`,
  values: (v) => `値（${v.values.join(" | ")}）が「${v.axis}」軸のものです`,
}

/**
 * 揺れ（別名で宣言した props）と例外台帳を双方向に突き合わせる。
 * - 台帳に無い揺れ → 新しく増えた揺れなのでエラー
 * - 台帳にあるのに実物が無い → 直った・消えたので台帳から消すようエラー
 */
export function crossCheck(vocabulary, violations) {
  const errors = []
  const exceptions = vocabulary.knownExceptions ?? []
  const registered = new Map()
  exceptions.forEach((entry, index) => {
    const where = `knownExceptions[${index}]`
    if (typeof entry?.target !== "string" || !/^src\/.+#\w+(\.[\w-]+)+$/.test(entry.target)) errors.push(`${where}: target は "src/...#OwnerProps.prop"（入れ子は "#OwnerProps.items.prop"） の形で書いてください（${entry?.target}）`)
    if (typeof entry?.reason !== "string" || entry.reason.trim().length < 10) errors.push(`${where}: reason（なぜ正しい名前でないのか）を 10 文字以上で書いてください`)
    if (typeof entry?.axis !== "string" || typeof entry?.canonical !== "string") errors.push(`${where}: axis と canonical（どの軸のどの名前の代わりか）を書いてください`)
    if (registered.has(entry?.target)) errors.push(`${where}: 同じ対象が重複登録されています（${entry.target}）`)
    registered.set(entry?.target, entry)
  })
  const actual = new Set(violations.map(declarationKey))
  for (const item of violations) {
    const key = declarationKey(item)
    const entry = registered.get(key)
    if (entry && (entry.axis !== item.axis || entry.canonical !== item.canonical)) errors.push(`例外の軸が実態と違います: ${key}（台帳 ${entry.axis} / ${entry.canonical}、実際 ${item.axis} / ${item.canonical}）`)
    if (!entry) errors.push(`新しい揺れ: ${key} — ${RULE_TEXT[item.rule](item)}。正しい名前 \`${item.canonical}\` を使ってください（どうしても別の名前が要るなら ${VOCABULARY_PATH} の knownExceptions に理由付きで登録）`)
  }
  for (const [target] of registered) if (target && !actual.has(target)) errors.push(`使われていない例外: ${target}（該当の宣言がありません。名前を直した・部品を消したなら台帳から削除し、ファイルや型を移した・改名したなら target を新しい場所に直してください）`)
  return errors
}

/** 全 enum / boolean props の名前ごとの件数（軸に載っていない名前も含む）。 */
export function inventory(declarations) {
  const rows = new Map()
  for (const item of declarations) {
    const key = `${item.kind}:${item.prop}`
    const row = rows.get(key) ?? { prop: item.prop, kind: item.kind, web: 0, native: 0 }
    row[item.platform] += 1
    rows.set(key, row)
  }
  return [...rows.values()].sort((a, b) => b.web + b.native - (a.web + a.native) || a.prop.localeCompare(b.prop))
}
