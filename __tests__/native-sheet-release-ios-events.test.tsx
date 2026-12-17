/**
 * @vitest-environment jsdom
 *
 * native Sheet（snap mode）を、iOS（RN 0.86・Fabric）の PanResponder に届く形のイベントで動かし、
 * 受付が iOS シミュレーターで測った表（2026-12-17）の 6 行を固定する。
 *
 * iOS で PanResponder に届くもの（node_modules/react-native のソースで確認）:
 * - nativeEvent は touchEventPayload（ReactCommon/react/renderer/components/view/TouchEventEmitter.cpp）。
 *   touches / changedTouches / targetTouches と、最初の changedTouch の pageX/pageY/locationX/locationY/
 *   identifier/target/timestamp を持つ。離したとき（touchEnd）は touches が空で、changedTouches に離した指。
 * - timestamp は UITouch.timestamp（起動からの秒）× 1000 の ms（React/Fabric/RCTSurfaceTouchHandler.mm の
 *   RCTHighResTimeStampFromSeconds → BaseTouch.cpp の toDOMHighResTimeStamp）。値は数千万〜数億 ms の大きな数。
 * - touchMove は同じ相手への分がまとめられ（EventQueue::enqueueEvent の isUnique）、JS は 1 フレームに
 *   最後の 1 回だけ受け取る。指を止めている間は move が来ない（位置が変わらないので UIKit が touchesMoved を出さない）。
 * - gestureState.dy は掴んだ点からの累計、vy は touchHistory の timestamp で測った px/ms。
 *
 * 時計の 2 つの形:
 * - real: 本物の iOS。timestamp は実際の時間と同じ速さで進む。
 * - slow（受付のシミュレーターで起きていたと見られる形）: timestamp の進みが実際の約 1/41.67。
 *   Apple Silicon の mach 時間の単位（1 tick = 125/3 ns）と ns の取り違えで起きる倍率で、表の 1〜5 行の
 *   結果（止めてから離しても速く動いたように扱われる）と数値が合う。指を止めていた 350ms が約 8ms に縮むので
 *   「止まっていた」と分からず、ゆっくりの動きが 40 倍の速さに見える。
 *
 * 直す前の作りでは、slow の 67pt・108pt・260pt と、real の 36pt の弾きが落ちる。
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

import { Animated, PanResponder, type PanResponderCallbacks, type PanResponderGestureState } from "react-native"
import { Sheet } from "../src/native/components/Sheet"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import { setSheetReleaseDebug, type SheetReleaseDebugInfo } from "../src/native/sheet-release-debug"

const TITLE = "申込内容"
const SCREEN = 874
const FULL_TY = 0
const HALF_TY = (0.9 - 0.5) * SCREEN
const PANEL_H = Math.round(SCREEN * 0.9)
/** UITouch.timestamp × 1000（起動から約 2 日） */
const BOOT_MS = 183_456_789.125
/** slow の時計の倍率（実際の 1ms が timestamp では 1/41.67ms） */
const SLOW_CLOCK = 3 / 125

type Clock = "real" | "slow"

let view: Mounted
let configs: PanResponderCallbacks[]
let springs: Array<{ toValue: number; velocity?: number }>
let releases: SheetReleaseDebugInfo[]
let onClose: ReturnType<typeof vi.fn>

