/**
 * @vitest-environment jsdom
 *
 * native Sheet（snap mode）の「途中で掴む・投げる・着地の予測・端で粘る・段の触覚・視差効果を減らす」。
 *
 * react-native を react-native-web に差し替え、実物の Animated（JS driver）を偽のタイマーで毎フレーム動かす。
 * ドラッグは PanResponder に渡された処理を直接呼ぶ（body が 1 つ目、ハンドルが 2 つ目）。
 *
 * 以前の不具合（docs/motion-feel.md の対応表）:
 * - 動いている途中（入場・段の移動）は掴めなかった（shouldCaptureDrag が animating で false）
 * - 着地は離した位置と ±20/40px の固定しきい値だけで決まり、速さを見なかった
 * - Animated.timing（180ms・Easing.out(cubic)）で、離した指の速度を引き継がなかった
 * - 端は RUBBER_MAX=4px で、実質の壁だった
 */
import * as React from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { advance, fixTime, mount, type Mounted } from "./helpers"

vi.hoisted(() => {
  // react-native-web は NODE_ENV=test のとき Animated を「即座に最終値へ飛ぶ」代用品に差し替える。
  // 実物の JS driver で毎フレーム動かすため、読み込む前に test 以外へ切り替える（native-sheet-web-reveal と同じ）。
  vi.stubEnv("NODE_ENV", "development")
  // スマホ幅の画面として 375×812 を与える（Dimensions は読み込み時に寸法を取る）
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, get: () => 375 })
  Object.defineProperty(document.documentElement, "clientHeight", { configurable: true, get: () => 812 })
  // jsdom には matchMedia が無く、react-native-web の AccessibilityInfo は「視差効果を減らす」を
  // 有効と返してしまう。設定オフとして与える（オンの場合は個別に isReduceMotionEnabled を差し替える）。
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

import {
  AccessibilityInfo,
  Animated,
  PanResponder,
  type PanResponderCallbacks,
  type PanResponderGestureState,
  Text,
} from "react-native"
import { Sheet } from "../src/native/components/Sheet"
import { HapticsProvider, type HapticKind } from "../src/native/components/Haptics"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { scales } from "../src/tokens/native"
import { RUBBER_BAND_PX } from "../src/native/sheet-snap-gesture"

const TITLE = "並べ替え"
const SCREEN = 812
const PANEL_H = Math.round(SCREEN * 0.9)
const HALF_TY = (0.9 - 0.5) * SCREEN
const FULL_TY = 0

let view: Mounted
let configs: PanResponderCallbacks[]
let springs: Array<{ toValue: number; velocity?: number; stiffness: number }>
let haptics: HapticKind[]
let onClose: ReturnType<typeof vi.fn>

beforeEach(() => {
  configs = []
  springs = []
  haptics = []
  onClose = vi.fn()
  const create = PanResponder.create.bind(PanResponder)
  vi.spyOn(PanResponder, "create").mockImplementation((config) => {
    configs.push(config)
    return create(config)
  })
  // ばねは実物を使い、渡した値だけ記録する
  const spring = Animated.spring
  vi.spyOn(Animated, "spring").mockImplementation((value, config) => {
    springs.push(config as unknown as (typeof springs)[number])
    return spring(value, config)
  })
  // Web には native driver が無く JS driver へ落ちる旨の警告（想定どおり）だけ黙らせる
  const warn = console.warn
  vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes("useNativeDriver")) return
    warn(...args)
  })
  fixTime()
  view = mount()
})

afterEach(() => {
  vi.restoreAllMocks()
})

function sheet(isOpen: boolean, dismissible?: boolean) {
  return (
    <ThemeProvider>
      <HapticsProvider onHaptic={(kind) => haptics.push(kind)}>
        <Sheet open={isOpen} onClose={onClose} title={TITLE} snapPoints={[0.5, 0.9]} dismissible={dismissible}>
          {null}
        </Sheet>
      </HapticsProvider>
    </ThemeProvider>
  )
}

