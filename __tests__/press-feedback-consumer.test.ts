import { globSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { buildConsumerCss } from "../scripts/lib/consumer-css.mjs"

/**
 * 押下の反応の共通クラス `ksk-press-*`（src/styles/press.css）の契約。
 * 実ブラウザで押した直後の scale を見るのは __tests__/browser/press-feedback.test.tsx。
 * ここは consumer 入口の CSS・部品がクラスを使うこと・直書きが残らないことを見る。
 */
function resolveCss(path: string, seen = new Set<string>()): string {
  if (seen.has(path)) return ""
  seen.add(path)
  const source = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")
  return source.replace(/@import\s+"(\.[^"]+)"\s*;/g, (_m, rel: string) => resolveCss(join(dirname(path), rel), seen))
}

describe("ksk-press-* の CSS（consumer 入口）", () => {
  it("preset だけで 3 段のクラスが出る（safelist や @source に頼らない）", async () => {
    const css = await buildConsumerCss([])
    for (const name of ["ksk-press-strong", "ksk-press-medium", "ksk-press-weak"]) {
      expect(css, name).toContain(`.${name}`)
    }
    expect(css).toContain("--Motion-Press-Scale-Medium")
  })

  it("`tokens/motion` だけを import する構成でも、クラスの定義が届く", () => {
    const css = resolveCss("src/styles/motion.css")
    expect(css).toMatch(/\.ksk-press-medium\s*\{/)
    expect(css).toMatch(/--Motion-Press-Scale-Medium:\s*0\.97;/)
  })

  it("@layer components に置く（利用側の active:scale-* / transition-* が必ず勝つ）し、@utility にしない", () => {
    const css = readFileSync("src/styles/press.css", "utf8")
    expect(css).toMatch(/@layer components\s*\{/)
    expect(css).not.toMatch(/^@utility\b/m)
  })

  it("沈む側は Press（100ms）、戻る側は Fast、曲線は Press。行き過ぎる Bounce は使わない", () => {
    const css = readFileSync("src/styles/press.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "")
    expect(css).toContain("var(--Motion-Duration-Press, 100ms)")
    expect(css).toContain("var(--Motion-Duration-Fast, 150ms)")
    expect(css).toContain("var(--Motion-Easing-Press,")
    expect(css).not.toContain("Bounce")
  })

  it("disabled / aria-disabled は沈まない。縮み率は `scale` プロパティで当てる（利用側の transform と衝突しない）", () => {
    const css = readFileSync("src/styles/press.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "")
    expect(css).toContain(':not(\n      :disabled,\n      [aria-disabled="true"]\n    )')
    expect(css).toMatch(/scale:\s*var\(--ksk-press-scale\)/)
    expect(css).not.toMatch(/transform:/)
  })
})

describe("部品は押下の縮み率を直書きしない", () => {
  it("Web: 縮める active:scale-* が src の部品・lib に残っていない（拡大のスライダーつまみは対象外）", () => {
    const files = globSync("src/{components,lib}/**/*.{ts,tsx}").filter((f) => !f.includes(".stories."))
    const offenders = files.filter((f) =>
      /(?:\bactive:|:active\]:)scale-(?:[xy]-)?(?:\[0?\.[0-9]+\]|[0-9]{1,2}\b)/.test(readFileSync(f, "utf8")),
    )
    expect(offenders).toEqual([])
  })

  it("Button は variant と大きさで押下クラスを選び（アイコンだけ strong・それ以外 medium）、link は縮めない", async () => {
    const { buttonVariants } = await import("../src/lib/server-variants/button-variants")
    expect(buttonVariants({ variant: "default", size: "default" })).toContain("ksk-press-medium")
    expect(buttonVariants({ variant: "glass", size: "default" })).toContain("ksk-press-medium")
    expect(buttonVariants({ variant: "glass-accent", size: "icon-fab" })).toContain("ksk-press-medium")
    expect(buttonVariants({ variant: "ghost", size: "icon" })).toContain("ksk-press-strong")
    expect(buttonVariants({ variant: "default", size: "icon-sm" })).toContain("ksk-press-strong")
    const link = buttonVariants({ variant: "link", size: "default" })
    expect(link).not.toContain("ksk-press")
    expect(link).toContain("transition-colors")
    // glass は押下の Slow＋Bounce をやめた
    const glass = buttonVariants({ variant: "glass", size: "default" })
    expect(glass).not.toMatch(/Easing-Bounce|Duration-Slow|transition-all/)
    // 押下クラスの transition を Tailwind の transition-* が上書きしない
    for (const variant of ["default", "secondary", "ghost", "destructive", "glass"] as const) {
      expect(buttonVariants({ variant, size: "default" }), variant).not.toMatch(/\btransition-/)
    }
  })
})
