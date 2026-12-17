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
import {
  setSheetReleaseDebug,
  type SheetGestureAbandonedInfo,
  type SheetReleaseDebugInfo,
} from "../src/native/sheet-release-debug"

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
  /**
   * RN の ScrollView と同じ決まりで動く ScrollView の役（nativeScrollView()）。あれば、本文の中身を触ったときの
   * 経路に入り、scroll() でネイティブのスクロール（バウンス）を起こせる。inner にも同じものを入れる
   */
  scrollView: (Handlers & { touching: boolean }) | null = null
  /** 本文の中身で、触れた時点で responder を取る部品（入力欄など）。あれば中身を触ったときの経路の一番内側 */
  child: Handlers | null = null
  private pageX = 201
  get time() {
    return touchClock
  }
  set time(value: number) {
    touchClock = value
  }

  private event(pageY: number, phase: "start" | "move" | "end") {
    const touch = { identifier: 1, target: 1, pageX: this.pageX, pageY, locationX: this.pageX, locationY: 10, timestamp: this.time }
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
  private ask(path: Handlers[], name: "Start" | "Move" | "Scroll", e: never): Handlers | null {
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

  /** 中身を触ったときの経路（内→外）: 入力欄など → ScrollView → 本文 */
  private contentPath(): Handlers[] {
    return [this.child, this.scrollView, body() as Handlers].filter((h): h is Handlers => h !== null)
  }

  start(pageY: number) {
    this.time += 1000
    if (this.scrollView) {
      this.inner = this.scrollView
      if (this.target === "content") this.scrollView.touching = true
    }
    const touch = { touchActive: true, startPageX: this.pageX, startPageY: pageY, startTimeStamp: this.time,
      currentPageX: this.pageX, currentPageY: pageY, currentTimeStamp: this.time,
      previousPageX: this.pageX, previousPageY: pageY, previousTimeStamp: this.time }
    this.touchBank[1] = touch
    this.touchHistory.numberActiveTouches = 1
    this.touchHistory.indexOfSingleActiveTouch = 1
    this.touchHistory.mostRecentTimeStamp = this.time
    const e = this.event(pageY, "start")
    act(() => {
      const path = this.target === "handle" ? [handle() as Handlers, body() as Handlers] : this.contentPath()
      const wants = this.ask(path, "Start", e)
      if (wants) this.transfer(wants, e)
      this.responder?.onResponderStart?.(e)
    })
  }

  move(pageY: number, afterMs = 100, pageX = this.pageX) {
    advance(afterMs)
    this.time += afterMs
    const r = this.touchBank[1]
    r.previousPageY = r.currentPageY
    r.previousPageX = r.currentPageX
    r.previousTimeStamp = r.currentTimeStamp
    r.currentPageY = pageY
    r.currentPageX = pageX
    this.pageX = pageX
    r.currentTimeStamp = this.time
    this.touchHistory.mostRecentTimeStamp = this.time
    const e = this.event(pageY, "move")
    act(() => {
      // responder がいれば、responder と触った所の共通の祖先（＝ responder 自身）を飛ばして、その祖先に聞く
      let path: Handlers[]
      if (this.responder === (handle() as Handlers)) path = this.ancestorsOf("handle")
      else if (this.responder === (body() as Handlers)) path = this.ancestorsOf("body")
      else if (this.responder && this.responder === this.inner) path = this.ancestorsOf("content")
      else if (this.responder && this.responder === this.child) path = [this.scrollView, body() as Handlers].filter((h): h is Handlers => h !== null)
      else path = this.target === "handle" ? [handle() as Handlers, body() as Handlers] : this.contentPath()
      const wants = this.ask(path, "Move", e)
      if (wants && wants !== this.responder) this.transfer(wants, e)
      this.responder?.onResponderMove?.(e)
    })
  }

  /**
   * ネイティブの ScrollView がスクロール（一番上なら負の値＝バウンス）して onScroll が届く。
   * RN の ResponderEventPlugin と同じく、responder がいれば responder と ScrollView の共通の祖先から聞く
   * （本文が responder なら ScrollView には聞かない）。その後に ScrollView 自身の onScroll が動く。
   * nativeEvent.timestamp は ScrollView の metrics と同じく秒（CACurrentMediaTime）。
   */
  scroll(offsetY: number) {
    const sv = this.scrollView
    if (!sv) throw new Error("scrollView が無い")
    const e = {
      nativeEvent: { contentOffset: { x: 0, y: offsetY }, timestamp: this.time / 1000, responderIgnoreScroll: false },
      touchHistory: this.touchHistory,
    } as never
    act(() => {
      let path: Handlers[]
      if (this.responder === (body() as Handlers)) path = []
      else if (this.responder === sv || this.responder === (handle() as Handlers)) path = [body() as Handlers]
      else path = [sv, body() as Handlers]
      const wants = this.ask(path, "Scroll", e)
      if (wants && wants !== this.responder) this.transfer(wants, e)
      ;(sv as Record<string, unknown> & { onScroll?: () => void }).onScroll?.()
      // Sheet が中身の ScrollView に渡した onScroll にも同じ位置を届ける（react-native-web の ScrollView 経由）
      const el = contentScroller()
      Object.defineProperty(el, "scrollTop", { configurable: true, get: () => offsetY })
      el.dispatchEvent(new Event("scroll"))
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
    if (this.scrollView) this.scrollView.touching = false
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

/**
 * RN の ScrollView（Libraries/Components/ScrollView/ScrollView.js、0.86）と同じ決まりで responder を扱う役。
 * - 指が触れている間にスクロールが届くと、responder を取りにくる（_handleScrollShouldSetResponder: _isTouching）。
 * - responder になってからスクロールを見たら、手放さない（_handleResponderTerminationRequest）。
 */
function nativeScrollView(): Handlers & { touching: boolean } {
  let observed = false
  const sv = {
    touching: false,
    onScrollShouldSetResponder: () => sv.touching,
    onResponderGrant: () => {
      observed = false
      return true
    },
    onResponderTerminationRequest: () => !observed,
    onResponderMove: () => {},
    onResponderRelease: () => {},
    onResponderTerminate: () => {},
    onResponderReject: () => {},
    onScroll: () => {
      observed = true
    },
  }
  return sv as unknown as Handlers & { touching: boolean }
}

/** 触れた時点で responder を取り、手放さない部品（iOS の TextInput。rejectResponderTermination の既定 true） */
function stubbornChild(): Handlers {
  return {
    onStartShouldSetResponder: () => true,
    onResponderGrant: () => true,
    onResponderTerminationRequest: () => false,
    onResponderMove: () => {},
    onResponderRelease: () => {},
  } as unknown as Handlers
}

/** Sheet の中身の ScrollView（react-native-web が描く要素）。overflow で見分ける */
function contentScroller(): HTMLElement {
  const el = Array.from(document.querySelectorAll<HTMLElement>("div")).find((n) => {
    const overflowY = getComputedStyle(n).overflowY
    return overflowY === "auto" || overflowY === "scroll" || overflowY === "hidden"
  })
  if (!el) throw new Error("中身の ScrollView が見つからない")
  return el
}

/** 中身の ScrollView がスクロールできるか（scrollEnabled=false だと react-native-web は overflow: hidden にする） */
function scrollerEnabled(): boolean {
  return getComputedStyle(contentScroller()).overflowY !== "hidden"
}

/** 中身を y までスクロールした状態にする（Sheet の onScroll が scrollTop を覚える） */
function scrollContentTo(offsetY: number) {
  const el = contentScroller()
  Object.defineProperty(el, "scrollTop", { configurable: true, get: () => offsetY })
  act(() => {
    el.dispatchEvent(new Event("scroll"))
  })
  advance(100)
}

async function openAt(initialSnap: number) {
  const sheet = (open: boolean) => (
    <ThemeProvider>
      <Sheet open={open} onClose={() => {}} title={TITLE} snapPoints={[0.5, 0.9]} initialSnap={initialSnap}>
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

describe("native Sheet: 中身から下へ引く（iOS 標準のシートと同じ決まり）", () => {
  it("中身が一番上で、ScrollView のバウンスが遊び幅（6pt）より先に始まっても、本文が掴んでシートが指どおりに動く", async () => {
    await openAtFull()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    sim.move(403, 16)
    // 3pt でネイティブの ScrollView が先にバウンスを始め、onScroll が届く
    sim.scroll(-1.5)
    expect(sim.responder).toBe(body())
    for (const d of [10, 20, 30, 40, 50, 60, 67]) sim.move(400 + d, 16)
    sim.end(600)
    expect(releases).toHaveLength(1)
    // スクロールが届いた所（3pt）で掴み、そこからの指の移動（64pt）どおりに動いた。0.9 の段へ戻る
    expect(releases[0].releasedTY).toBeCloseTo(64, 1)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, owner: "body", via: "scroll", scrollTopAtStart: 0 })
    expect(releases[0].gesture?.releaseDy).toBeCloseTo(64, 1)
    expect(releases[0].gesture?.pageDy).toBeCloseTo(64, 1)
  })

  it("本文が掴んでいる間は中身のスクロールを止め（ネイティブのバウンスと二重に動かさない）、離したら戻す", async () => {
    await openAtFull()
    expect(scrollerEnabled()).toBe(true)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    sim.move(410, 16)
    expect(sim.responder).toBe(body())
    expect(scrollerEnabled()).toBe(false)
    sim.move(440, 16)
    sim.end(600)
    expect(scrollerEnabled()).toBe(true)
  })

  it("中身からでも #984 の決まりを守る: 掴みは 1 回、g.dy と pageY の差が指どおり、起点が変わらない", async () => {
    await openAtFull()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    for (const d of sixPointSeven) sim.move(400 + d)
    sim.end(600)
    expect(releases).toHaveLength(1)
    const info = releases[0]
    expect(info.releasedTY).toBeCloseTo(67 - 6.7, 1)
    expect(info.gesture).toMatchObject({ grants: 1, rejects: 0, moves: sixPointSeven.length - 1, owner: "body", via: "move" })
    expect(info.gesture?.releaseDy).toBeCloseTo(67 - 6.7, 1)
    expect(info.gesture?.pageDy).toBeCloseTo(67 - 6.7, 1)
    expect(info.gesture?.startAtGrant).toBe(0)
    expect(info.gesture?.startAtRelease).toBe(0)
  })

  it("中身から速く下へ弾くと、速さが残って下の段へ行く（スクロールで掴んでも、時計は秒の scroll の時刻を混ぜない）", async () => {
    await openAtFull()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    sim.move(402, 8)
    sim.scroll(-1)
    for (let i = 1; i <= 4; i++) sim.move(402 + i * 10, 8)
    sim.end(8)
    expect(releases).toHaveLength(1)
    expect(releases[0].clock).toBe("event")
    expect(releases[0].velocity).toBeGreaterThan(500)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
  })

  it("一番上の段で上へ引くと、中身に任せる（シートは掴まない）", async () => {
    await openAtFull()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    sim.move(397, 16)
    sim.scroll(3)
    for (const d of [-10, -20, -30]) sim.move(400 + d, 16)
    expect(sim.responder).toBe(sim.scrollView)
    expect(scrollerEnabled()).toBe(true)
    sim.end(100)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
  })

  it("中身がスクロールの途中（120pt）で触れて下へ引くと、中身に任せる（一番上まで戻ってバウンスしても掴まない）", async () => {
    await openAtFull()
    scrollContentTo(120)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    sim.move(403, 16)
    sim.scroll(117)
    for (const d of [10, 20, 30]) sim.move(400 + d, 16)
    sim.scroll(-2)
    sim.move(440, 16)
    expect(sim.responder).toBe(sim.scrollView)
    sim.end(100)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
  })

  it("一番上から始めても、その指で中身が上へスクロールした後は、一番上へ戻ってバウンスしても本文は掴もうとしない", async () => {
    const abandoned: SheetGestureAbandonedInfo[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onAbandon: (info) => abandoned.push(info) })
    await openAtFull()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    sim.move(397, 16)
    sim.scroll(3)
    sim.move(380, 16)
    sim.scroll(20)
    // 指を置いた所より下へ戻し、中身は一番上を越えてバウンスする
    for (const d of [-10, 0, 10, 20, 30]) {
      sim.move(400 + d, 16)
      sim.scroll(-d)
    }
    expect(sim.responder).toBe(sim.scrollView)
    sim.end(100)
    advance(1000)
    // 本文は掴もうともしない（grant → 断られる、が起きない）
    expect(abandoned).toHaveLength(0)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
  })

  it("スクロール位置が 1pt 以内（画素の端数）なら一番上とみなして掴む", async () => {
    await openAtFull()
    scrollContentTo(0.33)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    for (const d of [10, 20, 30, 40]) sim.move(400 + d, 16)
    sim.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].gesture).toMatchObject({ owner: "body", scrollTopAtStart: 0.33 })
  })

  it("横向きの動きは、下の段（0.5）でも中身に任せる", async () => {
    await openAt(0.5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(500)
    sim.move(508, 16, 231)
    sim.move(512, 16, 261)
    expect(sim.responder).not.toBe(body())
    sim.end(100)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(HALF_TY, 1)
  })

  it("下の段（0.5）では、中身から上へ引くとシートが広がる（先にシートを広げる）", async () => {
    await openAt(0.5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(600)
    sim.move(597, 16)
    // 上へ 3pt でネイティブのスクロールが先に始まっても、本文が掴む
    sim.scroll(3)
    expect(sim.responder).toBe(body())
    for (const d of [-60, -120, -180, -240, -300, -347]) sim.move(600 + d, 16)
    sim.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
  })

  it("触れた時点で指を取って手放さない部品（iOS の入力欄）の上から引くと、シートは動かず、-debugSheet に「断られた」が出る", async () => {
    const abandoned: SheetGestureAbandonedInfo[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onAbandon: (info) => abandoned.push(info) })
    await openAtFull()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.child = stubbornChild()
    sim.start(400)
    for (const d of [10, 20, 30, 40]) sim.move(400 + d, 16)
    sim.end(100)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
    expect(scrollerEnabled()).toBe(true)
    // 本文は 1 回だけ掴もうとして断られる（move のたびに繰り返さない）
    expect(abandoned).toHaveLength(1)
    expect(abandoned[0]).toMatchObject({ reason: "rejected", gesture: { grants: 1, rejects: 1, owner: "body", via: "move" } })
  })
})
