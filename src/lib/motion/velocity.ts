/**
 * 指の速度の記録。Web（Pointer Events）と native（PanResponder など）の両方から使う。依存なし。
 *
 * 1 軸ぶん。縦横両方が要るときは 2 つ作る（2 次元の距離 1 本にまとめると、
 * 縦と横で速さが違うときにずれる）。
 *
 * 使い方:
 *   - 掴んだら reset() → add(位置, 時刻)
 *   - 動くたびに add(位置, 時刻)
 *   - 離した瞬間に velocity(離した時刻) を読む → ばねの初速・着地の予測に渡す
 *
 * 速度は「直近 windowMs ぶんの点」に直線を当てはめた傾き（最小二乗）で出す。
 * 最後の 2 点だけの差は、イベントの間隔の揺れでぶれやすいため。
 * 離す前に指を止めていた（最後の点から stillMs 以上たっていた）なら 0 を返す。
 * 止まってから離したのに、止まる前の勢いで飛んでいくのを防ぐ。
 */

export interface VelocityTrackerOptions {
  /** 速度の計算に使う直近の時間幅（ms）。既定 100 */
  windowMs?: number
  /** 最後の点からこれ以上たってから読むと、指は止まっていたとみなして 0 を返す（ms）。既定 40 */
  stillMs?: number
  /** 覚えておく点の最大数。既定 20 */
  maxSamples?: number
}

export interface VelocityTracker {
  /** 点を足す。time は ms（PointerEvent.timeStamp・performance.now()・nativeEvent.timestamp など、同じ時計で揃える） */
  add(position: number, time: number): void
  /**
   * 速度（位置の単位 / 秒）を返す。点が 2 つ未満なら 0。
   * now（ms）を渡すと、最後の点から stillMs 以上たっていれば 0 を返す。
   * 離した瞬間に読むときは必ず now（離した時刻）を渡す。省くと「止めてから離した」を見分けられない。
   */
  velocity(now?: number): number
  /** 覚えた点を全部捨てる（掴み直したときに呼ぶ） */
  reset(): void
}

interface Sample {
  position: number
  time: number
}

export function createVelocityTracker(options: VelocityTrackerOptions = {}): VelocityTracker {
  const windowMs = options.windowMs ?? 100
  const stillMs = options.stillMs ?? 40
  const maxSamples = Math.max(2, options.maxSamples ?? 20)
  let samples: Sample[] = []

  return {
    add(position, time) {
      if (!Number.isFinite(position) || !Number.isFinite(time)) return
      const last = samples[samples.length - 1]
      // 時計が戻った（別の時計の値が混ざった）ら、それまでの点は使えない
      if (last && time < last.time) samples = []
      samples.push({ position, time })
      if (samples.length > maxSamples) samples.splice(0, samples.length - maxSamples)
    },
    velocity(now) {
      const last = samples[samples.length - 1]
      if (!last) return 0
      if (now !== undefined && now - last.time >= stillMs) return 0

      const from = last.time - windowMs
      const recent = samples.filter((s) => s.time >= from)
      if (recent.length < 2) return 0

      // 時刻のばらつきが無い（全部同じ時刻）なら傾きは出せない
      const n = recent.length
      let meanT = 0
      let meanX = 0
      for (const s of recent) {
        meanT += s.time
        meanX += s.position
      }
      meanT /= n
      meanX /= n
      let covariance = 0
      let varianceT = 0
      for (const s of recent) {
        const dt = s.time - meanT
        covariance += dt * (s.position - meanX)
        varianceT += dt * dt
      }
      if (varianceT === 0) return 0
      // 傾きは「位置 / ms」なので、秒あたりに直す
      return (covariance / varianceT) * 1000
    },
    reset() {
      samples = []
    },
  }
}
