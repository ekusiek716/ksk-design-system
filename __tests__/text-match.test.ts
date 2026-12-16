/**
 * Combobox / MultiSelect が共有する日本語の照合（src/lib/text-match.ts）。
 * 全角・半角、ひらがな・カタカナ、大文字・小文字、漢字に挟まれた ヶ/ケ/ヵ/が を同じものとして当てる。
 */
import { describe, expect, it } from "vitest"
import { matchesText, normalizeSearchText } from "../src/lib/text-match"

describe("normalizeSearchText", () => {
  it("全角英数・半角カナを NFKC でそろえ、カタカナをひらがなにする", () => {
    expect(normalizeSearchText("ＡＢＣ１２３")).toBe("abc123")
    expect(normalizeSearchText("ﾄｳｷｮｳ")).toBe("とうきょう")
    expect(normalizeSearchText("トウキョウ")).toBe("とうきょう")
  })
})

describe("matchesText", () => {
  it("大文字小文字を区別しない", () => {
    expect(matchesText("Tokyo Station", "tokyo")).toBe(true)
    expect(matchesText("tokyo", "TOKYO")).toBe(true)
  })

  it("全角と半角を区別しない（英数・カナ・記号）", () => {
    expect(matchesText("Plan-100", "ｐｌａｎ－１００")).toBe(true)
    expect(matchesText("ＡＢＣ商事", "abc")).toBe(true)
    expect(matchesText("トウキョウ", "ﾄｳｷｮｳ")).toBe(true)
  })

  it("ひらがなとカタカナを区別しない", () => {
    expect(matchesText("トウキョウ駅", "とうきょう")).toBe(true)
    expect(matchesText("とうきょう駅", "トウキョウ")).toBe(true)
  })

  it("漢字に挟まれた ヶ / ケ / ヵ / が を同一視する", () => {
    expect(matchesText("市ケ谷", "市ヶ谷")).toBe(true)
    expect(matchesText("霞ケ関", "霞が関")).toBe(true)
    expect(matchesText("千駄ケ谷", "千駄ヶ")).toBe(true)
  })

  it("同一視は追加で当てるだけで、素の部分一致は失わない", () => {
    expect(matchesText("霞が関", "が関")).toBe(true)
    expect(matchesText("市ケ谷", "ケ谷")).toBe(true)
  })

  it("漢字に挟まれていない が・ケ は同一視しない（ケーキ ≠ がーき）", () => {
    expect(matchesText("ケーキ", "が")).toBe(false)
    expect(matchesText("ありがとう", "ケ")).toBe(false)
  })

  it("配列は どれか 1 つに当たれば true", () => {
    expect(matchesText(["渋谷", "しぶや"], "シブヤ")).toBe(true)
    expect(matchesText(["渋谷", "しぶや"], "新宿")).toBe(false)
  })

  it("当たらない文字は false。空の query は何にでも当たる", () => {
    expect(matchesText("東京", "大阪")).toBe(false)
    expect(matchesText("東京", "")).toBe(true)
  })
})
