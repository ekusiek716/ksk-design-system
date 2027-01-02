import * as React from "react"
import { createSpringAnimator, springPresets, type SpringAnimator, type SpringConfig } from "./motion"
import { useLatestRef } from "./use-latest-ref"
import { prefersReducedMotion } from "./use-spring-driver"

/**
 * Web の Sheet（下シート・snap・swipeToClose のドロワー）の動きを 1 本のばねで動かす駆動部。
 * 原則は docs/motion-feel.md。
 *
 * 出入り・ドラッグ後の着地・外から段を変えたときの移動を、同じ「位置と速度」から続けて動かす。
 * そのため
 *   - 動いている途中で掴むと、その瞬間に見えている位置から指に付いてくる（grab）
 *   - 指を離したら、その速度を初速にしてばねで着地する・消える（settle / exit）
 *   - 開く途中で閉じる・閉じる途中で開き直すと、その場から向きを変える（exit / enter）
 *
 * 位置は「offset」（閉じる向きへのずれ。0 = 開いた位置、大きいほど閉じた側）で持つ。
 * 単位は呼び出し側が決める（下シートとドロワーは px、snap は画面の高さに対する比率）。
 * 画面への反映は write に任せる（transform を直接書き、React は描き直さない）。
 *
 * 動きを減らす設定（prefers-reduced-motion）のときは、出入りを `--Motion-Duration-Crossfade` の
 * フェードに置き換え、着地は目標の位置へ置く（動かさない）。指に 1:1 で付いてくる動きはそのまま。
 */

export type SheetMotionPhase = "idle" | "entering" | "dragging" | "settling" | "exiting"

/**
 * offset: 閉じる向きへのずれ。
 * fade: 動きを減らす設定のときの出入りの不透明度（0〜1）。フェードしていないときは null。
 * moving: 止まっていない間は true（止まったら false で 1 回呼ぶ）。
 */
export type SheetMotionWrite = (offset: number, fade: number | null, moving: boolean) => void

export interface SheetMotion {
  readonly phase: SheetMotionPhase
  readonly offset: number
  /** 速度（offset の単位 / 秒） */
  readonly velocity: number
  readonly target: number
  /** 動きを減らす設定の出入りの不透明度（0〜1）。フェードしていなければ null */
  readonly fade: number | null
  /**
   * 閉じた位置 from から開いた位置 to へ入る。閉じる途中なら、今の位置と速度から向きを変える。
   * shown は動きを減らす設定のときのフェードの始まりの不透明度（既定 0）
   */
  enter(from: number, to: number, shown?: number): void
  /** 閉じた位置 closed へ出ていき、見えなくなったら onDone を呼ぶ。今の速度を引き継ぐ */
  exit(closed: number, onDone: () => void): void
  /** to へばねで着地する。velocity は指を離した瞬間の速度 */
  settle(to: number, velocity?: number, config?: SpringConfig): void
  /** 動きを止めて指で動かす状態にする。閉じる途中（取り消せない）は false を返し、何もしない */
  grab(): boolean
  /** 掴んでいる間の位置を書く（1:1） */
  drag(offset: number): void
  /** 掴んだが動かさなかった: 掴む前の行き先へ動きを続ける */
  resume(): void
  /** その位置へ動かさずに置く */
  jump(offset: number): void
  /** 止める（外されるとき） */
  stop(): void
}

export interface SheetMotionOptions {
  write: SheetMotionWrite
  /** 止まる判定（既定は px 向け。比率で動かすときは小さい値） */
  restDelta?: number
  restSpeed?: number
  /** 掴んでいない間に、これより開く向きへ行き過ぎたらここで止める（下端に貼り付く面の隙間を見せない）。省略 = 止めない */
  minOffset?: number
}

/** 出ていくときは閉じた位置の 1 割先を目標にし、閉じた位置を越えた所で終える（ばねの漸近する尾を待たない） */
const EXIT_OVERSHOOT = 0.1
/** rAF が止まる環境（裏のタブ等）でも閉じきるための保険 */
const EXIT_SAFETY_MS = 1200

/** `--Motion-Duration-Crossfade`（ms）。読めなければ既定の 150ms */
function crossfadeMs(): number {
  if (typeof document === "undefined") return 150
  const raw = getComputedStyle(document.documentElement).getPropertyValue("--Motion-Duration-Crossfade").trim()
  const n = parseFloat(raw)
  if (!(n > 0)) return 150
  return raw.endsWith("ms") ? n : raw.endsWith("s") ? n * 1000 : n
}

