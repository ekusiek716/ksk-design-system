import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import {
  CLOSE_PROJECTION_RATIO,
  DRAG_THRESHOLD,
  SCROLL_CAPTURE_MIN_DY,
  SCROLL_TOP_EPSILON,
  contentFitsViewport,
  isScrollAtTop,
  RUBBER_BAND_PX,
  dragMaxTranslateY,
  resolveDragTranslateY,
  resolveGrabStartTranslateY,
  resolveRejectedClose,
  resolveRelease,
  shouldCaptureDrag,
  shouldStartHandleDrag,
  snapToTranslateY,
  type SnapGestureConfig,
  chooseReleaseVelocity,
  isEventClockTrusted,
  shouldLockContentScroll,
  captureDragRefusal,
  canHandOffBouncePull,
  canStartBouncePull,
  estimateFingerFromBounce,
  fingerYAtScrollTop,
} from "../src/native/sheet-snap-gesture"
import { decelerationRates, projectPosition } from "../src/lib/motion"

const H = 800
const POINTS = [0.55, 0.92]
const config = (overrides: Partial<SnapGestureConfig> = {}): SnapGestureConfig => ({
  points: POINTS,
  minSnap: POINTS[0],
  maxSnap: POINTS[1],
  panelH: Math.round(H * POINTS[1]),
  H,
  dismissible: true,
  ...overrides,
})

describe("shouldCaptureDrag", () => {
  const base = { active: 0.55, maxSnap: 0.92, scrollTop: 0, phase: "idle" as const }

  it("動いている途中（入場・段の移動）でも受け取る（掴み直し）", () => {
    expect(shouldCaptureDrag(40, { ...base, phase: "moving" })).toBe(true)
    expect(shouldCaptureDrag(-40, { ...base, phase: "moving" })).toBe(true)
  })

  it("閉じる途中は受け取らない（閉じ通知の後で開き直す経路を作らない）", () => {
    expect(shouldCaptureDrag(40, { ...base, phase: "closing" })).toBe(false)
    expect(shouldCaptureDrag(-40, { ...base, phase: "closing" })).toBe(false)
  })

  it("微小な縦移動は受け取らない", () => {
    expect(shouldCaptureDrag(DRAG_THRESHOLD - 1, base)).toBe(false)
    expect(shouldCaptureDrag(-(DRAG_THRESHOLD - 1), base)).toBe(false)
    expect(shouldCaptureDrag(DRAG_THRESHOLD, base)).toBe(true)
  })

  it("FULL ではコンテンツ先頭からの下方向のみ受け取る（FULL へ動いている途中も同じ）", () => {
    for (const phase of ["idle", "moving"] as const) {
      const atFull = { ...base, active: 0.92, phase }
      expect(shouldCaptureDrag(40, atFull)).toBe(true)
      expect(shouldCaptureDrag(-40, atFull)).toBe(false)
      expect(shouldCaptureDrag(40, { ...atFull, scrollTop: 120 })).toBe(false)
    }
  })

  it("FULL 以外では上下どちらも受け取る", () => {
    expect(shouldCaptureDrag(40, { ...base, scrollTop: 120 })).toBe(true)
    expect(shouldCaptureDrag(-40, base)).toBe(true)
  })

  it("横向き（|dx| >= |dy|）は、どの段でも中身に任せる", () => {
    for (const active of [0.55, 0.92]) {
      expect(shouldCaptureDrag(20, { ...base, active, dx: 30 })).toBe(false)
      expect(shouldCaptureDrag(20, { ...base, active, dx: -20 })).toBe(false)
      expect(shouldCaptureDrag(20, { ...base, active, dx: 19 })).toBe(true)
    }
  })

  it("FULL の一番上は誤差 SCROLL_TOP_EPSILON（1pt）まで。バウンス中の負の値も一番上", () => {
    const atFull = { ...base, active: 0.92 }
    expect(SCROLL_TOP_EPSILON).toBe(1)
    expect(shouldCaptureDrag(40, { ...atFull, scrollTop: 0.33 })).toBe(true)
    expect(shouldCaptureDrag(40, { ...atFull, scrollTop: 1 })).toBe(true)
    expect(shouldCaptureDrag(40, { ...atFull, scrollTop: 1.5 })).toBe(false)
    expect(shouldCaptureDrag(40, { ...atFull, scrollTop: -12 })).toBe(true)
    expect(isScrollAtTop(1)).toBe(true)
    expect(isScrollAtTop(1.01)).toBe(false)
  })

  it("FULL でも、中身が収まっていてスクロールしないなら上下とも受け取る", () => {
    const atFull = { ...base, active: 0.92, contentFits: true }
    expect(shouldCaptureDrag(40, atFull)).toBe(true)
    expect(shouldCaptureDrag(-40, atFull)).toBe(true)
    expect(shouldCaptureDrag(-40, { ...atFull, contentFits: false })).toBe(false)
  })

  it("スクロールが始まった時点の判定（最小の縦移動 SCROLL_CAPTURE_MIN_DY）でも、向き・横・一番上の決まりは同じ", () => {
    const atFull = { ...base, active: 0.92 }
    expect(shouldCaptureDrag(2, atFull, SCROLL_CAPTURE_MIN_DY)).toBe(true)
    expect(shouldCaptureDrag(2, atFull)).toBe(false)
    expect(shouldCaptureDrag(-2, atFull, SCROLL_CAPTURE_MIN_DY)).toBe(false)
    expect(shouldCaptureDrag(2, { ...atFull, dx: 3 }, SCROLL_CAPTURE_MIN_DY)).toBe(false)
    expect(shouldCaptureDrag(2, { ...atFull, scrollTop: 40 }, SCROLL_CAPTURE_MIN_DY)).toBe(false)
    expect(shouldCaptureDrag(0.5, atFull, SCROLL_CAPTURE_MIN_DY)).toBe(false)
    expect(shouldCaptureDrag(0, base, 0)).toBe(false)
  })
})

