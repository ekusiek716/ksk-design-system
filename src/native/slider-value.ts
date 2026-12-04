// react-native に依存しない Slider の座標 ⇔ 値の純粋ロジック（issue #817）。
// vitest から react-native をロードせずに直接テストできるよう分離している。

export interface SliderValueFromXInput {
  /** Slider の外側コンテナ左端からの距離（pt）。 */
  x: number
  /** コンテナの幅（pt）。onLayout で測るまでは 0。 */
  width: number
  min: number
  max: number
  /** 0 / 未指定のときは snap しない。 */
  step?: number
}

/**
 * タッチ位置 x から Slider の値を求める。
 * x は外側コンテナ基準であること（子 View を pointerEvents="none" にして
 * nativeEvent.locationX の基準をコンテナにそろえている / issue #817）。
 * 幅が未計測（0 以下）のときは値を決められないので null を返す。
 */
export function sliderValueFromX({ x, width, min, max, step }: SliderValueFromXInput): number | null {
  if (!(width > 0)) return null
  const range = max - min
  if (!(range > 0)) return min
  const ratio = Math.max(0, Math.min(1, x / width))
  const raw = min + range * ratio
  const snapped = step ? snapToStep(raw, min, step) : raw
  return Math.max(min, Math.min(max, snapped))
}

/**
 * raw を「min + step × n」のうち一番近い値へ寄せる。
 * 0 から数えると、min が step の倍数でないとき最小値を選べない（min=1, step=2 で左端が 2 になる）。
 * 小数の step の誤差（0.1 × 3 = 0.30000000000000004）は、min と step の小数の桁数で丸めて落とす。
 * 桁数は 15 まで（倍精度で意味のある桁数。min 自体が誤差を含む 0.1 + 0.2 のような値でも落とせる）。
 */
function snapToStep(raw: number, min: number, step: number): number {
  const snapped = min + Math.round((raw - min) / step) * step
  const digits = Math.min(15, Math.max(decimalDigits(min), decimalDigits(step)))
  return Number(snapped.toFixed(digits))
}

/** 小数点以下の桁数。1e-7 のような指数表記も数える。 */
function decimalDigits(n: number): number {
  const [mantissa, exponent] = String(n).split("e-")
  const dot = mantissa.indexOf(".")
  const mantissaDigits = dot === -1 ? 0 : mantissa.length - dot - 1
  return mantissaDigits + (exponent ? Number(exponent) : 0)
}

/** 値を 0..1 の比率へ変換する（溝の塗り幅・つまみ位置用）。min === max のときは 0。 */
export function sliderRatio({ value, min, max }: { value: number; min: number; max: number }): number {
  const range = max - min
  if (!(range > 0)) return 0
  return (Math.max(min, Math.min(max, value)) - min) / range
}
