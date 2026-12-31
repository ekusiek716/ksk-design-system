// 刻み（step）で値を増減するときの小数の誤差を落とす、react / react-native に依存しない純粋関数。
// Web の NumberInput・native の NumberInput / Slider で共通に使う（issue #1059）。

/** 小数点以下の桁数。1e-7 のような指数表記も数える。 */
export function decimalDigits(n: number): number {
  const [mantissa, exponent] = String(n).split("e-")
  const dot = mantissa.indexOf(".")
  const mantissaDigits = dot === -1 ? 0 : mantissa.length - dot - 1
  return mantissaDigits + (exponent ? Number(exponent) : 0)
}

/**
 * base に delta（±step）を足した値を、base と delta の小数の桁数の大きい方で丸めて返す（issue #1059）。
 * 小数の刻みの誤差（1.4 − 0.5 = 0.8999999999999999、0.2 + 0.1 = 0.30000000000000004）を落とす。
 * 桁数は 15 まで（倍精度で意味のある桁数。base 自体が誤差を含む 0.30000000000000004 のような値でも落とせる）。
 * 整数どうしの足し引きは丸めの前後で同じ値になる。上限・下限への収め込みは呼び出し側で丸めた後に行う
 * （先に収めると、上限・下限の値そのものを刻みの桁で丸めてしまう）。
 */
export function addStep(base: number, delta: number): number {
  const digits = Math.min(15, Math.max(decimalDigits(base), decimalDigits(delta)))
  return Number((base + delta).toFixed(digits))
}