export function createSheetMotion({ write, restDelta, restSpeed, minOffset }: SheetMotionOptions): SheetMotion {
  let phase: SheetMotionPhase = "idle"
  let offset = 0
  let velocity = 0
  let target = 0
  let spring: SpringAnimator | null = null
  let fade: { from: number; to: number; start: number; ms: number } | null = null
  let fadeValue = 1
  let exitAt = Infinity
  let onExit: (() => void) | null = null
  let held: { to: number; phase: SheetMotionPhase } | null = null
  let raf = 0
  let last = 0
  let safety: ReturnType<typeof setTimeout> | undefined

  const cancel = () => {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    clearTimeout(safety)
    safety = undefined
  }

  const finish = () => {
    cancel()
    const exited = phase === "exiting"
    spring = null
    fade = null
    phase = "idle"
    velocity = 0
    if (exited) {
      const done = onExit
      onExit = null
      done?.()
    } else {
      fadeValue = 1
      write(offset, null, false)
    }
  }

  const frame = (t: number) => {
    raf = 0
    // 時計は最初のフレームから数える（開いた直後に重い描画で 1 フレーム目が遅れても、
    // 始まりの位置を飛ばして途中から見せない）。
    if (last < 0) {
      last = t
      if (fade) fade.start = t
    }
    const dt = Math.max(0, (t - last) / 1000)
    last = t
    let ended = true
    if (fade) {
      const p = Math.min(1, Math.max(0, (t - fade.start) / fade.ms))
      fadeValue = fade.from + (fade.to - fade.from) * p
      ended = p >= 1
    } else if (spring) {
      const s = spring.step(dt)
      offset = s.position
      velocity = s.velocity
      ended = s.done || offset >= exitAt
      if (minOffset !== undefined && offset < minOffset && phase !== "exiting") {
        offset = minOffset
        ended = true
      }
    }
    if (ended && phase !== "exiting") return finish()
    write(offset, fade ? fadeValue : null, true)
    if (ended) finish()
    else raf = requestAnimationFrame(frame)
  }

  const start = (next: SheetMotionPhase) => {
    phase = next
    last = -1
    if (!raf) raf = requestAnimationFrame(frame)
  }

  const startSpring = (to: number, v: number, config: SpringConfig, next: SheetMotionPhase) => {
    cancel()
    fade = null
    if (next !== "exiting") exitAt = Infinity
    target = to
    velocity = v
    spring = createSpringAnimator({ from: offset, to, velocity: v, config, restDelta, restSpeed })
    // 最初のフレームを待たずに今の位置を書く（開く直前の 1 フレームに、開いた位置で描かれないように）
    write(offset, null, true)
    start(next)
  }

  const startFade = (from: number, to: number, next: SheetMotionPhase) => {
    cancel()
    spring = null
    velocity = 0
    fadeValue = from
    fade = { from, to, start: -1, ms: crossfadeMs() }
    write(offset, from, true)
    start(next)
  }

  const place = (to: number) => {
    cancel()
    held = null
    exitAt = Infinity
    onExit = null
    phase = "idle"
    offset = to
    target = to
    finish()
  }

  return {
    get phase() {
      return phase
    },
    get offset() {
      return offset
    },
    get velocity() {
      return velocity
    },
    get target() {
      return target
    },
    get fade() {
      return fade ? fadeValue : null
    },
    enter(from, to, shown = 0) {
      const reopening = phase === "exiting"
      held = null
      exitAt = Infinity
      onExit = null
      target = to
      if (prefersReducedMotion()) {
        offset = to
        startFade(reopening ? fadeValue : shown, 1, "entering")
        return
      }
      if (!reopening) {
        offset = from
        velocity = 0
      }
      startSpring(to, velocity, springPresets.standard, "entering")
    },
    exit(closed, onDone) {
      held = null
      onExit = onDone
      if (prefersReducedMotion()) {
        startFade(fade ? fadeValue : 1, 0, "exiting")
      } else {
        exitAt = closed
        startSpring(closed + Math.abs(closed) * EXIT_OVERSHOOT, velocity, springPresets.standard, "exiting")
      }
      safety = setTimeout(() => {
        if (phase !== "exiting") return
        offset = closed
        write(closed, 0, true)
        finish()
      }, EXIT_SAFETY_MS)
    },
    settle(to, v = 0, config = springPresets.standard) {
      // 閉じる動きは取り消さない（閉じ終わりの知らせを失わないため）
      if (phase === "exiting") return
      held = null
      if (prefersReducedMotion()) place(to)
      else startSpring(to, v, config, "settling")
    },
    grab() {
      if (phase === "exiting") return false
      held = phase === "entering" || phase === "settling" ? { to: target, phase } : null
      cancel()
      spring = null
      velocity = 0
      if (fade) {
        // フェードの途中で掴んだら、すぐに見える状態にする
        fade = null
        fadeValue = 1
        write(offset, null, true)
      }
      phase = "dragging"
      return true
    },
    drag(next) {
      if (phase !== "dragging") return
      offset = next
      write(next, null, true)
    },
    resume() {
      if (phase !== "dragging") return
      const h = held
      held = null
      if (!h) return finish()
      if (prefersReducedMotion()) place(h.to)
      else startSpring(h.to, 0, springPresets.standard, h.phase)
    },
    jump: place,
    stop() {
      cancel()
      spring = null
      fade = null
      held = null
      onExit = null
      phase = "idle"
    },
  }
}

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

