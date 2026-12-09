import { describe, expect, it } from "vitest"
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import { P029_CLASSNAME_INTERPOLATION, isP029TemplateLiteralExempt } from "../bin/lint.js"

/**
 * P029（テンプレートリテラルで className を組み立てない）の pattern が
 * `className=.*\$\{` で、className の値ではなく「同じ行の後ろのどこか」にある
 * `${` に当たっていた。`<caption className="sr-only">{`選んだ ${n} 点`}</caption>` や
 * `<ul className="flex" aria-label={`${name}の区画`}>` のように、className は普通の
 * 文字列で、テンプレートリテラルは子要素・aria-label・id 側にある行まで報告していた。
 * ~/Localdev の使う側 13 か所で 192 件中 69 件がこの形だった（trip-todo は `--max-warnings 175` で
 * warning の件数を数えている）。
 */
function p029Lines(source: string): number[] {
  const dir = mkdtempSync(join(tmpdir(), "ksk-ds-p029-scope-"))
  const srcDir = join(dir, "src")
  mkdirSync(srcDir)
  const file = join(srcDir, "Example.tsx")
  writeFileSync(file, source)
  const result = spawnSync(process.execPath, ["bin/init.js", "lint", file, "--format", "json"], {
    cwd: process.cwd(),
    encoding: "utf8",
  })
  const payload = JSON.parse(result.stdout) as { results: { ruleId: string; line: number }[] }
  return payload.results.filter((r) => r.ruleId === "P029").map((r) => r.line)
}

describe("P029: className の値の外にあるテンプレートリテラルは数えない", () => {
  it("className が普通の文字列・式で、${ が子要素や別の属性にある行は数えない", () => {
    const lines = p029Lines(
      [
        "export function Example({ n, name, id, styles, pct }: any) {", // 1
        "  return (", // 2
        "    <>", // 3
        '      <caption className="sr-only">{`選んだ ${n} 点の比較`}</caption>', // 4
        '      <ul className="flex flex-col gap-1" aria-label={`${name}の区画`} />', // 5
        "      <p className='typo-label-md' id={`${id}-label`} />", // 6
        "      <span className={styles.badge}>{`${pct}%`}</span>", // 7
        '      <Widget icon={<Box size={14} className="text-[var(--Brand-Primary)]" />} value={`${pct}%`} />', // 8
        "      <span className={pct > 0 ? 'a' : 'b'} title={`${name}`} />", // 9
        "    </>", // 10
        "  )", // 11
        "}", // 12
      ].join("\n"),
    )
    expect(lines).toEqual([])
  })

  it("className の値のテンプレートリテラルはこれまでどおり数える", () => {
    const lines = p029Lines(
      [
        "export function Example({ color, x, cond, fn }: any) {", // 1
        "  return (", // 2
        "    <>", // 3
        "      <div className={`bg-${color}`} />", // 4
        '      <span className="a">{x}</span><b className={`p-2 ${color}`} />', // 5
        "      <div className={cond ? `a` : `b-${x}`} />", // 6
        "      <div className={fn({ a: 1 }, `bg-${color}`)} />", // 7
        "      <div className={fn({ a: { b: 1 } }, `bg-${color}`)} />", // 8
        "      <div className={`text-sm ${", // 9
        "        cond ? color : x", // 10
        "      }`} />", // 11
        "      <div className={'base ' + `${color}`} />", // 12
        "      <div className={clsx({ [`bg-${color}`]: cond })} />", // 13
        '      <div className={classNames("base", { [`text-${x}`]: x })} />', // 14
        "      <div className={[x].map((v) => { return `c-${v}` }).join(' ')} />", // 15
        "      <div className={fn({ a: { b: `${x}` } })} />", // 16
        "    </>", // 17
        "  )", // 18
        "}", // 19
      ].join("\n"),
    )
    expect(lines).toEqual([4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16])
  })

  it("例外判定（#464）は className の値のテンプレートリテラルを見る", () => {
    // className より前に別のテンプレートリテラルがあっても、className 側の補間が
    // 文字列リテラルだけなら例外にする
    expect(
      isP029TemplateLiteralExempt(
        '<span className="a">{`${x}`}</span><b className={`p-2 ${cond ? "a" : "b"}`} />',
      ),
    ).toBe(true)
    // className 側の補間が識別子なら例外にしない（前の className の値は関係ない）
    expect(
      isP029TemplateLiteralExempt(
        '<span className={`a ${on && "b"}`} /><b className={`p-2 ${color}`} />',
      ),
    ).toBe(false)
    // 従来の形
    expect(isP029TemplateLiteralExempt('className={`base ${cond ? "a" : "b"}`}')).toBe(true)
    expect(isP029TemplateLiteralExempt("className={`bg-${color}`}")).toBe(false)
  })

  it("行末コメントの中の className は例外判定に混ぜない", () => {
    const lines = p029Lines(
      [
        "export function Example() {", // 1
        '  return <div className={`bg-${"a"}`} /> // className={`${x}`}', // 2
        "}", // 3
      ].join("\n"),
    )
    expect(lines).toEqual([])
  })

  it("bin/lint.js の正規表現と contracts/rules.json の pattern が同じ", () => {
    const rules = JSON.parse(readFileSync("contracts/rules.json", "utf8")) as {
      prohibited: { id: string; pattern: string }[]
    }
    const pattern = rules.prohibited.find((rule) => rule.id === "P029")?.pattern
    expect(P029_CLASSNAME_INTERPOLATION.source).toBe(pattern)
  })
})
