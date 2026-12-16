import { describe, expect, it } from "vitest"
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  classifyDeclaration,
  crossCheck,
  declarationKey,
  loadVocabulary,
  scanAll,
  summarize,
  validateVocabulary,
} from "../scripts/lib/prop-vocabulary.mjs"

/**
 * props の名前の正本（contracts/prop-vocabulary.json）の contract。
 * 新しい部品が別名（isActive / isSelected / compact / variant="success" など）を
 * 増やしたら検査が落ち、今ある揺れは台帳で固定でき、直った揺れは台帳から
 * 消すよう促されることを確かめる。
 */
const root = join(__dirname, "..")
const vocabulary = loadVocabulary(root)

const decl = (prop: string, kind: "boolean" | "enum", values?: string[]) => ({
  platform: "web" as const,
  file: "src/components/x.tsx",
  owner: "XProps",
  prop,
  kind,
  ...(values ? { values } : {}),
  source: "own" as const,
})

describe("contracts/prop-vocabulary.json", () => {
  it("形式が正しい（軸の id・名前が重複せず、決め方が書いてある）", () => {
    expect(validateVocabulary(vocabulary)).toEqual([])
  })

  it("依頼で決めた軸の正しい名前", () => {
    const canonical = Object.fromEntries(vocabulary.axes.map((a: { id: string; canonical: string }) => [a.id, a.canonical]))
    expect(canonical).toMatchObject({ emphasis: "variant", tone: "tone", shape: "shape", density: "density", selected: "selected", active: "active", disabled: "disabled" })
  })

  it("別名が別の軸にも出ていたら落とす", () => {
    const broken = { axes: [...vocabulary.axes, { id: "dup", label: "x", canonical: "isActive", kind: "boolean", aliases: [], rationale: "重複のテスト用の軸" }] }
    expect(validateVocabulary(broken).join("\n")).toContain("isActive が別の軸")
  })
})

describe("classifyDeclaration", () => {
  const rule = (d: ReturnType<typeof decl>) => {
    const hit = classifyDeclaration(vocabulary, d)
    return hit ? `${hit.axis.id}:${hit.role === "canonical" ? "canonical" : hit.rule}` : null
  }

  it("正しい名前と、前に修飾語を付けた形は通す", () => {
    expect(rule(decl("active", "boolean"))).toBe("active:canonical")
    expect(rule(decl("titleTone", "enum", ["accent", "default"]))).toBe("tone:canonical")
    expect(rule(decl("thumbnailShape", "enum", ["circle", "square"]))).toBe("shape:canonical")
  })

  it("別名を揺れとして拾う", () => {
    expect(rule(decl("isActive", "boolean"))).toBe("active:alias")
    expect(rule(decl("isSelected", "boolean"))).toBe("selected:alias")
    expect(rule(decl("compact", "boolean"))).toBe("density:alias")
    expect(rule(decl("appearance", "enum", ["accent", "plain"]))).toBe("emphasis:alias")
  })

  it("末尾が別名の複合名は、型が軸と合うときだけ拾う", () => {
    expect(rule(decl("selectedAppearance", "enum", ["primary", "subtle"]))).toBe("emphasis:alias-suffix")
    // absoluteFill は boolean。見た目の段階（enum）の fill とは取り違えない
    expect(rule(decl("absoluteFill", "boolean"))).toBeNull()
  })

  it("variant に色の意味の値を入れたら tone の揺れとして拾う", () => {
    expect(rule(decl("variant", "enum", ["info", "success", "warning"]))).toBe("tone:values")
    expect(rule(decl("kind", "enum", ["default", "error"]))).toBe("tone:values")
    // 見た目の段階の値が混ざる variant（Button 等）は variant のまま
    expect(rule(decl("variant", "enum", ["default", "ghost", "success"]))).toBe("emphasis:canonical")
    expect(rule(decl("tone", "enum", ["info", "success"]))).toBe("tone:canonical")
  })

  it("別の軸の名前で宣言した enum は、値が色の意味に見えても名前を優先する", () => {
    expect(rule(decl("state", "enum", ["error", "success"]))).toBe("state:canonical")
    expect(rule(decl("status", "enum", ["error", "success"]))).toBe("state:alias")
  })

  it("同じ語でも型の違う正当な props は落とさない（誤検知の防止）", () => {
    expect(rule(decl("iconColor", "enum", ["primary", "secondary"]))).toBeNull()
    expect(rule(decl("backgroundColor", "enum", ["subtle", "none"]))).toBeNull()
    expect(rule(decl("current", "enum", ["page", "step"]))).toBeNull()
    expect(rule(decl("current", "boolean"))).toBe("active:alias")
    expect(rule(decl("rounded", "boolean"))).toBeNull()
    expect(rule(decl("rounded", "enum", ["md", "full"]))).toBe("radius:alias")
    expect(rule(decl("fill", "enum", ["none", "solid"]))).toBeNull()
  })

  it("正しい名前でも型が軸と違えば拾う", () => {
    expect(rule(decl("loading", "enum", ["eager", "lazy"]))).toBe("loading:kind")
  })

  it("どの軸にも当たらない名前は対象外", () => {
    expect(rule(decl("sticky", "boolean"))).toBeNull()
  })
})

