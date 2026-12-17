import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  createSpringAnimator,
  createVelocityTracker,
  decelerationRates,
  isSpringAtRest,
  pickSnapPoint,
  projectMomentum,
  projectPosition,
  RUBBER_BAND_CONSTANT,
  rubberBand,
  rubberBandClamp,
  springPresets,
  springToPhysics,
  stepSpring,
  type SpringConfig,
  type SpringState,
} from "../src/lib/motion"
import * as web from "../src/index"
import { scales } from "../src/tokens/native"

/**
 * さわり心地の土台（src/lib/motion）の計算の契約。docs/motion-feel.md。
 * 後の回（Web のシート・SwipeRow / Toast・native のシート）がこの関数に乗るので、
 * 「初速・途中の目標変更・減衰比 1 未満と 1・端の抵抗の単調性」を厚めに固定する。
 */

const FRAME = 1 / 120

/** 止まるまで（最大 maxSeconds）dt 刻みで進め、各フレームの位置を返す */
function run(config: SpringConfig, from: number, to: number, velocity = 0, maxSeconds = 5) {
  const spring = createSpringAnimator({ from, to, velocity, config })
  const positions: number[] = [from]
  let t = 0
  while (!spring.done && t < maxSeconds) {
    positions.push(spring.step(FRAME).position)
    t += FRAME
  }
  return { positions, seconds: t, done: spring.done }
}

/** 物理の 3 値で運動方程式 m·x'' = −k·(x − target) − c·x' を細かい刻みで数値積分する（換算の検算用） */
function integratePhysics(state: SpringState, target: number, config: SpringConfig, seconds: number) {
  const { stiffness, damping, mass } = springToPhysics(config)
  const h = 1e-5
  let { position: x, velocity: v } = state
  for (let t = 0; t < seconds - h / 2; t += h) {
    const a = (-stiffness * (x - target) - damping * v) / mass
    v += a * h
    x += v * h
  }
  return { position: x, velocity: v }
}

