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
/**
 * Sheet が中身の ScrollView に渡した props（onScrollBeginDrag / onScrollEndDrag を呼ぶため。react-native-web の
 * ScrollView はネイティブのドラッグのイベントを出さない）。ScrollView・Animated.ScrollView のどちらでも記録する
 */
const scrollViewProps = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))
vi.mock("react-native", async () => {
  const rnw = await vi.importActual<Record<string, unknown> & { Animated: Record<string, unknown>; ScrollView: unknown }>("react-native-web")
  const ReactActual = await vi.importActual<typeof import("react")>("react")
  const record = (Component: unknown) =>
    ReactActual.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      scrollViewProps.current = props
      return ReactActual.createElement(Component as React.ElementType, { ...props, ref })
    })
  return {
    ...rnw,
    ScrollView: record(rnw.ScrollView),
    Animated: { ...rnw.Animated, ScrollView: record(rnw.Animated.ScrollView) },
  }
})

import { AccessibilityInfo, Animated, PanResponder, Platform, TextInput, type GestureResponderHandlers } from "react-native"
import { Sheet } from "../src/native/components/Sheet"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import {
  setSheetReleaseDebug,
  type SheetBodyTouchTrace,
  type SheetGestureAbandonedInfo,
  type SheetReleaseDebugInfo,
} from "../src/native/sheet-release-debug"
import { estimateFingerFromBounce } from "../src/native/sheet-snap-gesture"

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
  /**
   * 最初の何回かの move で、本文の onMoveShouldSetResponderCapture が呼ばれない（本文の PanResponder の gestureState が
   * その move の指の量を足し込めない）。本文の判断の材料が保険の経路（onTouch*）とずれる場面の再現（#989 の受付の実測で
   * grant が来なかった理由の候補の 1 つ。仮説）
   */
  missMoveCaptures = 0
  /**
   * RN の Modal（RCTModalHostView）の役。Modal.js の _shouldSetResponder は触れた時点の問い合わせに必ず true を返す
   * （Modal.js 347・367 行）。本文より外側（root 寄り）にあり、中身の誰も取らなかった指は触れた時点で Modal が持つ。
   * Modal が持つと、move の問い合わせは Modal と触れた所の共通の祖先（Modal 自身）から外側にしか聞かない
   * （ReactFabric-prod.js 770〜812 行）ので、本文には届かない
   */
  modal: Handlers | null = null
  private pageX = 201
  get time() {
    return touchClock
  }
  set time(value: number) {
    touchClock = value
  }

  private event(pageY: number, phase: "start" | "move" | "end") {
    const touch = { identifier: 1, target: 1, pageX: this.pageX, pageY, locationX: this.pageX, locationY: 10, timestamp: this.time }
    // 合成イベントの泡立ちの止め（RN の SyntheticEvent.stopPropagation / isPropagationStopped）
    let stopped = false
    return {
      nativeEvent: {
        ...touch,
        touches: phase === "end" ? [] : [touch],
        changedTouches: [touch],
      },
      touchHistory: this.touchHistory,
      stopPropagation: () => {
        stopped = true
      },
      isPropagationStopped: () => stopped,
    } as never
  }

  /** 触った所から root までの祖先（近い順）。responder がいれば、その祖先から聞く */
  private ancestorsOf(node: "handle" | "content" | "body"): Handlers[] {
    if (node === "body") return []
    if (node === "content") return [body() as Handlers]
    return [body() as Handlers]
  }

  /**
   * should* を capture（外→内）と bubble（内→外）の順で聞き、最初に true を返した相手。誰かが泡立ちを止めたら
   * （stopPropagation）、その先には聞かず、誰も responder にならない（ReactFabric-prod.js 820〜841 行の
   * isPropagationStopped）
   */
  private ask(path: Handlers[], name: "Start" | "Move" | "Scroll", e: never): Handlers | null {
    const stopped = () => (e as { isPropagationStopped?: () => boolean }).isPropagationStopped?.() === true
    // path は内→外（近い順）
    for (const h of [...path].reverse()) {
      if (stopped()) return null
      if (name === "Move" && h === (body() as Handlers) && this.missMoveCaptures > 0) {
        this.missMoveCaptures -= 1
        continue
      }
      if (h[`on${name}ShouldSetResponderCapture`]?.(e)) return h
    }
    for (const h of path) {
      if (stopped()) return null
      if (h[`on${name}ShouldSetResponder`]?.(e)) return h
    }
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

  /** 中身を触ったときの経路（内→外）: 入力欄など → ScrollView → 本文 → Modal */
  private contentPath(): Handlers[] {
    return [this.child, this.scrollView, body() as Handlers, this.modal].filter((h): h is Handlers => h !== null)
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
      const path = this.target === "handle"
        ? [handle() as Handlers, body() as Handlers, this.modal].filter((h): h is Handlers => h !== null)
        : this.contentPath()
      const wants = this.ask(path, "Start", e)
      if (wants) this.transfer(wants, e)
      this.responder?.onResponderStart?.(e)
      // 触れた所から本文まで、ふつうのタッチのイベント（onTouchStart 等）が泡立って届く（responder とは別）。
      // RN は ResponderEventPlugin を ReactNativeBridgeEventPlugin より先に回す（ReactFabric-prod.js 1167〜1170 行の
      // eventPluginOrder）ので、同じタッチの responder の問い合わせ・grant の後に届く
      ;(body() as Handlers).onTouchStart?.(e)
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
      if (this.modal && this.responder === this.modal) path = []
      else if (this.responder === (handle() as Handlers)) path = this.ancestorsOf("handle")
      else if (this.responder === (body() as Handlers)) path = this.ancestorsOf("body")
      else if (this.responder && this.responder === this.inner) path = this.ancestorsOf("content")
      else if (this.responder && this.responder === this.child) path = [this.scrollView, body() as Handlers].filter((h): h is Handlers => h !== null)
      else path = this.target === "handle" ? [handle() as Handlers, body() as Handlers] : this.contentPath()
      const wants = this.ask(path, "Move", e)
      if (wants && wants !== this.responder) this.transfer(wants, e)
      this.responder?.onResponderMove?.(e)
      // responder の後に onTouchMove（start と同じ順番）
      ;(body() as Handlers).onTouchMove?.(e)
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
    // scrollEnabled=false の ScrollView は、指ではスクロールしない（UIScrollView の pan が止まる。
    // RCTScrollViewComponentView.mm の MAP_SCROLL_VIEW_PROP(scrollEnabled)）。止めている間に起こそうとしたらテストの誤り
    if (!scrollerEnabled()) throw new Error("中身のスクロールを止めている間に、ネイティブのスクロールは起きない")
    const e = {
      nativeEvent: { contentOffset: { x: 0, y: offsetY }, timestamp: this.time / 1000, responderIgnoreScroll: false },
      touchHistory: this.touchHistory,
    } as never
    act(() => {
      let path: Handlers[]
      if (this.responder === (body() as Handlers) || (this.modal && this.responder === this.modal)) path = []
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
      ;(body() as Handlers).onTouchEnd?.(e)
    })
    this.responder = null
    if (this.scrollView) this.scrollView.touching = false
  }

  /**
   * iOS で中身のネイティブのスクロール（バウンス）が始まった時点の、JS 側の出来事。受付の実測（2026-12-17）で確かめたのは
   * 「本文に grant も reject も一度も来ない＝6pt 以上の move が JS に届いていない」まで。touchCancel で切れる形は仮説
   * （RN の ResponderEventPlugin は topTouchCancel で追跡中の指を減らし、responder がいれば terminate する）。
   * この後の move も end も JS には届かない。
   */
  cancel() {
    const r = this.touchBank[1]
    r.touchActive = false
    this.touchHistory.numberActiveTouches = 0
    const e = this.event(r.currentPageY as number, "end")
    act(() => {
      this.responder?.onResponderTerminate?.(e)
      ;(body() as Handlers).onTouchCancel?.(e)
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

/**
 * ここの節は、JS に指が届き続ける場合（responder の経路）の決まり。前回（ffc5e1b）はこれを実機の順番だと考えていたが、
 * 受付の iOS シミュレーターでの実測（2026-12-17 23:03〜23:06）では、中身のネイティブのスクロールが始まると本文に
 * grant も reject も一度も来なかった（JS の指が切れている）。実機の順番は下の「実機の順番」の節で固定する。
 * この節は、指が切れない場面（入力欄の上から始めた指・ネイティブのスクロールが始まらない動き）の保険として残す。
 */
describe("native Sheet: 中身から下へ引く（JS に指が届き続ける場合。responder の経路）", () => {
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

// ── 実機の順番: ネイティブのスクロールが始まると JS の指は切れる ──

/** 中身のネイティブのドラッグが始まる（onScrollBeginDrag。Sheet が中身の ScrollView に渡した props を呼ぶ） */
function beginNativeDrag(offsetY = 0) {
  const props = scrollViewProps.current as { onScrollBeginDrag?: (e: unknown) => void } | null
  act(() => {
    props?.onScrollBeginDrag?.({ nativeEvent: { contentOffset: { x: 0, y: offsetY } } })
  })
}

/** ネイティブのドラッグ中に中身がスクロールする（onScroll。負の値はバウンス） */
function nativeScroll(offsetY: number, afterMs = 16) {
  advance(afterMs)
  const el = contentScroller()
  Object.defineProperty(el, "scrollTop", { configurable: true, get: () => offsetY })
  act(() => {
    el.dispatchEvent(new Event("scroll"))
  })
}

/** ネイティブのドラッグが終わる（指を離した。onScrollEndDrag。velocity は pt/ms、中身が上へ進む向きが正） */
function endNativeDrag(offsetY: number, afterMs: number, velocityY = 0) {
  advance(afterMs)
  const props = scrollViewProps.current as { onScrollEndDrag?: (e: unknown) => void } | null
  act(() => {
    props?.onScrollEndDrag?.({ nativeEvent: { contentOffset: { x: 0, y: offsetY }, velocity: { x: 0, y: velocityY } } })
  })
}

/** jsdom では中身の高さが測れない（0）ので、推定は b / 0.55。指の量 finger になるバウンスの量 */
const bounceFor = (finger: number) => finger * 0.55

/** 中身のバウンスを打ち消す要素（中身の ScrollView の中で transform を持つ要素）の translateY */
function contentCounter(): number {
  const el = Array.from(contentScroller().querySelectorAll<HTMLElement>("[style]")).find((n) => n.style.transform.includes("translateY"))
  const match = el && /translateY\((-?[\d.e-]+)px\)/.exec(el.style.transform)
  if (!match) throw new Error("中身の打ち消しの translateY が見つからない")
  return Number(match[1])
}

/** 実機の順番で中身から引く: 触れる → 少し動く → ネイティブのドラッグが始まり、JS の指は切れる */
function touchContentThenNativeDrag(startY = 400, offsetY = 0) {
  const sim = new ResponderSim()
  sim.target = "content"
  sim.scrollView = nativeScrollView()
  sim.start(startY)
  sim.move(startY + 3, 16)
  beginNativeDrag(offsetY)
  sim.cancel()
  return sim
}

describe("native Sheet: 中身から下へ引く（実機の順番。ネイティブのスクロールが始まると JS の指が切れる）", () => {
  it("一番上から下へ引くと、バウンスの量から推定した指の量でシートが動き、中身のバウンスは打ち消す。止めて離すと近い段へ", async () => {
    await openAtFull()
    touchContentThenNativeDrag()
    let previous = 0
    for (const finger of [10, 20, 30, 40, 50, 60, 67]) {
      nativeScroll(-bounceFor(finger))
      // 推定はならしてから渡すので、指より少し遅れて付いていく（指を越えない・戻らない）
      expect(y()).toBeGreaterThan(previous)
      expect(y()).toBeLessThanOrEqual(finger + 0.01)
      previous = y()
      // 中身は負の contentOffset.y の分だけ上へ戻す（シートの中で下へずれない）
      expect(contentCounter()).toBeCloseTo(-bounceFor(finger), 1)
    }
    endNativeDrag(-bounceFor(67), 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(67, 1)
    expect(releases[0].velocity).toBe(0)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, owner: "body", via: "bounce" })
    expect(lastSpring().toValue).toBeCloseTo(0)
    // 離した後もバウンスが戻りきるまで打ち消し、戻りきったら外す
    nativeScroll(-5)
    expect(contentCounter()).toBeCloseTo(-5, 1)
    nativeScroll(0)
    expect(contentCounter()).toBeCloseTo(0, 1)
  })

  it("真ん中より下まで引いて止めて離すと、下の段（0.5）へ。#984 の決まり（掴み 1 回・起点が変わらない）を守る", async () => {
    await openAtFull()
    touchContentThenNativeDrag()
    for (const finger of [60, 120, 180, 240]) nativeScroll(-bounceFor(finger))
    endNativeDrag(-bounceFor(240), 600)
    expect(releases[0].releasedTY).toBeCloseTo(240, 1)
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, startAtGrant: 0, startAtRelease: 0 })
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
  })

  it("速く下へ弾くと、速さが残って下の段へ行く", async () => {
    await openAtFull()
    touchContentThenNativeDrag()
    for (let i = 1; i <= 4; i++) nativeScroll(-bounceFor(i * 10), 8)
    endNativeDrag(-bounceFor(40), 8, -1.5)
    expect(releases).toHaveLength(1)
    expect(releases[0].velocity).toBeGreaterThan(500)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
  })

  it("速く動かしてから止めて（60ms）離すと、弾きにしない（離す時点の位置の取り戻しが速さに入らない）", async () => {
    await openAtFull()
    touchContentThenNativeDrag()
    // onScroll は 16ms ごと（scrollEventThrottle）
    for (const finger of [20, 40, 60, 80]) nativeScroll(-bounceFor(finger), 16)
    endNativeDrag(-bounceFor(80), 60)
    expect(releases).toHaveLength(1)
    expect(releases[0].velocity).toBe(0)
    expect(releases[0].releasedTY).toBeCloseTo(80, 1)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
  })

  it("下の段（0.5）でも、一番上から下へ引くとシートが動く", async () => {
    await openAt(0.5)
    touchContentThenNativeDrag(600)
    for (const finger of [20, 40, 60]) nativeScroll(-bounceFor(finger))
    expect(y()).toBeGreaterThan(HALF_TY + 30)
    endNativeDrag(-bounceFor(60), 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(HALF_TY + 60, 1)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
  })

  it("上へ引く（中身がスクロールする）と、シートは動かず、打ち消しも掛けない", async () => {
    await openAtFull()
    touchContentThenNativeDrag()
    for (const offset of [5, 20, 40]) {
      nativeScroll(offset)
      expect(contentCounter()).toBeCloseTo(0, 1)
    }
    endNativeDrag(40, 100)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
  })

  it("一番上から上へスクロールした後に一番上へ戻ってバウンスすると、同じ指のままシートが下がる（iOS 標準のシートと同じ）", async () => {
    await openAtFull()
    touchContentThenNativeDrag()
    for (const offset of [10, 30, 10]) {
      nativeScroll(offset)
      // 中身がスクロールしている間は打ち消さない（中身のもの）
      expect(contentCounter()).toBeCloseTo(0, 1)
    }
    expect(y()).toBeCloseTo(0, 1)
    for (const finger of [10, 20, 30]) nativeScroll(-bounceFor(finger))
    expect(y()).toBeGreaterThan(10)
    expect(contentCounter()).toBeCloseTo(-bounceFor(30), 1)
    endNativeDrag(-bounceFor(30), 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, owner: "body", via: "bounce" })
  })

  it("中身がスクロールの途中（120pt）から始まったドラッグでも、途中で一番上に着いた後のバウンスでシートが下がる", async () => {
    await openAtFull()
    scrollContentTo(120)
    touchContentThenNativeDrag(400, 120)
    for (const offset of [90, 40, 0]) nativeScroll(offset)
    expect(y()).toBeCloseTo(0, 1)
    for (const finger of [10, 20, 36]) nativeScroll(-bounceFor(finger))
    expect(y()).toBeGreaterThan(10)
    expect(y()).toBeLessThanOrEqual(36 + 0.01)
    expect(contentCounter()).toBeCloseTo(-bounceFor(36), 1)
    endNativeDrag(-bounceFor(36), 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(36, 1)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
  })

  it("下へ引いた後、始めの所より上へ戻して中身がスクロールしてから離すと、弾きにせず元の段へ戻る", async () => {
    await openAt(0.5)
    touchContentThenNativeDrag(600)
    for (const offset of [-bounceFor(20), -bounceFor(10), 0, 10, 30]) nativeScroll(offset, 8)
    endNativeDrag(30, 8, 2)
    expect(releases).toHaveLength(1)
    expect(releases[0].velocity).toBe(0)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.5 })
  })

  it("JS に指が届き続けているとき（入力欄が指を持っていて本文が断られた等）は、ドラッグが始まった所からの指の位置どおりに動く", async () => {
    await openAtFull()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.child = stubbornChild()
    sim.start(400)
    sim.move(403, 16)
    beginNativeDrag(0)
    nativeScroll(-2)
    for (const d of [20, 40, 67]) {
      sim.move(400 + d, 16)
      nativeScroll(-bounceFor(d) / 2)
    }
    // ネイティブのドラッグが始まった所（403）から 64pt。スクロールの遊び幅の 3pt は数えない（跳ばない）
    expect(y()).toBeCloseTo(64, 1)
    endNativeDrag(-bounceFor(67) / 2, 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(64, 1)
    sim.end(0)
  })

  it("-debugSheet に、本文に届いたタッチ（start・move・cancel）と中身のドラッグ（始まり・終わり・最小の位置）が出る", async () => {
    const traces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => traces.push(trace) })
    await openAtFull()
    touchContentThenNativeDrag()
    for (const finger of [20, 40, 67]) nativeScroll(-bounceFor(finger))
    endNativeDrag(-bounceFor(67), 600, -0.2)
    const last = traces[traces.length - 1]
    expect(last).toMatchObject({
      touchStarts: 1,
      touchMoves: 1,
      touchEnds: 0,
      touchCancels: 1,
      beginDrags: 1,
      endDrags: 1,
      beginOffsetY: 0,
      endDragVelocityY: -0.2,
      pull: "bounce",
    })
    expect(last.touchMaxDy).toBeCloseTo(3, 1)
    expect(last.minOffsetY).toBeCloseTo(-bounceFor(67), 1)
    expect(last.pullMaxBounce).toBeCloseTo(bounceFor(67), 1)
    expect(last.pullFinger).toBeCloseTo(67, 1)
  })
})

/**
 * 受付の実測（2026-12-18、#992 の main.jsbundle）: 0.9 の段で中身が約 2pt だけ下へスクロールした状態から説明文の上で
 * 下へ 67pt 引くと、シートは動かず、中身が一番上を越えて −25 ほど引っ張られて戻った。iOS 標準のシートは、中身が
 * 一番上に着いた後、同じ指のままシートが下がる。ここではその「途中で一番上に着いた」ドラッグを固定する。
 */
describe("native Sheet: 中身がスクロールした状態から下へ引き、途中で一番上に着いたら同じ指でシートが下がる（iOS）", () => {
  it("0.9 で中身が 2pt スクロールした状態から下へ 120pt 引く（JS の指が切れる）: 一番上に着いた後のバウンスでシートが下がり、止めて離すと近い段へ", async () => {
    const traces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => traces.push(trace) })
    await openAtFull()
    scrollContentTo(2)
    touchContentThenNativeDrag(400, 2)
    nativeScroll(1)
    nativeScroll(0)
    expect(y()).toBeCloseTo(0, 1)
    let previous = 0
    // 一番上に着いた後の指の量（2pt は中身を一番上へ戻すのに使った）
    for (const finger of [20, 40, 60, 80, 100, 118]) {
      nativeScroll(-bounceFor(finger))
      expect(y()).toBeGreaterThan(previous)
      expect(y()).toBeLessThanOrEqual(finger + 0.01)
      previous = y()
      // 中身は負の contentOffset.y の分だけ上へ戻す（シートと中身が二重に動かない）
      expect(contentCounter()).toBeCloseTo(-bounceFor(finger), 1)
    }
    endNativeDrag(-bounceFor(118), 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(118, 1)
    expect(releases[0].velocity).toBe(0)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, owner: "body", via: "bounce", startAtGrant: 0 })
    // 離した後もバウンスが戻りきるまで打ち消す
    nativeScroll(-5)
    expect(contentCounter()).toBeCloseTo(-5, 1)
    nativeScroll(0)
    expect(contentCounter()).toBeCloseTo(0, 1)
    const last = traces[traces.length - 1]
    expect(last).toMatchObject({ beginOffsetY: 2, pull: "bounce", handoff: "reachedTop" })
    // 1pt 以内は一番上とみなす（SCROLL_TOP_EPSILON）ので、1 の onScroll で一番上に着いた扱い
    expect(last.handoffOffsetY).toBe(1)
    expect(last.pullSheetDy).toBeCloseTo(118, 1)
    expect(last.pullSheetMaxDy).toBeCloseTo(118, 1)
    expect(last.minOffsetY).toBeCloseTo(-bounceFor(118), 1)
  })

  it("中身が 2pt スクロールした状態から、真ん中より下まで引いて止めて離すと下の段（0.5）へ。速く弾くと速さが残る", async () => {
    await openAtFull()
    scrollContentTo(2)
    touchContentThenNativeDrag(400, 2)
    nativeScroll(0)
    for (const finger of [60, 120, 180, 240]) nativeScroll(-bounceFor(finger))
    endNativeDrag(-bounceFor(240), 600)
    expect(releases[0].releasedTY).toBeCloseTo(240, 1)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)

    await openAtFull()
    releases.length = 0
    scrollContentTo(2)
    touchContentThenNativeDrag(400, 2)
    nativeScroll(0, 8)
    for (let i = 1; i <= 4; i++) nativeScroll(-bounceFor(i * 10), 8)
    endNativeDrag(-bounceFor(40), 8, -1.5)
    expect(releases).toHaveLength(1)
    expect(releases[0].velocity).toBeGreaterThan(500)
  })

  it("1 回の onScroll で正の位置から一番上を越えて負へ跳んでも、一番上を越えた分（バウンスの推定）だけ動く（跳ばない）", async () => {
    await openAtFull()
    scrollContentTo(30)
    touchContentThenNativeDrag(400, 30)
    nativeScroll(10)
    nativeScroll(-bounceFor(10))
    expect(y()).toBeGreaterThan(0)
    expect(y()).toBeLessThanOrEqual(10 + 0.01)
    endNativeDrag(-bounceFor(10), 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(10, 1)
  })

  it("中身を 100pt スクロールした状態から下へ 60pt だけ引いて止めて離すと（一番上に着かない）、シートは動かず、打ち消しも掛けない", async () => {
    const traces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => traces.push(trace) })
    await openAtFull()
    scrollContentTo(100)
    touchContentThenNativeDrag(400, 100)
    for (const offset of [80, 60, 40]) {
      nativeScroll(offset)
      expect(contentCounter()).toBeCloseTo(0, 1)
    }
    endNativeDrag(40, 600)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
    const last = traces[traces.length - 1]
    expect(last).toMatchObject({ beginOffsetY: 100, pull: "none", handoff: "none" })
    expect(last.minOffsetY).toBeCloseTo(40, 1)
  })

  it("一番上に着いた後、バウンスする前に上へ戻して中身をスクロールしてから離すと、シートは動かない", async () => {
    await openAtFull()
    scrollContentTo(20)
    touchContentThenNativeDrag(400, 20)
    for (const offset of [10, 0, 0.5, 10, 30]) nativeScroll(offset)
    expect(contentCounter()).toBeCloseTo(0, 1)
    endNativeDrag(30, 600)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
  })

  it("中身が一番上から始めた今の動きは変わらない（-debugSheet の handoff は「始めから一番上」）", async () => {
    const traces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => traces.push(trace) })
    await openAtFull()
    touchContentThenNativeDrag()
    for (const finger of [20, 40, 67]) nativeScroll(-bounceFor(finger))
    endNativeDrag(-bounceFor(67), 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(67, 1)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
    const last = traces[traces.length - 1]
    expect(last).toMatchObject({ beginOffsetY: 0, handoff: "start" })
    expect(last.handoffOffsetY).toBeCloseTo(0, 1)
  })

  it("JS に指が届き続けているときは、中身が一番上に着いた所からの指の位置どおりに動く（スクロールに使った分は数えない）", async () => {
    await openAtFull()
    scrollContentTo(5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    sim.move(403, 16)
    beginNativeDrag(5)
    // 中身は指に 1:1 で付いて一番上へ戻る（403 → 408 で 5pt）
    sim.move(405, 16)
    sim.scroll(3)
    sim.move(408, 16)
    sim.scroll(0)
    expect(y()).toBeCloseTo(0, 1)
    for (const d of [10, 30, 50]) {
      sim.move(408 + d, 16)
      sim.scroll(-bounceFor(d) / 2)
    }
    // 一番上に着いた所（408）から 50pt
    expect(y()).toBeCloseTo(50, 1)
    endNativeDrag(-bounceFor(50) / 2, 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(50, 1)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
    sim.end(0)
  })

  it("中身が一番上でない状態から上へ引いてスクロールする動きは変わらない", async () => {
    await openAtFull()
    scrollContentTo(20)
    touchContentThenNativeDrag(400, 20)
    for (const offset of [30, 60, 100]) nativeScroll(offset)
    endNativeDrag(100, 100)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
    expect(contentCounter()).toBeCloseTo(0, 1)
  })

  it("下の段（0.5）でも、中身がスクロールした状態から下へ引いて一番上に着いたらシートが下がる", async () => {
    await openAt(0.5)
    scrollContentTo(10)
    touchContentThenNativeDrag(600, 10)
    nativeScroll(0)
    for (const finger of [20, 40, 60]) nativeScroll(-bounceFor(finger))
    expect(y()).toBeGreaterThan(HALF_TY + 30)
    endNativeDrag(-bounceFor(60), 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(HALF_TY + 60, 1)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
  })

  it("一番上に着く前に本文が JS の指で掴んでいたら（0.5 の段）、一番上に着いてもバウンスの経路は動かさない（二重に動かない）", async () => {
    await openAt(0.5)
    scrollContentTo(10)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(600)
    sim.move(603, 16)
    beginNativeDrag(10)
    nativeScroll(7)
    // 0.5 の段では本文が縦の動きを受け取る: 6pt を越えた move で本文が掴む（heldBy body）
    sim.move(612, 16)
    expect(sim.responder).toBe(body() as Handlers)
    nativeScroll(0)
    sim.move(630, 16)
    nativeScroll(-5)
    sim.move(650, 16)
    nativeScroll(-10)
    // シートは本文の指どおり（掴んだ 612 から 38pt）。バウンスの経路は重ねて動かさず、打ち消しも掛けない
    expect(y()).toBeCloseTo(HALF_TY + 38, 1)
    expect(contentCounter()).toBeCloseTo(0, 1)
    endNativeDrag(-10, 16)
    sim.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(HALF_TY + 38, 1)
    expect(releases[0].gesture).toMatchObject({ grants: 1, owner: "body", via: "move" })
  })

  it("一番上に着かないまま離した次の指で、一番上から始めると「始めから一番上」で動く（前の指の待ちが残らない）", async () => {
    const traces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => traces.push(trace) })
    await openAtFull()
    scrollContentTo(30)
    touchContentThenNativeDrag(400, 30)
    nativeScroll(20)
    nativeScroll(0)
    endNativeDrag(0, 600)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(contentCounter()).toBeCloseTo(0, 1)
    touchContentThenNativeDrag(400, 0)
    for (const finger of [20, 40]) nativeScroll(-bounceFor(finger))
    endNativeDrag(-bounceFor(40), 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(40, 1)
    const last = traces[traces.length - 1]
    expect(last).toMatchObject({ beginOffsetY: 0, handoff: "start" })
  })

  it("一番上から上へ → 一番上へ戻る → また上へ、と往復しても、打ち消しは残らずシートは動かない", async () => {
    await openAtFull()
    touchContentThenNativeDrag()
    for (const offset of [10, 0, 0.5, 10, 25, 0, 12]) {
      nativeScroll(offset)
      expect(contentCounter()).toBeCloseTo(0, 1)
    }
    endNativeDrag(12, 600)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
    // 慣性で一番上を越えても打ち消さない（ドラッグは終わっている）
    nativeScroll(-4)
    expect(contentCounter()).toBeCloseTo(0, 1)
  })

  it("慣性のスクロール（指を離した後）で一番上を越えても、シートは動かない", async () => {
    await openAtFull()
    scrollContentTo(40)
    touchContentThenNativeDrag(400, 40)
    nativeScroll(30)
    endNativeDrag(30, 16, -1.5)
    for (const offset of [10, 0, -8, -3, 0]) nativeScroll(offset)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
  })
})

