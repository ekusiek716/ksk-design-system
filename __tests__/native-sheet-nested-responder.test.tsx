/**
 * @vitest-environment jsdom
 *
 * native Sheet（snap mode）のハンドルを、React Native の responder の仕組み（ResponderEventPlugin）が
 * 実際に呼ぶ順番で動かし、受付が iOS シミュレーターで測った表（2026-12-17 16:00）を固定する。
 *
 * 受付の表（0.9 の段・上端 87pt、ハンドルを掴んでまっすぐ下へ、最後の点で 0.5〜0.6 秒止めて離す）:
 *   経由の点（累計 pt）                    指   シートの移動  各点の累計の合計  結果
 *   16.8, 33.5, 50.3, 67.0                67   167          167.6            0.9 → 0.9
 *   33.5, 67.0, 100.6, 134.1, 150.8       151  485          486.0            0.9 → 0.5
 *   6.7 刻みで 10 点                       67   367          368.7            0.9 → 0.5
 *
 * 仕組み（RN 0.86 の ReactFabric-prod.js で確認）:
 * - ハンドル（pan.handle）は本文（pan.body）の Animated.View の中にある。ハンドルが responder の間も、
 *   move のたびに祖先の本文へ onMoveShouldSetResponder（とその capture）が聞かれる（祖先だけに聞く
 *   accumulateTwoPhaseDispatchesSingleSkipTarget、ReactFabric-prod.js 721・811 行あたり）。
 * - 本文が true を返すと、今の responder（ハンドル）に手放すかを聞く「前に」、本文の onResponderGrant が
 *   実行される（executeDirectDispatch、861 行）。ハンドルが断ると（onPanResponderTerminationRequest: false、
 *   866 行）本文には onResponderReject が来て、ハンドルの onResponderMove が続く。
 * - 直す前の Sheet は、本文とハンドルが同じ onPanResponderGrant を共有していたので、move のたびに
 *   drag を作り直していた（start ＝ 今の位置、grantDy ＝ 0）。続くハンドルの move は g.dy（掴んだ所からの累計、
 *   正しい値）を足すので、シートの移動は「各点での、掴んだ所からの指の移動量」の合計になる。
 *   速度の記録も掴み直しのたびに消え、離したときの速さは 0 になる（受付の表の「速さ 0」と同じ）。
 *
 * ここでは本物の PanResponder（react-native-web の PanResponder は RN と同じ中身）の panHandlers を使い、
 * touchHistory は RN の recordTouchStart / recordTouchMove / recordTouchEnd と同じ更新をする。
 */
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { advance, fixTime, mount, type Mounted } from "./helpers"

vi.hoisted(() => {
  vi.stubEnv("NODE_ENV", "development")
  // iPhone 17 Pro（402×874pt）
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, get: () => 402 })
  Object.defineProperty(document.documentElement, "clientHeight", { configurable: true, get: () => 874 })
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
})
vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import { Animated, PanResponder, type GestureResponderHandlers } from "react-native"
import { Sheet } from "../src/native/components/Sheet"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { setSheetReleaseDebug, type SheetReleaseDebugInfo } from "../src/native/sheet-release-debug"

const TITLE = "申込内容"
const SCREEN = 874
const HALF_TY = (0.9 - 0.5) * SCREEN
/** 0.9 の段の上端（pt）と、そこから約 19pt 下のハンドル */
const TOP = 87
const GRAB_Y = TOP + 19
const BOOT_MS = 183_456_789.125
/** タッチの時計（UITouch.timestamp × 1000）。指ごとに続けて進める（新しい指は新しい startTimeStamp を持つ） */
let touchClock = BOOT_MS

let view: Mounted
let handlerSets: GestureResponderHandlers[]
let springs: Array<{ toValue: number; velocity?: number }>
let releases: SheetReleaseDebugInfo[]

