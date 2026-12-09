import { describe, expect, it } from "vitest"
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"

/**
 * P012（任意値スペーシング禁止・error）の pattern は `(p|px|…|m|…)-\[[0-9]+px\]` で、
 * クラス名の先頭を見ていなかった。そのため位置指定の `top-[73px]` の末尾 `p-[73px]`、
 * `bottom-[80px]` の末尾 `m-[80px]` に当たり、余白ではないのに error として報告していた
 * （pita-diy の apps/web/test/search-ux.test.ts:275 の `top-[73px]` で実際に出ていた）。
 */
function lintP012Lines(source: string): number[] {
  const dir = mkdtempSync(join(tmpdir(), "ksk-ds-p012-"))
  const srcDir = join(dir, "src")
  mkdirSync(srcDir)
  const file = join(srcDir, "Example.tsx")
  writeFileSync(file, source)
  const result = spawnSync(process.execPath, ["bin/init.js", "lint", file, "--format", "json"], {
    cwd: process.cwd(),
    encoding: "utf8",
  })
  const payload = JSON.parse(result.stdout) as { results: { ruleId: string; line: number }[] }
  return payload.results.filter((r) => r.ruleId === "P012").map((r) => r.line)
}

describe("P012: クラス名の途中から当たらない", () => {
  it("位置指定（top / bottom / -top）の px 任意値は数えない", () => {
    const lines = lintP012Lines(
      [
        "export function Badge() {", // 1
        "  return (", // 2
        "    <>", // 3
        '      <div className="sticky top-[73px] bg-[var(--Surface-Primary)]" />', // 4
        '      <div className="fixed bottom-[80px] right-4" />', // 5
        '      <span className="absolute -top-[3px] md:bottom-[12px]" />', // 6
        "    </>", // 7
        "  )", // 8
        "}", // 9
      ].join("\n"),
    )
    expect(lines).toEqual([])
  })

  it("余白の px 任意値はこれまでどおり数える（前置バリアント・負の値・important を含む）", () => {
    const lines = lintP012Lines(
      [
        "export function Box() {", // 1
        "  return (", // 2
        "    <>", // 3
        '      <div className="p-[17px]" />', // 4
        '      <div className="flex px-[10px]" />', // 5
        '      <div className="md:mt-[6px]" />', // 6
        '      <div className="-mb-[2px]" />', // 7
        '      <div className="!gap-[5px]" />', // 8
        '      <div className="space-y-[3px]" />', // 9
        '      <div className={cn("top-[4px]", "py-[9px]")} />', // 10
        '      <div className="sticky top-[73px] pl-[6px]" />', // 11
        '      <div className="p-[4px]!" />', // 12
        '      <div className="2xl:p-[3px]" />', // 13
        '      <div className="[&>*]:mt-[3px]" />', // 14
        "    </>", // 15
        "  )", // 16
        "}", // 17
      ].join("\n"),
    )
    expect(lines).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14])
  })
})