describe("contentFitsViewport（中身が収まっていてスクロールしないか）", () => {
  it("中身の高さが見えている高さ + 1pt 以内なら収まっている", () => {
    expect(contentFitsViewport(400, 500)).toBe(true)
    expect(contentFitsViewport(501, 500)).toBe(true)
    expect(contentFitsViewport(502, 500)).toBe(false)
  })
  it("どちらかがまだ測れていない（0 以下）ときは収まっていないとみなす（スクロールを奪わない）", () => {
    expect(contentFitsViewport(0, 500)).toBe(false)
    expect(contentFitsViewport(400, 0)).toBe(false)
    expect(contentFitsViewport(Number.NaN, 500)).toBe(false)
  })
})

describe("resolveDragTranslateY（端の抵抗）", () => {
  it("範囲の中は指に 1:1", () => {
    const c = config()
    expect(resolveDragTranslateY(100, 50, c)).toBe(150)
    expect(resolveDragTranslateY(296, -296, c)).toBe(0)
  })

  it("一番上の段より上は、引くほど重くなる（壁にしない・RUBBER_BAND_PX を超えない）", () => {
    const c = config()
    const a = resolveDragTranslateY(0, -20, c)
    const b = resolveDragTranslateY(0, -100, c)
    const far = resolveDragTranslateY(0, -10_000, c)
    // 越えた直後は指の約 0.55 倍で付いてくる（以前は 4px で止まっていた）
    expect(a).toBeLessThan(-8)
    expect(a).toBeGreaterThan(-20)
    expect(b).toBeLessThan(a)
    // 越えた分の 2 倍を引いても 2 倍は動かない（だんだん重くなる）
    expect(Math.abs(b) / 100).toBeLessThan(Math.abs(a) / 20)
    expect(far).toBeGreaterThan(-RUBBER_BAND_PX)
  })

  it("dismissible なら閉じた位置まで 1:1 で引ける", () => {
    const c = config()
    expect(resolveDragTranslateY(0, 300, c)).toBe(300)
    expect(resolveDragTranslateY(0, c.panelH, c)).toBe(c.panelH)
    expect(resolveDragTranslateY(0, c.panelH + 400, c)).toBeLessThan(c.panelH + RUBBER_BAND_PX)
  })

  it("dismissible=false は一番下の段より下で粘る", () => {
    const c = config({ dismissible: false })
    const minTY = snapToTranslateY(c.minSnap, c)
    expect(dragMaxTranslateY(c)).toBeCloseTo(minTY)
    const pulled = resolveDragTranslateY(0, minTY + 60, c)
    expect(pulled).toBeGreaterThan(minTY)
    expect(pulled).toBeLessThan(minTY + 60)
    expect(resolveDragTranslateY(0, minTY + 10_000, c)).toBeLessThan(minTY + RUBBER_BAND_PX)
  })
})