beforeEach(() => {
  handlerSets = []
  touchClock = BOOT_MS
  springs = []
  releases = []
  const create = PanResponder.create.bind(PanResponder)
  vi.spyOn(PanResponder, "create").mockImplementation((config) => {
    const created = create(config)
    handlerSets.push(created.panHandlers as GestureResponderHandlers)
    return created
  })
  const spring = Animated.spring
  vi.spyOn(Animated, "spring").mockImplementation((value, config) => {
    springs.push(config as unknown as (typeof springs)[number])
    return spring(value, config)
  })
  const warn = console.warn
  vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes("useNativeDriver")) return
    warn(...args)
  })
  setSheetReleaseDebug({ onRelease: (info) => releases.push(info) })
  fixTime()
  view = mount()
})

afterEach(() => {
  setSheetReleaseDebug(null)
  vi.restoreAllMocks()
})

async function openAtFull() {
  const sheet = (open: boolean) => (
    <ThemeProvider>
      <Sheet open={open} onClose={() => {}} title={TITLE} snapPoints={[0.5, 0.9]} initialSnap={0.9}>
        {null}
      </Sheet>
    </ThemeProvider>
  )
  await act(async () => {
    view.render(sheet(false))
  })
  await act(async () => {
    view.render(sheet(true))
  })
  advance(1000)
}

const body = () => handlerSets[handlerSets.length - 2]
const handle = () => handlerSets[handlerSets.length - 1]
const lastSpring = () => springs[springs.length - 1]

type Handlers = GestureResponderHandlers & Record<string, ((e: never) => unknown) | undefined>

/**
 * React Native の responder の仕組みを、root > 本文（body）> ハンドル / 本文の中身 の木で再現する。
 * - touchHistory の更新は ReactFabric-prod.js の recordTouchStart / recordTouchMove / recordTouchEnd と同じ。
 * - should* を聞く相手と順番、grant → 手放すかの問い合わせ → reject / terminate の順は
 *   ResponderEventPlugin.extractEvents（同 742〜900 行あたり）と同じ。
 * - inner は本文の中で responder を取る別の部品（例: スクロールして responder を取った ScrollView）。
 */
class ResponderSim {
  touchBank: Array<Record<string, number | boolean>> = []
  touchHistory = { touchBank: this.touchBank, numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 }
  responder: Handlers | null = null
  /** 触った所: ハンドルの中か、本文の中身か */
  target: "handle" | "content" = "handle"
  /** 本文の中身で、スクロールしたら responder を取って手放さない部品（ScrollView の役） */
  inner: Handlers | null = null
  get time() {
    return touchClock
  }
  set time(value: number) {
    touchClock = value
  }

  private event(pageY: number, phase: "start" | "move" | "end") {
    const touch = { identifier: 1, target: 1, pageX: 201, pageY, locationX: 201, locationY: 10, timestamp: this.time }
    return {
      nativeEvent: {
        ...touch,
        touches: phase === "end" ? [] : [touch],
        changedTouches: [touch],
      },
      touchHistory: this.touchHistory,
    } as never
  }

  /** 触った所から root までの祖先（近い順）。responder がいれば、その祖先から聞く */
  private ancestorsOf(node: "handle" | "content" | "body"): Handlers[] {
    if (node === "body") return []
    if (node === "content") return [body() as Handlers]
    return [body() as Handlers]
  }

  /** should* を capture（外→内）と bubble（内→外）の順で聞き、最初に true を返した相手 */
  private ask(path: Handlers[], name: "Start" | "Move", e: never): Handlers | null {
    // path は内→外（近い順）
    for (const h of [...path].reverse()) if (h[`on${name}ShouldSetResponderCapture`]?.(e)) return h
    for (const h of path) if (h[`on${name}ShouldSetResponder`]?.(e)) return h
    return null
  }