/**
 * 1 回の「開いている間」の入場の記録。Sheet が持ち、閉じるたびに新しくする（古い回の書き込みが
 * 次の回に混ざらない）。Content が作り直されても残るので、入場をやり直すかを「何が起きたか」で決められる。
 */
export interface SheetEntry {
  /** 入場の残り。1 = まだ入っていない（閉じた位置から入る）、0 = もう入った（開いた位置に置く） */
  left: number
}

export interface UseSheetMotionOptions extends Omit<SheetMotionOptions, "write"> {
  /**
   * Sheet が開いているか。null = <Sheet> の外で使われた（開閉が分からないので出入りは動かさず、
   * 表示は Radix に任せる）。
   */
  open: boolean | null
  /**
   * 親の Sheet が開いているか。CSS の動きで出る変種（open は null）でも、開閉のたびに
   * 入場の記録を付けるため（閉じる途中で開き直すと要素が残り、attach は呼ばれない）。
   */
  rootOpen?: boolean
  /** 開いている間に止まる位置（offset） */
  rest: number
  /**
   * 閉じた位置（画面の外へ出る offset）を測る。レイアウトが無い（jsdom・display:none の中）なら null を返す。
   * null のときは動かさずに置く（出入りも一瞬で終える）。
   */
  measureClosed: () => number | null
  write: SheetMotionWrite
  /**
   * いま開いている回の入場の記録。開いたまま Content が作り直された（key・変種の付け替え）ときに、
   * 入場をもう一度再生しないため。開いてから中身が DOM に現れるまでの時間では決めない
   * （重い中身・遅い端末・遅延読み込みで遅れても、初めて現れたのなら入る）。
   */
  entryRef?: React.RefObject<SheetEntry>
}

export interface UseSheetMotion {
  motion: SheetMotion
  /** Content を描くか（開いている間と、閉じる動きの間）。open が null のときは常に true */
  present: boolean
  /** 閉じる動きの途中か（操作を受け付けない） */
  exiting: boolean
  /** 動けるなら to へばねで着地、動けない（レイアウトが無い）ならその場へ置く */
  settle: (to: number, velocity?: number, config?: SpringConfig) => void
  /**
   * Content の要素が DOM に現れた・外れたときに呼ぶ（コールバック ref から）。Radix の Portal は
   * 開いた次の commit で中身を挿入するため、入場は要素が現れた時点で始める。
   */
  attach: (node: HTMLElement | null) => void
}

/**
 * Sheet の Content の出入りと、閉じる動きの間だけ Content を残す仕組み（Radix の Presence の代わり）。
 * Radix の Presence は CSS の keyframe の終わりしか待たないので、ばねで出ていく間は
 * Portal に forceMount を渡し、この present で描くかを決める。
 */