describe("native Sheet: バウンスで動かすときの診断と、ScrollView の測り方が違う場合", () => {
  it("指が先に切れて（touchCancel）から中身のドラッグが始まる順番でも、-debugSheet の記録は消えない", async () => {
    const traces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => traces.push(trace) })
    await openAtFull()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(400)
    sim.move(403, 16)
    sim.cancel()
    beginNativeDrag(0)
    for (const finger of [20, 40]) nativeScroll(-bounceFor(finger))
    endNativeDrag(-bounceFor(40), 600)
    expect(traces[traces.length - 1]).toMatchObject({ touchStarts: 1, touchMoves: 1, touchCancels: 1, beginDrags: 1, endDrags: 1, pull: "bounce" })
    expect(releases[0].releasedTY).toBeCloseTo(40, 1)
  })

  it("ScrollView がシートと一緒に動く自分の位置から指の量を測っていても、シートは行ったり来たりしない（指の約半分で落ち着く）", async () => {
    await openAtFull()
    touchContentThenNativeDrag()
    // バウンス = 抵抗の式（指 − 今のシートの位置）。シートを動かすとバウンスが減る
    const positions: number[] = []
    for (let frame = 0; frame < 12; frame++) {
      nativeScroll(-bounceFor(Math.max(0, 80 - y())))
      positions.push(y())
    }
    const steps = positions.slice(1).map((v, i) => v - positions[i])
    // 一度も戻らない（揺れない）
    for (const step of steps) expect(step).toBeGreaterThanOrEqual(-0.01)
    expect(positions[positions.length - 1]).toBeGreaterThan(30)
    expect(positions[positions.length - 1]).toBeLessThanOrEqual(80)
    endNativeDrag(-bounceFor(Math.max(0, 80 - y())), 600)
    expect(releases).toHaveLength(1)
  })
})