  /** wants が responder になろうとする（grant は問い合わせより先に実行される） */
  private transfer(wants: Handlers, e: never) {
    wants.onResponderGrant?.(e)
    const current = this.responder
    if (!current) {
      this.responder = wants
      return
    }
    const allow = current.onResponderTerminationRequest ? current.onResponderTerminationRequest(e) : true
    if (allow) {
      current.onResponderTerminate?.(e)
      this.responder = wants
    } else {
      wants.onResponderReject?.(e)
    }
  }

  start(pageY: number) {
    this.time += 1000
    const touch = { touchActive: true, startPageX: 201, startPageY: pageY, startTimeStamp: this.time,
      currentPageX: 201, currentPageY: pageY, currentTimeStamp: this.time,
      previousPageX: 201, previousPageY: pageY, previousTimeStamp: this.time }
    this.touchBank[1] = touch
    this.touchHistory.numberActiveTouches = 1
    this.touchHistory.indexOfSingleActiveTouch = 1
    this.touchHistory.mostRecentTimeStamp = this.time
    const e = this.event(pageY, "start")
    act(() => {
      const path = this.target === "handle" ? [handle() as Handlers, body() as Handlers] : [body() as Handlers]
      const wants = this.ask(path, "Start", e)
      if (wants) this.transfer(wants, e)
      this.responder?.onResponderStart?.(e)
    })
  }

  move(pageY: number, afterMs = 100) {
    advance(afterMs)
    this.time += afterMs
    const r = this.touchBank[1]
    r.previousPageY = r.currentPageY
    r.previousTimeStamp = r.currentTimeStamp
    r.currentPageY = pageY
    r.currentTimeStamp = this.time
    this.touchHistory.mostRecentTimeStamp = this.time
    const e = this.event(pageY, "move")
    act(() => {
      // responder がいれば、responder と触った所の共通の祖先（＝ responder 自身）を飛ばして、その祖先に聞く
      let path: Handlers[]
      if (this.responder === (handle() as Handlers)) path = this.ancestorsOf("handle")
      else if (this.responder === (body() as Handlers)) path = this.ancestorsOf("body")
      else if (this.responder && this.responder === this.inner) path = this.ancestorsOf("content")
      else path = this.target === "handle" ? [handle() as Handlers, body() as Handlers] : [body() as Handlers]
      const wants = this.ask(path, "Move", e)
      if (wants && wants !== this.responder) this.transfer(wants, e)
      this.responder?.onResponderMove?.(e)
    })
  }

  /** 本文の中身（ScrollView の役）がスクロールして responder を取る（onScrollShouldSetResponder の役） */
  innerTakesOver() {
    if (!this.inner) throw new Error("inner が無い")
    const e = this.event(this.touchBank[1].currentPageY as number, "move")
    act(() => this.transfer(this.inner!, e))
  }

  end(afterMs: number) {
    advance(afterMs)
    this.time += afterMs
    const r = this.touchBank[1]
    r.touchActive = false
    r.previousPageY = r.currentPageY
    r.previousTimeStamp = r.currentTimeStamp
    r.currentTimeStamp = this.time
    this.touchHistory.numberActiveTouches = 0
    this.touchHistory.mostRecentTimeStamp = this.time
    const e = this.event(r.currentPageY as number, "end")
    act(() => {
      this.responder?.onResponderEnd?.(e)
      this.responder?.onResponderRelease?.(e)
    })
    this.responder = null
  }
}

/** ハンドルを掴み、掴んだ所からの累計 offsets を順に通り、holdMs 止めてから離す */
function dragHandle(offsets: number[], holdMs = 600) {
  const sim = new ResponderSim()
  sim.start(GRAB_Y)
  for (const d of offsets) sim.move(GRAB_Y + d)
  sim.end(holdMs)
  return sim
}

/** パネル（transform を持つ要素）の translateY */
function y(): number {
  const el = Array.from(document.querySelectorAll<HTMLElement>("[style]")).find((n) => n.style.transform.includes("translateY"))
  const match = el && /translateY\((-?[\d.e-]+)px\)/.exec(el.style.transform)
  if (!match) throw new Error("パネルの translateY が見つからない")
  return Number(match[1])
}