describe("resolveGrabStartTranslateY（越えた位置で掴み直す）", () => {
  it("範囲の中ならそのまま", () => {
    expect(resolveGrabStartTranslateY(123, config())).toBe(123)
  })

  it("越えた位置で掴むと、抵抗を掛ける前の位置を起点にする（もう一度抵抗が掛かって跳ばない）", () => {
    const c = config()
    const displayed = resolveDragTranslateY(0, -80, c)
    const start = resolveGrabStartTranslateY(displayed, c)
    expect(start).toBeCloseTo(-80)
    // 起点から動かさなければ、画面の位置は掴んだ位置のまま
    expect(resolveDragTranslateY(start, 0, c)).toBeCloseTo(displayed)
  })
})

describe("resolveRelease（離した速度から着地を予測）", () => {
  const c = config()
  const minTY = snapToTranslateY(c.minSnap, c)

  it("止めてから離すと（速度 0）、離した位置に一番近い段", () => {
    expect(resolveRelease(minTY + 10, 0, c)).toEqual({ kind: "snap", snap: c.minSnap })
    expect(resolveRelease(minTY - 40, 0, c)).toEqual({ kind: "snap", snap: c.minSnap })
    expect(resolveRelease(100, 0, c)).toEqual({ kind: "snap", snap: c.maxSnap })
  })

  it("同じ 40px でも、上へ速く弾くと次の段へ行く（以前の ±20px の固定しきい値ではない）", () => {
    expect(resolveRelease(minTY - 40, -1500, c)).toEqual({ kind: "snap", snap: c.maxSnap })
    expect(resolveRelease(minTY - 40, -100, c)).toEqual({ kind: "snap", snap: c.minSnap })
  })

  it("FULL から下へ速く弾くと下の段へ、ゆっくりなら FULL に戻る", () => {
    expect(resolveRelease(30, 2000, c)).toEqual({ kind: "snap", snap: c.minSnap })
    expect(resolveRelease(30, 0, c)).toEqual({ kind: "snap", snap: c.maxSnap })
  })

  it("予測が一番下の段の半分を下回ったら閉じる（速く弾けば短い距離でも閉じる）", () => {
    const closeTY = (c.maxSnap - c.minSnap * CLOSE_PROJECTION_RATIO) * H
    expect(resolveRelease(closeTY + 1, 0, c)).toEqual({ kind: "close" })
    expect(resolveRelease(closeTY - 1, 0, c)).toEqual({ kind: "snap", snap: c.minSnap })
    // 一番下の段から 30px しか動かしていなくても、下へ速く弾けば閉じる
    expect(projectPosition(minTY + 30, 2500, decelerationRates.fast)).toBeGreaterThan(closeTY)
    expect(resolveRelease(minTY + 30, 2500, c)).toEqual({ kind: "close" })
  })

  it("dismissible=false では下へどれだけ速く弾いても閉じず、一番下の段へ", () => {
    const nd = config({ dismissible: false })
    expect(resolveRelease(minTY + 60, 5000, nd)).toEqual({ kind: "snap", snap: nd.minSnap })
    expect(resolveRelease(0, 5000, nd)).toEqual({ kind: "snap", snap: nd.minSnap })
  })

  it("一番上の段より上（端の抵抗）で離すと FULL に戻る", () => {
    expect(resolveRelease(-40, -800, c)).toEqual({ kind: "snap", snap: c.maxSnap })
  })

  it("3 点 snap: 遅い離しは近い段、速い弾きは段を飛ばせる", () => {
    const three = config({ points: [0.4, 0.65, 0.92], minSnap: 0.4 })
    const mid = snapToTranslateY(0.65, three)
    expect(resolveRelease(mid + 10, 0, three)).toEqual({ kind: "snap", snap: 0.65 })
    expect(resolveRelease(mid - 30, -800, three)).toEqual({ kind: "snap", snap: 0.92 })
    expect(resolveRelease(snapToTranslateY(0.4, three), -4000, three)).toEqual({ kind: "snap", snap: 0.92 })
  })
})

