/**
 * Sheet（Web）の動きの駆動部 createSheetMotion（src/lib/sheet-motion.ts）の単体テスト。
 *
 * rAF と時計を手で進め、
 * - 入場: 閉じた位置から開いた位置へ、行き過ぎずに進む（最初のフレームを待たずに閉じた位置を書く）
 * - 掴む: 動いている途中で grab すると、その位置で止まる。動かさずに resume すると続きをする
 * - 投げる: settle に渡した速度を初速にする。開いた側の端（minOffset）より先へは行かない
 * - 出ていく: 今の速度を引き継ぎ、閉じた位置を越えたら onDone。途中で settle しても取り消さない
 * - 開き直す: 出ていく途中で enter すると、その位置と速度から戻る
 * - 動きを減らす設定: 出入りはフェード（位置は動かさない）、着地は置くだけ
 * を確かめる。実ブラウザでの指の操作は __tests__/browser/sheet-interruptible.test.tsx。
 *
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createSheetMotion, type SheetMotionWrite } from "../src/lib/sheet-motion"
import { fixTime, stubDisplayPreferences, type DisplayPreferencesStub } from "./helpers"

// rAF は手で 1 フレームずつ進める（共通の道具には無いので、ここで差し替える）。
let clock = 0
let queue: Array<FrameRequestCallback> = []
let prefs: DisplayPreferencesStub

beforeEach(() => {
  clock = 0
  queue = []
  prefs = stubDisplayPreferences({ reducedMotion: false })
  vi.spyOn(performance, "now").mockImplementation(() => clock)
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    queue.push(cb)
    return queue.length
  })
  vi.stubGlobal("cancelAnimationFrame", () => {
    queue = []
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

/**
 * 1 フレーム（既定 16ms）進める。動きの時計は最初のフレームから数えるので、
 * 動き始めてから最初の tick は位置を変えない（2 回目から進む）。
 */
function tick(ms = 16) {
  clock += ms
  const run = queue
  queue = []
  for (const cb of run) cb(clock)
}

function setup(minOffset?: number) {
  const writes: Array<{ offset: number; fade: number | null; moving: boolean }> = []
  const write: SheetMotionWrite = (offset, fade, moving) => writes.push({ offset, fade, moving })
  const motion = createSheetMotion({ write, minOffset })
  return { motion, writes, last: () => writes[writes.length - 1] }
}

describe("入場", () => {
  it("呼んだ瞬間に閉じた位置を書き、行き過ぎずに開いた位置で止まる", () => {
    const { motion, writes, last } = setup(0)
    motion.enter(500, 0)
    expect(last()).toEqual({ offset: 500, fade: null, moving: true })
    let prev = 500
    for (let i = 0; i < 120 && motion.phase !== "idle"; i++) {
      tick()
      expect(last().offset).toBeLessThanOrEqual(prev + 1e-9)
      expect(last().offset).toBeGreaterThanOrEqual(0)
      prev = last().offset
    }
    expect(motion.phase).toBe("idle")
    expect(last()).toEqual({ offset: 0, fade: null, moving: false })
    expect(writes.length).toBeGreaterThan(5)
  })
})

describe("途中で掴む", () => {
  it("入場の途中で grab するとその位置で止まり、drag で 1:1 に動き、settle で戻る", () => {
    const { motion, last } = setup(0)
    motion.enter(500, 0)
    for (let i = 0; i < 6; i++) tick()
    const caught = motion.offset
    expect(caught).toBeGreaterThan(0)
    expect(caught).toBeLessThan(500)
    expect(motion.grab()).toBe(true)
    expect(motion.phase).toBe("dragging")
    tick()
    tick()
    expect(motion.offset).toBe(caught)
    motion.drag(caught + 30)
    expect(last()).toEqual({ offset: caught + 30, fade: null, moving: true })
    motion.settle(0, 0)
    for (let i = 0; i < 120 && motion.phase !== "idle"; i++) tick()
    expect(motion.offset).toBe(0)
  })

  it("掴んで動かさずに resume すると、掴む前の行き先へ続きをする", () => {
    const { motion } = setup(0)
    motion.enter(500, 0)
    for (let i = 0; i < 4; i++) tick()
    motion.grab()
    const held = motion.offset
    motion.resume()
    expect(motion.phase).toBe("entering")
    tick()
    tick()
    expect(motion.offset).toBeLessThan(held)
  })

  it("止まっているときの grab → resume は何も動かさない", () => {
    const { motion, last } = setup(0)
    motion.jump(0)
    motion.grab()
    motion.resume()
    expect(motion.phase).toBe("idle")
    expect(last()).toEqual({ offset: 0, fade: null, moving: false })
  })
})

