import { globSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { scales } from "../src/tokens/native"

/**
 * 動き（Motion）と重なり順（z-index）のトークンが、Web の正本と native で同じ値であることの契約。
 *
 * Web の正本は src/styles/motion.css / z-index.css。native はそれを CSS のまま読めないので、
 * scripts/generate-platform-tokens.mjs が :root の宣言を読んで scales.motion / scales.zIndex に写す
 * （tokens.json には置かない。二重定義を作らない）。ここでは
 *   1. 生成された値が Web の CSS（このテスト自身が別の正規表現で読む）と一致する
 *   2. Web で宣言されたトークンが 1 つも落ちていない
 *   3. native の部品が時間・重なり順を直書きしていない（残している直書きは理由つきの一覧だけ）
 * を固定する。生成物が古いときは `npm run lint:tokens` が落ちる。
 */

/** `Sheet-Enter` / `SkipLink` → `sheetEnter` / `skipLink`（生成スクリプトと同じ変換） */
const camel = (name: string) => name.replace(/-(\w)/g, (_m, c: string) => c.toUpperCase()).replace(/^\w/, (c) => c.toLowerCase())
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "")
const motionCss = stripComments(readFileSync("src/styles/motion.css", "utf8"))
const zIndexCss = stripComments(readFileSync("src/styles/z-index.css", "utf8"))
/** :root（prefers-reduced-motion の再定義より前） */
const motionRoot = motionCss.slice(0, motionCss.indexOf("@media"))

describe("Web の motion.css と scales.motion が同じ値", () => {
  it("duration は Web と同じ（ms）", () => {
    expect(scales.motion.duration).toEqual({
      fast: 150,
      base: 200,
      slow: 300,
      slower: 500,
      sheetEnter: 320,
      sheetSettle: 280,
      ring: 400,
      press: 100,
      crossfade: 150,
    })
  })

  it("spring は Apple 式の 2 値と、native の Animated.spring 用の 3 値（質量 1）を持つ", () => {
    expect(scales.motion.spring).toEqual({
      standard: { dampingRatio: 1, response: 0.35, stiffness: 322.2728, damping: 35.9039, mass: 1 },
      momentum: { dampingRatio: 0.8, response: 0.3, stiffness: 438.6491, damping: 33.5103, mass: 1 },
    })
    const springs = [...motionRoot.matchAll(/--Motion-Spring-([A-Za-z]+)-Response:\s*(\d+(?:\.\d+)?)ms;/g)]
    expect(Object.keys(scales.motion.spring)).toHaveLength(springs.length)
    for (const [, name, ms] of springs) {
      const spring = scales.motion.spring[camel(name) as keyof typeof scales.motion.spring]
      expect(spring.response, name).toBe(Number(ms) / 1000)
      expect(spring.stiffness, name).toBeCloseTo(((2 * Math.PI) / spring.response) ** 2, 3)
      expect(spring.damping, name).toBeCloseTo((4 * Math.PI * spring.dampingRatio) / spring.response, 3)
    }
  })

  it("easing は Web の cubic-bezier と同じ 4 つ組（旧名 alias は出さない）", () => {
    expect(scales.motion.easing).toEqual({
      standard: [0, 0, 0.58, 1],
      emphasized: [0.32, 0.72, 0, 1],
      accelerate: [0.42, 0, 1, 1],
      decelerate: [0.16, 1, 0.3, 1],
      bounce: [0.34, 1.56, 0.64, 1],
      press: [0.25, 1, 0.5, 1],
    })
    expect(Object.keys(scales.motion.easing)).not.toEqual(expect.arrayContaining(["snappy"]))
  })

  it("motion.css の宣言を 1 つも落とさない（Web に足したら native にも出る）", () => {
    const durations = [...motionRoot.matchAll(/--Motion-Duration-([A-Za-z-]+):\s*(\d+)ms;/g)]
    expect(durations.length).toBeGreaterThan(0)
    expect(Object.keys(scales.motion.duration)).toHaveLength(durations.length)
    for (const [, name, ms] of durations) {
      expect(scales.motion.duration[camel(name) as keyof typeof scales.motion.duration], name).toBe(Number(ms))
    }
    const curves = [...motionRoot.matchAll(/--Motion-Easing-([A-Za-z-]+):\s*cubic-bezier\(([^)]+)\);/g)]
    expect(Object.keys(scales.motion.easing)).toHaveLength(curves.length)
    for (const [, name, args] of curves) {
      const key = camel(name) as keyof typeof scales.motion.easing
      expect(scales.motion.easing[key], name).toEqual(args.split(",").map((n) => Number(n.trim())))
    }
    // 押下の縮み率（--Motion-Press-Scale-*）も 1 つも落とさない。動きを減らす設定の 1 は
    // @media の中にあり motionRoot に含まれないので、native へは通常時の値だけが出る。
    const pressScales = [...motionRoot.matchAll(/--Motion-Press-Scale-([A-Za-z-]+):\s*([\d.]+);/g)]
    expect(pressScales.length).toBeGreaterThan(0)
    expect(Object.keys(scales.motion.pressScale)).toHaveLength(pressScales.length)
    for (const [, name, value] of pressScales) {
      expect(scales.motion.pressScale[camel(name) as keyof typeof scales.motion.pressScale], name).toBe(Number(value))
    }
  })
})