describe("estimateFingerFromBounce（UIScrollView の抵抗の式の逆）", () => {
  it("小さいうちはバウンスの約 1.8 倍、高さが分かれば式の逆で、端数で高さを越えても無限大にならない", () => {
    expect(estimateFingerFromBounce(0, 600)).toBe(0)
    expect(estimateFingerFromBounce(-3, 600)).toBe(0)
    expect(estimateFingerFromBounce(11, 0)).toBeCloseTo(20, 5)
    // 式 b = (1 - 1 / (x * c / d + 1)) * d に x = 100, d = 600 を入れた b から、100 に戻る
    const d = 600
    const b = (1 - 1 / ((100 * 0.55) / d + 1)) * d
    expect(estimateFingerFromBounce(b, d)).toBeCloseTo(100, 5)
    expect(Number.isFinite(estimateFingerFromBounce(700, d))).toBe(true)
  })
})

// ── 低い段で中身から上へ引くと、先にシートが広がる（iOS 標準のシートの prefersScrollingExpandsWhenScrolledToEdge） ──

/**
 * responder の grant が来ない指（JS には本文の onTouch* だけが届く）。受付の実測（2026-12-17、#988）では、iOS で中身から
 * 引くと onTouchMove は届き続けた（cancel 0・「指の位置」の経路）のに、本文の grant は一度も来なかった。中身のスクロールを
 * 止めた後も grant が来ない場合の保険（onTouch* の指の位置でシートを動かす）を、この形で確かめる。
 */
