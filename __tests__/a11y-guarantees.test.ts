import { describe, expect, it } from "vitest"
import {
  activeTestTitles,
  checkA11yGuarantees,
  componentNames,
  interactionStoryStatus,
  loadLedger,
} from "../scripts/lib/a11y-guarantees.mjs"

const root = process.cwd()

type Ledger = {
  vocabulary: Record<string, { label: string; description: string; methods: string[] }>
  components: Record<string, Record<string, { verifiedBy: Array<Record<string, string>> }>>
  pending: { reason: string; expires: null; names: string[] }
}

function fresh(): Ledger {
  return structuredClone(loadLedger(root))
}

function errorsOf(mutate: (ledger: Ledger) => void) {
  const ledger = fresh()
  mutate(ledger)
  return checkA11yGuarantees(root, { ledger }).errors as string[]
}

describe("読みやすさの保証の台帳", () => {
  it("現在の台帳は検査を通る（語彙 10〜20 語・主要部品 5 個以上）", () => {
    const { errors, stats } = checkA11yGuarantees(root)
    expect(errors).toEqual([])
    expect(stats.vocabulary).toBeGreaterThanOrEqual(10)
    expect(stats.vocabulary).toBeLessThanOrEqual(20)
    expect(stats.components).toBeGreaterThanOrEqual(5)
    // 上限は置かない。pending の部品は語彙で書けたら components へ移す運用で、増えていくのが正しい
    expect(stats.components + stats.pending).toBe(componentNames(root).size)
  })

  it("語彙に無い主張は落とす", () => {
    const errors = errorsOf((ledger) => {
      ledger.components.Button["screen-reader-friendly"] = { verifiedBy: [{ kind: "axe", file: "src/components/ui/button.stories.tsx" }] }
    })
    expect(errors.join("\n")).toContain("Button.screen-reader-friendly: 語彙に無い主張です")
  })

  it("検証の無い主張は落とす", () => {
    const errors = errorsOf((ledger) => {
      ledger.components.Button["keyboard-operable"] = { verifiedBy: [] }
    })
    expect(errors.join("\n")).toContain("Button.keyboard-operable: 検証（verifiedBy）の無い主張です")
  })

  it("存在しないテストのタイトル・ファイルを指す主張は落とす", () => {
    const errors = errorsOf((ledger) => {
      ledger.components.Button["accessible-name"].verifiedBy = [
        { kind: "unit", file: "__tests__/button-loading.test.tsx", test: "そんなテストは無い" },
        { kind: "unit", file: "__tests__/no-such-file.test.tsx", test: "x のテスト" },
      ]
    })
    const text = errors.join("\n")
    expect(text).toContain("タイトル「そんなテストは無い」の（skip / todo でない）テストがありません")
    expect(text).toContain("__tests__/no-such-file.test.tsx が見つかりません")
  })

  it("語が許さない検証方法（強制カラーを jsdom の単体テストで、など）は落とす", () => {
    const errors = errorsOf((ledger) => {
      ledger.components.Button["forced-colors"].verifiedBy = [
        { kind: "unit", file: "__tests__/button-loading.test.tsx", test: "loading 中は aria-busy / aria-disabled を持ち、disabled 属性は付けない" },
      ]
    })
    expect(errors.join("\n")).toContain("「forced-colors」は unit では検証できない語です")
  })

  it("interaction は tags に interaction と play を持つストーリーだけ", () => {
    const errors = errorsOf((ledger) => {
      ledger.components.Button["touch-target"].verifiedBy = [{ kind: "interaction", file: "src/components/ui/button.stories.tsx", story: "Default" }]
    })
    expect(errors.join("\n")).toMatch(/Default (は tags に "interaction" か "interaction-demo" と play を持つストーリーではありません|がありません)/)
  })

  it("別の部品のテストを指す主張は落とす", () => {
    const errors = errorsOf((ledger) => {
      ledger.components.Select["axe-clean"].verifiedBy = [{ kind: "axe", file: "src/components/ui/button.stories.tsx" }]
    })
    expect(errors.join("\n")).toContain("button.stories.tsx に Select が出てきません")
  })

  it("components.json の部品が components にも pending にも無ければ落とす。両方にあっても落とす", () => {
    const missing = errorsOf((ledger) => {
      ledger.pending.names = ledger.pending.names.filter((name) => name !== "Badge")
    })
    expect(missing.join("\n")).toContain("Badge: components にも pending にもありません")
    const both = errorsOf((ledger) => {
      ledger.pending.names.push("Button")
    })
    expect(both.join("\n")).toContain("pending: Button は components にもあります")
  })

  it("skip / todo / fails・コメントアウト・別テストの本文の文字列はタイトルとして数えない", () => {
    const source = [
      'it.skip("飛ばしたテスト", () => {})',
      'it.todo("まだのテスト")',
      'it.fails("失敗を期待するテスト", () => {})',
      '// it("コメントのテスト", () => {})',
      'it("関係ないテスト", () => {',
      '  expect(x).toBe("本文の文字列")',
      '})',
      'describe.skip("飛ばした群", () => {})',
      'it.each(["a", "b"] as const)(',
      '  "%s: 表で回るテスト",',
      '  () => {},',
      ')',
      'test.concurrent("並行のテスト", async () => {})',
      'describe.skip("飛ばした群2", () => {',
      '  it("飛ばした群の中のテスト", () => { f(1) })',
      '})',
    ].join("\n")
    expect(activeTestTitles(source)).toEqual(["関係ないテスト", "%s: 表で回るテスト", "並行のテスト"])
  })

  it("コメントアウトした play は play として数えない", () => {
    const story = 'export const A: Story = {\n  tags: ["interaction"],\n  // play: async () => {},\n}\nexport const B: Story = { tags: ["interaction"], play: async () => {} }\n'
    expect(interactionStoryStatus(story, "A")).toMatchObject({ exists: true, tagged: true, hasPlay: false })
    expect(interactionStoryStatus(story, "B")).toMatchObject({ exists: true, tagged: true, hasPlay: true })
    const demo = 'export const D: Story = { tags: ["interaction-demo", "!autodocs"], play: async () => {} }\nexport const E: Story = { tags: ["interaction-demos"], play: async () => {} }\n'
    expect(interactionStoryStatus(demo, "D")).toMatchObject({ tagged: true, hasPlay: true })
    expect(interactionStoryStatus(demo, "E")).toMatchObject({ tagged: false })
    const argsOnly = 'export const U: Story = {\n  tags: ["interaction"],\n  args: { label: "play, pause" },\n}\n'
    expect(interactionStoryStatus(argsOnly, "U")).toMatchObject({ hasPlay: false })
  })
})
