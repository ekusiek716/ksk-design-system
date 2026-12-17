/**
 * ピル（角丸 full = 9999）の部品が複数行になって背が高くなったときの、角丸の上限。
 *
 * react-native は角丸が高さの半分を超えると、高さの半分に丸めて描く。1 行のときはそれで両端が半円になり、
 * 狙いどおりのピルになる。しかし文字を大きくする設定などで 2 行以上に折り返して背が伸びると、
 * 丸め先の「高さの半分」も一緒に伸び、両端が大きな半円になって（Chip は全体がほぼ円・楕円）
 * 文字が曲線の外へはみ出して見える。
 *
 * そこで角丸の上限を「1 行のときの高さの半分」に固定する。1 行のときは丸め先と同じ値なので見た目は変わらず、
 * 背が伸びても角丸は増えない（Web の Chip / Button の `wrap` が `min(var(--Chip-Radius), 1.125rem)` で
 * 上限を付けているのと同じ考え方）。
 *
 * - radius: 元の角丸（ピルなら scales.borderRadius.full）
 * - singleLineHeight: 1 行のときの高さ。数値で分からない（未指定・% など）ときは上限を付けず radius を返す
 */
export function capPillRadius(radius: number, singleLineHeight: unknown): number {
  if (typeof singleLineHeight !== "number" || !(singleLineHeight > 0)) return radius
  return Math.min(radius, singleLineHeight / 2)
}

/**
 * 1 行のときの高さ。最低の高さ（minHeight）と、文字 1 行ぶん（lineHeight × fontScale）に縦の余白・枠を足した高さの大きい方。
 *
 * 文字を大きくする設定（fontScale > 1）では、1 行でも高さが最低の高さを超える。角丸の上限を最低の高さの半分に
 * 固定すると、その 1 行がピルでなく角丸の四角になってしまう。そこで上限は、文字の拡大を含めた 1 行の高さの半分にする。
 * lineHeight が数値で分からないときは minHeight を返す。
 */
export function singleLineHeightOf(
  minHeight: number,
  lineHeight: number | undefined,
  fontScale: number,
  verticalExtra: number,
): number {
  if (typeof lineHeight !== "number" || !Number.isFinite(fontScale) || fontScale <= 0) return minHeight
  return Math.max(minHeight, lineHeight * fontScale + verticalExtra)
}

/** style の縦方向の余白（padding / paddingVertical / paddingTop + paddingBottom）。数値でないものは 0 とみなす。 */
export function verticalPaddingOf(style: {
  padding?: unknown
  paddingVertical?: unknown
  paddingTop?: unknown
  paddingBottom?: unknown
}): number {
  const n = (v: unknown) => (typeof v === "number" ? v : undefined)
  const all = n(style.padding) ?? 0
  const v = n(style.paddingVertical) ?? all
  return (n(style.paddingTop) ?? v) + (n(style.paddingBottom) ?? v)
}