function touchOnly() {
  let pageX = 201
  let pageY = 0
  const ev = (phase: "start" | "move" | "end") => {
    const touch = { identifier: 1, target: 1, pageX, pageY, locationX: pageX, locationY: 10, timestamp: touchClock }
    return { nativeEvent: { ...touch, touches: phase === "end" ? [] : [touch], changedTouches: [touch] } } as never
  }
  return {
    start(y: number) {
      touchClock += 1000
      pageY = y
      act(() => {
        ;(body() as Handlers).onTouchStart?.(ev("start"))
      })
    },
    move(y: number, afterMs = 16, x = pageX) {
      advance(afterMs)
      touchClock += afterMs
      pageY = y
      pageX = x
      act(() => {
        ;(body() as Handlers).onTouchMove?.(ev("move"))
      })
    },
    end(afterMs: number) {
      advance(afterMs)
      touchClock += afterMs
      act(() => {
        ;(body() as Handlers).onTouchEnd?.(ev("end"))
      })
    },
  }
}

/** 本文の中身で、触れた時点で responder を取り、頼まれたら手放す部品（Pressable のボタン）。押した・取り消された回数を数える */
function pressableChild() {
  const counts = { presses: 0, terminated: 0 }
  const handlers = {
    onStartShouldSetResponder: () => true,
    onResponderGrant: () => true,
    onResponderTerminationRequest: () => true,
    onResponderMove: () => {},
    onResponderRelease: () => {
      counts.presses += 1
    },
    onResponderTerminate: () => {
      counts.terminated += 1
    },
  } as unknown as Handlers
  return { handlers, counts }
}

/** 中身の慣性のスクロールの始まり・終わり（onMomentumScrollBegin / End。Sheet が中身の ScrollView に渡した props を呼ぶ） */
function momentum(phase: "begin" | "end", offsetY: number) {
  const props = scrollViewProps.current as Record<string, ((e: unknown) => void) | undefined> | null
  act(() => {
    props?.[phase === "begin" ? "onMomentumScrollBegin" : "onMomentumScrollEnd"]?.({ nativeEvent: { contentOffset: { x: 0, y: offsetY } } })
  })
}

/** 0.5 の段の上端（pt）。中身を触る位置はその下 */
const HALF_TOP = TOP + HALF_TY
const CONTENT_Y = 640

