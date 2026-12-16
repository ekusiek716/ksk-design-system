/**
 * 半透明の面の色を、不透明な下地へ重ねた実色（`#RRGGBB`）にする。
 *
 * ダークの状態色の地（`surface.info` / `success` / `warning` / `caution`）は、置かれた面へ
 * なじむように Primitive-400 を 14% 重ねる半透明になっている。ページや写真の上に浮く
 * Toast のように「下が透けると読めない」面では、Surface-Primary に重ねた実色を敷く
 * （web の toast.tsx が Surface-Primary の上に状態色の地を重ねるのと同じ見た目）。
 *
 * 不透明な色はそのまま返す。解釈できない色・下地が不透明でない場合も、そのまま返す
 * （ライトの状態色の地は不透明なので、ライトの見た目は変わらない）。
 * react-native 非依存モジュールなので vitest でそのまま検証できる。
 */
import { parseHexColor, type Rgba } from "./glass-accent-fill"

function parseColor(color: string): Rgba | null {
  const m = color.trim().match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/)
  if (m) return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) }
  return parseHexColor(color)
}

const toHex = (v: number) => Math.round(Math.min(Math.max(v, 0), 255)).toString(16).padStart(2, "0").toUpperCase()

export function flattenSurface(color: string, base: string): string {
  const top = parseColor(color)
  const bottom = parseColor(base)
  if (!top || top.a >= 1 || !bottom || bottom.a < 1) return color
  const a = Math.max(top.a, 0)
  const ch = (t: number, b: number) => t * a + b * (1 - a)
  return `#${toHex(ch(top.r, bottom.r))}${toHex(ch(top.g, bottom.g))}${toHex(ch(top.b, bottom.b))}`
}
