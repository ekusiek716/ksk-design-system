import { describe, expect, it } from "vitest"
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"

/**
 * P008（HEX ハードコード禁止）が、HTML の数値文字参照（`&#128204;` = 📌）の
 * 「#」+ 数字 6 桁を HEX 色と読んでいた。絵文字の符号位置は 10 進で 6 桁
 * （U+1F300 以降 = 127744〜）なので、絵文字の数値文字参照は必ず当たる。
 * belle-todo の Notes.tsx は「lint の誤検出」と書いた ignore を 3 か所に置いて
 * 回避していた（P008 は error なので、置かないと `ksk-ds lint` が失敗する）。
 */
function lintP008Lines(source: string): number[] {
  const dir = mkdtempSync(join(tmpdir(), "ksk-ds-p008-"))
  const srcDir = join(dir, "src")
  mkdirSync(srcDir)
  const file = join(srcDir, "Example.tsx")
  writeFileSync(file, source)
  const result = spawnSync(process.execPath, ["bin/init.js", "lint", file, "--format", "json"], {
    cwd: process.cwd(),
    encoding: "utf8",
  })
  const payload = JSON.parse(result.stdout) as { results: { ruleId: string; line: number }[] }
  return payload.results.filter((r) => r.ruleId === "P008").map((r) => r.line)
}

describe("P008: HTML の数値文字参照を HEX 色と読まない", () => {
  it("絵文字の数値文字参照（10 進 6 桁）は数えない", () => {
    const lines = lintP008Lines(
      [
        "export function Pin({ pinned }: { pinned: boolean }) {", // 1
        "  return (", // 2
        "    <>", // 3
        '      <span className="text-[var(--Object-Warning)] typo-body-sm">&#128204;</span>', // 4
        "      <span className={pinned ? 'text-[var(--Object-Warning)]' : 'text-[var(--Text-Disable)]'}>&#127881;&#128512;</span>", // 5
        '      <span aria-hidden="true">{"&#1234567;"}</span>', // 6
        "    </>", // 7
        "  )", // 8
        "}", // 9
      ].join("\n"),
    )
    expect(lines).toEqual([])
  })

  it("HEX 色はこれまでどおり数える（文字参照と同じ行でも）", () => {
    const lines = lintP008Lines(
      [
        "export function Pin() {", // 1
        "  return (", // 2
        "    <>", // 3
        '      <span style={{ color: "#FF0000" }}>赤</span>', // 4
        '      <span style={{ color: "#abcdef" }}>&#128204;</span>', // 5
        "      <span style={{ background: '#123456' }} />", // 6
        '      <span className="bg-[#00ff00]">緑</span>', // 7
        "    </>", // 8
        "  )", // 9
        "}", // 10
      ].join("\n"),
    )
    expect(lines).toEqual([4, 5, 6, 7])
  })
})