describe("native Sheet: 低い段で中身から上へ引くと、先にシートが広がる（iOS 標準のシートと同じ）", () => {
  beforeEach(() => {
    // react-native-web の isScreenReaderEnabled は常に true を返すので、読み上げが無い iPhone にする
    vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false)
  })

  it("低い段（0.5）で中身が一番上なら、中身のスクロールを止める（ネイティブのスクロールを始めさせない）。一番上の段では止めない", async () => {
    await openAt(0.5)
    expect(HALF_TOP).toBeLessThan(CONTENT_Y)
    expect(scrollerEnabled()).toBe(false)
    await openAt(0.9)
    expect(scrollerEnabled()).toBe(true)
  })

  it("0.5 で中身から上へ引くと、遊び幅（6pt）を越えた所で本文が掴み、指どおりに広がる。0.9 まで引いて止めて離すと 0.9 になり、中身のスクロールが戻る", async () => {
    await openAt(0.5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(CONTENT_Y)
    sim.move(CONTENT_Y - 3, 16)
    expect(sim.responder).toBeNull()
    sim.move(CONTENT_Y - 10, 16)
    expect(sim.responder).toBe(body())
    for (const d of [-60, -120, -180, -240, -300]) {
      sim.move(CONTENT_Y + d, 16)
      // 掴んだ所（-10）からの指の移動どおり（1:1）
      expect(y()).toBeCloseTo(HALF_TY + d + 10, 1)
      // 広がる途中も中身はスクロールしない
      expect(scrollerEnabled()).toBe(false)
    }
    sim.move(CONTENT_Y - HALF_TY - 10, 16)
    expect(y()).toBeCloseTo(0, 1)
    sim.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].velocity).toBe(0)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
    expect(releases[0].fromSnap).toBe(0.5)
    // #984 の決まり: 掴みは 1 回・断られ 0・起点が変わらない
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, owner: "body", via: "move", contentScrollLocked: true })
    expect(releases[0].gesture?.startAtGrant).toBeCloseTo(HALF_TY, 1)
    expect(releases[0].gesture?.startAtRelease).toBeCloseTo(HALF_TY, 1)
    advance(1000)
    expect(y()).toBeCloseTo(0, 1)
    // 一番上の段に着いたら、次の指から中身がスクロールする
    expect(scrollerEnabled()).toBe(true)
  })

  it("上へ引いて広がる途中で指を下へ戻すと、シートも戻る（中身は途中でスクロールし始めない）。止めて離すと 0.5 へ", async () => {
    await openAt(0.5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(CONTENT_Y)
    for (const d of [-10, -60, -120]) sim.move(CONTENT_Y + d, 16)
    expect(y()).toBeCloseTo(HALF_TY - 110, 1)
    for (const d of [-60, -20]) {
      sim.move(CONTENT_Y + d, 16)
      expect(y()).toBeCloseTo(HALF_TY + d + 10, 1)
      expect(scrollerEnabled()).toBe(false)
    }
    sim.end(600)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.5 })
    advance(1000)
    expect(y()).toBeCloseTo(HALF_TY, 1)
    expect(scrollerEnabled()).toBe(false)
  })

  it("0.9 に着いた後も同じ指では中身をスクロールしない（端の抵抗で粘る）。離すと 0.9 に戻り、次の指から中身がスクロールする", async () => {
    await openAt(0.5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(CONTENT_Y)
    for (const d of [-10, -120, -240, -360, -460]) sim.move(CONTENT_Y + d, 16)
    // 一番上の段より上は端の抵抗（指の 100pt に対して少しだけ）
    expect(y()).toBeLessThan(0)
    expect(y()).toBeGreaterThan(-100)
    expect(scrollerEnabled()).toBe(false)
    sim.end(600)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
    advance(1000)
    expect(y()).toBeCloseTo(0, 1)
    expect(scrollerEnabled()).toBe(true)
  })

  it("0.5 で中身のボタンをタップすると、ボタンが押される（本文は掴まない）。6pt 以上動かすと本文が掴み、ボタンの押下は取り消される", async () => {
    await openAt(0.5)
    const tap = pressableChild()
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.child = tap.handlers
    sim.start(CONTENT_Y)
    sim.move(CONTENT_Y - 2, 16)
    sim.end(80)
    expect(tap.counts).toEqual({ presses: 1, terminated: 0 })
    expect(releases).toHaveLength(0)
    advance(1000)
    expect(y()).toBeCloseTo(HALF_TY, 1)

    const drag = new ResponderSim()
    drag.target = "content"
    drag.scrollView = nativeScrollView()
    drag.child = tap.handlers
    drag.start(CONTENT_Y)
    for (const d of [-10, -60]) drag.move(CONTENT_Y + d, 16)
    expect(drag.responder).toBe(body())
    expect(tap.counts).toEqual({ presses: 1, terminated: 1 })
    drag.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, via: "move" })
  })

  it("0.5 で中身から下へ引く・速く下へ弾く・横に動かす（#988 で確かめた動き）も、本文が受け取る", async () => {
    await openAt(0.5)
    const down = new ResponderSim()
    down.target = "content"
    down.scrollView = nativeScrollView()
    down.start(CONTENT_Y)
    for (const d of sixPointSeven) down.move(CONTENT_Y + d)
    down.end(600)
    expect(releases[0].releasedTY).toBeCloseTo(HALF_TY + 67 - 6.7, 1)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.5 })
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, owner: "body", via: "move", contentScrollLocked: true })
    advance(1000)

    const side = new ResponderSim()
    side.target = "content"
    side.scrollView = nativeScrollView()
    side.start(CONTENT_Y)
    side.move(CONTENT_Y + 8, 16, 231)
    side.move(CONTENT_Y + 12, 16, 261)
    expect(side.responder).not.toBe(body())
    side.end(100)
    advance(1000)
    expect(releases).toHaveLength(1)
    expect(y()).toBeCloseTo(HALF_TY, 1)

    const flick = new ResponderSim()
    flick.target = "content"
    flick.scrollView = nativeScrollView()
    flick.start(CONTENT_Y)
    for (let i = 1; i <= 4; i++) flick.move(CONTENT_Y + i * 12, 8)
    flick.end(8)
    expect(releases).toHaveLength(2)
    expect(releases[1].velocity).toBeGreaterThan(500)
    expect(releases[1].action).toEqual({ kind: "close" })
  })

  it("grant が来ない（JS に onTouch* だけが届く）ときも、0.5 で中身から上へ引くと指の位置どおりに広がり、止めて離すと近い段へ", async () => {
    await openAt(0.5)
    const t = touchOnly()
    t.start(CONTENT_Y)
    t.move(CONTENT_Y - 3)
    expect(y()).toBeCloseTo(HALF_TY, 1)
    t.move(CONTENT_Y - 10)
    for (const d of [-60, -120, -180]) {
      t.move(CONTENT_Y + d)
      expect(y()).toBeCloseTo(HALF_TY + d + 10, 1)
    }
    // 途中で下へ戻すと、シートも戻る
    t.move(CONTENT_Y - 100)
    expect(y()).toBeCloseTo(HALF_TY - 90, 1)
    t.move(CONTENT_Y - 300)
    t.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].velocity).toBe(0)
    expect(releases[0].releasedTY).toBeCloseTo(HALF_TY - 290, 1)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, owner: "body", via: "touch", contentScrollLocked: true })
    expect(releases[0].gesture?.releaseDy).toBeCloseTo(-300, 1)
    expect(releases[0].gesture?.pageDy).toBeCloseTo(-290, 1)
    advance(1000)
    expect(scrollerEnabled()).toBe(true)
  })

  it("grant が来ないときも、タップ（6pt 未満）・横の動きではシートは動かない。速く上へ弾くと 0.9 へ", async () => {
    await openAt(0.5)
    const tap = touchOnly()
    tap.start(CONTENT_Y)
    tap.move(CONTENT_Y - 2)
    tap.end(80)
    const side = touchOnly()
    side.start(CONTENT_Y)
    side.move(CONTENT_Y - 8, 16, 231)
    side.move(CONTENT_Y - 12, 16, 261)
    side.end(100)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(HALF_TY, 1)

    const flick = touchOnly()
    flick.start(CONTENT_Y)
    for (let i = 1; i <= 4; i++) flick.move(CONTENT_Y - i * 12, 8)
    flick.end(8)
    expect(releases).toHaveLength(1)
    expect(releases[0].velocity).toBeLessThan(-500)
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
  })

  it("本文が responder で動かしているときは、onTouch* の保険は動かさない（二重に動かない）", async () => {
    await openAt(0.5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(CONTENT_Y)
    for (const d of [-10, -60, -120]) sim.move(CONTENT_Y + d, 16)
    expect(y()).toBeCloseTo(HALF_TY - 110, 1)
    sim.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].gesture).toMatchObject({ grants: 1, via: "move" })
  })

  it("入力欄など、指を手放さない部品に断られた指は、onTouch* の指の位置で動かす（#988 の「JS に指が届き続けるとき」と同じ）", async () => {
    const abandoned: SheetGestureAbandonedInfo[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onAbandon: (info) => abandoned.push(info) })
    await openAt(0.5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.child = stubbornChild()
    sim.start(CONTENT_Y)
    for (const d of [-10, -60, -120]) sim.move(CONTENT_Y + d, 16)
    expect(abandoned).toHaveLength(1)
    expect(y()).toBeCloseTo(HALF_TY - 110, 1)
    sim.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].gesture).toMatchObject({ owner: "body", via: "touch", contentScrollLocked: true })
  })

  it("低い段でも、中身がスクロールの途中なら止めない（中身のもの）。一番上で止まったら止める", async () => {
    await openAt(0.5)
    scrollContentTo(120)
    expect(scrollerEnabled()).toBe(true)
    scrollContentTo(0)
    expect(scrollerEnabled()).toBe(false)
  })

  it("中身のネイティブのドラッグ・慣性の途中では切り替えない（一番上へ戻っても、慣性が終わってから止める）", async () => {
    await openAt(0.5)
    scrollContentTo(120)
    expect(scrollerEnabled()).toBe(true)
    beginNativeDrag(120)
    for (const offset of [80, 30, 0]) nativeScroll(offset)
    expect(scrollerEnabled()).toBe(true)
    // 速く弾いて離した（慣性が続く）: まだ止めない
    endNativeDrag(0, 16, -1.2)
    expect(scrollerEnabled()).toBe(true)
    momentum("begin", 0)
    nativeScroll(-12)
    nativeScroll(0)
    expect(scrollerEnabled()).toBe(true)
    momentum("end", 0)
    expect(scrollerEnabled()).toBe(false)
  })

  it("0.9 から中身のバウンスで 0.5 へ下ろしたときは、バウンスが戻りきってから止める（戻る途中で止めない）", async () => {
    await openAtFull()
    touchContentThenNativeDrag()
    for (const finger of [60, 120, 180, 240]) nativeScroll(-bounceFor(finger))
    endNativeDrag(-bounceFor(240), 600)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
    nativeScroll(-20)
    expect(scrollerEnabled()).toBe(true)
    nativeScroll(0)
    expect(scrollerEnabled()).toBe(false)
  })

  it("つまみで 0.9 から 0.5 へ下ろすと止め、0.5 から 0.9 へ上げると戻す（つまみの動きは #984 のまま）", async () => {
    await openAtFull()
    expect(scrollerEnabled()).toBe(true)
    dragHandle([60, 120, 180, 240])
    expect(releases[0].gesture).toMatchObject({ grants: 1, rejects: 0, owner: "handle", contentScrollLocked: false })
    advance(1000)
    expect(scrollerEnabled()).toBe(false)
    const up = new ResponderSim()
    up.start(HALF_TOP + 19)
    for (const d of [-60, -120, -180, -240, -300]) up.move(HALF_TOP + 19 + d)
    up.end(600)
    expect(releases[1].gesture).toMatchObject({ grants: 1, rejects: 0, owner: "handle" })
    expect(releases[1].gesture?.releaseDy).toBeCloseTo(-300, 1)
    expect(releases[1].action).toEqual({ kind: "snap", snap: 0.9 })
    advance(1000)
    expect(scrollerEnabled()).toBe(true)
  })

  it("画面の読み上げが有効なとき・Android では止めない（今までどおり中身がスクロールする）", async () => {
    vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true)
    await openAt(0.5)
    expect(scrollerEnabled()).toBe(true)
    vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false)
    const os = Platform.OS
    ;(Platform as { OS: string }).OS = "android"
    try {
      await openAt(0.5)
      expect(scrollerEnabled()).toBe(true)
    } finally {
      ;(Platform as { OS: string }).OS = os
    }
  })

  it("grant が来ない経路で引いている途中に指が取り消されたら（touchCancel）、掴んだ段（0.5）へ戻す", async () => {
    await openAt(0.5)
    const t = touchOnly()
    t.start(CONTENT_Y)
    for (const d of [-10, -60, -120]) t.move(CONTENT_Y + d)
    expect(y()).toBeCloseTo(HALF_TY - 110, 1)
    act(() => {
      ;(body() as Handlers).onTouchCancel?.({ nativeEvent: { identifier: 1, pageX: 201, pageY: CONTENT_Y - 120, touches: [], changedTouches: [] } } as never)
    })
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(HALF_TY, 1)
    expect(scrollerEnabled()).toBe(false)
  })

  it("grant が来ない経路で、2 本目の指の位置ではシートは跳ばない。2 本目を離しても続き、1 本目を離した所で離した扱いになる", async () => {
    await openAt(0.5)
    const touch = (identifier: number, pageY: number) => ({ identifier, target: 1, pageX: 201, pageY, locationX: 201, locationY: 10, timestamp: touchClock })
    const send = (name: "onTouchStart" | "onTouchMove" | "onTouchEnd", changed: ReturnType<typeof touch>, touches: Array<ReturnType<typeof touch>>, afterMs = 16) => {
      advance(afterMs)
      touchClock += afterMs
      act(() => {
        ;(body() as Handlers)[name]?.({ nativeEvent: { ...changed, touches, changedTouches: [changed] } } as never)
      })
    }
    touchClock += 1000
    send("onTouchStart", touch(1, CONTENT_Y), [touch(1, CONTENT_Y)], 0)
    for (const d of [-10, -60]) send("onTouchMove", touch(1, CONTENT_Y + d), [touch(1, CONTENT_Y + d)])
    expect(y()).toBeCloseTo(HALF_TY - 50, 1)
    // 2 本目の指が下の方に触れて動く（nativeEvent はその指）
    send("onTouchStart", touch(2, 800), [touch(1, CONTENT_Y - 60), touch(2, 800)])
    send("onTouchMove", touch(2, 780), [touch(1, CONTENT_Y - 60), touch(2, 780)])
    expect(y()).toBeCloseTo(HALF_TY - 50, 1)
    send("onTouchEnd", touch(2, 780), [touch(1, CONTENT_Y - 60)])
    expect(releases).toHaveLength(0)
    send("onTouchMove", touch(1, CONTENT_Y - 120), [touch(1, CONTENT_Y - 120)])
    expect(y()).toBeCloseTo(HALF_TY - 110, 1)
    send("onTouchEnd", touch(1, CONTENT_Y - 120), [], 600)
    expect(releases).toHaveLength(1)
    expect(releases[0].releasedTY).toBeCloseTo(HALF_TY - 110, 1)
    expect(releases[0].gesture?.releaseDy).toBeCloseTo(-120, 1)
  })

  it("grant が来ない経路で引いている途中にシートを閉じて開き直しても、残った指でシートは動かず、固まらない", async () => {
    await openAt(0.5)
    const t = touchOnly()
    t.start(CONTENT_Y)
    for (const d of [-10, -60]) t.move(CONTENT_Y + d)
    await openAt(0.5)
    expect(y()).toBeCloseTo(HALF_TY, 1)
    t.move(CONTENT_Y - 200)
    t.end(600)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(HALF_TY, 1)
    // 新しい指は普通に動かせる
    const next = touchOnly()
    next.start(CONTENT_Y)
    for (const d of [-10, -60]) next.move(CONTENT_Y + d)
    next.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].gesture).toMatchObject({ grants: 1, via: "touch" })
  })

  it("慣性の終わり（onMomentumScrollEnd）が来ないまま次のドラッグが始まっても、止めるかの決め直しは固まらない", async () => {
    await openAt(0.5)
    scrollContentTo(120)
    beginNativeDrag(120)
    nativeScroll(200)
    endNativeDrag(200, 16, 1.5)
    momentum("begin", 200)
    nativeScroll(260)
    // 指で慣性を止めて（onMomentumScrollEnd は来ない）、そのまま一番上までゆっくり戻して離す
    beginNativeDrag(260)
    for (const offset of [180, 90, 0]) nativeScroll(offset)
    expect(scrollerEnabled()).toBe(true)
    endNativeDrag(0, 300, 0)
    expect(scrollerEnabled()).toBe(false)
  })

  it("段の組み（snapPoints）が後から変わって今の段が一番上の段になったら、中身のスクロールを戻す", async () => {
    const sheet = (points: number[]) => (
      <ThemeProvider>
        <Sheet open onClose={() => {}} title={TITLE} snapPoints={points} initialSnap={0.5}>
          {null}
        </Sheet>
      </ThemeProvider>
    )
    await openAt(0.5)
    expect(scrollerEnabled()).toBe(false)
    await act(async () => {
      view.render(sheet([0.5]))
    })
    expect(scrollerEnabled()).toBe(true)
  })

  it("-debugSheet: 本文に触れた指の記録に、触れた時点で中身のスクロールを止めていたかが出る", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    await openAt(0.5)
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.start(CONTENT_Y)
    for (const d of [-10, -60]) sim.move(CONTENT_Y + d, 16)
    sim.end(600)
    expect(bodyTraces.at(-1)).toMatchObject({ touchStarts: 1, touchEnds: 1, scrollLocked: true, pull: "none" })
  })
})