/** 本文の中身で responder を取り、スクロールしたので手放さない部品（ScrollView の役） */
function scrollingContent(): Handlers {
  return {
    onResponderGrant: () => true,
    onResponderTerminationRequest: () => false,
    onResponderMove: () => {},
    onResponderRelease: () => {},
  } as Handlers
}

const sixPointSeven = Array.from({ length: 10 }, (_, i) => Math.round((i + 1) * 6.7 * 10) / 10)

describe("native Sheet: ハンドルを掴んだまま本文の responder に grant されても、指の移動どおりに動く", () => {
  it.each([
    { name: "16.8 刻み 4 点（67pt）", offsets: [16.8, 33.5, 50.3, 67.0], finger: 67.0, before: 167.6 },
    { name: "33.5 刻み 5 点（151pt）", offsets: [33.5, 67.0, 100.6, 134.1, 150.8], finger: 150.8, before: 486.0 },
    { name: "6.7 刻み 10 点（67pt）", offsets: sixPointSeven, finger: 67.0, before: 368.5 },
  ])("$name: 離した位置は指の移動量（直す前は各点の累計の合計 $before）。0.9 の段に戻る", async ({ offsets, finger }) => {
    await openAtFull()
    dragHandle(offsets)
    expect(releases).toHaveLength(1)
    const info = releases[0]
    expect(info.releasedTY).toBeCloseTo(finger, 1)
    expect(info.velocity).toBe(0)
    expect(info.action).toEqual({ kind: "snap", snap: 0.9 })
    // 診断: 掴みは 1 回、本文の掴みは起きない。g.dy と pageY の差は指の移動量と同じ
    expect(info.gesture).toMatchObject({ grants: 1, rejects: 0, moves: offsets.length })
    expect(info.gesture?.releaseDy).toBeCloseTo(finger, 1)
    expect(info.gesture?.pageDy).toBeCloseTo(finger, 1)
    expect(info.gesture?.startAtGrant).toBe(0)
    expect(info.gesture?.startAtRelease).toBe(0)
    expect(info.gesture?.lastPreviousPageY).toBeCloseTo(GRAB_Y + offsets[offsets.length - 2], 1)
    expect(info.gesture?.lastCurrentPageY).toBeCloseTo(GRAB_Y + finger, 1)
  })

  it("真ん中より下まで引いて止めて離すと、下の段（0.5）へ", async () => {
    await openAtFull()
    dragHandle([60, 120, 180, 240])
    expect(releases[0].releasedTY).toBeCloseTo(240, 1)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
  })

  it("ハンドルを掴んで速く下へ弾くと、速さが残る（掴み直しで速度の記録が消えない）", async () => {
    await openAtFull()
    const sim = new ResponderSim()
    sim.start(GRAB_Y)
    for (let i = 1; i <= 4; i++) sim.move(GRAB_Y + i * 10, 8)
    sim.end(8)
    expect(releases[0].velocity).toBeGreaterThan(500)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
  })
})

