/**
 * issue #1094: native の重ねる画面の「開き終わった」「閉じ終わった」を、1 回開いて閉じるたびに 1 回ずつ知らせる
 * 状態機械（createModalTransitionTracker）。React・RN に依存しないので、時計だけで決まりを固定する。
 *
 * 決まり（RN 0.86・react-native-web 0.21 のソースで確かめたもの。詳しくは src/native/modal-transition-events.ts）:
 * - iOS・Web: 閉じ終わりは RN の Modal の onDismiss。来なければ上限 1000ms
 * - Android: onDismiss が無い。フェード 200ms 後、"none"・視差効果を減らす設定では次の tick
 * - 開き終わりは onShow（Android のフェードはその 200ms 後）。来なければ上限（Dialog は 1000ms）で shown=false
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// 状態機械は RN を使わない（同じファイルのフックが Platform を読むだけ）。RN 本体は Flow で読めないので差し替える
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }))

import {
  ANDROID_MODAL_FADE_DURATION,
  MODAL_DISMISS_FALLBACK_DELAY,
  MODAL_SHOW_FALLBACK_DELAY,
  createModalTransitionTracker,
  type ModalAnimationType,
  type ModalTransitionTiming,
} from "../src/native/modal-transition-events"

type Log = string[]

function setup(
  timing: Partial<ModalTransitionTiming> & { platform: string },
  log: Log = [],
) {
  const current: ModalTransitionTiming = {
    animationType: "fade",
    reduceMotion: false,
    openFallbackDelay: MODAL_SHOW_FALLBACK_DELAY,
    ...timing,
  }
  const callbacks = {
    onOpenComplete: (e: { shown: boolean }) => log.push(e.shown ? "open" : "open(fallback)"),
    onCloseComplete: () => log.push("close"),
  }
  const tracker = createModalTransitionTracker(() => callbacks, () => current)
  tracker.attach()
  return { tracker, log, timing: current, callbacks }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe("iOS・Web: onShow / onDismiss で知らせる", () => {
  it.each(["ios", "web"])("%s: 開いて onShow → open 1 回、閉じて onDismiss → close 1 回", (platform) => {
    const { tracker, log } = setup({ platform })
    tracker.setOpen(true)
    expect(log).toEqual([])
    tracker.handleShow()
    tracker.handleShow()
    expect(log).toEqual(["open"])
    tracker.setOpen(false)
    vi.advanceTimersByTime(MODAL_DISMISS_FALLBACK_DELAY - 1)
    expect(log).toEqual(["open"])
    tracker.handleDismiss()
    tracker.handleDismiss()
    vi.advanceTimersByTime(10_000)
    expect(log).toEqual(["open", "close"])
    expect(vi.getTimerCount()).toBe(0)
  })

  it("iOS が出すのを断った（onShow も onDismiss も来ない）: 上限で open(fallback)・close を 1 回ずつ", () => {
    const { tracker, log } = setup({ platform: "ios" })
    tracker.setOpen(true)
    vi.advanceTimersByTime(MODAL_SHOW_FALLBACK_DELAY - 1)
    expect(log).toEqual([])
    vi.advanceTimersByTime(1)
    expect(log).toEqual(["open(fallback)"])
    // 遅れて届いた onShow は 2 回目にしない
    tracker.handleShow()
    tracker.setOpen(false)
    vi.advanceTimersByTime(MODAL_DISMISS_FALLBACK_DELAY - 1)
    expect(log).toEqual(["open(fallback)"])
    vi.advanceTimersByTime(1)
    expect(log).toEqual(["open(fallback)", "close"])
    // 上限の後に届いた onDismiss は 2 回目にしない
    tracker.handleDismiss()
    expect(log).toEqual(["open(fallback)", "close"])
  })

  it("openFallbackDelay: null（Sheet。入場の保険が settleOpen を呼ぶ）は、開き終わりを自分では知らせない", () => {
    const { tracker, log } = setup({ platform: "ios", animationType: "none", openFallbackDelay: null })
    tracker.setOpen(true)
    vi.advanceTimersByTime(10_000)
    expect(log).toEqual([])
    tracker.settleOpen(false)
    expect(log).toEqual(["open(fallback)"])
  })
})

describe("Android: onDismiss が無いので、閉じる動きの目安の時間で知らせる", () => {
  it("fade: onShow の 200ms 後に open、閉じて 200ms 後に close", () => {
    const { tracker, log } = setup({ platform: "android" })
    tracker.setOpen(true)
    tracker.handleShow()
    vi.advanceTimersByTime(ANDROID_MODAL_FADE_DURATION - 1)
    expect(log).toEqual([])
    vi.advanceTimersByTime(1)
    expect(log).toEqual(["open"])
    tracker.setOpen(false)
    vi.advanceTimersByTime(ANDROID_MODAL_FADE_DURATION - 1)
    expect(log).toEqual(["open"])
    vi.advanceTimersByTime(1)
    expect(log).toEqual(["open", "close"])
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each<[string, ModalAnimationType, boolean]>([
    ["none（Sheet。すぐ消える）", "none", false],
    ["fade + 視差効果を減らす設定（窓の動きも止まる）", "fade", true],
  ])("%s: onShow ですぐ open、閉じたら次の tick で close（同期では呼ばない）", (_label, animationType, reduceMotion) => {
    const { tracker, log } = setup({ platform: "android", animationType, reduceMotion })
    tracker.setOpen(true)
    tracker.handleShow()
    expect(log).toEqual(["open"])
    tracker.setOpen(false)
    expect(log).toEqual(["open"])
    vi.advanceTimersByTime(0)
    expect(log).toEqual(["open", "close"])
  })

  it("fade で onShow が来なければ上限で open(fallback)", () => {
    const { tracker, log } = setup({ platform: "android" })
    tracker.setOpen(true)
    vi.advanceTimersByTime(MODAL_SHOW_FALLBACK_DELAY)
    expect(log).toEqual(["open(fallback)"])
  })

  it("開いている間に視差効果を減らす設定が変わったら、閉じるときの今の設定で決める", () => {
    const { tracker, log, timing } = setup({ platform: "android" })
    tracker.setOpen(true)
    tracker.handleShow()
    vi.advanceTimersByTime(ANDROID_MODAL_FADE_DURATION)
    timing.reduceMotion = true
    tracker.setOpen(false)
    vi.advanceTimersByTime(0)
    expect(log).toEqual(["open", "close"])
  })
})

describe.each(["ios", "android", "web"])("%s: 途中の切り替え・連打でも数が合う", (platform) => {
  const drain = () => vi.advanceTimersByTime(10_000)

  it("開いている途中で閉じた: open は知らせず close だけ 1 回。遅れて届いた onShow は捨てる", () => {
    const { tracker, log } = setup({ platform })
    tracker.setOpen(true)
    tracker.setOpen(false)
    tracker.handleShow()
    tracker.handleDismiss()
    drain()
    expect(log).toEqual(["close"])
  })

  it("Android の onShow の後のフェード中に閉じた: open は知らせない", () => {
    const { tracker, log } = setup({ platform })
    tracker.setOpen(true)
    tracker.handleShow()
    tracker.setOpen(false)
    tracker.handleDismiss()
    drain()
    // iOS・Web は onShow で開き終わっている。Android はフェードの途中なので開き終わっていない
    expect(log).toEqual(platform === "android" ? ["close"] : ["open", "close"])
  })

  it("閉じている途中で開いた: 開く前に前の close を 1 回。前の回の遅れた onDismiss は捨てる", () => {
    const { tracker, log } = setup({ platform })
    tracker.setOpen(true)
    tracker.handleShow()
    drain()
    tracker.setOpen(false)
    tracker.setOpen(true)
    expect(log).toEqual(["open", "close"])
    tracker.handleDismiss() // 前の回の閉じ終わり（開いている今は無関係）
    tracker.handleShow()
    drain()
    expect(log).toEqual(["open", "close", "open"])
    tracker.setOpen(false)
    tracker.handleDismiss()
    drain()
    expect(log).toEqual(["open", "close", "open", "close"])
  })

  it("連打（開く・閉じるを 5 往復、知らせは遅れて混ざる）: close は 5 回、順は必ず open → close", () => {
    const { tracker, log } = setup({ platform })
    for (let i = 0; i < 5; i += 1) {
      tracker.setOpen(true)
      if (i % 2 === 0) tracker.handleShow()
      vi.advanceTimersByTime(50)
      tracker.setOpen(false)
      if (i % 3 === 0) tracker.handleDismiss()
      vi.advanceTimersByTime(30)
    }
    tracker.handleShow()
    tracker.handleDismiss()
    drain()
    expect(log.filter((e) => e === "close")).toHaveLength(5)
    // open の後には必ず close（open が 2 回続かない。開き終わる前に閉じた回は open を飛ばすので close は続くことがある）
    for (let i = 1; i < log.length; i += 1) {
      expect(log[i - 1].startsWith("open") && log[i].startsWith("open")).toBe(false)
    }
    expect(log[log.length - 1]).toBe("close")
    expect(vi.getTimerCount()).toBe(0)
  })

  it("同じ値の setOpen を何度呼んでも数は変わらない（親の描き直し）", () => {
    const { tracker, log } = setup({ platform })
    tracker.setOpen(true)
    tracker.setOpen(true)
    tracker.handleShow()
    tracker.setOpen(true)
    drain()
    tracker.setOpen(false)
    tracker.setOpen(false)
    tracker.handleDismiss()
    drain()
    expect(log).toEqual(["open", "close"])
  })

  it("開いたことが無ければ何も知らせない（閉じたまま描いた・閉じたまま外した）", () => {
    const { tracker, log } = setup({ platform })
    tracker.setOpen(false)
    tracker.handleShow()
    tracker.handleDismiss()
    tracker.detach()
    drain()
    expect(log).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe("親ごと消えた（部品を外した）", () => {
  const unmountDelay: Record<string, number> = {
    ios: MODAL_DISMISS_FALLBACK_DELAY,
    android: ANDROID_MODAL_FADE_DURATION,
    web: 0,
  }

  it.each(["ios", "android", "web"])("%s: 開いたまま外したら close を 1 回（iOS は上限・Android はフェード・Web はすぐ）", (platform) => {
    const { tracker, log } = setup({ platform })
    tracker.setOpen(true)
    tracker.handleShow()
    vi.advanceTimersByTime(ANDROID_MODAL_FADE_DURATION)
    expect(log).toEqual(["open"])
    tracker.detach()
    if (unmountDelay[platform] > 0) {
      vi.advanceTimersByTime(unmountDelay[platform] - 1)
      expect(log).toEqual(["open"])
    }
    vi.advanceTimersByTime(1)
    expect(log).toEqual(["open", "close"])
    // 外した後に届いた知らせ・切り替えは数えない
    tracker.handleDismiss()
    tracker.handleShow()
    vi.advanceTimersByTime(10_000)
    expect(log).toEqual(["open", "close"])
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each(["ios", "android", "web"])("%s: 開く途中で外した: open は知らせず close を 1 回。待っていた上限は切れても数えない", (platform) => {
    const { tracker, log } = setup({ platform })
    tracker.setOpen(true)
    tracker.detach()
    tracker.handleShow()
    vi.advanceTimersByTime(10_000)
    expect(log).toEqual(["close"])
  })

  it.each(["ios", "android", "web"])("%s: 閉じる途中で外した: close を 1 回だけ", (platform) => {
    const { tracker, log } = setup({ platform })
    tracker.setOpen(true)
    tracker.handleShow()
    vi.advanceTimersByTime(ANDROID_MODAL_FADE_DURATION)
    tracker.setOpen(false)
    tracker.detach()
    tracker.handleDismiss()
    vi.advanceTimersByTime(10_000)
    expect(log).toEqual(["open", "close"])
  })

  it("StrictMode の仮の外し（detach の直後に attach）では知らせない。その後の流れは普段どおり", () => {
    const { tracker, log } = setup({ platform: "ios" })
    tracker.setOpen(true)
    tracker.detach()
    tracker.setOpen(true)
    tracker.attach()
    vi.advanceTimersByTime(10)
    tracker.handleShow()
    vi.advanceTimersByTime(10_000)
    expect(log).toEqual(["open"])
    tracker.setOpen(false)
    tracker.handleDismiss()
    expect(log).toEqual(["open", "close"])
  })

  it("StrictMode の仮の外しの間も、開く途中の上限（Dialog）は生きている", () => {
    const { tracker, log } = setup({ platform: "ios" })
    tracker.setOpen(true)
    tracker.detach()
    tracker.attach()
    vi.advanceTimersByTime(MODAL_SHOW_FALLBACK_DELAY)
    expect(log).toEqual(["open(fallback)"])
  })
})

describe("コールバック", () => {
  it("呼ぶ時点の最新の関数を呼ぶ（開いている間に親が描き直して別の関数を渡しても 1 回）", () => {
    const calls: string[] = []
    let callbacks = {
      onOpenComplete: () => calls.push("open-old"),
      onCloseComplete: () => calls.push("close-old"),
    }
    const tracker = createModalTransitionTracker(
      () => callbacks,
      () => ({ platform: "ios", animationType: "fade", reduceMotion: false, openFallbackDelay: 1000 }),
    )
    tracker.attach()
    tracker.setOpen(true)
    callbacks = { onOpenComplete: () => calls.push("open-new"), onCloseComplete: () => calls.push("close-new") }
    tracker.handleShow()
    tracker.setOpen(false)
    callbacks = { onOpenComplete: () => calls.push("open-newer"), onCloseComplete: () => calls.push("close-newer") }
    vi.advanceTimersByTime(MODAL_DISMISS_FALLBACK_DELAY)
    expect(calls).toEqual(["open-new", "close-newer"])
  })

  it("渡さなければ何もしない（既定の動きは変えない）", () => {
    const tracker = createModalTransitionTracker(
      () => ({}),
      () => ({ platform: "ios", animationType: "fade", reduceMotion: false, openFallbackDelay: 1000 }),
    )
    tracker.attach()
    tracker.setOpen(true)
    tracker.handleShow()
    tracker.setOpen(false)
    tracker.handleDismiss()
    tracker.detach()
    vi.advanceTimersByTime(10_000)
    expect(vi.getTimerCount()).toBe(0)
  })
})
