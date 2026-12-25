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

export interface SliderStepValueInput {
  value: number
  min: number
  max: number
  /** 0 / 未指定のときは範囲の 1/10 ずつ動かし、snap しない。 */
  step?: number
  /** 1 = 増やす（読み上げの increment）、-1 = 減らす（decrement）。 */
  direction: 1 | -1
}

/**
 * 読み上げの増減（VoiceOver の上下スワイプ・TalkBack の音量キーなど）で 1 段動かした値（issue #1038）。
 * 今の値（範囲の外なら端に寄せる）から、押した向きの次の「min + step × n」の格子点へ動かし、
 * min・max の中に収める。格子から外れた値（34、step 10）からは隣の格子点（40 / 30）へ動き、
 * 格子点を飛ばさない。端にいるときは同じ値を返す（呼び出し側は onChange を呼ばない）。
 */
export function sliderStepValue({ value, min, max, step, direction }: SliderStepValueInput): number {
  const range = max - min
  if (!(range > 0)) return min
  const current = Math.max(min, Math.min(max, value))
  if (!(typeof step === "number" && step > 0)) {
    return Math.max(min, Math.min(max, current + (range / 10) * direction))
  }
  // 今の値が格子の何番目か。小数の step の誤差（0.7 / 0.1 = 6.999…）で格子点の上を
  // 格子の外と見なさないよう、ごく近ければ格子点に乗っているとみなす
  let index = (current - min) / step
  const nearest = Math.round(index)
  if (Math.abs(index - nearest) < 1e-9) index = nearest
  const nextIndex = direction > 0 ? Math.floor(index) + 1 : Math.ceil(index) - 1
  const digits = Math.min(15, Math.max(decimalDigits(min), decimalDigits(step)))
  const next = Number((min + nextIndex * step).toFixed(digits))
  return Math.max(min, Math.min(max, next))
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