describe("native Sheet: 本文から引く（ハンドル以外）", () => {
  it("中身が一番上で下へ引くと、遊び幅（6pt）を越えた所で本文が掴み、そこからの指の移動どおりに動く", async () => {
    await openAtFull()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.start(400)
    for (const d of sixPointSeven) sim.move(400 + d)
    sim.end(600)
    // 6.7pt で掴み、残り 60.3pt を指どおりに動いた
    expect(releases[0].releasedTY).toBeCloseTo(67 - 6.7, 1)
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0 })
  })

  it("本文の中身（ScrollView の役）が responder を持っていて断ったら、シートは動かず、その後のハンドルの掴みも普通に動く", async () => {
    await openAtFull()
    const inner = scrollingContent()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.inner = inner
    sim.start(400)
    sim.move(403)
    sim.innerTakesOver()
    // 中身が持っている間、本文は掴もうとして断られる（grant → reject）
    for (const d of [10, 20, 30, 40]) sim.move(400 + d)
    sim.end(100)
    advance(1000)
    expect(releases).toHaveLength(0)
    // シートは 0.9 の段のまま（translateY 0）
    expect(y()).toBeCloseTo(0, 1)

    // 断られた掴みが残っていても、次のハンドルの掴みは普通に動く
    dragHandle([16.8, 33.5, 50.3, 67.0])
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(67, 1)
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0 })
  })

  it("入場の途中に、中身（ScrollView の役）が持っている指で引いても、入場は止まらずに最後まで行く（止め直しは 1 回だけ）", async () => {
    const sheet = (open: boolean) => (
      <ThemeProvider>
        <Sheet open={open} onClose={() => {}} title={TITLE} snapPoints={[0.5, 0.9]} initialSnap={0.9}>
          {null}
        </Sheet>
      </ThemeProvider>
    )
    await act(async () => {
      view.render(sheet(false))
    })
    await act(async () => {
      view.render(sheet(true))
    })
    advance(60)
    expect(y()).toBeGreaterThan(5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.inner = scrollingContent()
    sim.start(400)
    sim.move(403, 8)
    sim.innerTakesOver()
    const before = springs.length
    for (const d of [10, 20, 30, 40, 50]) sim.move(400 + d, 8)
    // 本文の掴みは最初の 1 回だけ断られ、入場をその場から続ける（move のたびに止め直さない）
    expect(springs.length - before).toBe(1)
    sim.end(8)
    advance(1500)
    expect(y()).toBeCloseTo(0, 0)
    expect(releases).toHaveLength(0)
  })

  it("動いている途中をハンドルで掴み、位置が届かず保険で戻した後も、指を離すまで本文は掴み直さない", async () => {
    await openAtFull()
    // 下の段へ移る途中にする
    dragHandle([60, 120, 180, 240, 300])
    advance(60)
    // 前提: まだ下の段へ移る途中
    expect(y()).toBeGreaterThan(5)
    expect(y()).toBeLessThan(HALF_TY - 5)
    const beforeGrab = springs.length
    // native driver の値が届かない（stopAnimation のコールバックが呼ばれない）環境にする
    const stop = Animated.Value.prototype.stopAnimation
    vi.spyOn(Animated.Value.prototype, "stopAnimation").mockImplementation(function (this: Animated.Value) {
      return stop.call(this)
    })
    const sim = new ResponderSim()
    sim.start(GRAB_Y + 200)
    sim.move(GRAB_Y + 203, 8)
    // 保険（300ms）で掴んだ時点の段へ戻し始める
    advance(400)
    const afterFallback = springs.length
    // 前提: 保険が働いて、掴んだ時点の段へ戻し始めた
    expect(afterFallback).toBe(beforeGrab + 1)
    for (const d of [10, 20, 30, 40]) sim.move(GRAB_Y + 200 + d, 8)
    // 指はハンドルが持ったまま: 本文が grant → 断られる → 戻し直す、を繰り返さない
    expect(springs.length).toBe(afterFallback)
    sim.end(8)
    advance(1500)
    expect(y()).toBeCloseTo(HALF_TY, 0)
  })

  it("中身に断られた指の後、新しい指で本文から引くと、また本文が掴んで指どおりに動く", async () => {
    await openAtFull()
    const first = new ResponderSim()
    first.target = "content"
    first.inner = scrollingContent()
    first.start(400)
    first.move(403)
    first.innerTakesOver()
    for (const d of [10, 20, 30]) first.move(400 + d)
    first.end(100)
    advance(1000)
    expect(y()).toBeCloseTo(0, 1)

    const second = new ResponderSim()
    second.target = "content"
    second.start(400)
    for (const d of sixPointSeven) second.move(400 + d)
    second.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(67 - 6.7, 1)
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0 })
  })
})