beforeEach(() => {
  configs = []
  springs = []
  releases = []
  onClose = vi.fn()
  const create = PanResponder.create.bind(PanResponder)
  vi.spyOn(PanResponder, "create").mockImplementation((config) => {
    configs.push(config)
    return create(config)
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

function sheet(isOpen: boolean, initialSnap: number) {
  return (
    <ThemeProvider>
      <Sheet open={isOpen} onClose={onClose} title={TITLE} snapPoints={[0.5, 0.9]} initialSnap={initialSnap}>
        {null}
      </Sheet>
    </ThemeProvider>
  )
}

async function openAt(initialSnap: number) {
  await act(async () => {
    view.render(sheet(false, initialSnap))
  })
  await act(async () => {
    view.render(sheet(true, initialSnap))
  })
  advance(1000)
}

const handle = () => configs[configs.length - 1]
const lastSpring = () => springs[springs.length - 1]

/** iOS の touchEventPayload と同じ形 */
function iosEvent(pageY: number, timestamp: number, phase: "start" | "move" | "end") {
  const touch = {
    identifier: 1,
    target: 1234,
    pageX: 201,
    pageY,
    locationX: 201,
    locationY: 22,
    screenX: 201,
    screenY: pageY,
    force: 0,
    timestamp,
  }
  return {
    nativeEvent: {
      ...touch,
      touches: phase === "end" ? [] : [touch],
      changedTouches: [touch],
      targetTouches: phase === "end" ? [] : [touch],
    },
  } as never
}

/**
 * ハンドルを掴んで動かし、止めて、離す。時間は偽のタイマーで実際に進める（JS が受け取る時刻も進む）。
 * @param segments [かける時間 ms, 動かす量 pt] を順に。frameMs ごとに 1 回 move が届く（まとめられた後の 1 回）
 * @param holdMs 最後の move から離すまで指を止めている時間（この間 move は来ない）
 */
function iosDrag(clock: Clock, segments: Array<[number, number]>, holdMs: number, frameMs = 16) {
  const target = handle()
  const y0 = 120
  let real = 0
  const stamp = () => BOOT_MS + (clock === "real" ? real : real * SLOW_CLOCK)
  const gesture = { dx: 0, dy: 0, vx: 0, vy: 0, x0: 201, y0, moveX: 201, moveY: y0, numberActiveTouches: 1, stateID: 1 }
  let lastStamp = stamp()
  act(() => target.onPanResponderGrant?.(iosEvent(y0, stamp(), "start"), { ...gesture } as PanResponderGestureState))
  let dy = 0
  for (const [duration, distance] of segments) {
    const frames = Math.max(1, Math.round(duration / frameMs))
    for (let i = 0; i < frames; i += 1) {
      vi.advanceTimersByTime(duration / frames)
      real += duration / frames
      const next = dy + distance / frames
      const t = stamp()
      gesture.vy = (next - dy) / Math.max(t - lastStamp, 1e-6)
      dy = next
      lastStamp = t
      gesture.dy = dy
      gesture.moveY = y0 + dy
      act(() => target.onPanResponderMove?.(iosEvent(y0 + dy, t, "move"), { ...gesture } as PanResponderGestureState))
    }
  }
  vi.advanceTimersByTime(holdMs)
  real += holdMs
  act(() => target.onPanResponderRelease?.(iosEvent(y0 + dy, stamp(), "end"), { ...gesture, numberActiveTouches: 0 } as PanResponderGestureState))
}

/** 離した後に向かった先: 段の translateY か close（閉じるときは閉じた位置の 1 割先を目標にしたばね） */
function settledTo(): number | "close" {
  const target = lastSpring().toValue
  return target > PANEL_H ? "close" : target
}

describe("iOS の形のイベントで、表の 6 行（受付のシミュレーター実測 2026-12-17）", () => {
  describe.each<Clock>(["real", "slow"])("時計: %s", (clock) => {
    it("0.9 から下へ約 33pt をゆっくり動かし、止めてから離すと 0.9 に戻る", async () => {
      await openAt(0.9)
      iosDrag(clock, [[900, 31], [150, 2]], 350)
      expect(settledTo()).toBeCloseTo(FULL_TY)
      expect(releases.at(-1)?.velocity).toBe(0)
    })

    it("0.9 から下へ約 67pt をとてもゆっくり動かし、止めてから離すと 0.9 に戻る（0.5 へ行かない）", async () => {
      await openAt(0.9)
      iosDrag(clock, [[900, 64], [150, 3]], 350)
      expect(settledTo()).toBeCloseTo(FULL_TY)
      expect(releases.at(-1)?.velocity).toBe(0)
    })

    it("0.9 から下へ約 150pt をゆっくり動かし、止めてから離すと、近い方の 0.9 に戻る", async () => {
      await openAt(0.9)
      iosDrag(clock, [[1200, 147], [150, 3]], 350)
      expect(settledTo()).toBeCloseTo(FULL_TY)
    })

    it("0.9 から下へ約 260pt をゆっくり動かし、止めてから離すと 0.5 へ行く（閉じない）", async () => {
      await openAt(0.9)
      iosDrag(clock, [[1500, 257], [150, 3]], 350)
      expect(settledTo()).toBeCloseTo(HALF_TY)
      expect(onClose).not.toHaveBeenCalled()
    })

    it("0.5 から下へ約 108pt をゆっくり動かし、止めてから離すと 0.5 に戻る（閉じない）", async () => {
      await openAt(0.5)
      iosDrag(clock, [[1000, 105], [150, 3]], 350)
      expect(settledTo()).toBeCloseTo(HALF_TY)
      advance(1000)
      expect(onClose).not.toHaveBeenCalled()
    })

    it("0.9 から下へ約 36pt を 0.07 秒で素早く弾くと 0.5 へ行く", async () => {
      await openAt(0.9)
      // iPhone 17 Pro は 120Hz。離したのは最後の move の 2ms 後
      iosDrag(clock, [[70, 36]], 2, 8)
      expect(settledTo()).toBeCloseTo(HALF_TY)
      expect(releases.at(-1)?.flick).toBe(true)
    })
  })

  it("閉じるのは、止めてから離した位置が一番下の段の半分より下のとき（0.5 から 300pt 下 = 上端が約 656pt より下）", async () => {
    await openAt(0.5)
    // 一番下の段の半分（比率 0.25）の線は translateY = (0.9 - 0.25) × 874 ≈ 568
    iosDrag("real", [[1500, 200], [150, 3]], 350)
    expect(settledTo()).toBeCloseTo(HALF_TY)
    advance(1000)
    iosDrag("real", [[1500, 230], [150, 3]], 350)
    expect(settledTo()).toBe("close")
    expect(lastSpring().toValue).toBeCloseTo(PANEL_H * 1.1)
  })

  it("0.5 から下へ素早く弾くと閉じる（一番下の段より下で下へ弾いた）", async () => {
    await openAt(0.5)
    iosDrag("real", [[70, 30]], 2, 8)
    expect(settledTo()).toBe("close")
  })

  it("0.9 から速く降ろして、0.5 をわずかに越えた所で離しても閉じない（0.5 に止まる）", async () => {
    await openAt(0.9)
    iosDrag("real", [[300, 356]], 2)
    expect(settledTo()).toBeCloseTo(HALF_TY)
  })

  it("0.5 から上へ素早く弾くと 0.9 へ行く", async () => {
    await openAt(0.5)
    iosDrag("real", [[70, -36]], 2, 8)
    expect(settledTo()).toBeCloseTo(FULL_TY)
  })

  it("離したときの判断に、2 つの時計の測定値が入る（-debugSheet の表示の元）", async () => {
    await openAt(0.9)
    iosDrag("slow", [[900, 64], [150, 3]], 350)
    const info = releases.at(-1)!
    expect(info.clock).toBe("received")
    expect(info.receivedSpan).toBeCloseTo(1400, 0)
    expect(info.eventSpan).toBeCloseTo(1400 * SLOW_CLOCK, 1)
    // タッチの時計のままだと、止めてから離したのに速く動いていたように見える
    expect(info.eventVelocity).toBeGreaterThan(1000)
    expect(info.fromSnap).toBe(0.9)
    expect(info.projectedSnap).toBeCloseTo(0.9 - info.releasedTY / SCREEN, 5)
  })
})
