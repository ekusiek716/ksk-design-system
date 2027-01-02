import { readFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"
import { createRevealLifecycle } from "../src/native/modal-reveal-lifecycle"

const source = readFileSync("src/native/components/Sheet.tsx", "utf8")

const DELAYS = { animationFallbackDelay: 300, showFallbackDelay: 800 }

describe("native Sheet Modal lifecycle contract (#248 / #250)", () => {
  it("snap mode / plain mode の両方が Modal 表示完了後に入口アニメーションを開始する", () => {
    expect(source.match(/onShow=\{handleModalShow\}/g)).toHaveLength(2)
    expect(source.match(/revealLifecycle\.onModalShow\(/g)).toHaveLength(2)
  })

  it("open 検知時に onShow 不達の保険を張る", () => {
    expect(source.match(/revealLifecycle\.onOpen\(/g)).toHaveLength(2)
  })

  it("gesture の開始位置に Animated.Value の内部値 (_value) を使わない", () => {
    // native driver 実行中は内部値が更新されないため、JS 側ミラーを正本にする
    expect(source).not.toContain("_value")
    expect(source).toContain("drag.start = translateYRef.current")
  })

  it("動いている途中で掴んだら、stopAnimation で受け取った値から付いてくる（閉じる途中だけは掴めない）", () => {
    expect(source).toContain("phase: phaseRef.current")
    expect(source).toMatch(/translateY\.stopAnimation\(\(value\) => \{[\s\S]*?drag\.start = resolveGrabStartTranslateY\(value, configRef\.current\)/)
  })

  it("open のたびにスクロール位置の記憶を捨てる", () => {
    expect(source).toContain("scrollTopRef.current = 0")
  })

  it("gesture から見える props は configRef 経由で最新を読む", () => {
    expect(source).toContain(
      "configRef.current = { points, minSnap, maxSnap, panelH, H, dismissible, onClose }",
    )
    expect(source).toContain("config.onClose()")
  })
})

// #588: iOS の Modal 内で Animated.View の transform の最終値が見た目に反映されず、
// plain mode のパネルが画面外（translateY = 画面高）に残った。native / JS どちらの
// driver でも再現し、onShow 起点でも直らなかったため、入場完了後は animated transform を
// 外して固定の 0 で描く。RN のレンダリング基盤が無いのでソース契約で固定する。
describe("native Sheet plain mode の入場完了後の固定 transform (#588)", () => {
  const plainSource = source.slice(
    source.indexOf("function PlainSheet("),
    source.indexOf("/* ─", source.indexOf("function PlainSheet(")),
  )

  it("revealed なら animated 値を使わず translate 0 の固定値で描く", () => {
    // 視差効果を減らす設定（reduceMotion）の入場は位置を動かさず、不透明度だけを animated 値にする
    expect(plainSource).toMatch(
      /transform: revealed \|\| reduceMotion\s*\?\s*\[\{ translateX: 0 \}, \{ translateY: 0 \}\]/,
    )
    expect(plainSource).toContain("const fadeEntry = reduceMotion && !revealed")
    expect(plainSource).toContain("opacity: fadeEntry ? anim : 1")
  })

  it("アニメーション完了時と保険（最終状態への復旧）の両方で revealed に切り替える", () => {
    expect(plainSource).toMatch(/if \(finished && openRef\.current\) setRevealed\(true\)/)
    const revealOpened = plainSource.slice(
      plainSource.indexOf("const revealOpened"),
      plainSource.indexOf("}, [anim])"),
    )
    expect(revealOpened).toContain("setRevealed(true)")
  })

  it("dismissible を受け取り、背景 Pressable の onPress を分岐する (#823)", () => {
    expect(plainSource).toMatch(/dismissible = true,/)
    expect(plainSource).toContain("onPress={dismissible ? onClose : () => {}}")
  })

  it("side=bottom だけ iOS 限定の KeyboardAvoidingView で包む (#791)", () => {
    expect(plainSource).toMatch(/side === "bottom" \?\s*\(\s*<KeyboardAvoidingView/)
    expect(plainSource).toContain('behavior={Platform.OS === "ios" ? "padding" : undefined}')
    expect(plainSource).toContain('enabled={Platform.OS === "ios"}')
  })

  it("open が変わるたびに入場前（animated transform）へ戻す", () => {
    expect(plainSource).toMatch(
      /if \(prevOpen !== open\) \{\s*setPrevOpen\(open\)\s*setRevealed\(false\)/,
    )
  })
})

describe("createRevealLifecycle", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("onOpen も onModalShow も呼ばれなければ何も起きない", () => {
    vi.useFakeTimers()
    createRevealLifecycle(DELAYS)

    vi.advanceTimersByTime(10_000)
    expect(vi.getTimerCount()).toBe(0)
  })

  it("onShow が届けば入口アニメーションを開始し、show 保険を解除する", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const reveal = vi.fn()
    let complete: ((finished: boolean) => void) | undefined

    lifecycle.onOpen(reveal)
    vi.advanceTimersByTime(200)
    lifecycle.onModalShow((callback) => {
      complete = callback
    }, reveal)

    vi.advanceTimersByTime(299)
    expect(reveal).not.toHaveBeenCalled()

    complete?.(true)
    vi.advanceTimersByTime(10_000)
    expect(reveal).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it("onShow が届かない場合は showFallbackDelay 後に最終状態へ復旧する", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const reveal = vi.fn()

    lifecycle.onOpen(reveal)
    vi.advanceTimersByTime(799)
    expect(reveal).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(reveal).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it("show 保険で復旧した後に onShow が来ても入口アニメーションを巻き戻さない", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const reveal = vi.fn()
    const startAnimation = vi.fn()

    lifecycle.onOpen(reveal)
    vi.advanceTimersByTime(800)
    lifecycle.onModalShow(startAnimation, reveal)

    expect(startAnimation).not.toHaveBeenCalled()
    expect(reveal).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it("native animation が完了しない場合だけ初期 snap へ復旧する", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const reveal = vi.fn()

    lifecycle.onModalShow(() => undefined, reveal)
    vi.advanceTimersByTime(300)

    expect(reveal).toHaveBeenCalledTimes(1)
  })

  it("native animation が中断された場合は直ちに復旧して timer を解除する", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const reveal = vi.fn()
    let complete: ((finished: boolean) => void) | undefined

    lifecycle.onModalShow((callback) => {
      complete = callback
    }, reveal)
    complete?.(false)

    expect(reveal).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(300)
    expect(reveal).toHaveBeenCalledTimes(1)
  })

  it("close や unmount 相当の cancel 後は古い fallback を実行しない", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const reveal = vi.fn()

    lifecycle.onModalShow(() => undefined, reveal)
    lifecycle.cancel()
    vi.advanceTimersByTime(300)

    expect(reveal).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it("cancel 後は show 保険も発火しない", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const reveal = vi.fn()

    lifecycle.onOpen(reveal)
    lifecycle.cancel()
    vi.advanceTimersByTime(10_000)

    expect(reveal).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it("cancel 後の再 open では入口アニメーションをやり直せる", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const reveal = vi.fn()

    lifecycle.onOpen(reveal)
    vi.advanceTimersByTime(800)
    expect(reveal).toHaveBeenCalledTimes(1)

    // 「保険で復旧済み」状態を次の open へ持ち越さない
    lifecycle.cancel()
    lifecycle.onOpen(reveal)
    const startAnimation = vi.fn()
    lifecycle.onModalShow(startAnimation, reveal)

    expect(startAnimation).toHaveBeenCalledTimes(1)
  })
})

// issue #1094: Sheet の「開き終わった」は入場が止まった所。onOpen に渡した onSettled を、この open につき 1 回だけ呼ぶ
describe("createRevealLifecycle の onSettled（#1094）", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("onShow → アニメーション完了で 1 回だけ shown=true", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const settled = vi.fn()
    let complete: ((finished: boolean) => void) | undefined
    lifecycle.onOpen(() => undefined, settled)
    lifecycle.onModalShow((callback) => {
      complete = callback
    }, () => undefined)
    expect(settled).not.toHaveBeenCalled()
    complete?.(true)
    complete?.(true)
    vi.advanceTimersByTime(10_000)
    expect(settled).toHaveBeenCalledTimes(1)
    expect(settled).toHaveBeenCalledWith(true)
  })

  it("アニメーションが中断された・完了しないときも 1 回だけ shown=true（最終状態に置いた所）", () => {
    vi.useFakeTimers()
    const interrupted = createRevealLifecycle(DELAYS)
    const a = vi.fn()
    let complete: ((finished: boolean) => void) | undefined
    interrupted.onOpen(() => undefined, a)
    interrupted.onModalShow((callback) => {
      complete = callback
    }, () => undefined)
    complete?.(false)
    vi.advanceTimersByTime(10_000)
    expect(a.mock.calls).toEqual([[true]])

    const stuck = createRevealLifecycle(DELAYS)
    const b = vi.fn()
    stuck.onOpen(() => undefined, b)
    stuck.onModalShow(() => undefined, () => undefined)
    vi.advanceTimersByTime(299)
    expect(b).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(b.mock.calls).toEqual([[true]])
  })

  it("onShow が届かないまま保険が切れたら shown=false。あとから onShow が来ても 2 回目は呼ばない", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const settled = vi.fn()
    lifecycle.onOpen(() => undefined, settled)
    vi.advanceTimersByTime(800)
    expect(settled.mock.calls).toEqual([[false]])
    lifecycle.onModalShow((callback) => callback(true), () => undefined)
    vi.advanceTimersByTime(10_000)
    expect(settled).toHaveBeenCalledTimes(1)
  })

  it("入場が終わる前に cancel（閉じた・外した）したら呼ばない。遅れて届いた完了も捨てる", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const settled = vi.fn()
    let complete: ((finished: boolean) => void) | undefined
    lifecycle.onOpen(() => undefined, settled)
    lifecycle.onModalShow((callback) => {
      complete = callback
    }, () => undefined)
    lifecycle.cancel()
    complete?.(true)
    vi.advanceTimersByTime(10_000)
    expect(settled).not.toHaveBeenCalled()
  })

  it("閉じた後に遅れて届いた onShow（次の open 前）では呼ばない", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const settled = vi.fn()
    lifecycle.onOpen(() => undefined, settled)
    lifecycle.cancel()
    lifecycle.onModalShow((callback) => callback(true), () => undefined)
    vi.advanceTimersByTime(10_000)
    expect(settled).not.toHaveBeenCalled()
  })

  it("onSettled を渡さない使い方（Celebration）は従来どおり", () => {
    vi.useFakeTimers()
    const lifecycle = createRevealLifecycle(DELAYS)
    const reveal = vi.fn()
    lifecycle.onOpen(reveal)
    vi.advanceTimersByTime(800)
    expect(reveal).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