/** 閉じた状態で描いて OS の設定（視差効果を減らす）を読み終えてから開く（実機で開く前に設定が読めている状態） */
async function open(options: { dismissible?: boolean } = {}) {
  await act(async () => {
    view.render(sheet(false, options.dismissible))
  })
  await act(async () => {
    view.render(sheet(true, options.dismissible))
  })
}

const body = () => configs[configs.length - 2]
const handle = () => configs[configs.length - 1]

/** タイトルの祖先で、inline style に prop を持つ最も近い要素（パネル） */
function panel(prop: "transform" | "opacity"): HTMLElement {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let node: Node | null
  while ((node = walker.nextNode())) if (node.nodeValue?.includes(TITLE)) break
  let el = node?.parentElement ?? null
  while (el && !el.style[prop]) el = el.parentElement
  if (!el) throw new Error(`タイトルの祖先に ${prop} が見つからない`)
  return el
}

function y(): number {
  const match = /translateY\((-?[\d.e-]+)px\)/.exec(panel("transform").style.transform)
  if (!match) throw new Error("パネルの translateY が見つからない")
  return Number(match[1])
}

const ev = (timestamp: number) => ({ nativeEvent: { timestamp } }) as never
const g = (dy: number) => ({ dx: 0, dy }) as PanResponderGestureState

/** 掴んで、[時刻, dy] の点を順に動かし、時刻 releaseAt で離す */
function drag(target: PanResponderCallbacks, points: Array<[number, number]>, releaseAt: number | null) {
  const [t0, dy0] = points[0]
  act(() => target.onPanResponderGrant?.(ev(t0), g(dy0)))
  for (const [t, dy] of points.slice(1)) act(() => target.onPanResponderMove?.(ev(t), g(dy)))
  if (releaseAt === null) return
  const last = points[points.length - 1][1]
  act(() => target.onPanResponderRelease?.(ev(releaseAt), g(last)))
}

const lastSpring = () => springs[springs.length - 1]