// ── 中身のボタン・入力欄の上から引く（本来の経路の grant と保険の経路。#989 の既知の制限） ──

/** iOS の TextInput の役: 触れた時点で responder を取り、手放さない（rejectResponderTermination の既定 true）。離すと押下でフォーカスを入れる */
function textInputChild(focus: () => void) {
  return {
    onStartShouldSetResponder: () => true,
    onResponderGrant: () => true,
    onResponderTerminationRequest: () => false,
    onResponderMove: () => {},
    // 押した所の近くで離した（Pressability の press）: TextInput.js の onPress は自分にフォーカスを入れる
    onResponderRelease: () => focus(),
  } as unknown as Handlers
}

/** RN の TextInput.State（react-native-web には currentlyFocusedInput が無い）を、フォーカスの記録だけの偽物にする */
function fakeTextInputState() {
  const state = TextInput.State as unknown as Record<string, unknown>
  const saved = { currentlyFocusedInput: state.currentlyFocusedInput, blurTextInput: state.blurTextInput }
  const saved2 = { focusTextInput: state.focusTextInput }
  const focus = { current: null as unknown, blurred: [] as unknown[], refocused: [] as unknown[] }
  state.currentlyFocusedInput = () => focus.current
  state.blurTextInput = (input: unknown) => {
    focus.blurred.push(input)
    if (focus.current === input) focus.current = null
  }
  state.focusTextInput = (input: unknown) => {
    focus.refocused.push(input)
    focus.current = input
  }
  return {
    focus,
    restore() {
      state.currentlyFocusedInput = saved.currentlyFocusedInput
      state.blurTextInput = saved.blurTextInput
      state.focusTextInput = saved2.focusTextInput
    },
  }
}