describe("stepSpring（ばね 1 ステップ）", () => {
  const cases: Array<[string, SpringConfig]> = [
    ["臨界減衰（減衰比 1）", { dampingRatio: 1, response: 0.35 }],
    ["不足減衰（減衰比 0.8）", { dampingRatio: 0.8, response: 0.3 }],
    ["不足減衰（減衰比 0.3）", { dampingRatio: 0.3, response: 0.5 }],
    ["過減衰（減衰比 1.6）", { dampingRatio: 1.6, response: 0.4 }],
  ]

  it.each(cases)("%s: 閉じた式が運動方程式の数値積分と一致する（初速あり）", (_name, config) => {
    const start = { position: 0, velocity: 800 }
    for (const seconds of [0.016, 0.1, 0.25]) {
      const exact = stepSpring(start, 300, config, seconds)
      const numeric = integratePhysics(start, 300, config, seconds)
      expect(exact.position).toBeCloseTo(numeric.position, 1)
      expect(exact.velocity).toBeCloseTo(numeric.velocity, 0)
    }
  })

  it.each(cases)("%s: dt を分けて進めても一度に進めても同じ（フレーム間隔の揺れでぶれない）", (_name, config) => {
    const start = { position: 40, velocity: -1200 }
    const once = stepSpring(start, 0, config, 0.2)
    let split = start
    for (const dt of [0.007, 0.033, 0.016, 0.1, 0.044]) split = stepSpring(split, 0, config, dt)
    expect(split.position).toBeCloseTo(once.position, 9)
    expect(split.velocity).toBeCloseTo(once.velocity, 7)
  })

  it.each(cases)("%s: 返す速度は位置の変化と整合する（差分で近似できる）", (_name, config) => {
    const start = { position: 0, velocity: 500 }
    const a = stepSpring(start, 100, config, 0.05)
    const b = stepSpring(start, 100, config, 0.05 + 1e-6)
    expect((b.position - a.position) / 1e-6).toBeCloseTo(a.velocity, 1)
  })

  it("初速を引き継ぐ: 目標と同じ位置からでも、初速の向きへ動き出してから戻る", () => {
    const config = springPresets.standard
    const first = stepSpring({ position: 0, velocity: 1000 }, 0, config, 0.001)
    // 動き出しは初速 × dt にほぼ等しい（指の速さのまま離れる）
    expect(first.position).toBeCloseTo(1, 1)
    const { positions } = run(config, 0, 0, 1000)
    expect(Math.max(...positions)).toBeGreaterThan(20)
    expect(positions[positions.length - 1]).toBe(0)
  })

  it("初速が目標と逆向きなら、いったん逆へ動いてから目標へ向かう", () => {
    const { positions } = run(springPresets.standard, 100, 0, 2000)
    expect(Math.max(...positions)).toBeGreaterThan(100)
    expect(positions[positions.length - 1]).toBe(0)
  })

  it("減衰比 1 は行き過ぎない（初速 0）", () => {
    const { positions, done } = run({ dampingRatio: 1, response: 0.35 }, 0, 300)
    expect(done).toBe(true)
    expect(Math.max(...positions)).toBeLessThanOrEqual(300)
    // 単調に近づく
    for (let i = 1; i < positions.length; i += 1) expect(positions[i]).toBeGreaterThanOrEqual(positions[i - 1])
  })

  it("減衰比 1 未満は行き過ぎて戻り、減衰比が小さいほど大きく行き過ぎる", () => {
    const overshoot = (dampingRatio: number) =>
      Math.max(...run({ dampingRatio, response: 0.3 }, 0, 300).positions) - 300
    const o8 = overshoot(0.8)
    const o5 = overshoot(0.5)
    expect(o8).toBeGreaterThan(0)
    expect(o5).toBeGreaterThan(o8)
    // 減衰比 0.8 の行き過ぎは理論値 exp(−ζπ/√(1−ζ²)) ≈ 1.5%
    expect(o8 / 300).toBeCloseTo(Math.exp((-0.8 * Math.PI) / Math.sqrt(1 - 0.64)), 2)
  })

  it("過減衰も行き過ぎない", () => {
    const { positions } = run({ dampingRatio: 1.6, response: 0.4 }, 0, 300)
    expect(Math.max(...positions)).toBeLessThanOrEqual(300)
  })

  it("減衰比が 1 にごく近くても値が壊れない（臨界減衰の式に切り替える）", () => {
    const near = stepSpring({ position: 0, velocity: 300 }, 100, { dampingRatio: 1 - 1e-9, response: 0.35 }, 0.1)
    const exact = stepSpring({ position: 0, velocity: 300 }, 100, { dampingRatio: 1, response: 0.35 }, 0.1)
    expect(Number.isFinite(near.position)).toBe(true)
    expect(near.position).toBeCloseTo(exact.position, 6)
    const justBelow = stepSpring({ position: 0, velocity: 300 }, 100, { dampingRatio: 0.9999, response: 0.35 }, 0.1)
    expect(justBelow.position).toBeCloseTo(exact.position, 2)
  })

  it("応答が小さいほど早く止まる", () => {
    const fast = run({ dampingRatio: 1, response: 0.2 }, 0, 300).seconds
    const slow = run({ dampingRatio: 1, response: 0.5 }, 0, 300).seconds
    expect(fast).toBeLessThan(slow)
  })

  it("大きな dt（タブ復帰で 1 秒飛んだ等）でも発散しない", () => {
    const after = stepSpring({ position: 0, velocity: 5000 }, 300, springPresets.momentum, 1)
    expect(Math.abs(after.position - 300)).toBeLessThan(1)
  })

  it("dt が無限大なら止まりきった状態（NaN にしない）", () => {
    for (const config of [springPresets.standard, springPresets.momentum, { dampingRatio: 1.6, response: 0.4 }]) {
      expect(stepSpring({ position: 0, velocity: 900 }, 300, config, Number.POSITIVE_INFINITY)).toEqual({ position: 300, velocity: 0 })
    }
  })

  it("減衰比が 1 の前後（0.999999 / 1 / 1.000001 / 1.00001）で結果が連続する", () => {
    const at = (dampingRatio: number) => stepSpring({ position: 100, velocity: -300 }, 0, { dampingRatio, response: 0.35 }, 0.2)
    const center = at(1)
    for (const z of [0.999999, 1.000001, 1.00001]) {
      expect(at(z).position).toBeCloseTo(center.position, 2)
      expect(at(z).velocity).toBeCloseTo(center.velocity, 1)
    }
  })

  it("dt が 0 以下なら状態を変えない", () => {
    expect(stepSpring({ position: 5, velocity: 9 }, 0, springPresets.standard, 0)).toEqual({ position: 5, velocity: 9 })
    expect(stepSpring({ position: 5, velocity: 9 }, 0, springPresets.standard, -1)).toEqual({ position: 5, velocity: 9 })
  })

  it("不正な 2 値は RangeError", () => {
    expect(() => stepSpring({ position: 0, velocity: 0 }, 1, { dampingRatio: 1, response: 0 }, 0.1)).toThrow(RangeError)
    expect(() => stepSpring({ position: 0, velocity: 0 }, 1, { dampingRatio: 0, response: 0.3 }, 0.1)).toThrow(RangeError)
    expect(() => springToPhysics({ dampingRatio: Number.NaN, response: 0.3 })).toThrow(RangeError)
  })
})

