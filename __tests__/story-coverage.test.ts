import { describe, expect, it } from "vitest"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
  collectDeclaredStoryComponents,
  crossCheckStories,
  declaredStoryComponents,
  findStoryGaps,
  isComponentName,
} from "../scripts/lib/story-coverage.mjs"

/**
 * 「story の無い公開部品を落とす」検査（scripts/check-story-coverage.mjs）の判定。
 * story が無い部品は axe・interaction の検査から静かに外れるので、
 * 外れているのに通ってしまう（見逃し）ことと、直ったのに台帳に残る（飾りの登録）ことを両方止める。
 */
type Component = { importPath: string; exports: string[]; stories: string[] }
const component = (name: string, stories: string[] = [], exports = [name]): Component => ({
  importPath: `@/components/ui/${name.toLowerCase()}`,
  exports,
  stories,
})
const noFile = () => false

describe("isComponentName", () => {
  it("PascalCase は部品、全部大文字の定数は部品ではない", () => {
    expect(isComponentName("Button")).toBe(true)
    expect(isComponentName("SemanticIcon")).toBe(true)
    expect(isComponentName("SOCIAL_ICON_DATA")).toBe(false)
    expect(isComponentName("useToast")).toBe(false)
  })
})

describe("declaredStoryComponents", () => {
  it("meta の component: だけを拾う（深い階層の component: は拾わない）", () => {
    const source = [
      "const meta = {",
      '  title: "Foundation/Semantic Icons",',
      "  component: SemanticIcon,",
      '  parameters: { docs: { description: { component: "説明文" } } },',
      "}",
      "const nested = {",
      "    component: NotMeta,",
      "}",
      "export const Default = {}",
    ].join("\n")
    expect([...declaredStoryComponents(source)]).toEqual(["SemanticIcon"])
  })

  it("story を 1 つも export していないファイルの component: は数えない（最後の story を消して meta だけ残った場合）", () => {
    const metaOnly = 'import type { Meta } from "@storybook/react"\nconst meta = {\n  title: "Components/Button",\n  component: Button,\n} satisfies Meta<typeof Button>\nexport default meta\nexport const helper = () => null\n'
    expect([...declaredStoryComponents(metaOnly)]).toEqual([])
    const root = mkdtempSync(join(tmpdir(), "ksk-story-coverage-"))
    mkdirSync(join(root, "src"), { recursive: true })
    writeFileSync(join(root, "src", "button.stories.tsx"), metaOnly)
    const declared = collectDeclaredStoryComponents([join(root, "src")])
    // 収集 → 判定まで通して、story の無い部品として残ること
    expect(findStoryGaps([component("Button")], declared, () => true).map((gap) => gap.target)).toEqual(["@/components/ui/button"])
  })

  it("ディレクトリを走査して集める（node_modules は見ない）", () => {
    const root = mkdtempSync(join(tmpdir(), "ksk-story-coverage-"))
    mkdirSync(join(root, "src", "icons"), { recursive: true })
    mkdirSync(join(root, "src", "node_modules"), { recursive: true })
    writeFileSync(join(root, "src", "icons", "a.stories.tsx"), "export default {\n  component: Alpha,\n}\nexport const Default = {}\n")
    writeFileSync(join(root, "src", "node_modules", "b.stories.tsx"), "export default {\n  component: Hidden,\n}\nexport const Default = {}\n")
    expect([...collectDeclaredStoryComponents([join(root, "src"), join(root, "missing")])]).toEqual(["Alpha"])
  })
})

describe("findStoryGaps", () => {
  it("story がある部品は通し、無い部品だけを返す", () => {
    const gaps = findStoryGaps([component("Button", ["Default"]), component("ErrorBoundary")], new Set(), noFile)
    expect(gaps).toEqual([{ target: "@/components/ui/errorboundary", names: ["ErrorBoundary"], reason: "story がありません" }])
  })

  it("別の場所の story が meta の component: で指していれば、story があるとみなす", () => {
    const gaps = findStoryGaps([component("SemanticIcon", [], ["SEMANTIC_ICONS", "SemanticIcon"])], new Set(["SemanticIcon"]), noFile)
    expect(gaps).toEqual([])
  })

  it("定数だけを export するデータのファイルは部品として数えない", () => {
    expect(findStoryGaps([component("x", [], ["SOCIAL_ICON_DATA", "SOCIAL_ICON_LABELS"])], new Set(), noFile)).toEqual([])
  })

  it("stories ファイルはあるのに story を読み取れないときは、理由を分けて落とす", () => {
    const gaps = findStoryGaps([component("Card")], new Set(), () => true)
    expect(gaps[0].reason).toContain("1 つも読み取れません")
  })
})

describe("crossCheckStories", () => {
  const entry = (target: string, rule = "no-story") => ({ target, rule, reason: "x".repeat(12), issue: "#968", reviewBy: "2027-03-31" })
  const gap = { target: "@/components/ui/errorboundary", names: ["ErrorBoundary"], reason: "story がありません" }

  it("台帳に載っていない story 無しは失敗にする（見逃さない）", () => {
    const errors = crossCheckStories([gap], [])
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain("@/components/ui/errorboundary")
    expect(errors[0]).toContain("stories 区分")
  })

  it("台帳に載っていれば通す", () => {
    expect(crossCheckStories([gap], [entry(gap.target)])).toEqual([])
  })

  it("story が付いたのに残っている登録（使われていない登録）は失敗にする", () => {
    const errors = crossCheckStories([], [entry(gap.target)])
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain("使われていない登録")
  })

  it("rule が no-story でない登録は失敗にする", () => {
    expect(crossCheckStories([gap], [entry(gap.target, "color-contrast")]).join("\n")).toContain('"no-story"')
  })
})