describe("native Sheet（snap）の動き", () => {
  it("入場はばね standard。入場の途中でハンドルを掴むと、その場で止まって指に 1:1（跳ばない・保険で最終位置へ飛ばない）", async () => {
    await open()
    expect(lastSpring().stiffness).toBeCloseTo(scales.motion.spring.standard.stiffness)
    advance(60)
    const moving = y()
    expect(moving).toBeLessThan(PANEL_H)
    expect(moving).toBeGreaterThan(HALF_TY + 5)

    drag(handle(), [[0, 0]], null)
    const grabbed = y()
    expect(grabbed).toBeCloseTo(moving, 0)
    advance(100)
    expect(y()).toBeCloseTo(grabbed, 5)

    act(() => handle().onPanResponderMove?.(ev(200), g(30)))
    expect(y()).toBeCloseTo(grabbed + 30, 5)
    // 入場の保険（1 秒）を過ぎても、掴んでいる位置のまま
    advance(1500)
    expect(y()).toBeCloseTo(grabbed + 30, 5)
  })

  it("動かさずに離すと（タップ）、止めた入場の続きをする", async () => {
    await open()
    advance(60)
    drag(handle(), [[0, 0]], 10)
    advance(1000)
    expect(y()).toBeCloseTo(HALF_TY, 1)
  })

  it("短く速く上へ弾くと上の段へ。初速（px/秒）を渡し momentum のばね。段が変わったので触覚 selection", async () => {
    await open()
    advance(1000)
    drag(handle(), [[0, 0], [8, -10], [16, -20], [24, -30], [32, -40]], 33)
    expect(lastSpring().toValue).toBeCloseTo(FULL_TY)
    // 約 -1250px/秒（px/ms をそのまま渡すと 1000 分の 1 になる）
    expect(lastSpring().velocity).toBeLessThan(-500)
    expect(lastSpring().stiffness).toBeCloseTo(scales.motion.spring.momentum.stiffness)
    expect(haptics).toEqual(["selection"])
    advance(1000)
    expect(y()).toBeCloseTo(FULL_TY, 0)
  })

  it("同じ 40px でも、ゆっくり動かして止めてから離すと元の段（初速 0・standard・触覚なし）", async () => {
    await open()
    advance(1000)
    drag(handle(), [[0, 0], [200, -10], [400, -20], [600, -40]], 800)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
    expect(lastSpring().velocity).toBe(0)
    expect(lastSpring().stiffness).toBeCloseTo(scales.motion.spring.standard.stiffness)
    expect(haptics).toEqual([])
  })

  it("段を移る途中で本文を掴み直しても跳ばない（遊び幅の分も跳ばない）。そこから下へ弾くと下の段へ戻る", async () => {
    await open()
    advance(1000)
    drag(handle(), [[0, 0], [8, -10], [16, -20], [24, -30], [32, -40]], 33)
    advance(60)
    const moving = y()
    expect(moving).toBeLessThan(HALF_TY - 40)
    expect(moving).toBeGreaterThan(FULL_TY + 5)
    // 本文は遊び幅（6px）を越えてから掴む
    expect(body().onMoveShouldSetPanResponder?.(ev(100), g(10))).toBe(true)
    act(() => body().onPanResponderGrant?.(ev(100), g(10)))
    expect(y()).toBeCloseTo(moving, 0)
    act(() => body().onPanResponderMove?.(ev(108), g(10)))
    expect(y()).toBeCloseTo(moving, 0)
    act(() => body().onPanResponderMove?.(ev(116), g(40)))
    expect(y()).toBeCloseTo(moving + 30, 0)
    act(() => body().onPanResponderMove?.(ev(124), g(70)))
    act(() => body().onPanResponderRelease?.(ev(125), g(70)))
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
    expect(lastSpring().velocity).toBeGreaterThan(500)
    // FULL へ（selection）→ 戻した（selection）
    expect(haptics).toEqual(["selection", "selection"])
  })

  it("一番上の段より上へ引くと、引くほど重くなって付いてくる（以前は 4px で壁）。離すと戻る", async () => {
    await open()
    advance(1000)
    drag(handle(), [[0, 0], [8, -10], [16, -20], [24, -30], [32, -40]], 33)
    advance(1000)
    drag(handle(), [[0, 0], [200, -40]], null)
    const a = y()
    act(() => handle().onPanResponderMove?.(ev(400), g(-200)))
    const b = y()
    expect(a).toBeLessThan(-15)
    expect(a).toBeGreaterThan(-40)
    expect(b).toBeLessThan(a)
    expect(b).toBeGreaterThan(-RUBBER_BAND_PX)
    expect(Math.abs(b)).toBeLessThan(Math.abs(a) * 5)
    act(() => handle().onPanResponderRelease?.(ev(800), g(-200)))
    advance(1000)
    expect(y()).toBeCloseTo(FULL_TY, 0)
  })

  it("下へ速く弾くと、短い距離でも閉じる。離した速度のまま下へ出ていき、閉じた位置に届いてから onClose", async () => {
    await open()
    advance(1000)
    drag(handle(), [[0, 0], [8, 15], [16, 30], [24, 45]], 25)
    expect(lastSpring().toValue).toBeCloseTo(PANEL_H * 1.1)
    expect(lastSpring().velocity).toBeGreaterThan(1000)
    expect(onClose).not.toHaveBeenCalled()
    // 閉じる途中は掴めない
    expect(body().onMoveShouldSetPanResponder?.(ev(40), g(20))).toBe(false)
    expect(handle().onStartShouldSetPanResponder?.(ev(40), g(0))).toBe(false)
    let yAtClose = Number.NaN
    onClose.mockImplementation(() => {
      yAtClose = y()
    })
    let elapsed = 0
    while (onClose.mock.calls.length === 0 && elapsed < 1000) {
      advance(10)
      elapsed += 10
    }
    expect(onClose).toHaveBeenCalledTimes(1)
    // 閉じた位置（パネルの高さ）に届いた所で通知する。ばねの漸近する尾（standard で約 0.55 秒）は待たない。
    // react-native-web は DOM の書き換えが 1 フレーム遅れるので、通知の時点で読める位置は 1 フレーム前
    expect(yAtClose).toBeGreaterThan(PANEL_H * 0.95)
    expect(elapsed).toBeLessThanOrEqual(300)
    // 段の触覚は閉じるときには出さない
    expect(haptics).toEqual([])
    // 親が閉じなかった（open のまま）ので、掴んだ時点の段へ戻る（#797）
    advance(1000)
    expect(y()).toBeCloseTo(HALF_TY, 0)
  })

  it("dismissible=false は一番下の段より下で粘り、速く弾いても閉じない", async () => {
    await open({ dismissible: false })
    advance(1000)
    drag(handle(), [[0, 0], [8, 40], [16, 80], [24, 120]], 25)
    expect(y()).toBeLessThan(HALF_TY + RUBBER_BAND_PX)
    expect(y()).toBeGreaterThan(HALF_TY + 20)
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
    advance(1000)
    expect(onClose).not.toHaveBeenCalled()
  })
})

