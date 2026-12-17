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
 * 段を移る「弾き」とみなす速さの既定（位置の単位 / 秒。px なら 400px/秒）。
 * シートの snapPoints で使う。30〜40px を 0.1 秒弱で弾いたときの速さ（およそ 400〜600px/秒）を拾い、
 * ゆっくり引いている途中（100〜200px/秒）は拾わない値。
 */
export const SNAP_FLICK_VELOCITY = 400

export interface PickSnapPointOptions {
  /**
   * この速さ（絶対値）以上で離したら「弾いた」とみなし、予測位置が今の位置より速度の向きに
   * 進んでいなくても、今の位置より速度の向きにある一番近い段を選ぶ（その向きに段が無ければ予測どおり）。
   * 減速の予測だけでは、短く弾いたときの予測距離が小さく（fast で 500px/秒なら約 50px）、
   * 段の間が広いと元の段に戻ってしまうため。省略・0 以下なら弾きの扱いをしない（予測だけで選ぶ）。
   */
  flickVelocity?: number
}

/**
 * 勢いのまま止まる位置に一番近い段を選ぶ。
 * 予測位置からの距離が同じ段が 2 つあれば、速度の向きにある段を選ぶ（速度 0 なら小さい方）。
 * 速度が ±Infinity なら、その向きで一番遠い段を選ぶ。
 * options.flickVelocity を渡すと、それ以上の速さで弾いたときは少なくとも速度の向きの次の段へ進む。
 * snapPoints は順不同でよい。空・position が有限の数でないときは RangeError。
 */
export function pickSnapPoint(
  position: number,
  velocity: number,
  snapPoints: readonly number[],
  decelerationRate?: number,
  options: PickSnapPointOptions = {},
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
  const { flickVelocity } = options
  if (flickVelocity !== undefined && flickVelocity > 0 && Number.isFinite(velocity) && Math.abs(velocity) >= flickVelocity) {
    const direction = Math.sign(velocity)
    // 予測がすでに速度の向きへ進んだ段を選んでいれば、そのまま（弾きで遠くへ行けるのを止めない）
    if ((snapPoints[index] - position) * direction <= 0) {
      let ahead = -1
      for (let i = 0; i < snapPoints.length; i += 1) {
        const distance = (snapPoints[i] - position) * direction
        if (distance > 0 && (ahead === -1 || distance < (snapPoints[ahead] - position) * direction)) ahead = i
      }
      if (ahead !== -1) index = ahead
    }
  }
  return { point: snapPoints[index], index, projected }
}