describe("native Sheet: 中身のボタン・入力欄の上から引く（本来の経路の grant と、grant が来ないときの保険）", () => {
  beforeEach(() => {
    vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false)
  })

  function contentSim(child: Handlers | null) {
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.child = child
    return sim
  }

  it("0.5 で中身のボタンの上から上へ引く・下へ引く: 本文が掴み、ボタンの押下は取り消され、押されない", async () => {
    await openAt(0.5)
    const button = pressableChild()
    const up = contentSim(button.handlers)
    up.start(CONTENT_Y)
    for (const d of [-10, -60, -120]) up.move(CONTENT_Y + d, 16)
    expect(up.responder).toBe(body())
    expect(y()).toBeCloseTo(HALF_TY - 110, 1)
    up.end(600)
    expect(button.counts).toEqual({ presses: 0, terminated: 1 })
    expect(releases[0].gesture).toMatchObject({ owner: "body", via: "move", grants: 1, rejects: 0 })
    advance(1000)

    const down = contentSim(button.handlers)
    down.start(CONTENT_Y)
    for (const d of [10, 40]) down.move(CONTENT_Y + d, 16)
    down.end(600)
    expect(button.counts).toEqual({ presses: 0, terminated: 2 })
    expect(releases).toHaveLength(2)
  })

  it("0.5 で中身のボタンをタップ（6pt 未満）すると押される。シートは動かない", async () => {
    await openAt(0.5)
    const button = pressableChild()
    const tap = contentSim(button.handlers)
    tap.start(CONTENT_Y)
    tap.move(CONTENT_Y - 3, 16)
    tap.move(CONTENT_Y + 2, 16)
    tap.end(80)
    expect(button.counts).toEqual({ presses: 1, terminated: 0 })
    expect(releases).toHaveLength(0)
    advance(1000)
    expect(y()).toBeCloseTo(HALF_TY, 1)
  })

  it("本文の PanResponder の gestureState が move を取りこぼしても、保険と同じ move（6pt）で本文が掴み、ボタンは押されない", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    await openAt(0.5)
    const button = pressableChild()
    const sim = contentSim(button.handlers)
    // 最初の 2 回の move は本文の capture が呼ばれない（gestureState.dy は -10 → -60 の分を数えない）
    sim.missMoveCaptures = 2
    sim.start(CONTENT_Y)
    sim.move(CONTENT_Y - 10, 16)
    // 直す前: 本文は gestureState.dy（0）で判断して掴まず、保険の経路（onTouchMove）が掴む。ボタンは指を持ったまま
    expect(sim.responder).toBe(body())
    for (const d of [-60, -120]) sim.move(CONTENT_Y + d, 16)
    expect(y()).toBeCloseTo(HALF_TY - 110, 1)
    sim.end(600)
    expect(button.counts).toEqual({ presses: 0, terminated: 1 })
    expect(releases).toHaveLength(1)
    expect(releases[0].gesture).toMatchObject({ owner: "body", via: "move", grants: 1, rejects: 0 })
    expect(releases[0].releasedTY).toBeCloseTo(HALF_TY - 110, 1)
    // 掴んだ瞬間に遊び幅（-10）の分だけ跳ばない（#984 の決まり。上の releasedTY）。離した記録の g.dy は RN の gestureState
    // そのままで、取りこぼした分が grant の直後の move に入るので触れた所からの量（-120）になる
    expect(releases[0].gesture?.releaseDy).toBeCloseTo(-120, 1)
    expect(bodyTraces.at(-1)?.responder).toEqual({ grants: 1, rejects: 0, terminates: 0, terminationRequests: 0 })
    // -debugSheet: 掴むと答えたときの判断の指の量は触れた所から（-10）で、取りこぼした gestureState.dy（0）とずれていた
    expect(bodyTraces.at(-1)?.asks.move).toBe(1)
    expect(bodyTraces.at(-1)?.lastAsk).toMatchObject({ answer: true, reason: "ok", gestureDy: 0, touches: 1 })
    expect(bodyTraces.at(-1)?.lastAsk.fingerDy).toBeCloseTo(-10, 1)
  })

  it("入力欄（手放さない部品）から引いて保険の経路で動かし、近くで離して入力欄にフォーカスが入ったら外す", async () => {
    const state = fakeTextInputState()
    try {
      await openAt(0.5)
      const input = {}
      const sim = contentSim(textInputChild(() => {
        state.focus.current = input
      }))
      sim.start(CONTENT_Y)
      for (const d of [-10, -40, -12]) sim.move(CONTENT_Y + d, 16)
      expect(y()).toBeCloseTo(HALF_TY - 2, 1)
      sim.end(600)
      expect(releases).toHaveLength(1)
      expect(releases[0].gesture).toMatchObject({ owner: "body", via: "touch" })
      expect(state.focus.blurred).toEqual([input])
      expect(state.focus.current).toBeNull()
    } finally {
      state.restore()
    }
  })

  it("入力欄をタップしたとき・触れた時点でその入力欄にフォーカスがあったときは、フォーカスを外さない", async () => {
    const state = fakeTextInputState()
    try {
      await openAt(0.5)
      const input = {}
      const field = () => textInputChild(() => {
        state.focus.current = input
      })
      const tap = contentSim(field())
      tap.start(CONTENT_Y)
      tap.move(CONTENT_Y - 2, 16)
      tap.end(80)
      expect(state.focus.current).toBe(input)
      expect(state.focus.blurred).toEqual([])
      advance(1000)
      // フォーカスがあるまま、同じ入力欄から引いて近くで離す（中身のスクロールを止めているのはキーボードが作業領域を
      // 縮めていない間なので、ここではキーボードの出入りは再現しない）
      const drag = contentSim(field())
      drag.start(CONTENT_Y)
      for (const d of [-10, -40, -12]) drag.move(CONTENT_Y + d, 16)
      drag.end(600)
      expect(releases).toHaveLength(1)
      expect(state.focus.current).toBe(input)
      expect(state.focus.blurred).toEqual([])
    } finally {
      state.restore()
    }
  })

  it("入力欄から引いている途中で指が取り消された（touchCancel）ときは、フォーカスに触らない", async () => {
    const state = fakeTextInputState()
    try {
      await openAt(0.5)
      const sim = contentSim(textInputChild(() => {
        state.focus.current = {}
      }))
      sim.start(CONTENT_Y)
      for (const d of [-10, -40]) sim.move(CONTENT_Y + d, 16)
      sim.cancel()
      advance(1000)
      expect(releases).toHaveLength(0)
      expect(y()).toBeCloseTo(HALF_TY, 1)
      expect(state.focus.blurred).toEqual([])
      expect(state.focus.refocused).toEqual([])
    } finally {
      state.restore()
    }
  })

  it("別の入力欄 A にフォーカスがあるまま入力欄 B から引いて近くで離し、B にフォーカスが移ったら A へ戻す", async () => {
    const state = fakeTextInputState()
    try {
      await openAt(0.5)
      const a = {}
      const b = {}
      state.focus.current = a
      const sim = contentSim(textInputChild(() => {
        state.focus.current = b
      }))
      sim.start(CONTENT_Y)
      for (const d of [-10, -40, -12]) sim.move(CONTENT_Y + d, 16)
      sim.end(600)
      expect(releases).toHaveLength(1)
      expect(state.focus.current).toBe(a)
      expect(state.focus.refocused).toEqual([a])
      expect(state.focus.blurred).toEqual([])
    } finally {
      state.restore()
    }
  })

  it("-debugSheet: 本文への問い合わせの回数・最後の答えと理由・本文の grant と断られた回数が、指ごとに残る（保険の掴みで消えない）", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    await openAt(0.5)
    const sim = contentSim(stubbornChild())
    sim.start(CONTENT_Y)
    sim.move(CONTENT_Y - 3, 16)
    for (const d of [-10, -60, -120]) sim.move(CONTENT_Y + d, 16)
    sim.end(600)
    // 離したときの記録は保険の経路の掴みだけ（断られた掴みは見えない）
    expect(releases[0].gesture).toMatchObject({ via: "touch", grants: 1, rejects: 0 })
    // 指ごとの記録には、本文が掴んで断られたことが残る
    const trace = bodyTraces.at(-1)
    expect(trace?.asks).toEqual({ startCapture: 1, moveCapture: 4, move: 4 })
    expect(trace?.responder).toEqual({ grants: 1, rejects: 1, terminates: 0, terminationRequests: 0 })
    // 最後の問い合わせ: 保険の経路が指を持っているので掴まない
    expect(trace?.lastAsk).toMatchObject({ answer: false, reason: "held", touches: 1 })
    // 判断に使う指の量は触れた所から。gestureState.dy は RN の PanResponder が grant（-10 の所）で 0 に戻した後の量
    expect(trace?.lastAsk.fingerDy).toBeCloseTo(-120, 1)
    expect(trace?.lastAsk.gestureDy).toBeCloseTo(-110, 1)
  })

  it("-debugSheet: 遊び幅の手前の問い合わせは「いいえ（threshold）」、grant が来ない指（onTouch* だけ）は問い合わせ 0", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    await openAt(0.5)
    const tap = contentSim(null)
    tap.start(CONTENT_Y)
    tap.move(CONTENT_Y - 3, 16)
    tap.end(80)
    expect(bodyTraces.at(-1)?.lastAsk).toMatchObject({ answer: false, reason: "threshold" })
    expect(bodyTraces.at(-1)?.lastAsk.fingerDy).toBeCloseTo(-3, 1)
    advance(1000)

    const t = touchOnly()
    t.start(CONTENT_Y)
    for (const d of [-10, -60]) t.move(CONTENT_Y + d)
    t.end(600)
    expect(bodyTraces.at(-1)).toMatchObject({
      touchStarts: 1,
      touchMoves: 2,
      asks: { startCapture: 0, moveCapture: 0, move: 0 },
      responder: { grants: 0, rejects: 0, terminates: 0, terminationRequests: 0 },
    })
    expect(bodyTraces.at(-1)?.lastAsk.answer).toBeNull()
    expect(releases.at(-1)?.gesture).toMatchObject({ via: "touch" })
  })
})

// ── 文字の上から引く（iOS。RN の Modal が触れた時点で指を取る）と、引いた指で入ったフォーカス ──

/** RN の Modal の役（触れた時点の問い合わせに必ず true。Modal.js の _shouldSetResponder） */
function rnModal(): Handlers {
  return { onStartShouldSetResponder: () => true } as unknown as Handlers
}

