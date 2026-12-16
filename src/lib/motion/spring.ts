/**
 * ばね（spring）の純粋な計算。Web と native の両方から使う。依存なし。
 *
 * 指定は Apple 式の 2 値:
 *   - dampingRatio（減衰比）: 1 = 行き過ぎない（臨界減衰）。1 未満 = 行き過ぎて戻る。小さいほど弾む。
 *   - response（応答・秒）: 目標へ寄る速さ。小さいほどきびきび動く。「所要時間」ではない
 *     （ばねに決まった長さは無く、止まるまでの時間は 2 値と距離・初速から決まる）。
 *
 * 位置と速度だけを状態に持つので、
 *   - 初速（指を離した瞬間の速度）をそのまま渡せる
 *   - 動いている途中で目標を変えても、今の位置と速度から途切れずに続く
 *   - 途中で掴んだら、そのときの position を指の位置の起点にすればよい
 *
 * 計算は運動方程式の厳密解（閉じた式）なので、フレームの間隔 dt が揺れても
 * 結果がぶれず、大きな dt でも発散しない。
 *
 * 単位: position は任意（px が多い）、velocity は「position の単位 / 秒」、時間は秒。
 */

export interface SpringConfig {
  /** 減衰比。1 = 臨界減衰（行き過ぎない）。0 より大きい値。 */
  dampingRatio: number
  /** 応答（秒）。0 より大きい値。 */
  response: number
}

export interface SpringState {
  position: number
  /** 速度（position の単位 / 秒） */
  velocity: number
}

export interface SpringRestOptions {
  /** 目標との差がこれ以下なら止まったとみなす（既定 0.5。px 向け。0〜1 の値を動かすときは 0.001 程度にする） */
  restDelta?: number
  /** 速さがこれ以下なら止まったとみなす（既定 5 / 秒。0〜1 の値を動かすときは 0.01 程度にする） */
  restSpeed?: number
}

export interface SpringPhysics {
  /** ばね定数 k */
  stiffness: number
  /** 減衰係数 c */
  damping: number
  /** 質量 m */
  mass: number
}

/**
 * DS のばねの既定。値の正本は src/styles/motion.css の `--Motion-Spring-*`
 * （__tests__/motion-spring.test.ts が CSS・native の scales と一致することを検査する）。
 *
 * - standard: 通常の UI（シートを開く・位置を戻す）。行き過ぎない。
 * - momentum: 指で投げた後など、勢いを持った動きの着地。少しだけ行き過ぎる。
 *   勢いの無い動き（メニュー・ダイアログが開くだけ）には使わない。
 */
export const springPresets = {
  standard: { dampingRatio: 1, response: 0.35 },
  momentum: { dampingRatio: 0.8, response: 0.3 },
} as const satisfies Record<string, SpringConfig>

export type SpringPresetName = keyof typeof springPresets

const DEFAULT_REST_DELTA = 0.5
const DEFAULT_REST_SPEED = 5
/** 減衰比がこの幅で 1 に近ければ臨界減衰の式を使う（1 付近で ωd → 0 の割り算を避ける） */
const CRITICAL_EPSILON = 1e-6

function assertConfig(config: SpringConfig): void {
  if (!(config.response > 0) || !Number.isFinite(config.response)) {
    throw new RangeError(`spring: response は 0 より大きい有限の秒数にしてください（受け取った値: ${config.response}）`)
  }
  if (!(config.dampingRatio > 0) || !Number.isFinite(config.dampingRatio)) {
    throw new RangeError(`spring: dampingRatio は 0 より大きい有限の値にしてください（受け取った値: ${config.dampingRatio}）`)
  }
}

/**
 * Apple 式の 2 値を、物理の 3 値（質量・ばね定数・減衰係数）に換算する。
 *   stiffness = (2π / response)² × mass
 *   damping   = 4π × dampingRatio × mass / response
 * React Native の `Animated.spring({ stiffness, damping, mass })` にそのまま渡せる。
 */
export function springToPhysics(config: SpringConfig, mass = 1): SpringPhysics {
  assertConfig(config)
  const omega = (2 * Math.PI) / config.response
  return {
    stiffness: omega * omega * mass,
    damping: 4 * Math.PI * config.dampingRatio * mass / config.response,
    mass,
  }
}

/**
 * 今の状態から dt 秒後の状態を返す（状態は書き換えない）。
 * target は毎回渡すので、途中で目標を変えるには次の呼び出しで新しい target を渡すだけでよい。
 */
