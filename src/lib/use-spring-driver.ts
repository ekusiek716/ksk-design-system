import * as React from "react"
import { createSpringAnimator, type SpringAnimator, type SpringConfig } from "./motion"

/**
 * 1 本のばねを requestAnimationFrame で動かす Web 用の小さな駆動部（SwipeRow・Toast）。
 * 位置は onFrame に渡すだけで、React は描き直さない（呼び出し側が transform を直接書く）。
 * 原則は docs/motion-feel.md。
 */

export interface SpringRun {
  from: number
  to: number
  /** 初速（位置の単位 / 秒）。指を離した瞬間の速度 */
  velocity?: number
  /** 既定は springPresets.standard */
  config?: SpringConfig
  /** 毎フレームの位置。止まったフレームでは目標ちょうど */
  onFrame: (position: number) => void
  /** 止まった（目標に着いた）ときに 1 回呼ぶ。stop() で止めたときは呼ばない */
  onRest?: () => void
}

export interface SpringDriver {
  start(run: SpringRun): void
  /** 止めて、止めた瞬間の位置と速度を返す（途中で掴んだとき）。動いていなければ null */
  stop(): { position: number; velocity: number } | null
  /** 動いている間の目標。止まっていれば null */
  target(): number | null
}

/** 動きを減らす設定（prefers-reduced-motion: reduce）が有効か。matchMedia が無い環境は false */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches
}

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now()
}

/** unmount で止まる SpringDriver を返す（参照は常に同じ） */
export function useSpringDriver(): SpringDriver {
  const [driver] = React.useState(createSpringDriver)
  React.useEffect(() => () => void driver.stop(), [driver])
  return driver
}

export function createSpringDriver(): SpringDriver {
  let animator: SpringAnimator | null = null
  let current: SpringRun | null = null
  let raf = 0
  let last = 0

  const tick = (time: number) => {
    if (!animator || !current) return
    const dt = Math.max(0, (time - last) / 1000)
    last = time
    const frame = animator.step(dt)
    const run = current
    run.onFrame(frame.position)
    if (frame.done) {
      animator = null
      current = null
      raf = 0
      run.onRest?.()
      return
    }
    raf = requestAnimationFrame(tick)
  }

  return {
    start(run) {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      animator = createSpringAnimator({ from: run.from, to: run.to, velocity: run.velocity ?? 0, config: run.config })
      current = run
      if (animator.done || typeof requestAnimationFrame !== "function") {
        // 始めから着いている・rAF の無い環境: 目標に置いて終わる
        animator = null
        current = null
        run.onFrame(run.to)
        run.onRest?.()
        return
      }
      last = now()
      raf = requestAnimationFrame(tick)
    },
    stop() {
      if (raf) cancelAnimationFrame(raf)
      raf = 0
      const a = animator
      animator = null
      current = null
      return a ? { position: a.position, velocity: a.velocity } : null
    },
    target() {
      return animator ? animator.target : null
    },
  }
}
