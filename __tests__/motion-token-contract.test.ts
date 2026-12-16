import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

/**
 * モーショントークン（src/styles/motion.css）の不変条件。issue #263。
 *
 * 目的は「体感が勝手に増殖しないこと」。通常UIをStandardへ統合し、
 * 方向性・触感を持つ表現だけを専用カーブとして固定する。
 */

const motion = readFileSync("src/styles/motion.css", "utf8")
// 本体は preset-core.css（preset.css は preset-core + safelist の薄い入口）
const preset = readFileSync("src/preset-core.css", "utf8")

/** :root ブロック（reduced-motion の再定義より前）から拾う */
const rootBlock = motion.slice(0, motion.indexOf("@media"))

function token(name: string): string {
  const m = rootBlock.match(new RegExp(`--${name}:\\s*([^;]+);`))
  if (!m) throw new Error(`--${name} が motion.css に無い`)
  return m[1].trim()
}

describe("motion トークン contract", () => {
  it("duration の値が DESIGN.md / 既存実装と一致する", () => {
    expect(token("Motion-Duration-Fast")).toBe("150ms")
    expect(token("Motion-Duration-Base")).toBe("200ms")
    expect(token("Motion-Duration-Slow")).toBe("300ms")
    expect(token("Motion-Duration-Slower")).toBe("500ms")
    expect(token("Motion-Duration-Sheet-Enter")).toBe("320ms")
    expect(token("Motion-Duration-Sheet-Settle")).toBe("280ms")
    expect(token("Motion-Duration-Ring")).toBe("400ms")
    expect(token("Motion-Duration-Press")).toBe("100ms")
    expect(token("Motion-Duration-Crossfade")).toBe("150ms")
  })

  it("spring は Apple 式の 2 値（減衰比・応答 ms）で持つ", () => {
    expect(token("Motion-Spring-Standard-Damping-Ratio")).toBe("1")
    expect(token("Motion-Spring-Standard-Response")).toBe("350ms")
    expect(token("Motion-Spring-Momentum-Damping-Ratio")).toBe("0.8")
    expect(token("Motion-Spring-Momentum-Response")).toBe("300ms")
  })

  it("easing は6つの実カーブに限定し、旧名はStandard aliasにする", () => {
    expect(token("Motion-Easing-Standard")).toBe("cubic-bezier(0, 0, 0.58, 1)")
    expect(token("Motion-Easing-Accelerate")).toBe("cubic-bezier(0.42, 0, 1, 1)")
    expect(token("Motion-Easing-Emphasized")).toBe("cubic-bezier(0.32, 0.72, 0, 1)")
    expect(token("Motion-Easing-Decelerate")).toBe("cubic-bezier(0.16, 1, 0.3, 1)")
    expect(token("Motion-Easing-Bounce")).toBe("cubic-bezier(0.34, 1.56, 0.64, 1)")
    expect(token("Motion-Easing-Press")).toBe("cubic-bezier(0.25, 1, 0.5, 1)")
    expect(token("Motion-Easing-Snappy")).toBe("var(--Motion-Easing-Standard)")
    expect(token("Motion-Easing-Default")).toBe("var(--Motion-Easing-Standard)")
    expect(token("Motion-Easing-InOut")).toBe("var(--Motion-Easing-Standard)")
    expect(new Set([...rootBlock.matchAll(/cubic-bezier\([^)]+\)/g)].map((m) => m[0])).size).toBe(6)
  })

  it("押下の縮み率は 3 段で、押すほど小さくなる順に並び、動きを減らす設定では 1 になる", () => {
    const strong = Number(token("Motion-Press-Scale-Strong"))
    const medium = Number(token("Motion-Press-Scale-Medium"))
    const weak = Number(token("Motion-Press-Scale-Weak"))
    expect([strong, medium, weak]).toEqual([0.94, 0.97, 0.98])
    expect(strong).toBeLessThan(medium)
    expect(medium).toBeLessThan(weak)
    // 押した瞬間に沈むための沈み側は Fast より短い
    expect(parseInt(token("Motion-Duration-Press"))).toBeLessThan(parseInt(token("Motion-Duration-Fast")))
    const reduced = motion.slice(motion.indexOf("@media"))
    for (const level of ["Strong", "Medium", "Weak"]) {
      expect(reduced).toMatch(new RegExp(`--Motion-Press-Scale-${level}:\\s*1;`))
    }
  })

  it("コンポーネントはdeprecated easing aliasを使わない", async () => {
    const { globSync } = await import("node:fs")
    const files = globSync("src/{components,lib}/**/*.{ts,tsx}")
    const offenders = files.filter((file) =>
      /Motion-Easing-(Snappy|Default|InOut)/.test(readFileSync(file, "utf8"))
    )
    expect(offenders).toEqual([])
  })

  it("prefers-reduced-motion で全 duration が 0 近傍に落ちる（Crossfade だけは残す）", () => {
    const reduced = motion.slice(motion.indexOf("@media"))
    // Crossfade は「動きの代わりのフェード」の尺。動きを減らす設定でもフェードは消さない（docs/motion-feel.md）
    const keep = new Set(["Motion-Duration-Crossfade"])
    for (const k of keep) {
      expect(reduced, `${k} は reduced-motion で上書きしない`).not.toMatch(new RegExp(`--${k}:`))
    }
    const durations = [...rootBlock.matchAll(/--(Motion-Duration-[A-Za-z-]+):/g)]
      .map((m) => m[1])
      .filter((d) => !keep.has(d))
    expect(durations.length).toBeGreaterThan(0)
    for (const d of durations) {
      expect(reduced, `${d} が reduced-motion で上書きされていない`).toMatch(
        new RegExp(`--${d}:\\s*0\\.01ms;`)
      )
    }
    // 0 ではなく 0.01ms —— transitionend / animationend を待つ実装を止めないため
    expect(reduced).not.toMatch(/--Motion-Duration-[A-Za-z-]+:\s*0(ms)?;/)
  })

  it("素の ease-out / cubic-bezier がコンポーネントに残っていない", async () => {
    // 「2 種類の ease-out」を取り違えると体感が静かに変わるため、
    // 曲線は必ずトークン経由で指定する。
    const { globSync } = await import("node:fs")
    const files = globSync("src/{components,lib}/**/*.{ts,tsx}").filter(
      (f) => !f.includes(".stories.")
    )
    // コメント内の解説文（「元の 0.4s ease を…」等）は対象外にする
    const stripComments = (src: string) =>
      src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")

    const offenders = files.filter((f) => {
      const src = stripComments(readFileSync(f, "utf8"))
      // 素の easing キーワード（ease / ease-in / ease-out / ease-in-out / linear）と
      // 生の cubic-bezier。SVG の linearGradient は単語境界で除外される。
      return (
        /(?<!--Motion-Easing-)(?<![\w-])(ease-in-out|ease-in|ease-out|ease|linear)(?![\w-])/.test(src) ||
        /cubic-bezier\(/.test(src)
      )
    })
    expect(offenders).toEqual([])
  })

  it("単体 import できる CSS は --Motion-* にフォールバックを持つ", () => {
    // glass.css は `ksk-design-system/glass` として motion.css 抜きで import できる。
    // フォールバックが無いと var() が解決できず transition ごと無効になる。
    const glass = readFileSync("src/styles/glass.css", "utf8")
    const refs = [...glass.matchAll(/var\(--Motion-[A-Za-z-]+([^)]*)\)/g)]
    expect(refs.length).toBeGreaterThan(0)
    for (const m of refs) {
      expect(m[1].trim(), `フォールバック無し: ${m[0]}`).toMatch(/^,/)
    }
  })

  it("preset-core.css が motion.css を読み込んでいる", () => {
    expect(preset).toContain('@import "./styles/motion.css"')
  })

  it("@theme inline のアニメーションがトークンを参照している", () => {
    expect(preset).toMatch(/--animate-fade-in:\s*fade-in var\(--Motion-Duration-Fast\)/)
    expect(preset).toMatch(/--animate-fade-in-up:\s*fade-in-up var\(--Motion-Duration-Base\)/)
  })
})
