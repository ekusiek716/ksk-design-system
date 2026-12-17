import { describe, expect, it } from "vitest"
import { rubberBand, rubberBandClamp } from "../src/lib/motion"
import { rubberBandClampInverse, rubberBandInverse } from "../src/lib/motion/rubber-band"

/**
 * 端を越えた位置で動いている面を掴み直したとき、指の起点を抵抗を掛ける前の位置へ戻す逆関数
 * （SwipeRow・Toast の Web と native）。戻さないと、掴んだ位置にもう一度抵抗が掛かって跳ぶ。
 */
describe("rubberBandInverse", () => {
  it("rubberBand の逆（符号を保つ）", () => {
    for (const x of [-300, -72, -10, -0.5, 0.5, 10, 72, 300]) {
      expect(rubberBandInverse(rubberBand(x, 72), 72)).toBeCloseTo(x, 6)
    }
    expect(rubberBandInverse(0, 72)).toBe(0)
  })

  it("届かない値（面の大きさ以上）も有限の値に丸める", () => {
    expect(Number.isFinite(rubberBandInverse(72, 72))).toBe(true)
    expect(Number.isFinite(rubberBandInverse(-500, 72))).toBe(true)
  })

  it("rubberBandClamp の逆: 範囲の中はそのまま、外は越えた量だけ戻す", () => {
    for (const raw of [-200, -100, -72, -30, 0, 20, 90]) {
      const shown = rubberBandClamp(raw, -72, 0, 72)
      expect(rubberBandClampInverse(shown, -72, 0, 72)).toBeCloseTo(raw, 6)
    }
  })

  it("越えた位置で掴んで指を同じ向きへ動かすと、見える位置も同じ向きへ動く（跳ばない）", () => {
    const shown = rubberBandClamp(-140, -72, 0, 72)
    const start = rubberBandClampInverse(shown, -72, 0, 72)
    // 掴んだ瞬間は同じ位置
    expect(rubberBandClamp(start, -72, 0, 72)).toBeCloseTo(shown, 6)
    // 左へ 12px 動かすと、さらに左へ（抵抗つきで少しだけ）
    expect(rubberBandClamp(start - 12, -72, 0, 72)).toBeLessThan(shown)
    // 逆関数を使わない（見えている位置を起点にする）と、右へ跳ぶ
    expect(rubberBandClamp(shown - 12, -72, 0, 72)).toBeGreaterThan(shown)
  })
})
