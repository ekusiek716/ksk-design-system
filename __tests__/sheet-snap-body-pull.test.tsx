/**
 * @vitest-environment jsdom
 *
 * Sheet（snapPoints・Web）を中身（本文）から引いても動かせること。iOS 標準のシート
 * （UISheetPresentationController）と native の Sheet（#988 / #989）と同じ決まり:
 *
 * - 中身が一番上のときに中身から下へ引くと、シートが下がる（離したときの段の決め方はつまみと共通）
 * - 一番上の段でないとき、中身が一番上なら、中身から上へ引くとシートが広がる（中身はスクロールしない）
 * - 一番上の段で上へ引く・中身がスクロールの途中で下へ引く・横へ動かすと、中身のもの（今までどおり）
 * - #787 の除外（入力欄・Slider・data-no-swipe・マウスで文字の上から始めたドラッグ）はそのまま
 * - 引いたときは中身のボタンの押下を成立させない。タップなら押せる
 *
 * jsdom はレイアウトしないので、ばねは動かず行き先へ置かれる。行き先（setActiveSnapPoint に届く段）と、
 * タッチの touchmove を preventDefault したか（＝ブラウザのスクロールを止めたか）を見る。
 * 中身のスクロールは overflow-y:auto の要素に scrollHeight / clientHeight / scrollTop を後付けして作る。
 * 実時間の動き（指に 1:1・掴み直し）は __tests__/browser/sheet-interruptible.test.tsx。
 */
import * as React from "react"
import { act } from "react"
import { createPortal } from "react-dom"
import { describe, expect, it, vi } from "vitest"

import {
  Sheet,
  SheetContent,
  SheetTitle,
  decideSnapBodyGesture,
  type SnapPoint,
} from "../src/components/ui/sheet"
import { mount } from "./helpers"

const content = () => document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!
const byTestId = (id: string) => content().querySelector<HTMLElement>(`[data-testid="${id}"]`)!

// jsdom の innerHeight は 768。比率 1 = 768px。
const VH = 768

let clock = 1000

/** jsdom には Touch のコンストラクタが無いので、touches を後付けした Event を投げる。 */
function touch(target: Element, type: string, x: number, y: number, timeStamp: number) {
  const ev = new Event(type, { bubbles: true, cancelable: true })
  const point = { identifier: 0, clientX: x, clientY: y, target }
  const ended = type === "touchend" || type === "touchcancel"
  Object.defineProperty(ev, "touches", { value: ended ? [] : [point] })
  Object.defineProperty(ev, "changedTouches", { value: [point] })
  Object.defineProperty(ev, "timeStamp", { value: timeStamp })
  act(() => {
    target.dispatchEvent(ev)
  })
  return ev
}

/**
 * 中身を (dx, dy) だけ指でなぞる。4 回に分けて 16ms ごとに動かし、最後の移動から
 * releaseAfterMs 後に離す（40ms 以上なら指を止めてから離した＝速度 0）。
 * 返り値は各 touchmove を preventDefault したか。
 */
function touchDrag(target: Element, dx: number, dy: number, { releaseAfterMs = 100 } = {}) {
  const x = 100
  const y = 400
  const t0 = (clock += 1000)
  touch(target, "touchstart", x, y, t0)
  const prevented: boolean[] = []
  for (let i = 1; i <= 4; i++) {
    const ev = touch(target, "touchmove", x + (dx * i) / 4, y + (dy * i) / 4, t0 + i * 16)
    prevented.push(ev.defaultPrevented)
  }
  touch(target, "touchend", x + dx, y + dy, t0 + 64 + releaseAfterMs)
  return prevented
}

/** マウスの pointer イベント（jsdom には PointerEvent が無いので MouseEvent で代用）。 */
function pointer(target: Element, type: string, y: number, timeStamp: number, pointerType = "mouse") {
  const ev = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: 100,
    clientY: y,
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
  })
  Object.defineProperty(ev, "pointerType", { value: pointerType })
  Object.defineProperty(ev, "pointerId", { value: 1 })
  Object.defineProperty(ev, "timeStamp", { value: timeStamp })
  act(() => {
    target.dispatchEvent(ev)
  })
  return ev
}