export function stepSpring(state: SpringState, target: number, config: SpringConfig, dt: number): SpringState {
  assertConfig(config)
  if (!(dt > 0)) return { position: state.position, velocity: state.velocity }
  // 無限に時間がたった = 止まりきっている（そのまま計算すると 0 × ∞ で NaN になる）
  if (!Number.isFinite(dt)) return { position: target, velocity: 0 }

  const omega0 = (2 * Math.PI) / config.response
  const zeta = config.dampingRatio
  const x0 = state.position - target
  const v0 = state.velocity

  let x: number
  let v: number

  if (Math.abs(zeta - 1) < CRITICAL_EPSILON) {
    // 臨界減衰: x(t) = e^{-ω0 t} (x0 + B t),  B = v0 + ω0 x0
    const b = v0 + omega0 * x0
    const decay = Math.exp(-omega0 * dt)
    x = decay * (x0 + b * dt)
    v = decay * (v0 - omega0 * b * dt)
  } else if (zeta < 1) {
    // 不足減衰（弾む）: 減衰しながら角振動数 ωd で振れる
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta)
    const a = zeta * omega0
    const c = (v0 + a * x0) / omegaD
    const decay = Math.exp(-a * dt)
    const cos = Math.cos(omegaD * dt)
    const sin = Math.sin(omegaD * dt)
    x = decay * (x0 * cos + c * sin)
    v = decay * ((c * omegaD - a * x0) * cos - (x0 * omegaD + a * c) * sin)
  } else {
    // 過減衰: 2 つの指数の和
    const root = Math.sqrt(zeta * zeta - 1)
    const r1 = -omega0 * (zeta - root)
    const r2 = -omega0 * (zeta + root)
    const c2 = (v0 - r1 * x0) / (r2 - r1)
    const c1 = x0 - c2
    const e1 = Math.exp(r1 * dt)
    const e2 = Math.exp(r2 * dt)
    x = c1 * e1 + c2 * e2
    v = c1 * r1 * e1 + c2 * r2 * e2
  }

  return { position: target + x, velocity: v }
}

/** 目標との差と速さが両方しきい値以下なら true（止まったとみなせる） */
export function isSpringAtRest(state: SpringState, target: number, options: SpringRestOptions = {}): boolean {
  const restDelta = options.restDelta ?? DEFAULT_REST_DELTA
  const restSpeed = options.restSpeed ?? DEFAULT_REST_SPEED
  return Math.abs(state.position - target) <= restDelta && Math.abs(state.velocity) <= restSpeed
}

export interface SpringAnimatorOptions extends SpringRestOptions {
  /** 動き始めの位置 */
  from: number
  /** 目標の位置 */
  to: number
  /** 初速（position の単位 / 秒）。指を離した瞬間の速度を渡す。既定 0 */
  velocity?: number
  /** ばねの 2 値。既定は springPresets.standard */
  config?: SpringConfig
}

export interface SpringFrame extends SpringState {
  /** 止まったか。止まったら position は target ちょうど、velocity は 0 になる */
  done: boolean
}

export interface SpringAnimator {
  readonly position: number
  readonly velocity: number
  readonly target: number
  readonly done: boolean
  /** dt 秒進める。requestAnimationFrame の間隔（秒）を渡す */
  step(dt: number): SpringFrame
  /**
   * 途中で目標を変える。位置と速度はそのまま引き継ぐ（跳ばない）。
   * 止まる判定のしきい値（restDelta / restSpeed）は作ったときのまま。px と 0〜1 の値を
   * 1 本で切り替えて動かさず、値の種類ごとに別のばねを作る。
   */
  retarget(to: number, config?: SpringConfig): void
  /**
   * 途中で掴んだときなどに、位置（と速度）を直接置く。速度の既定は 0。
   * 掴んでいる間は指に 1:1 で追従させ、離したら retarget と同時に速度を渡し直す。
   * 渡した位置は目標の近くでもそのまま使う（指とずらさない）。目標ちょうどで速度 0 のときだけ done になる。
   */
  set(position: number, velocity?: number): void
}

/**
 * 1 本のばねを動かす小さな入れ物。描画やタイマーは持たない（呼び出し側の rAF から step を呼ぶ）。
 *
 * ```ts
 * const spring = createSpringAnimator({ from: y, to: snap, velocity: releaseVelocity })
 * let last = performance.now()
 * const tick = (now: number) => {
 *   const frame = spring.step((now - last) / 1000)
 *   last = now
 *   el.style.transform = `translateY(${frame.position}px)`
 *   if (!frame.done) raf = requestAnimationFrame(tick)
 * }
 * ```
 */
export function createSpringAnimator(options: SpringAnimatorOptions): SpringAnimator {
  let config: SpringConfig = options.config ?? springPresets.standard
  assertConfig(config)
  let target = options.to
  let state: SpringState = { position: options.from, velocity: options.velocity ?? 0 }
  const rest: SpringRestOptions = { restDelta: options.restDelta, restSpeed: options.restSpeed }
  let done = isSpringAtRest(state, target, rest)
  if (done) state = { position: target, velocity: 0 }

  return {
    get position() {
      return state.position
    },
    get velocity() {
      return state.velocity
    },
    get target() {
      return target
    },
    get done() {
      return done
    },
    step(dt) {
      if (!done) {
        state = stepSpring(state, target, config, dt)
        if (isSpringAtRest(state, target, rest)) {
          state = { position: target, velocity: 0 }
          done = true
        }
      }
      return { position: state.position, velocity: state.velocity, done }
    },
    retarget(to, nextConfig) {
      if (nextConfig) {
        assertConfig(nextConfig)
        config = nextConfig
      }
      target = to
      done = isSpringAtRest(state, target, rest)
      if (done) state = { position: target, velocity: 0 }
    },
    set(position, velocity = 0) {
      state = { position, velocity }
      // 止まる判定で目標へ寄せるのは step / retarget だけ。掴んでいる指の位置は書き換えない
      done = position === target && velocity === 0
    },
  }
}