describe("dedicated handle capture", () => {
  it("captures touch before move, regardless of body scroll position", () => {
    expect(shouldCaptureDrag(0, { active: .92, maxSnap: .92, scrollTop: 120, phase: "idle" })).toBe(false)
    expect(shouldStartHandleDrag("idle", false)).toBe(true)
  })
  it("動いている途中でも掴める。閉じる途中・キーボードで縮んだ作業領域では掴まない", () => {
    expect(shouldStartHandleDrag("moving", false)).toBe(true)
    expect(shouldStartHandleDrag("closing", false)).toBe(false)
    expect(shouldStartHandleDrag("idle", true)).toBe(false)
  })
})

// #797: スワイプで閉じたのに親が open を false にしなかった（未保存の確認など）とき、
// パネルが画面外に残り、透明な Modal が画面全体のタッチを吸い続けた。
describe("resolveRejectedClose (#797)", () => {
  it("onClose の後も open が true のままなら、ドラッグ開始時の snap へ戻す", () => {
    expect(resolveRejectedClose(true, 0.55)).toBe(0.55)
    expect(resolveRejectedClose(true, 0.92)).toBe(0.92)
  })

  it("親が open を false にしたら戻さない（通常の退場）", () => {
    expect(resolveRejectedClose(false, 0.55)).toBeNull()
  })
})

describe("native Sheet snap mode — 閉じ要求の拒否からの復帰 (#797)", () => {
  const source = readFileSync("src/native/components/Sheet.tsx", "utf8")
  const closeBranch = source.slice(
    source.indexOf('if (action.kind === "close")'),
    source.indexOf("moveTo(action.snap)"),
  )

  it("close 分岐は onClose の後に open を確かめ、残っていれば snap へ戻す", () => {
    expect(closeBranch).toContain("config.onClose()")
    expect(closeBranch).toContain("resolveRejectedClose(openRef.current, startActive)")
    expect(closeBranch.indexOf("config.onClose()")).toBeLessThan(
      closeBranch.indexOf("resolveRejectedClose("),
    )
    expect(closeBranch).toMatch(/if \(snap !== null\) moveTo\(snap\)/)
  })

  it("復帰 timer は open の変化と unmount で解除する", () => {
    expect(source).toContain("clearTimeout(rejectedCloseTimerRef.current)")
    expect(source.match(/clearTimeout\(rejectedCloseTimerRef\.current\)/g)?.length).toBeGreaterThanOrEqual(3)
  })
})

describe("isEventClockTrusted / chooseReleaseVelocity（タッチの時計の食い違い）", () => {
  it("本物の iOS のように 2 つの時計が同じ速さなら、タッチの時計を使う（JS の遅れによる揺れは許す）", () => {
    expect(isEventClockTrusted(1400, 1400)).toBe(true)
    expect(isEventClockTrusted(1400, 1450)).toBe(true)
    expect(isEventClockTrusted(70, 30)).toBe(true)
    expect(chooseReleaseVelocity({ velocity: 0, span: 1400 }, { velocity: 3, span: 1420 })).toEqual({ velocity: 0, clock: "event" })
  })
  it("短すぎるドラッグ（受け取った時計で 30ms 未満）は判断しない", () => {
    expect(isEventClockTrusted(0.5, 20)).toBe(true)
    expect(isEventClockTrusted(0, 0)).toBe(true)
  })
  it("タッチの時計の進みが実際の約 1/40（受付のシミュレーター）なら、受け取った時計を使う", () => {
    expect(isEventClockTrusted(1400 * (3 / 125), 1400)).toBe(false)
    expect(isEventClockTrusted(72 * (3 / 125), 72)).toBe(false)
    expect(chooseReleaseVelocity({ velocity: 2400, span: 34 }, { velocity: 0, span: 1400 })).toEqual({ velocity: 0, clock: "received" })
  })
  it("JS が詰まって受け取った時計だけが数倍に伸びても、タッチの時計を使う（受け取りがまとまった速度を使わない）", () => {
    // 60ms の弾きの途中で JS が 190ms 止まり、move がまとめて届いた
    expect(isEventClockTrusted(60, 250)).toBe(true)
    expect(isEventClockTrusted(400, 1400)).toBe(true)
    expect(chooseReleaseVelocity({ velocity: 600, span: 60 }, { velocity: 10000, span: 250 })).toEqual({ velocity: 600, clock: "event" })
  })
  it("10 倍以上ずれたら（遅すぎても速すぎても）信用しない", () => {
    expect(isEventClockTrusted(140, 1400)).toBe(false)
    expect(isEventClockTrusted(14000, 1400)).toBe(false)
    expect(isEventClockTrusted(Number.NaN, 1400)).toBe(false)
  })
})