describe("Web の z-index.css と scales.zIndex が同じ値", () => {
  it("段の値は Web と同じ", () => {
    expect(scales.zIndex).toEqual({
      base: 0,
      raised: 10,
      sticky: 30,
      nav: 40,
      floating: 45,
      overlay: 50,
      modal: 60,
      alertOverlay: 900,
      alert: 910,
      coachmarkOverlay: 950,
      coachmark: 960,
      popover: 1000,
      toast: 1100,
      tooltip: 1200,
      skipLink: 1300,
    })
  })

  it("z-index.css の宣言を 1 つも落とさない", () => {
    const zs = [...zIndexCss.matchAll(/--Z-([A-Za-z-]+):\s*(-?\d+);/g)]
    expect(zs.length).toBeGreaterThan(0)
    expect(Object.keys(scales.zIndex)).toHaveLength(zs.length)
    for (const [, name, value] of zs) {
      expect(scales.zIndex[camel(name) as keyof typeof scales.zIndex], name).toBe(Number(value))
    }
  })

  it("下から上への順序は Web と同じ（同値の段なし）", () => {
    const order = [
      "base",
      "raised",
      "sticky",
      "nav",
      "floating",
      "overlay",
      "modal",
      "alertOverlay",
      "alert",
      "coachmarkOverlay",
      "coachmark",
      "popover",
      "toast",
      "tooltip",
      "skipLink",
    ] as const
    const values = order.map((k) => scales.zIndex[k])
    expect(values).toEqual([...values].sort((a, b) => a - b))
    expect(new Set(values).size).toBe(values.length)
  })
})

/**
 * native の部品に残している、時間・重なり順の直書き。値は Web のトークンのどれとも一致しない、または
 * 意味が違うので、トークンへ寄せると体感・前後関係が変わる（値を変えない方針）。
 * 一覧に無い直書きを足すと、このテストが落ちる（足すなら Web のトークンを使うか、ここに理由を書く）。
 * 検出するのは `zIndex: 数値` / `duration: 数値` / `Animated.delay(数値)` /
 * `*DUR` `*DURATION` `*DURATION_MS = 数値` の形だけ。別の書き方（setTimeout の第 2 引数や、
 * 任意の名前の定数）は見ないので、レビューで見る。表示時間の既定値（Toast 3000 など）は対象外。
 */