export function useSheetMotion(options: UseSheetMotionOptions): UseSheetMotion {
  const latestRef = useLatestRef(options)
  // write は動きの途中（rAF・layout effect）にだけ呼ばれ、描画の最中に latestRef を読まない。
  // eslint-disable-next-line react-hooks/refs
  const [motion] = React.useState(() =>
    createSheetMotion({
      write: (offset, fade, moving) => latestRef.current.write(offset, fade, moving),
      restDelta: options.restDelta,
      restSpeed: options.restSpeed,
      minOffset: options.minOffset,
    })
  )
  const { open, rest, rootOpen } = options
  // 閉じた瞬間の描画から Content を残す（effect まで待つと、その描画で外れてしまう）。
  const [exiting, setExiting] = React.useState(false)
  const [prevOpen, setPrevOpen] = React.useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    setExiting(prevOpen === true && open === false)
  }
  const present = open === null || open || exiting
  const nodeRef = React.useRef<HTMLElement | null>(null)
  // この開いている回の入場を始めたか
  const enteredRef = React.useRef(false)
  const stateRef = React.useRef({ open, present, rest, rootOpen })
  // 入場を始めた回の記録と、そのときの閉じた位置（外れるときに、入場の残りを書き戻す）
  const entryRef = React.useRef<SheetEntry | undefined>(undefined)
  const closedRef = React.useRef(0)

  // 開閉・止まる位置が変わったとき（layout effect）と、要素が現れたとき（attach）に呼ぶ。
  const sync = React.useCallback(() => {
    const { open: isOpen, present: isPresent, rest: restAt, rootOpen: isRootOpen } = stateRef.current
    if (isOpen === null || !isPresent) {
      enteredRef.current = false
      const entry = latestRef.current.entryRef?.current
      // CSS の動きで出る変種: 画面に出たら「もう入った」にする（開いたまま下シートへ変わっても入り直さない）。
      // 一度描かれるまで（2 フレーム目まで）待つのは、開いた直後の effect で変種が決まる（画面の幅の判定など）
      // ときは入場させるため。
      if (isOpen === null && isRootOpen && nodeRef.current && entry) {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (stateRef.current.open === null) entry.left = 0
          })
        )
      }
      return
    }
    const { measureClosed, entryRef: sheetEntryRef } = latestRef.current
    if (!isOpen) {
      enteredRef.current = false
      if (motion.phase === "exiting") return
      const closed = nodeRef.current ? measureClosed() : null
      if (closed == null) {
        motion.stop()
        setExiting(false)
      } else {
        motion.exit(closed, () => setExiting(false))
      }
      return
    }
    // 要素がまだ無い（Portal が次の commit で挿入する）: attach で続きをやる
    if (!nodeRef.current) return
    if (!enteredRef.current) {
      enteredRef.current = true
      const entry = (entryRef.current = sheetEntryRef?.current)
      const left = entry?.left ?? 1
      if (entry) entry.left = 0
      if (motion.phase === "exiting") return motion.enter(restAt, restAt)
      const closed = measureClosed()
      if (closed == null || left <= 0) motion.jump(restAt)
      else motion.enter(restAt + (closed - restAt) * left, restAt, 1 - left)
      closedRef.current = closed ?? restAt
      return
    }
    // 開いたまま止まる位置が変わった（snap の段を外から・キーボードで変えた）
    if (motion.phase === "dragging" || motion.phase === "exiting") return
    if (motion.target === restAt && (motion.phase !== "idle" || motion.offset === restAt)) return
    if (measureClosed() == null) motion.jump(restAt)
    else motion.settle(restAt, motion.velocity)
  }, [motion, latestRef])

  useIsomorphicLayoutEffect(() => {
    stateRef.current = { open, present, rest, rootOpen }
    sync()
  }, [open, present, rest, rootOpen, sync])

  React.useEffect(() => () => motion.stop(), [motion])

  const attach = React.useCallback(
    (node: HTMLElement | null) => {
      nodeRef.current = node
      const entry = entryRef.current
      if (node) {
        // 同じ hook に付き直した（StrictMode の作り直し・ref の付け替え）: 入場はこの hook が続けるので、
        // 外れたときに書いた残りを消す（残すと、開いたまま足された別の Content が入り直す）。
        if (enteredRef.current && entry) entry.left = 0
        return sync()
      }
      // 入ってくる途中で外れた: 残りを書いておき、作り直された要素が見えている状態から続ける
      if (!entry) return
      const { phase, offset, fade } = motion
      const { rest: restAt } = stateRef.current
      const span = closedRef.current - restAt
      if (span <= 0 || (phase !== "entering" && phase !== "settling")) entry.left = 0
      // 動きを減らす設定のフェードは位置を動かさないので、濃さの残りで測る
      else entry.left = fade != null ? 1 - fade : Math.min(1, Math.max(0, (offset - restAt) / span))
    },
    [sync, motion]
  )

  const settle = React.useCallback(
    (to: number, velocity?: number, config?: SpringConfig) => {
      if (motion.phase === "exiting") return
      if (latestRef.current.measureClosed() == null) motion.jump(to)
      else motion.settle(to, velocity, config)
    },
    [motion, latestRef]
  )

  return { motion, present, exiting, settle, attach }
}