/**
 * native driver では stopAnimation の値が非同期（ブリッジ越し）に届く。react-native-web は同期なので、
 * 値を受け取ったコールバックを溜めておき、テストが好きな時点で渡す。
 */
describe("native Sheet（snap）: 掴んだ位置が遅れて届く（native driver）", () => {
  let pending: Array<() => void>
  beforeEach(() => {
    pending = []
    const stop = Animated.Value.prototype.stopAnimation
    vi.spyOn(Animated.Value.prototype, "stopAnimation").mockImplementation(function (
      this: Animated.Value,
      callback?: (value: number) => void,
    ) {
      stop.call(this, (value: number) => {
        if (callback) pending.push(() => callback(value))
      })
    })
  })
  const deliver = () => {
    const calls = pending
    pending = []
    act(() => calls.forEach((call) => call()))
  }

  it("届くまでは止めた位置のまま。届いたら、それまでの指の移動に追いつく（跳ばない）", async () => {
    await open()
    advance(60)
    const moving = y()
    drag(handle(), [[0, 0], [100, 20]], null)
    expect(y()).toBeCloseTo(moving, 0)
    deliver()
    expect(y()).toBeCloseTo(moving + 20, 0)
    act(() => handle().onPanResponderMove?.(ev(200), g(50)))
    expect(y()).toBeCloseTo(moving + 50, 0)
  })

  it("届く前に弾いて離しても、届いてから離した速度で段を選ぶ（投げが捨てられない）", async () => {
    await open()
    advance(1000)
    // 段を移る途中を作る
    drag(handle(), [[0, 0], [8, -10], [16, -20], [24, -30], [32, -40]], 33)
    advance(40)
    deliver()
    const before = springs.length
    // 途中を掴んで、値が届く前に下へ速く弾いて離す
    drag(handle(), [[100, 0], [108, 15], [116, 30], [124, 45]], 125)
    expect(springs.length).toBe(before)
    deliver()
    expect(lastSpring().toValue).toBeCloseTo(HALF_TY)
    expect(lastSpring().velocity).toBeGreaterThan(1000)
  })

  it("届く前に離して、さらに届く前にもう一度掴んでも、見えている位置から付いてくる（目標の位置へ跳ばない）", async () => {
    await open()
    advance(60)
    const moving = y()
    drag(handle(), [[0, 0], [8, 15], [16, 30]], 17)
    // 1 度目の値は届かないまま 2 度目を掴む
    pending = []
    drag(handle(), [[50, 0]], null)
    deliver()
    act(() => handle().onPanResponderMove?.(ev(60), g(10)))
    expect(y()).toBeCloseTo(moving + 10, 0)
  })

  it("値が届かなければ、掴んだ時点の段へ戻す（止まったまま残らない）", async () => {
    await open()
    advance(60)
    drag(handle(), [[0, 0], [20, 30]], 30)
    pending = []
    advance(1000)
    expect(y()).toBeCloseTo(HALF_TY, 0)
  })
})