describe("投げる", () => {
  it("settle は速度を初速にする（同じ距離でも速度があると最初の 1 フレームで多く進む）", () => {
    const a = setup()
    a.motion.jump(200)
    a.motion.settle(0, 0)
    tick()
    tick()
    const still = 200 - a.motion.offset
    const b = setup()
    b.motion.jump(200)
    b.motion.settle(0, -2000)
    tick()
    tick()
    const thrown = 200 - b.motion.offset
    expect(thrown).toBeGreaterThan(still * 2)
  })

  it("minOffset（開いた側の端）より先へは行かず、そこで止まる", () => {
    const { motion, last } = setup(0)
    motion.jump(50)
    motion.settle(0, -6000)
    for (let i = 0; i < 60 && motion.phase !== "idle"; i++) {
      tick()
      expect(last().offset).toBeGreaterThanOrEqual(0)
    }
    expect(motion.phase).toBe("idle")
    expect(motion.offset).toBe(0)
  })
})

describe("出ていく", () => {
  it("今の速度を引き継ぎ、閉じた位置を越えたら onDone（漸近する尾を待たない）", () => {
    const { motion } = setup(0)
    motion.jump(100)
    motion.settle(0, 3000) // 指を下へ速く弾いて離した（まだ 1 フレームも進んでいない）
    const onDone = vi.fn()
    motion.exit(400, onDone)
    tick()
    // 動き始めのフレームは位置を変えない（0 へ戻らない）
    expect(motion.offset).toBe(100)
    tick()
    // 初速が下向きなので、進み始めた最初のフレームから下へ進む
    expect(motion.offset).toBeGreaterThan(100)
    let frames = 2
    while (!onDone.mock.calls.length && frames < 120) {
      tick()
      frames++
    }
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(frames).toBeLessThan(30)
    expect(motion.phase).toBe("idle")
  })

  it("出ていく途中は grab できず、settle しても取り消されない", () => {
    const { motion } = setup(0)
    motion.jump(0)
    const onDone = vi.fn()
    motion.exit(400, onDone)
    tick()
    expect(motion.grab()).toBe(false)
    motion.settle(0, 0)
    expect(motion.phase).toBe("exiting")
    for (let i = 0; i < 120 && !onDone.mock.calls.length; i++) tick()
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it("出ていく途中で enter すると、その位置と速度から開いた位置へ戻る", () => {
    const { motion } = setup(0)
    motion.jump(0)
    const onDone = vi.fn()
    motion.exit(400, onDone)
    for (let i = 0; i < 5; i++) tick()
    const at = motion.offset
    expect(at).toBeGreaterThan(0)
    motion.enter(400, 0)
    expect(motion.offset).toBe(at)
    for (let i = 0; i < 120 && motion.phase !== "idle"; i++) tick()
    expect(motion.offset).toBe(0)
    expect(onDone).not.toHaveBeenCalled()
  })

  it("rAF が止まっていても、保険の時間がたてば閉じきる", () => {
    fixTime()
    const { motion } = setup(0)
    motion.jump(0)
    const onDone = vi.fn()
    motion.exit(400, onDone)
    vi.advanceTimersByTime(1300)
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})

describe("動きを減らす設定", () => {
  it("入場は位置を動かさずフェード、着地は置くだけ、退場はフェード", () => {
    prefs.set({ reducedMotion: true })
    const { motion, last } = setup(0)
    motion.enter(500, 0)
    expect(last()).toEqual({ offset: 0, fade: 0, moving: true })
    tick()
    tick(80)
    expect(last().offset).toBe(0)
    expect(last().fade).toBeGreaterThan(0)
    expect(last().fade).toBeLessThan(1)
    tick(100)
    expect(motion.phase).toBe("idle")
    expect(last()).toEqual({ offset: 0, fade: null, moving: false })

    motion.grab()
    motion.drag(60)
    motion.settle(0, 2000)
    expect(motion.phase).toBe("idle")
    expect(last()).toEqual({ offset: 0, fade: null, moving: false })

    const onDone = vi.fn()
    motion.grab()
    motion.drag(80)
    motion.exit(400, onDone)
    tick()
    tick(80)
    expect(last().offset).toBe(80)
    expect(last().fade).toBeLessThan(1)
    tick(100)
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