describe("createSpringAnimator（途中の目標変更・掴み直し）", () => {
  it("動いている途中で目標を変えても、位置も速度も跳ばない", () => {
    const spring = createSpringAnimator({ from: 0, to: 400, config: springPresets.standard })
    for (let i = 0; i < 12; i += 1) spring.step(FRAME)
    const before = { position: spring.position, velocity: spring.velocity }
    expect(before.velocity).toBeGreaterThan(0)

    spring.retarget(0)
    expect(spring.position).toBe(before.position)
    expect(spring.velocity).toBe(before.velocity)
    expect(spring.target).toBe(0)

    // 次のフレームは今の速度のまま少しだけ進む（目標へ瞬間移動しない・速度が反転しない）
    const next = spring.step(FRAME)
    expect(next.position).toBeGreaterThan(before.position)
    expect(next.position - before.position).toBeLessThan(before.velocity * FRAME + 1)
    // やがて新しい目標で止まる
    let guard = 0
    while (!spring.done && guard < 2000) {
      spring.step(FRAME)
      guard += 1
    }
    expect(spring.done).toBe(true)
    expect(spring.position).toBe(0)
    expect(spring.velocity).toBe(0)
  })

  it("途中の目標変更でばねの 2 値も差し替えられる（勢いのある着地に切り替える）", () => {
    const spring = createSpringAnimator({ from: 0, to: 100 })
    spring.step(FRAME)
    spring.retarget(300, springPresets.momentum)
    const positions: number[] = []
    while (!spring.done) positions.push(spring.step(FRAME).position)
    expect(Math.max(...positions)).toBeGreaterThan(300)
  })

  it("掴んだら set で位置を置き、離したら速度を渡し直して続けられる", () => {
    const spring = createSpringAnimator({ from: 0, to: 300 })
    for (let i = 0; i < 10; i += 1) spring.step(FRAME)
    // 掴む: 指の位置に置く（速度 0）
    spring.set(120)
    expect(spring.position).toBe(120)
    expect(spring.velocity).toBe(0)
    // 離す: 指の速度を初速にして目標へ
    spring.set(150, -900)
    spring.retarget(0)
    const frame = spring.step(FRAME)
    expect(frame.position).toBeLessThan(150)
    expect(frame.done).toBe(false)
  })

  it("set は目標のすぐ近くでも渡した位置をそのまま使う（掴んだ指とずらさない）", () => {
    const spring = createSpringAnimator({ from: 0, to: 100 })
    spring.set(100.1)
    expect(spring.position).toBe(100.1)
    expect(spring.done).toBe(false)
    // 次の step で止まる判定に入り、目標ちょうどへ寄る
    expect(spring.step(FRAME)).toEqual({ position: 100, velocity: 0, done: true })
    spring.set(100)
    expect(spring.done).toBe(true)
  })

  it("止まった後でも retarget すれば動き出す", () => {
    const spring = createSpringAnimator({ from: 0, to: 0 })
    expect(spring.done).toBe(true)
    spring.retarget(200)
    expect(spring.done).toBe(false)
    expect(spring.step(FRAME).position).toBeGreaterThan(0)
  })

  it("止まったら position は目標ちょうど・velocity は 0・done は true のまま", () => {
    const spring = createSpringAnimator({ from: 0, to: 10, config: springPresets.standard })
    let frame = spring.step(FRAME)
    while (!frame.done) frame = spring.step(FRAME)
    expect(frame).toEqual({ position: 10, velocity: 0, done: true })
    expect(spring.step(FRAME)).toEqual({ position: 10, velocity: 0, done: true })
  })

  it("最初から目標にいて速度も無ければ、すぐ done", () => {
    expect(createSpringAnimator({ from: 5, to: 5 }).done).toBe(true)
    expect(createSpringAnimator({ from: 5, to: 5, velocity: 100 }).done).toBe(false)
  })

  it("0〜1 の値（不透明度など）は止まる判定のしきい値を小さくして使える", () => {
    const spring = createSpringAnimator({ from: 0, to: 1, restDelta: 0.001, restSpeed: 0.01 })
    // 既定のしきい値（0.5）のままだと 0→1 は途中で止まったとみなされるが、小さくすれば最後まで動く
    expect(spring.done).toBe(false)
    let guard = 0
    while (!spring.done && guard < 2000) {
      spring.step(FRAME)
      guard += 1
    }
    expect(spring.position).toBe(1)
    expect(isSpringAtRest({ position: 0.6, velocity: 0 }, 1)).toBe(true)
    expect(isSpringAtRest({ position: 0.6, velocity: 0 }, 1, { restDelta: 0.001 })).toBe(false)
  })
})