describe("native Sheet（snap）: 視差効果を減らす設定", () => {
  beforeEach(() => {
    vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true)
  })

  it("入場は位置を動かさず、不透明度だけを Crossfade でフェードする", async () => {
    await open()
    expect(springs).toHaveLength(0)
    expect(y()).toBeCloseTo(HALF_TY)
    advance(50)
    const midway = Number(panel("opacity").style.opacity)
    expect(midway).toBeGreaterThan(0)
    expect(midway).toBeLessThan(1)
    expect(y()).toBeCloseTo(HALF_TY)
    advance(scales.motion.duration.crossfade + 100)
    expect(Number(panel("opacity").style.opacity)).toBe(1)
  })

  it("弾いて離すと、ばねを使わず行き先の段へ置く。触覚は出す", async () => {
    await open()
    advance(500)
    drag(handle(), [[0, 0], [8, -10], [16, -20], [24, -30], [32, -40]], 33)
    expect(springs).toHaveLength(0)
    expect(y()).toBeCloseTo(FULL_TY)
    expect(haptics).toEqual(["selection"])
  })

  it("下へ弾いて閉じるときは、出ていく動きを見せずにその場で onClose", async () => {
    await open()
    advance(500)
    drag(handle(), [[0, 0], [8, 15], [16, 30], [24, 45]], 25)
    expect(springs).toHaveLength(0)
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe("native Sheet（snap）: 動いている途中で視差効果を減らす設定が有効になる", () => {
  let changed: ((enabled: boolean) => void) | undefined
  beforeEach(() => {
    changed = undefined
    const add = AccessibilityInfo.addEventListener.bind(AccessibilityInfo)
    vi.spyOn(AccessibilityInfo, "addEventListener").mockImplementation(((name: string, handler: (enabled: boolean) => void) => {
      if (name === "reduceMotionChanged") changed = handler
      return add(name as never, handler as never) ?? { remove: () => {} }
    }) as never)
  })

  it("入場の途中なら、ばねを止めて初期の段に置く（滑り続けない）", async () => {
    await open()
    advance(60)
    expect(y()).toBeGreaterThan(HALF_TY + 5)
    act(() => changed?.(true))
    expect(y()).toBeCloseTo(HALF_TY, 1)
    advance(100)
    expect(y()).toBeCloseTo(HALF_TY, 1)
  })

  it("段を移る途中なら、ばねを止めて行き先の段に置く", async () => {
    await open()
    advance(1000)
    drag(handle(), [[0, 0], [8, -10], [16, -20], [24, -30], [32, -40]], 33)
    advance(40)
    expect(y()).toBeGreaterThan(FULL_TY + 5)
    act(() => changed?.(true))
    expect(y()).toBeCloseTo(FULL_TY, 1)
  })
})

/**
 * footer は段の間の移動では動かさず（作業領域の下端に固定）、パネルが一番下の段より下にあるとき
 * （入場・閉じる・閉じられないシートの端の抵抗）だけパネルと 1:1 で下がる（issue #1001）。
 * 以前は閉じる途中もパネルだけが下がり、footer が不透明のまま画面の下に残っていた。
 */
describe("native Sheet（snap）: footer", () => {
  const FOOTER = "操作を隠す"

  function sheetWithFooter(isOpen: boolean, dismissible?: boolean) {
    return (
      <ThemeProvider>
        <HapticsProvider onHaptic={(kind) => haptics.push(kind)}>
          <Sheet
            open={isOpen}
            onClose={onClose}
            title={TITLE}
            snapPoints={[0.5, 0.9]}
            dismissible={dismissible}
            footer={<Text>{FOOTER}</Text>}
          >
            {null}
          </Sheet>
        </HapticsProvider>
      </ThemeProvider>
    )
  }

  async function openWithFooter(options: { dismissible?: boolean } = {}) {
    await act(async () => {
      view.render(sheetWithFooter(false, options.dismissible))
    })
    await act(async () => {
      view.render(sheetWithFooter(true, options.dismissible))
    })
  }

  /** footer の文字の祖先で、inline style に prop を持つ最も近い要素（無ければ null） */
  function footerAncestorWith(prop: "transform" | "opacity"): HTMLElement | null {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node: Node | null
    while ((node = walker.nextNode())) if (node.nodeValue?.includes(FOOTER)) break
    if (!node) throw new Error("footer の文字が見つからない")
    let el = node.parentElement
    while (el && !el.style[prop]) el = el.parentElement
    return el
  }

  /** footer の縦のずれ（祖先に transform が無ければ 0＝動いていない） */
  function footerY(): number {
    const el = footerAncestorWith("transform")
    if (!el) return 0
    const match = /translateY\((-?[\d.e-]+)px\)/.exec(el.style.transform)
    return match ? Number(match[1]) : 0
  }

  /** footer の不透明度（祖先に opacity が無ければ 1） */
  function footerOpacity(): number {
    const el = footerAncestorWith("opacity")
    return el ? Number(el.style.opacity) : 1
  }

  it("一番下の段より下へ引くと、footer がパネルと一緒に下がる。離して閉じる途中も一緒に出ていく", async () => {
    await openWithFooter()
    advance(1000)
    expect(y()).toBeCloseTo(HALF_TY, 0)
    expect(footerY()).toBeCloseTo(0, 0)

    drag(handle(), [[0, 0], [200, 60]], null)
    expect(y()).toBeCloseTo(HALF_TY + 60, 0)
    expect(footerY()).toBeCloseTo(60, 0)

    // 下へ速く弾いて閉じる
    act(() => handle().onPanResponderMove?.(ev(208), g(80)))
    act(() => handle().onPanResponderMove?.(ev(216), g(100)))
    act(() => handle().onPanResponderRelease?.(ev(217), g(100)))
    advance(80)
    const panelBelowMin = y() - HALF_TY
    expect(panelBelowMin).toBeGreaterThan(100)
    expect(footerY()).toBeCloseTo(panelBelowMin, 0)
  })

  it("段の間の移動（一番下の段から一番上の段へ）と、一番上の段より上の端の抵抗では、footer は動かない", async () => {
    await openWithFooter()
    advance(1000)
    // footer は連動の transform を持ったうえで 0（transform が無くて 0 に見えるのではない）
    expect(footerAncestorWith("transform")).not.toBeNull()
    drag(handle(), [[0, 0], [8, -10], [16, -20], [24, -30], [32, -40]], 33)
    for (let i = 0; i < 10; i++) {
      advance(30)
      expect(footerY()).toBeCloseTo(0, 5)
    }
    advance(1000)
    expect(y()).toBeCloseTo(FULL_TY, 0)
    drag(handle(), [[0, 0], [200, -80]], null)
    expect(y()).toBeLessThan(-10)
    expect(footerY()).toBeCloseTo(0, 5)
  })

  it("入場では、footer がパネルと一緒に下から上がり、一番下の段に着いたら止まる", async () => {
    await openWithFooter()
    advance(60)
    const below = y() - HALF_TY
    expect(below).toBeGreaterThan(5)
    expect(footerY()).toBeCloseTo(below, 0)
    advance(1000)
    expect(footerY()).toBeCloseTo(0, 5)
  })

  it("閉じられないシートで一番下の段より下へ粘ったとき、footer も一緒に少し下がって戻る", async () => {
    await openWithFooter({ dismissible: false })
    advance(1000)
    drag(handle(), [[0, 0], [8, 40], [16, 80], [24, 120]], null)
    const below = y() - HALF_TY
    expect(below).toBeGreaterThan(20)
    expect(footerY()).toBeCloseTo(below, 0)
    act(() => handle().onPanResponderRelease?.(ev(25), g(120)))
    advance(1000)
    expect(footerY()).toBeCloseTo(0, 5)
  })

  describe("視差効果を減らす設定", () => {
    beforeEach(() => {
      vi.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true)
    })

    it("入場のフェードで、footer もパネルと一緒に薄い所から出る", async () => {
      await openWithFooter()
      advance(50)
      const midway = footerOpacity()
      expect(midway).toBeGreaterThan(0)
      expect(midway).toBeLessThan(1)
      expect(midway).toBeCloseTo(Number(panel("opacity").style.opacity), 5)
      expect(footerY()).toBeCloseTo(0, 5)
      advance(scales.motion.duration.crossfade + 100)
      expect(footerOpacity()).toBe(1)
    })
  })
})