const RETAINED_LITERALS: Record<string, { literals: string[]; reason: string }> = {
  "src/native/components/Toast.tsx": {
    literals: ["zIndex: 9999", "duration: 180", "duration: 180"],
    reason:
      "9999 は Modal の外の兄弟 View 同士の前後を決める native 固有の値で、Web の Toast（1100）とは別物。180ms は Fast(150) / Base(200) のどちらでもない尺。寄せると既存の前後関係と体感が変わる",
  },
  "src/native/components/Skeleton.tsx": {
    literals: ["duration: 800", "duration: 800"],
    reason: "明滅の 1 往復の片道。Web のスケール（最大 Slower 500）に無い長さで、Web の Skeleton は CSS animation（別実装）",
  },
  "src/native/components/Sheet.tsx": {
    literals: ["PLAIN_DUR = 220", "SNAP_DUR = 180"],
    reason:
      "native の Sheet は RN の Animated で動く別実装。PLAIN_DUR(220) は既定カーブ、SNAP_DUR(180) は Easing.out(cubic) と組の尺。Web の Sheet-Enter(320) / Sheet-Settle(280) は Emphasized（別カーブ）と対の値で、寄せると体感が変わる",
  },
  "src/native/components/Celebration.tsx": {
    literals: ["BURST_DURATION_MS = 1150", "duration: 160"],
    reason:
      "1150ms は祝祭演出専用の尺で、DESIGN.md の Motion のとおり意図的にスケールの外。160ms はカードの出現（opacity）の尺で、Fast(150) とは 10ms 違い、Easing.out(quad) と組で調律した値",
  },
  "src/native/components/use-emoji-bounce.ts": {
    literals: ["EMOJI_BOUNCE_DIP_DURATION = 120", "EMOJI_BOUNCE_REST_DURATION = 180"],
    reason:
      "belle-todo の milestone-emoji keyframe（50% 1.4 倍 → 70% 0.9 倍 → 100%）を写した区間の尺。膨らむ区間（300ms）だけが Slow と一致するのでトークンを参照している",
  },
  "src/native/components/ImageGallery.tsx": {
    literals: ["zIndex: 1"],
    reason: "ビューア内の閉じるボタンを画像の前に出すだけの、部品内部の重なり（Web の z-10 / z-20 と同じ扱いでグローバルのスケール対象外）",
  },
}

describe("native の部品が時間・重なり順を直書きしていない", () => {
  const files = globSync("src/native/**/*.{ts,tsx}").filter((f) => !f.includes(".stories."))

  it("直書きは理由つきの一覧にあるものだけ", () => {
    const found: Record<string, string[]> = {}
    for (const file of files) {
      const src = readFileSync(file, "utf8")
        // コメント内の説明文は対象外
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:])\/\/.*$/gm, "$1")
      const hits = [
        ...src.matchAll(/zIndex:\s*-?\d+|duration:\s*\d+|Animated\.delay\(\s*\d+|[A-Z_]*(?:DUR|DURATION)(?:_MS)?\s*=\s*\d+/g),
      ].map((m) => m[0])
      if (hits.length > 0) found[file] = hits
    }
    const expected = Object.fromEntries(Object.entries(RETAINED_LITERALS).map(([f, v]) => [f, v.literals]))
    expect(found).toEqual(expected)
  })

  it("一覧の各項目に理由が書かれている", () => {
    for (const [file, { reason }] of Object.entries(RETAINED_LITERALS)) {
      expect(reason.length, file).toBeGreaterThan(10)
    }
  })

  it("Web とそのまま対応する値はトークンを参照している", () => {
    // MediaActionCluster: Web の media-action-cluster は z-[var(--Z-Nav)]（40）。native も同じ段
    expect(readFileSync("src/native/components/MediaActionCluster.tsx", "utf8")).toContain("zIndex: scales.zIndex.nav")
    expect(readFileSync("src/components/patterns/media-action-cluster.tsx", "utf8")).toContain("z-[var(--Z-Nav)]")
    // 絵文字バウンスの膨らむ区間は Slow
    expect(readFileSync("src/native/components/use-emoji-bounce.ts", "utf8")).toContain(
      "scales.motion.duration.slow",
    )
  })
})