function mouseDrag(target: Element, dy: number) {
  const t0 = (clock += 1000)
  pointer(target, "pointerdown", 400, t0)
  for (let i = 1; i <= 4; i++) pointer(target, "pointermove", 400 + (dy * i) / 4, t0 + i * 16)
  pointer(target, "pointerup", 400 + dy, t0 + 164)
}

/** overflow-y:auto の要素を「スクロールできる中身」にする（scrollTop は書き換えられる） */
function makeScrollable(el: HTMLElement, scrollTop = 0) {
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: 2000 })
  Object.defineProperty(el, "clientHeight", { configurable: true, value: 300 })
  let top = scrollTop
  Object.defineProperty(el, "scrollTop", {
    configurable: true,
    get: () => top,
    set: (v: number) => {
      top = v
    },
  })
}

function Controlled({
  initial,
  onSnap,
  onOpenChange,
  onPress,
}: {
  initial: SnapPoint
  onSnap?: (s: SnapPoint | null) => void
  onOpenChange?: (open: boolean) => void
  onPress?: () => void
}) {
  const [open, setOpen] = React.useState(true)
  const [snap, setSnap] = React.useState<SnapPoint | null>(initial)
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange?.(next)
        setOpen(next)
      }}
      snapPoints={[0.4, 0.9]}
      activeSnapPoint={snap}
      setActiveSnapPoint={(s) => {
        onSnap?.(s)
        setSnap(s)
      }}
    >
      <SheetContent side="bottom">
        <SheetTitle>2 段のシート</SheetTitle>
        <div data-testid="list" style={{ overflowY: "auto" }}>
          {/* 文字の無い余白（マウスで文字の上から始めると文字選択として扱われるため） */}
          <div data-testid="blank" style={{ height: 200 }} />
          <p data-testid="text">本文の文字</p>
          <button type="button" data-testid="button" onClick={onPress}>
            増やす
          </button>
          <input data-testid="input" aria-label="メモ" />
          <div data-testid="no-swipe" data-no-swipe style={{ height: 50 }} />
          <div data-testid="row" style={{ overflowX: "auto" }}>
            <div style={{ width: 2000, height: 40 }} />
          </div>
          {/* 中身から開いた一覧（Select 等）のように、React では子・DOM ではシートの外 */}
          {createPortal(<div data-testid="portal" style={{ height: 100 }} />, document.body)}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function open(initial: SnapPoint, { scrollTop = 0, ...rest }: { scrollTop?: number } & Omit<Parameters<typeof Controlled>[0], "initial"> = {}) {
  mount(<Controlled initial={initial} {...rest} />)
  makeScrollable(byTestId("list"), scrollTop)
}

describe("decideSnapBodyGesture — 中身から始めた指をシートが受け取るか", () => {
  const top = { atTop: true, atMaxSnap: false, scrollable: true }
  it("6px の遊び幅の中は未確定（null）", () => {
    expect(decideSnapBodyGesture(5, 3, top)).toBeNull()
    expect(decideSnapBodyGesture(-5, -5, top)).toBeNull()
  })
  it("中身が一番上なら下向きはシート（一番上の段でも）", () => {
    expect(decideSnapBodyGesture(20, 2, top)).toBe("drag")
    expect(decideSnapBodyGesture(20, 2, { ...top, atMaxSnap: true })).toBe("drag")
  })
  it("中身が一番上でなければ、下向きも上向きも中身のスクロール", () => {
    expect(decideSnapBodyGesture(20, 0, { ...top, atTop: false })).toBe("scroll")
    expect(decideSnapBodyGesture(-20, 0, { ...top, atTop: false })).toBe("scroll")
  })
  it("一番上の段でないとき、中身が一番上なら上向きはシート（先に広がる）", () => {
    expect(decideSnapBodyGesture(-20, 0, top)).toBe("drag")
  })
  it("一番上の段では、上向きは中身のスクロール", () => {
    expect(decideSnapBodyGesture(-20, 0, { ...top, atMaxSnap: true })).toBe("scroll")
  })
  it("中身が収まっていてスクロールしないなら、一番上の段でも上向きはシート（端の抵抗）", () => {
    expect(decideSnapBodyGesture(-20, 0, { atTop: true, atMaxSnap: true, scrollable: false })).toBe("drag")
  })
  it("横向きが勝つ指は中身のもの", () => {
    expect(decideSnapBodyGesture(10, 20, top)).toBe("scroll")
    expect(decideSnapBodyGesture(-10, -10, top)).toBe("scroll")
  })
})