describe("springToPhysics（native 用の換算）とトークン", () => {
  it("stiffness=(2π/応答)²・damping=4π×減衰比/応答・質量 1", () => {
    const p = springToPhysics({ dampingRatio: 1, response: 0.35 })
    expect(p.stiffness).toBeCloseTo((2 * Math.PI / 0.35) ** 2, 6)
    expect(p.damping).toBeCloseTo((4 * Math.PI) / 0.35, 6)
    expect(p.mass).toBe(1)
    // 質量を変えると、同じ 2 値の動きになるよう k と c も比例する
    const heavy = springToPhysics({ dampingRatio: 1, response: 0.35 }, 2)
    expect(heavy.stiffness).toBeCloseTo(p.stiffness * 2, 6)
    expect(heavy.damping).toBeCloseTo(p.damping * 2, 6)
  })

  it("springPresets は motion.css の --Motion-Spring-* と、native の scales.motion.spring と一致する", () => {
    const css = readFileSync("src/styles/motion.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "")
    const root = css.slice(0, css.indexOf("@media"))
    const read = (name: string) => {
      const m = root.match(new RegExp(`--Motion-Spring-${name}:\\s*([^;]+);`))
      if (!m) throw new Error(`--Motion-Spring-${name} が無い`)
      return m[1].trim()
    }
    const names = { standard: "Standard", momentum: "Momentum" } as const
    expect(Object.keys(springPresets).sort()).toEqual(Object.keys(scales.motion.spring).sort())
    for (const [key, cssName] of Object.entries(names) as Array<[keyof typeof springPresets, string]>) {
      const preset = springPresets[key]
      expect(preset.dampingRatio, key).toBe(Number(read(`${cssName}-Damping-Ratio`)))
      expect(preset.response, key).toBe(Number(read(`${cssName}-Response`).replace("ms", "")) / 1000)
      const native = scales.motion.spring[key]
      expect(native.dampingRatio).toBe(preset.dampingRatio)
      expect(native.response).toBe(preset.response)
      const physics = springToPhysics(preset)
      expect(native.stiffness).toBeCloseTo(physics.stiffness, 3)
      expect(native.damping).toBeCloseTo(physics.damping, 3)
    }
  })

  it("standard は行き過ぎず、momentum は少しだけ行き過ぎる", () => {
    expect(Math.max(...run(springPresets.standard, 0, 100).positions)).toBeLessThanOrEqual(100)
    const peak = Math.max(...run(springPresets.momentum, 0, 100).positions)
    expect(peak).toBeGreaterThan(100)
    expect(peak).toBeLessThan(103)
  })

  it("Web の入口（ksk-design-system）からも同じ関数が出ている", () => {
    expect(web.stepSpring).toBe(stepSpring)
    expect(web.createVelocityTracker).toBe(createVelocityTracker)
    expect(web.pickSnapPoint).toBe(pickSnapPoint)
    expect(web.rubberBandClamp).toBe(rubberBandClamp)
    expect(web.springPresets).toBe(springPresets)
  })
})

describe("createVelocityTracker（離した瞬間の速度）", () => {
  it("一定の速さで動いた指は、その速さを返す（位置の単位 / 秒）", () => {
    const tracker = createVelocityTracker()
    for (let t = 0; t <= 80; t += 16) tracker.add(t * 2, t) // 2px/ms = 2000px/s
    expect(tracker.velocity(80)).toBeCloseTo(2000, 6)
  })

  it("逆向きにも符号つきで返す", () => {
    const tracker = createVelocityTracker()
    for (let t = 0; t <= 80; t += 16) tracker.add(500 - t, t)
    expect(tracker.velocity()).toBeCloseTo(-1000, 6)
  })

  it("イベントの間隔が揺れても、最後の 2 点の差よりぶれにくい", () => {
    const tracker = createVelocityTracker()
    const times = [0, 9, 25, 31, 48, 66, 70, 87]
    // 真の速さ 1.5px/ms。位置に ±1px のノイズ
    const noise = [0, 1, -1, 1, -1, 1, -1, 1]
    times.forEach((t, i) => tracker.add(t * 1.5 + noise[i], t))
    const lastTwo = ((87 * 1.5 + 1) - (70 * 1.5 - 1)) / (87 - 70) * 1000
    const fitted = tracker.velocity(87)
    expect(Math.abs(fitted - 1500)).toBeLessThan(Math.abs(lastTwo - 1500))
    expect(fitted).toBeGreaterThan(1300)
    expect(fitted).toBeLessThan(1700)
  })

  it("直近 windowMs より古い点は使わない（途中で向きを変えたら、今の向きを返す）", () => {
    const tracker = createVelocityTracker({ windowMs: 100 })
    for (let t = 0; t <= 200; t += 10) tracker.add(t, t) // 上へ
    for (let t = 210; t <= 330; t += 10) tracker.add(200 - (t - 200) * 2, t) // 下へ 2 倍速
    expect(tracker.velocity(330)).toBeCloseTo(-2000, 6)
  })

  it("止まってから離したら 0（最後の点から stillMs 以上たっている）", () => {
    const tracker = createVelocityTracker({ stillMs: 40 })
    for (let t = 0; t <= 80; t += 16) tracker.add(t * 3, t)
    expect(tracker.velocity(80 + 39)).toBeGreaterThan(0)
    expect(tracker.velocity(80 + 40)).toBe(0)
    // now を渡さなければ、最後の点の時点での速度
    expect(tracker.velocity()).toBeCloseTo(3000, 6)
  })

  it("点が 1 つ以下・全部同じ時刻なら 0", () => {
    const tracker = createVelocityTracker()
    expect(tracker.velocity()).toBe(0)
    tracker.add(10, 5)
    expect(tracker.velocity()).toBe(0)
    tracker.add(30, 5)
    expect(tracker.velocity()).toBe(0)
  })

  it("reset で覚えた点を捨てる（掴み直し）", () => {
    const tracker = createVelocityTracker()
    tracker.add(0, 0)
    tracker.add(100, 50)
    tracker.reset()
    expect(tracker.velocity()).toBe(0)
  })

  it("時計が戻ったら、それまでの点を捨てる。NaN は無視する", () => {
    const tracker = createVelocityTracker()
    tracker.add(0, 1000)
    tracker.add(100, 1050)
    tracker.add(5, 10) // 別の時計
    expect(tracker.velocity()).toBe(0)
    tracker.add(Number.NaN, 20)
    tracker.add(25, 20)
    expect(tracker.velocity()).toBeCloseTo(2000, 6)
  })

  it("maxSamples を超えた古い点は捨てる", () => {
    const tracker = createVelocityTracker({ maxSamples: 3, windowMs: 1000 })
    tracker.add(0, 0)
    tracker.add(1000, 10) // 捨てられる外れ値
    tracker.add(20, 20)
    tracker.add(30, 30)
    tracker.add(40, 40)
    expect(tracker.velocity()).toBeCloseTo(1000, 6)
  })
})

describe("pickSnapPoint の flickVelocity（弾いたら少なくとも次の段へ）", () => {
  const snaps = [0, 350, 700]
  it("予測が今の段に戻るときでも、弾きの速さ以上なら速度の向きの次の段を選ぶ", () => {
    // 36px 先で 500px/秒: 予測は 36 + 49.5 ≈ 86（0 に一番近い）
    expect(pickSnapPoint(36, 500, snaps, 0.99)).toMatchObject({ point: 0 })
    expect(pickSnapPoint(36, 500, snaps, 0.99, { flickVelocity: 400 })).toMatchObject({ point: 350, index: 1 })
    expect(pickSnapPoint(314, -500, snaps, 0.99, { flickVelocity: 400 })).toMatchObject({ point: 0, index: 0 })
  })
  it("弾きの速さ未満・速度 0 なら予測どおり", () => {
    expect(pickSnapPoint(36, 300, snaps, 0.99, { flickVelocity: 400 })).toMatchObject({ point: 0 })
    expect(pickSnapPoint(200, 0, snaps, 0.99, { flickVelocity: 400 })).toMatchObject({ point: 350 })
  })
  it("予測がすでに先の段を選んでいれば、そのまま（遠くへ投げたのを近い段へ戻さない）", () => {
    expect(pickSnapPoint(10, 9000, snaps, 0.99, { flickVelocity: 400 })).toMatchObject({ point: 700 })
  })
  it("速度の向きに段が無ければ予測どおり（一番端で外へ弾いた）", () => {
    expect(pickSnapPoint(720, 600, snaps, 0.99, { flickVelocity: 400 })).toMatchObject({ point: 700 })
    expect(pickSnapPoint(-20, -600, snaps, 0.99, { flickVelocity: 400 })).toMatchObject({ point: 0 })
  })
})

describe("projectMomentum / pickSnapPoint（着地の予測）", () => {
  it("Apple の式: 進む距離 = (速度/1000)·r/(1−r)", () => {
    expect(projectMomentum(1000)).toBeCloseTo(499, 6)
    expect(projectMomentum(1000, decelerationRates.fast)).toBeCloseTo(99, 6)
    expect(projectMomentum(-1000)).toBeCloseTo(-499, 6)
    expect(projectMomentum(0)).toBe(0)
    expect(projectMomentum(Number.NaN)).toBe(0)
    expect(projectMomentum(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY)
    expect(projectPosition(100, 500, decelerationRates.fast)).toBeCloseTo(149.5, 6)
  })

  it("減速率は 0〜1 の間（両端を除く）でなければ RangeError", () => {
    expect(() => projectMomentum(100, 1)).toThrow(RangeError)
    expect(() => projectMomentum(100, 0)).toThrow(RangeError)
  })

  it("ゆっくり離したら、離した位置に近い段のまま", () => {
    const snaps = [0, 300, 600]
    expect(pickSnapPoint(100, 50, snaps)).toMatchObject({ point: 0, index: 0 })
  })

  it("同じ位置でも、弾いたら勢いの向きの段へ行く", () => {
    const snaps = [0, 300, 600]
    expect(pickSnapPoint(100, 400, snaps)).toMatchObject({ point: 300, index: 1 })
    expect(pickSnapPoint(500, -400, snaps)).toMatchObject({ point: 300, index: 1 })
    // 強く弾けば段を飛ばす
    expect(pickSnapPoint(100, 2000, snaps).point).toBe(600)
  })

  it("減速率 fast は遠くへ飛びにくい", () => {
    const snaps = [0, 300, 600]
    expect(pickSnapPoint(100, 400, snaps, decelerationRates.fast).point).toBe(0)
  })

  it("段が順不同でもよく、予測位置を返す", () => {
    const choice = pickSnapPoint(100, 0, [600, 0, 300])
    expect(choice).toEqual({ point: 0, index: 1, projected: 100 })
  })

  it("ちょうど中間なら速度の向きの段（速度 0 なら小さい方）", () => {
    expect(pickSnapPoint(150, 0, [0, 300]).point).toBe(0)
    const tiny = 1e-9
    expect(pickSnapPoint(150 - projectMomentum(tiny), tiny, [0, 300]).point).toBe(300)
    expect(pickSnapPoint(150 - projectMomentum(-tiny), -tiny, [300, 0]).point).toBe(0)
  })

  it("速度が無限大なら、その向きで一番遠い段", () => {
    expect(pickSnapPoint(300, Number.POSITIVE_INFINITY, [0, 300, 600]).point).toBe(600)
    expect(pickSnapPoint(300, Number.NEGATIVE_INFINITY, [600, 300, 0]).point).toBe(0)
  })

  it("段が空・位置が有限の数でないなら RangeError", () => {
    expect(() => pickSnapPoint(0, 0, [])).toThrow(RangeError)
    expect(() => pickSnapPoint(Number.NaN, 0, [0, 1])).toThrow(RangeError)
  })
})

describe("rubberBand / rubberBandClamp（端の抵抗）", () => {
  const dimension = 600

  it("越えた量 0 で 0、越えるほど単調に増える（向きは保つ）", () => {
    expect(rubberBand(0, dimension)).toBe(0)
    let previous = 0
    for (let over = 1; over <= 5000; over += 7) {
      const moved = rubberBand(over, dimension)
      expect(moved).toBeGreaterThan(previous)
      expect(rubberBand(-over, dimension)).toBeCloseTo(-moved, 9)
      previous = moved
    }
  })

  it("越えるほど重くなる（1px あたりの動きが減っていく）", () => {
    const gain = (over: number) => rubberBand(over + 1, dimension) - rubberBand(over, dimension)
    expect(gain(0)).toBeGreaterThan(gain(100))
    expect(gain(100)).toBeGreaterThan(gain(1000))
    // 端を越えた直後の追従率は係数 c
    expect(rubberBand(0.001, dimension) / 0.001).toBeCloseTo(RUBBER_BAND_CONSTANT, 3)
  })

  it("指より遅れて動き、面の大きさ d は超えない（壁ではなく、だんだん重くなる）", () => {
    for (const over of [10, 200, 10_000, 1e9]) {
      const moved = rubberBand(over, dimension)
      expect(moved).toBeLessThan(over)
      expect(moved).toBeLessThan(dimension)
    }
    // 以前の native Sheet の「最大 4px」とは違い、引いた量に応じて見える距離動く
    expect(rubberBand(100, dimension)).toBeGreaterThan(40)
  })

  it("係数が大きいほど軽い", () => {
    expect(rubberBand(100, dimension, 0.8)).toBeGreaterThan(rubberBand(100, dimension, 0.3))
  })

  it("rubberBandClamp: 範囲の中はそのまま、外は端から抵抗つきで、端の前後で途切れない", () => {
    expect(rubberBandClamp(50, 0, 100, dimension)).toBe(50)
    expect(rubberBandClamp(100, 0, 100, dimension)).toBe(100)
    expect(rubberBandClamp(100.0001, 0, 100, dimension)).toBeCloseTo(100, 3)
    expect(rubberBandClamp(-0.0001, 0, 100, dimension)).toBeCloseTo(0, 3)
    expect(rubberBandClamp(160, 0, 100, dimension)).toBeCloseTo(100 + rubberBand(60, dimension), 9)
    expect(rubberBandClamp(-60, 0, 100, dimension)).toBeCloseTo(rubberBand(-60, dimension), 9)
    // 全域で単調
    let previous = -Infinity
    for (let v = -800; v <= 900; v += 3) {
      const out = rubberBandClamp(v, 0, 100, dimension)
      expect(out).toBeGreaterThan(previous)
      previous = out
    }
  })

  it("不正な引数は RangeError", () => {
    expect(() => rubberBand(10, 0)).toThrow(RangeError)
    expect(() => rubberBand(10, 100, 0)).toThrow(RangeError)
    expect(() => rubberBandClamp(0, 10, 0, 100)).toThrow(RangeError)
  })
})
