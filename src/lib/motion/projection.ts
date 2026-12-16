/**
 * 着地の予測。指を離した位置ではなく「勢いのまま進んだら止まる位置」から、近い段（snap）を選ぶ。
 * 軽く弾いただけで次の段へ行けるようになる（スクロールの減速と同じ感覚）。依存なし。
 *
 * 予測の式は Apple の「Designing Fluid Interfaces」（WWDC 2018）のサンプルと同じ形:
 *   進む距離 = (速度 / 1000) × r / (1 − r)
 * r は 1 ms ごとに速度に掛かる減速率（UIScrollView.DecelerationRate と同じ意味）。
 * 物理の教科書の v² / 2a ではなく、指数的に減速する形。
 */

/** 減速率の既定。normal はスクロールと同じ。fast はシートなど遠くへ飛ばしたくない面向け */
export const decelerationRates = {
  normal: 0.998,
  fast: 0.99,
} as const

/**
 * 速度（位置の単位 / 秒）から、勢いのまま止まるまでに進む距離を返す（符号は速度と同じ）。
 * decelerationRate は 0 より大きく 1 より小さい値。
 */
export function projectMomentum(velocity: number, decelerationRate: number = decelerationRates.normal): number {
  if (!(decelerationRate > 0 && decelerationRate < 1)) {
    throw new RangeError(`projectMomentum: decelerationRate は 0〜1 の間（両端を除く）にしてください（受け取った値: ${decelerationRate}）`)
  }
  // NaN は「速度が分からない」として 0。±Infinity はそのまま ±Infinity を返す（一番遠い段が選ばれる）
  if (Number.isNaN(velocity)) return 0
  if (!Number.isFinite(velocity)) return velocity
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate)
}

/** 今の位置と速度から、勢いのまま止まる位置を返す */
export function projectPosition(position: number, velocity: number, decelerationRate?: number): number {
  return position + projectMomentum(velocity, decelerationRate)
}

export interface SnapChoice {
  /** 選んだ段の位置 */
  point: number
  /** snapPoints の中での番号 */
  index: number
  /** 予測した止まる位置 */
  projected: number
}

/**
 * 勢いのまま止まる位置に一番近い段を選ぶ。
 * 予測位置からの距離が同じ段が 2 つあれば、速度の向きにある段を選ぶ（速度 0 なら小さい方）。
 * 速度が ±Infinity なら、その向きで一番遠い段を選ぶ。
 * snapPoints は順不同でよい。空・position が有限の数でないときは RangeError。
 */
export function pickSnapPoint(
  position: number,
  velocity: number,
  snapPoints: readonly number[],
  decelerationRate?: number,
): SnapChoice {
  if (snapPoints.length === 0) throw new RangeError("pickSnapPoint: snapPoints が空です")
  if (!Number.isFinite(position)) throw new RangeError(`pickSnapPoint: position が有限の数ではありません（${position}）`)
  const projected = projectPosition(position, velocity, decelerationRate)
  let index = 0
  let best = Math.abs(snapPoints[0] - projected)
  for (let i = 1; i < snapPoints.length; i += 1) {
    const distance = Math.abs(snapPoints[i] - projected)
    const current = snapPoints[index]
    const candidate = snapPoints[i]
    const tieBreak =
      distance === best &&
      (velocity > 0 ? candidate > current : velocity < 0 ? candidate < current : candidate < current)
    if (distance < best || tieBreak) {
      best = distance
      index = i
    }
  }
  return { point: snapPoints[index], index, projected }
}