describe("snap: 中身から引く（タッチ）", () => {
  it("下の段で中身が一番上のとき、中身から上へ引くとシートが広がり、中身のスクロールは止める", () => {
    const onSnap = vi.fn()
    open(0.4, { onSnap })
    const prevented = touchDrag(byTestId("blank"), 0, -300)
    // 遊び幅を越えた所から指に付いて上へ動く（途中の比率が consumer に届く）
    const during = onSnap.mock.calls.map((c) => c[0] as number).filter((v) => v !== 0.4 && v !== 0.9)
    expect(during.length).toBeGreaterThan(0)
    expect(Math.max(...during)).toBeGreaterThan(0.6)
    // 離したら一番上の段へ
    expect(onSnap).toHaveBeenLastCalledWith(0.9)
    // シートが受け取ってからはブラウザのスクロールを止める
    expect(prevented.slice(-3)).toEqual([true, true, true])
    expect(byTestId("list").scrollTop).toBe(0)
  })

  it("指の動きは遊び幅を越えた所から 1:1（遊び幅の分だけ跳ばない・二重に動かない）", () => {
    const onSnap = vi.fn()
    open(0.4, { onSnap })
    const target = byTestId("blank")
    const t0 = (clock += 1000)
    touch(target, "touchstart", 100, 400, t0)
    // 1 回目の 20px でシートが受け取る（ここを起点にする）
    touch(target, "touchmove", 100, 380, t0 + 16)
    // 同じ指の pointer イベント（pointerType=touch）が来ても、つまみ側・中身側の両方で動かさない
    pointer(target, "pointermove", 300, t0 + 20, "touch")
    touch(target, "touchmove", 100, 303.2, t0 + 32)
    const last = onSnap.mock.calls.at(-1)![0] as number
    expect(last).toBeCloseTo(0.4 + 76.8 / VH, 5)
    touch(target, "touchend", 100, 303.2, t0 + 200)
  })

  it("下の段で中身が一番上のとき、中身から下へ引くとシートが下がる（ゆっくり離すと段へ戻る）", () => {
    const onSnap = vi.fn()
    const onOpenChange = vi.fn()
    open(0.4, { onSnap, onOpenChange })
    touchDrag(byTestId("blank"), 0, 60)
    const during = onSnap.mock.calls.map((c) => c[0] as number).filter((v) => v !== 0.4)
    expect(Math.min(...during)).toBeLessThan(0.4)
    expect(onSnap).toHaveBeenLastCalledWith(0.4)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("下の段から中身で下へ大きく引くと、つまみと同じ決まりで閉じる", () => {
    const onOpenChange = vi.fn()
    open(0.4, { onOpenChange })
    touchDrag(byTestId("blank"), 0, 280)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("一番上の段で中身が一番上のとき、中身から下へ引くとシートが下の段へ", () => {
    const onSnap = vi.fn()
    open(0.9, { onSnap })
    const prevented = touchDrag(byTestId("blank"), 0, 260)
    expect(onSnap).toHaveBeenLastCalledWith(0.4)
    expect(prevented.at(-1)).toBe(true)
  })

  it("一番上の段で上へ引くと、今までどおり中身のスクロール（シートは動かず、止めない）", () => {
    const onSnap = vi.fn()
    open(0.9, { onSnap })
    const prevented = touchDrag(byTestId("blank"), 0, -200)
    expect(onSnap).not.toHaveBeenCalled()
    expect(prevented).toEqual([false, false, false, false])
  })

  it.each([0.9, 0.4])("中身がスクロールの途中なら、下へ引いても中身のスクロール（段 %s）", (initial) => {
    const onSnap = vi.fn()
    open(initial, { onSnap, scrollTop: 120 })
    const prevented = touchDrag(byTestId("blank"), 0, 200)
    expect(onSnap).not.toHaveBeenCalled()
    expect(prevented).toEqual([false, false, false, false])
  })

  it("下の段でも、中身がスクロールの途中なら上へ引くと中身のスクロール", () => {
    const onSnap = vi.fn()
    open(0.4, { onSnap, scrollTop: 120 })
    const prevented = touchDrag(byTestId("blank"), 0, -200)
    expect(onSnap).not.toHaveBeenCalled()
    expect(prevented).toEqual([false, false, false, false])
  })

  it("横に動かすと中身のもの（横スクロール）", () => {
    const onSnap = vi.fn()
    open(0.4, { onSnap })
    touchDrag(byTestId("row"), 200, -30)
    expect(onSnap).not.toHaveBeenCalled()
  })

  it.each(["input", "no-swipe"])("#787: %s から始めた指はシートを動かさない", (id) => {
    const onSnap = vi.fn()
    open(0.4, { onSnap })
    touchDrag(byTestId(id), 0, -200)
    touchDrag(byTestId(id), 0, 200)
    expect(onSnap).not.toHaveBeenCalled()
  })
})

describe("snap: 中身のボタン", () => {
  it("タッチでボタンの上から引いても、シートが動く（ボタンは押下の対象外・click は出ない）", () => {
    const onSnap = vi.fn()
    open(0.4, { onSnap })
    touchDrag(byTestId("button"), 0, -300)
    expect(onSnap).toHaveBeenLastCalledWith(0.9)
  })

  it("マウスでボタンの上から引いたらシートが動き、続く click は押下にしない", () => {
    const onPress = vi.fn()
    const onSnap = vi.fn()
    open(0.4, { onPress, onSnap })
    const button = byTestId("button")
    mouseDrag(button, -300)
    expect(onSnap).toHaveBeenLastCalledWith(0.9)
    act(() => button.click())
    expect(onPress).not.toHaveBeenCalled()
    // 捨てるのは 1 回だけ。次のタップは押せる
    act(() => button.click())
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it("引いた直後でも、次に押した（pointerdown）後の click と、シートの外の click は食わない", () => {
    const onPress = vi.fn()
    open(0.4, { onPress })
    const button = byTestId("button")
    mouseDrag(button, -300)
    const outside = document.createElement("button")
    const onOutside = vi.fn()
    outside.addEventListener("click", onOutside)
    document.body.appendChild(outside)
    act(() => outside.click())
    expect(onOutside).toHaveBeenCalledTimes(1)
    mouseDrag(button, 300)
    pointer(button, "pointerdown", 400, (clock += 1000))
    act(() => button.click())
    expect(onPress).toHaveBeenCalledTimes(1)
    outside.remove()
  })

  it("引いた直後の click を捨てる仕掛けは、少し経つと外れる", () => {
    vi.useFakeTimers()
    try {
      const onPress = vi.fn()
      open(0.4, { onPress })
      const button = byTestId("button")
      mouseDrag(button, -300)
      act(() => {
        vi.advanceTimersByTime(400)
      })
      act(() => button.click())
      expect(onPress).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it("タップ（動かさない）なら押せる", () => {
    const onPress = vi.fn()
    open(0.4, { onPress })
    const button = byTestId("button")
    const t0 = (clock += 1000)
    touch(button, "touchstart", 100, 400, t0)
    touch(button, "touchmove", 101, 402, t0 + 16)
    touch(button, "touchend", 101, 402, t0 + 80)
    act(() => button.click())
    expect(onPress).toHaveBeenCalledTimes(1)
  })
})

describe("snap: 中身から引く（マウス）", () => {
  it("文字の無い所からマウスで上へ引くと広がる", () => {
    const onSnap = vi.fn()
    open(0.4, { onSnap })
    mouseDrag(byTestId("blank"), -300)
    expect(onSnap).toHaveBeenLastCalledWith(0.9)
  })

  it("#787: 文字の上から始めたマウスのドラッグは文字選択（シートは動かない）", () => {
    const onSnap = vi.fn()
    open(0.4, { onSnap })
    mouseDrag(byTestId("text"), -300)
    expect(onSnap).not.toHaveBeenCalled()
  })

  it("Portal（DOM ではシートの外）の中から始めたマウスのドラッグでは動かない", () => {
    const onSnap = vi.fn()
    open(0.4, { onSnap })
    const portal = document.querySelector<HTMLElement>('body > [data-testid="portal"]')!
    expect(content().contains(portal)).toBe(false)
    mouseDrag(portal, -300)
    mouseDrag(portal, 300)
    expect(onSnap).not.toHaveBeenCalled()
  })

  it("中身側の pointer は touch を扱わない（タッチは touch のリスナだけが動かす）", () => {
    const onSnap = vi.fn()
    open(0.4, { onSnap })
    const target = byTestId("blank")
    const t0 = (clock += 1000)
    pointer(target, "pointerdown", 400, t0, "touch")
    for (let i = 1; i <= 4; i++) pointer(target, "pointermove", 400 - 75 * i, t0 + i * 16, "touch")
    pointer(target, "pointerup", 100, t0 + 200, "touch")
    expect(onSnap).not.toHaveBeenCalled()
  })
})

describe("snap: 指を持ったまま閉じたとき", () => {
  function Reopenable({ onSnap }: { onSnap: (s: SnapPoint | null) => void }) {
    const [open, setOpen] = React.useState(true)
    const [snap, setSnap] = React.useState<SnapPoint | null>(0.4)
    return (
      <>
        <button type="button" data-testid="reopen" onClick={() => setOpen(true)}>
          開く
        </button>
        <Sheet
          open={open}
          onOpenChange={setOpen}
          snapPoints={[0.4, 0.9]}
          activeSnapPoint={snap}
          setActiveSnapPoint={(s) => {
            onSnap(s)
            setSnap(s)
          }}
        >
          <SheetContent side="bottom">
            <SheetTitle>2 段のシート</SheetTitle>
            <div data-testid="blank" style={{ height: 200 }} />
          </SheetContent>
        </Sheet>
      </>
    )
  }

  it.each(["handle", "body"] as const)(
    "%s で引いている途中に Esc で閉じ、離した知らせが来なくても、開き直したシートは動かせる",
    (from) => {
      const onSnap = vi.fn()
      mount(<Reopenable onSnap={onSnap} />)
      const t0 = (clock += 1000)
      const target =
        from === "handle" ? content().querySelector<HTMLElement>(".cursor-grab")! : byTestId("blank")
      pointer(target, "pointerdown", 400, t0)
      pointer(target, "pointermove", 380, t0 + 16)
      pointer(target, "pointermove", 360, t0 + 32)
      expect(onSnap).toHaveBeenCalled()
      act(() => {
        content().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
      })
      expect(document.querySelector('[data-slot="sheet-content"]')).toBeNull()
      act(() => document.querySelector<HTMLElement>('[data-testid="reopen"]')!.click())
      onSnap.mockClear()
      // つまみからも中身からも動かせる。つまみは押した所を起点に指と 1:1
      // （前の指の起点 400px のまま続くと、ここで +100px ずれた値になる）
      // 制御版の親は、閉じる前のドラッグの途中の比率を受け取ったまま（従来どおり）。そこを起点に見る
      const base = Number(content().getAttribute("data-snap-active"))
      const handle = content().querySelector<HTMLElement>(".cursor-grab")!
      const t1 = (clock += 1000)
      pointer(handle, "pointerdown", 500, t1)
      pointer(handle, "pointermove", 450, t1 + 16)
      pointer(handle, "pointermove", 400, t1 + 32)
      expect(onSnap.mock.calls.at(-1)![0] as number).toBeCloseTo(base + 100 / VH, 5)
      pointer(handle, "pointerup", 200, t1 + 48)
      expect(onSnap).toHaveBeenLastCalledWith(0.9)
      onSnap.mockClear()
      mouseDrag(byTestId("blank"), 300)
      expect(onSnap).toHaveBeenLastCalledWith(0.4)
    }
  )
})