describe("crossCheck", () => {
  const violation = { ...decl("isActive", "boolean"), axis: "active", canonical: "active", rule: "alias" }
  const entry = { target: declarationKey(violation), axis: "active", canonical: "active", reason: "既存の公開 API のため据え置く" }

  it("台帳にある揺れは通す", () => {
    expect(crossCheck({ ...vocabulary, knownExceptions: [entry] }, [violation])).toEqual([])
  })

  it("台帳に無い揺れ（新しく増えた別名）を落とす", () => {
    const errors = crossCheck({ ...vocabulary, knownExceptions: [] }, [violation])
    expect(errors.join("\n")).toContain("新しい揺れ: src/components/x.tsx#XProps.isActive")
    expect(errors.join("\n")).toContain("`active`")
  })

  it("使われていない例外（直った・消えた）を落とす", () => {
    expect(crossCheck({ ...vocabulary, knownExceptions: [entry] }, []).join("\n")).toContain("使われていない例外")
  })

  it("理由の無い登録・軸の食い違いを落とす", () => {
    const errors = crossCheck({ ...vocabulary, knownExceptions: [{ ...entry, reason: "", axis: "selected" }] }, [violation]).join("\n")
    expect(errors).toContain("reason")
    expect(errors).toContain("例外の軸が実態と違います")
  })
})

describe("scanAll（TypeScript の型で拾う）", () => {
  it("Props・export された型・参照される項目の型と cva の variants を拾い、内部の型は拾わない", () => {
    const dir = mkdtempSync(join(tmpdir(), "ksk-prop-vocab-"))
    mkdirSync(join(dir, "src/components"), { recursive: true })
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, jsx: "preserve", target: "ES2020", lib: ["ES2020"], noEmit: true } }))
    writeFileSync(
      join(dir, "src/components/nav.tsx"),
      [
        "type VariantProps<T> = T",
        "const navVariants = null as unknown as { tone?: \"info\" | \"success\" | null }",
        "type Size = \"sm\" | \"md\"",
        "interface NavItem { label: string; isActive?: boolean }",
        "interface InternalState { isSelected: boolean }",
        "export interface NavProps extends VariantProps<typeof navVariants> {",
        "  items: NavItem[]",
        "  size?: Size",
        "  rows?: Array<{ compact?: boolean }>",
        "  onSelect?: (selected: boolean) => void",
        "  isOpen?: never",
        "}",
        "export const state: InternalState = { isSelected: false }",
      ].join("\n"),
    )
    const found = scanAll(dir, [{ platform: "web", dir: "src/components", tsconfig: "tsconfig.json" }])
    const keys = found.map((d: { owner: string; prop: string; kind: string }) => `${d.owner}.${d.prop}:${d.kind}`).sort()
    expect(keys).toEqual(["NavItem.isActive:boolean", "NavProps.rows.compact:boolean", "NavProps.size:enum", "NavProps.tone:enum"])
    const { violations } = summarize(vocabulary, found)
    expect(violations.map(declarationKey).sort()).toEqual([
      "src/components/nav.tsx#NavItem.isActive",
      "src/components/nav.tsx#NavProps.rows.compact",
    ])
  })

  it("export 一覧で公開した型と、union の全部の枝の値を拾う", () => {
    const dir = mkdtempSync(join(tmpdir(), "ksk-prop-vocab-"))
    mkdirSync(join(dir, "src/components"), { recursive: true })
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "ES2020", lib: ["ES2020"], noEmit: true } }))
    writeFileSync(
      join(dir, "src/components/item.ts"),
      [
        "interface NavItem { isActive?: boolean }",
        "interface Hidden { isOpen?: boolean }",
        "export type { NavItem }",
        "export type BannerProps = { variant: \"default\" } | { variant: \"warning\" }",
      ].join("\n"),
    )
    const found = scanAll(dir, [{ platform: "web", dir: "src/components", tsconfig: "tsconfig.json" }])
    expect(found.map((d: { owner: string; prop: string }) => `${d.owner}.${d.prop}`).sort()).toEqual(["BannerProps.variant", "NavItem.isActive"])
    expect(found.find((d: { prop: string }) => d.prop === "variant")?.values).toEqual(["default", "warning"])
    const { violations } = summarize(vocabulary, found)
    expect(violations.map((v: { prop: string; rule: string }) => `${v.prop}:${v.rule}`).sort()).toEqual(["isActive:alias", "variant:values"])
  })

  it("リポジトリ全体の揺れが台帳と一致している（npm run check と同じ判定）", () => {
    const { violations } = summarize(vocabulary, scanAll(root))
    expect(crossCheck(vocabulary, violations)).toEqual([])
    expect(JSON.parse(readFileSync(join(root, "contracts/prop-vocabulary.json"), "utf8")).knownExceptions.length).toBe(violations.length)
  })
})