describe("shouldLockContentScroll（低い段で中身のスクロールを止めるか。iOS の prefersScrollingExpandsWhenScrolledToEdge）", () => {
  const base = { allowed: true, active: 0.5, maxSnap: 0.9, scrollTop: 0, scrolling: false, keyboardReducedViewport: false }
  it("低い段で中身が一番上に止まっているときだけ止める（1pt 以内の端数は一番上）", () => {
    expect(shouldLockContentScroll(base)).toBe(true)
    expect(shouldLockContentScroll({ ...base, scrollTop: 0.33 })).toBe(true)
    expect(shouldLockContentScroll({ ...base, scrollTop: -0.33 })).toBe(true)
  })
  it("一番上の段・中身がスクロールの途中（バウンスの負の値も）・ドラッグや慣性の途中・キーボード・止めてよくない環境では止めない", () => {
    expect(shouldLockContentScroll({ ...base, active: 0.9 })).toBe(false)
    expect(shouldLockContentScroll({ ...base, scrollTop: 120 })).toBe(false)
    expect(shouldLockContentScroll({ ...base, scrollTop: -12 })).toBe(false)
    expect(shouldLockContentScroll({ ...base, scrolling: true })).toBe(false)
    expect(shouldLockContentScroll({ ...base, keyboardReducedViewport: true })).toBe(false)
    expect(shouldLockContentScroll({ ...base, allowed: false })).toBe(false)
  })
})

describe("captureDragRefusal（本文が掴まない理由。-debugSheet の表示用。shouldCaptureDrag と同じ決まり）", () => {
  const base = { active: 0.55, maxSnap: 0.92, scrollTop: 0, phase: "idle" as const }
  it("受け取るときは null、受け取らないときは理由", () => {
    expect(captureDragRefusal(-40, base)).toBeNull()
    expect(captureDragRefusal(40, { ...base, phase: "closing" })).toBe("closing")
    expect(captureDragRefusal(DRAG_THRESHOLD - 1, base)).toBe("threshold")
    expect(captureDragRefusal(0, base)).toBe("threshold")
    expect(captureDragRefusal(20, { ...base, dx: 30 })).toBe("horizontal")
    expect(captureDragRefusal(-40, { ...base, active: 0.92 })).toBe("direction")
    expect(captureDragRefusal(40, { ...base, active: 0.92, scrollTop: 120 })).toBe("direction")
    expect(captureDragRefusal(40, { ...base, active: 0.92 })).toBeNull()
  })
  it("指の量が読めない（NaN）ときは受け取らない", () => {
    expect(captureDragRefusal(Number.NaN, base)).toBe("threshold")
    expect(shouldCaptureDrag(Number.NaN, base)).toBe(false)
  })
})

describe("中身がスクロールした状態から下へ引いたときの引き継ぎ（canHandOffBouncePull / fingerYAtScrollTop）", () => {
  const base = { phase: "idle" as const, keyboardReducedViewport: false, held: false }
  it("位置以外の決まりは canStartBouncePull と同じ（閉じる途中・キーボード・ほかの持ち主では引き継がない）", () => {
    expect(canHandOffBouncePull(base)).toBe(true)
    expect(canHandOffBouncePull({ ...base, phase: "closing" })).toBe(false)
    expect(canHandOffBouncePull({ ...base, keyboardReducedViewport: true })).toBe(false)
    expect(canHandOffBouncePull({ ...base, held: true })).toBe(false)
    // 始まりで引き継げるのは一番上（1pt 以内）だけ
    expect(canStartBouncePull({ ...base, offsetY: SCROLL_TOP_EPSILON })).toBe(true)
    expect(canStartBouncePull({ ...base, offsetY: 2 })).toBe(false)
  })
  it("一番上に着く指の位置: まだ正なら残りの分だけ先、負（バウンス）なら越えた分の指の量だけ手前", () => {
    expect(fingerYAtScrollTop(405, 3, 600)).toBe(408)
    expect(fingerYAtScrollTop(408, 0, 600)).toBe(408)
    expect(fingerYAtScrollTop(420, -5, 600)).toBeCloseTo(420 - estimateFingerFromBounce(5, 600), 6)
  })
})
