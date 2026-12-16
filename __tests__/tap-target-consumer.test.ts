import { globSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { buildConsumerCss } from "../scripts/lib/consumer-css.mjs"

/**
 * 押せる範囲の共通クラス `ksk-tap-target` / `ksk-tap-target-y`（src/styles/tap-target.css）の契約。
 * 実ブラウザでの前後比較・押せる範囲は __tests__/browser/tap-target.test.tsx。ここは consumer 入口
 * （README どおり `@import "tailwindcss"; @import "ksk-design-system/preset";`）のビルド結果を見る。
 */
/** CSS の相対 @import を再帰的に展開する（コメント内の例示は実 import と誤認しない） */
function resolveCss(path: string, seen = new Set<string>()): string {
  if (seen.has(path)) return ""
  seen.add(path)
  const source = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")
  return source.replace(/@import\s+"(\.[^"]+)"\s*;/g, (_m, rel: string) => resolveCss(join(dirname(path), rel), seen))
}

describe("ksk-tap-target の CSS（consumer 入口）", () => {
  it("preset だけで、候補に挙げなくても CSS が出る（safelist や @source に頼らない）", async () => {
    const css = await buildConsumerCss([])
    expect(css).toMatch(/\.ksk-tap-target::before/)
    expect(css).toMatch(/\.ksk-tap-target-y::before/)
  })

  it("@layer components に置かれている（utilities レイヤの利用側 className が必ず勝つ）", async () => {
    const css = await buildConsumerCss([])
    // components レイヤのブロックは複数ある（押下の ksk-press-* など）ので、全部をつないで見る
    const layer = [...css.matchAll(/@layer components\s*\{[\s\S]*?\n\}/g)].map((m) => m[0]).join("\n")
    expect(layer).toMatch(/\.ksk-tap-target::before/)
    expect(layer).toMatch(/\.ksk-tap-target-y::before/)
    // @utility（utilities レイヤ）にしない。同じレイヤだと出現順の勝負になり、利用側が必ず勝つ保証が無くなる
    expect(readFileSync("src/styles/tap-target.css", "utf8")).not.toMatch(/^@utility\b/m)
  })

  it("押せる範囲の下限は 44px（2.75rem）の固定値で、--spacing に依存しない", () => {
    const css = readFileSync("src/styles/tap-target.css", "utf8")
    expect(css.match(/min-(width|height):\s*2\.75rem;/g)).toHaveLength(3)
    expect(css).not.toMatch(/min-(width|height):[^;]*--spacing/)
  })

  it("部品は押せる範囲の拡張を個別に書かず、共通クラスを使う（8 か所の書き方がずれる再発を防ぐ）", () => {
    const files = globSync("src/{components,lib}/**/*.{ts,tsx}").filter((f) => !f.includes(".stories."))
    const offenders = files.filter((f) => /before:min-[hw]-11/.test(readFileSync(f, "utf8")))
    expect(offenders).toEqual([])
  })

  it("preset を使わない個別 subpath 構成（tokens/product-theme を読む）でも定義が届く", () => {
    // README の個別 subpath 構成（primitive + themes/* + semantic + product-theme + glass）。
    // クラス走査では生成されない通常の CSS なので、読み込み経路に無いと 44px の当たり判定が静かに消える
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { exports: Record<string, { default: string }> }
    const css = resolveCss(pkg.exports["./tokens/product-theme"].default.replace(/^\.\//, ""))
    expect(css).toMatch(/\.ksk-tap-target::before/)
    expect(css).toMatch(/\.ksk-tap-target-y::before/)
  })
})
