/**
 * 端の抵抗（rubber-band）。端を越えて引くと、越えた分ほど重くなる。依存なし。
 *
 * 式は iOS のスクロールの端と同じ形:
 *   動く量 = (1 − 1 / (越えた量 × c / d + 1)) × d
 *         = 越えた量 × d × c / (d + c × |越えた量|)
 *   d: 面の大きさ（どこまで伸びうるかの上限。px）
 *   c: 係数（既定 0.55。端を越えた直後の追従率。大きいほど軽い）
 *
 * 性質:
 *   - 越えた量 0 で 0、越えるほど単調に増える（向きは保つ）
 *   - 増え方はだんだん鈍り、d を超えない（壁ではなく、だんだん重くなる）
 */

/** 係数の既定（iOS のスクロールの端と同じ） */
export const RUBBER_BAND_CONSTANT = 0.55

/**
 * 端を越えて引いた量 overshoot から、実際に動かす量を返す。符号は overshoot と同じ。
 * dimension は 0 より大きい値（面の高さ・幅など）。
 */
export function rubberBand(overshoot: number, dimension: number, constant: number = RUBBER_BAND_CONSTANT): number {
  if (!(dimension > 0) || !Number.isFinite(dimension)) {
    throw new RangeError(`rubberBand: dimension は 0 より大きい有限の値にしてください（受け取った値: ${dimension}）`)
  }
  if (!(constant > 0) || !Number.isFinite(constant)) {
    throw new RangeError(`rubberBand: constant は 0 より大きい有限の値にしてください（受け取った値: ${constant}）`)
  }
  if (!Number.isFinite(overshoot) || overshoot === 0) return 0
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot))
}

/**
 * 範囲 [min, max] の中はそのまま、外は端からの越えた量に rubberBand を掛けて返す。
 * 指で引いた生の位置を渡すと、画面に出す位置が返る。
 */
export function rubberBandClamp(
  value: number,
  min: number,
  max: number,
  dimension: number,
  constant: number = RUBBER_BAND_CONSTANT,
): number {
  if (min > max) throw new RangeError(`rubberBandClamp: min（${min}）が max（${max}）より大きい`)
  if (value < min) return min + rubberBand(value - min, dimension, constant)
  if (value > max) return max + rubberBand(value - max, dimension, constant)
  return value
}

/**
 * rubberBand の逆。画面に出ている越えた量から、指で引いた越えた量を返す（符号は同じ）。
 * 越えた位置で動いている面を掴み直したとき、指の起点を「抵抗を掛ける前」の位置へ戻すのに使う
 * （戻さないと、掴んだ位置にもう一度抵抗が掛かり、指と逆向きに跳ぶ）。
 * |displayed| が dimension 以上（rubberBand では届かない値）は有限の大きな値に丸める。
 * 部品の内部用（公開 API には出していない）。
 */
export function rubberBandInverse(displayed: number, dimension: number, constant: number = RUBBER_BAND_CONSTANT): number {
  if (!Number.isFinite(displayed) || displayed === 0) return 0
  const magnitude = Math.min(Math.abs(displayed), dimension * 0.999)
  return (Math.sign(displayed) * magnitude * dimension) / (constant * (dimension - magnitude))
}

/** rubberBandClamp の逆。範囲の中はそのまま、外は端からの越えた量に rubberBandInverse を掛けて返す（部品の内部用） */
export function rubberBandClampInverse(
  displayed: number,
  min: number,
  max: number,
  dimension: number,
  constant: number = RUBBER_BAND_CONSTANT,
): number {
  if (displayed < min) return min + rubberBandInverse(displayed - min, dimension, constant)
  if (displayed > max) return max + rubberBandInverse(displayed - max, dimension, constant)
  return displayed
}