describe("native Sheet: 文字の上から引く（iOS。中身の誰も指を取らないと RN の Modal が持つ）", () => {
  let os: string
  beforeEach(() => {
    vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false)
    os = Platform.OS
    ;(Platform as { OS: string }).OS = "ios"
  })
  afterEach(() => {
    ;(Platform as { OS: string }).OS = os
  })

  /** 文字の上（responder を取らない中身）から始める指。RN の木: 文字 → ScrollView → 本文 → Modal */
  function textSim(child: Handlers | null = null) {
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.child = child
    sim.modal = rnModal()
    return sim
  }

  it("0.5 で文字の上から上へ引くと、本文に move の問い合わせが届き、遊び幅（6pt）で本来の経路（grant）で掴む", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    await openAt(0.5)
    const sim = textSim()
    sim.start(CONTENT_Y)
    // 本文が Modal への泡立ちを止めるので、触れた時点では誰も持たない
    expect(sim.responder).toBeNull()
    for (const d of [-3, -10, -60, -120]) sim.move(CONTENT_Y + d, 16)
    expect(sim.responder).toBe(body())
    expect(y()).toBeCloseTo(HALF_TY - 110, 1)
    sim.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].gesture).toMatchObject({ owner: "body", via: "move", grants: 1, rejects: 0 })
    const trace = bodyTraces.at(-1)
    expect(trace?.asks.move).toBe(2)
    expect(trace?.responder).toEqual({ grants: 1, rejects: 0, terminates: 0, terminationRequests: 0 })
    expect(trace?.startHolder).toBe("none")
  })

  it("0.9 で文字の上から下へ引くと、押せる部品の上からと同じ本来の経路（6pt の move）で掴む。止めて離すと 0.9 に戻る", async () => {
    await openAtFull()
    const sim = textSim()
    sim.start(CONTENT_Y)
    sim.move(CONTENT_Y + 3, 16)
    sim.move(CONTENT_Y + 7, 16)
    expect(sim.responder).toBe(body())
    // 本文が掴んでいる間は中身のスクロールを止める（バウンスの経路と二重に動かさない）
    expect(scrollerEnabled()).toBe(false)
    for (const d of [20, 40, 67]) sim.move(CONTENT_Y + d, 16)
    expect(y()).toBeCloseTo(60, 1)
    sim.end(600)
    expect(releases).toHaveLength(1)
    expect(releases[0].gesture).toMatchObject({ owner: "body", via: "move", grants: 1, rejects: 0 })
    expect(releases[0].action).toEqual({ kind: "snap", snap: 0.9 })
  })

  it("0.9 で文字の上から上へ引くと、中身がスクロールする（ScrollView が取る。シートは動かない）", async () => {
    await openAtFull()
    const sim = textSim()
    sim.start(CONTENT_Y)
    sim.move(CONTENT_Y - 3, 16)
    sim.scroll(3)
    for (const d of [-10, -20, -30]) sim.move(CONTENT_Y + d, 16)
    expect(sim.responder).toBe(sim.scrollView)
    expect(scrollerEnabled()).toBe(true)
    sim.end(100)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(0, 1)
  })

  it("文字の上から横に動かすと、move で指を取る中身の部品（横スワイプの行など）が取る（Modal が持っていると聞かれなかった）", async () => {
    await openAtFull()
    const swipe = { onMoveShouldSetResponder: () => true, onResponderGrant: () => true } as unknown as Handlers
    const sim = textSim(swipe)
    sim.start(CONTENT_Y)
    sim.move(CONTENT_Y, 16, 220)
    expect(sim.responder).toBe(swipe)
    sim.end(100)
    advance(1000)
    expect(releases).toHaveLength(0)
  })

  it("文字をタップしてもシートは動かない", async () => {
    await openAt(0.5)
    const sim = textSim()
    sim.start(CONTENT_Y)
    sim.move(CONTENT_Y - 2, 16)
    sim.end(80)
    advance(1000)
    expect(releases).toHaveLength(0)
    expect(y()).toBeCloseTo(HALF_TY, 1)
  })

  it("押せる部品の上からの指は、今までどおり部品が持つ（本文の触れた時点の問い合わせは来ない）", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    await openAt(0.5)
    const button = pressableChild()
    const sim = textSim(button.handlers)
    sim.start(CONTENT_Y)
    expect(sim.responder).toBe(button.handlers)
    sim.move(CONTENT_Y - 2, 16)
    sim.end(80)
    expect(button.counts).toEqual({ presses: 1, terminated: 0 })
    expect(bodyTraces.at(-1)?.startHolder).toBe("inner")
  })

  it("Android・確認用に Modal に取らせたときは止めない（Modal が持つ今までの動き。本文に move の問い合わせは届かない）", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    await openAt(0.5)
    ;(Platform as { OS: string }).OS = "android"
    const android = textSim()
    android.start(CONTENT_Y)
    expect(android.responder).toBe(android.modal)
    android.end(80)
    expect(bodyTraces.at(-1)?.startHolder).toBe("modal")
    ;(Platform as { OS: string }).OS = "ios"
    advance(1000)

    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace), modalTakesTouch: true })
    const off = textSim()
    off.start(CONTENT_Y)
    expect(off.responder).toBe(off.modal)
    // 本文には move の問い合わせが届かず、保険の経路（onTouch*）で動く（受付の #991 の実測と同じ形）
    for (const d of [-10, -60, -120]) off.move(CONTENT_Y + d, 16)
    off.end(600)
    expect(releases.at(-1)?.gesture).toMatchObject({ via: "touch" })
    expect(bodyTraces.at(-1)).toMatchObject({ startHolder: "modal", asks: { startCapture: 1, moveCapture: 0, move: 0 } })
  })
})

describe("native Sheet: 一番上の段で、入力欄の上から引いてシート・中身を動かした指ではフォーカスを入れない", () => {
  beforeEach(() => {
    vi.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(false)
  })

  function inputSim(focus: () => void) {
    const sim = new ResponderSim()
    sim.target = "content"
    sim.scrollView = nativeScrollView()
    sim.child = textInputChild(focus)
    return sim
  }

  it("0.9 で入力欄から下へ 20pt 引いてバウンスでシートを動かし、止めて離しても、フォーカスは残らない", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    const state = fakeTextInputState()
    try {
      await openAtFull()
      const input = {}
      const sim = inputSim(() => {
        state.focus.current = input
      })
      sim.start(CONTENT_Y)
      sim.move(CONTENT_Y + 3, 16)
      // 本文が掴み、入力欄に断られる（受付の値: 本文の grant 1・断られ 1）
      sim.move(CONTENT_Y + 7, 16)
      beginNativeDrag(0)
      for (const d of [13, 20]) {
        sim.scroll(-bounceFor(d) / 2)
        sim.move(CONTENT_Y + d, 16)
      }
      endNativeDrag(-bounceFor(20) / 2, 600)
      sim.end(0)
      expect(releases).toHaveLength(1)
      expect(releases[0].gesture).toMatchObject({ owner: "body", via: "bounce" })
      expect(state.focus.blurred).toEqual([input])
      expect(state.focus.current).toBeNull()
      expect(bodyTraces.at(-1)?.responder).toMatchObject({ grants: 1, rejects: 1 })
      expect(bodyTraces.at(-1)).toMatchObject({ blurredInput: true, blurReason: "bounce" })
    } finally {
      state.restore()
    }
  })

  it("0.9 で入力欄をタップすると、今までどおりフォーカスが入る", async () => {
    const state = fakeTextInputState()
    try {
      await openAtFull()
      const input = {}
      const sim = inputSim(() => {
        state.focus.current = input
      })
      sim.start(CONTENT_Y)
      sim.move(CONTENT_Y + 2, 16)
      sim.end(80)
      expect(state.focus.current).toBe(input)
      expect(state.focus.blurred).toEqual([])
    } finally {
      state.restore()
    }
  })

  it("0.9 で入力欄から上へ引いて中身をスクロールした指でも、フォーカスは入らない（iOS 標準: スクロールを始めた指ではフォーカスしない）", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    const state = fakeTextInputState()
    try {
      await openAtFull()
      const input = {}
      const sim = inputSim(() => {
        state.focus.current = input
      })
      sim.start(CONTENT_Y)
      sim.move(CONTENT_Y - 3, 16)
      beginNativeDrag(0)
      sim.scroll(3)
      sim.move(CONTENT_Y - 10, 16)
      sim.scroll(10)
      endNativeDrag(10, 300)
      sim.end(0)
      expect(releases).toHaveLength(0)
      expect(state.focus.current).toBeNull()
      expect(state.focus.blurred).toEqual([input])
      expect(bodyTraces.at(-1)).toMatchObject({ blurredInput: true, blurReason: "scroll" })
    } finally {
      state.restore()
    }
  })

  it("入力欄の上で指を動かしても、シートも中身も動かなかったら（横に少し）フォーカスは入る", async () => {
    const state = fakeTextInputState()
    try {
      await openAtFull()
      const input = {}
      const sim = inputSim(() => {
        state.focus.current = input
      })
      sim.start(CONTENT_Y)
      sim.move(CONTENT_Y, 16, 215)
      sim.end(80)
      expect(state.focus.current).toBe(input)
      expect(state.focus.blurred).toEqual([])
    } finally {
      state.restore()
    }
  })

  it("-debugSheet: 動かした指を離した後に遅れて入ったフォーカス（JS の押下より後）は外さず、診断に出す。次の指が触れたら見張りをやめる", async () => {
    const bodyTraces: SheetBodyTouchTrace[] = []
    setSheetReleaseDebug({ onRelease: (info) => releases.push(info), onBodyTouch: (trace) => bodyTraces.push(trace) })
    const state = fakeTextInputState()
    try {
      await openAtFull()
      const input = {}
      // 押下ではフォーカスを入れない入力欄（ネイティブが遅れてフォーカスする場合の再現。仮説の切り分け用）
      const pull = () => {
        const sim = inputSim(() => {})
        sim.start(CONTENT_Y)
        sim.move(CONTENT_Y + 3, 16)
        sim.move(CONTENT_Y + 7, 16)
        beginNativeDrag(0)
        for (const d of [13, 20]) {
          sim.scroll(-bounceFor(d) / 2)
          sim.move(CONTENT_Y + d, 16)
        }
        endNativeDrag(-bounceFor(20) / 2, 600)
        sim.end(0)
      }
      pull()
      expect(bodyTraces.at(-1)).toMatchObject({ blurredInput: false, lateFocus: false })
      state.focus.current = input
      advance(400)
      expect(state.focus.blurred).toEqual([])
      expect(bodyTraces.at(-1)?.lateFocus).toBe(true)
      advance(1000)

      // 次の指（タップ）が触れたら見張りをやめる（タップで入ったフォーカスは遅れて入ったものとしない）
      state.focus.current = null
      pull()
      const tapInput = {}
      const tap = inputSim(() => {
        state.focus.current = tapInput
      })
      tap.start(CONTENT_Y)
      tap.end(80)
      advance(400)
      expect(state.focus.current).toBe(tapInput)
      expect(bodyTraces.at(-1)).toMatchObject({ blurredInput: false, lateFocus: false })
    } finally {
      state.restore()
    }
  })
})
