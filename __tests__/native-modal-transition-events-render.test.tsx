/**
 * @vitest-environment jsdom
 *
 * issue #1094: native の Sheet・Dialog・ResponsiveDialog と、その上に作った部品
 * （AlertDialog・ConfirmDialog・BottomSheetForm・MenuDrawer・ReviewOverlay）が、
 * 「開き終わった」（onOpenComplete）・「閉じ終わった」（onCloseComplete）を 1 回ずつ知らせる。
 *
 * react-native は react-native-web に差し替え、RN の Modal だけを「受け取った onShow / onDismiss を
 * テストから呼べる」偽物にする。iOS の決まり（onShow = present の完了・onDismiss = dismiss の完了。
 * 断られたらどちらも来ない）と Android の決まり（onDismiss が無い）を、テストから知らせを出す・出さないで再現する。
 * Platform.OS と「視差効果を減らす」設定も差し替える。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

interface ModalRecord {
  visible: boolean
  animationType?: string
  onShow?: () => void
  onDismiss?: () => void
}

const env = vi.hoisted(() => ({
  os: "ios",
  reduceMotion: false,
  modals: new Set<ModalRecord>(),
}))

vi.mock("react-native", async () => {
  const rnw = await vi.importActual<Record<string, unknown>>("react-native-web")
  const R = await vi.importActual<typeof import("react")>("react")
  const View = rnw.View as React.ComponentType<{ children?: React.ReactNode }>
  function Modal(props: {
    visible?: boolean
    animationType?: string
    onShow?: () => void
    onDismiss?: () => void
    children?: React.ReactNode
  }) {
    const self = R.useRef<ModalRecord>({ visible: false })
    // commit した props だけを記録する（StrictMode の捨てられる描画を数えない）
    R.useLayoutEffect(() => {
      Object.assign(self.current, {
        visible: Boolean(props.visible),
        animationType: props.animationType,
        onShow: props.onShow,
        onDismiss: props.onDismiss,
      })
    })
    R.useLayoutEffect(() => {
      const record = self.current
      env.modals.add(record)
      return () => {
        env.modals.delete(record)
      }
    }, [])
    return props.visible ? R.createElement(View, null, props.children) : null
  }
  const platform = rnw.Platform as Record<string, unknown>
  const a11y = rnw.AccessibilityInfo as Record<string, unknown>
  return {
    ...rnw,
    Modal,
    Platform: {
      ...platform,
      get OS() {
        return env.os
      },
      select: (o: Record<string, unknown>) => (env.os in o ? o[env.os] : o.default),
    },
    AccessibilityInfo: {
      ...a11y,
      isReduceMotionEnabled: () => Promise.resolve(env.reduceMotion),
      addEventListener: () => ({ remove() {} }),
    },
  }
})

import { AlertDialog } from "../src/native/components/AlertDialog"
import { BottomSheetForm } from "../src/native/components/BottomSheetForm"
import { ConfirmDialog } from "../src/native/components/ConfirmDialog"
import { Dialog } from "../src/native/components/Dialog"
import { MenuDrawer } from "../src/native/components/MenuDrawer"
import { ResponsiveDialog } from "../src/native/components/ResponsiveDialog"
import { ReviewOverlay } from "../src/native/components/ReviewOverlay"
import { Sheet } from "../src/native/components/Sheet"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"
import type { ModalOpenCompleteEvent } from "../src/native/modal-transition-events"

/** Dialog が onShow を待つ上限・iOS が onDismiss を待つ上限・Android のフェード・Sheet の入場の保険 */
const DIALOG_SHOW_FALLBACK = 1000
const DISMISS_FALLBACK = 1000
const ANDROID_FADE = 200
const SHEET_SHOW_FALLBACK = 800

type Kind = "dialog" | "sheet"
interface TransitionSpies {
  open: boolean
  onOpenComplete: (e: ModalOpenCompleteEvent) => void
  onCloseComplete: () => void
}
interface Part {
  name: string
  kind: Kind
  width?: number
  render: (p: TransitionSpies) => React.ReactElement
}

const noop = () => {}
const parts: Part[] = [
  { name: "Dialog", kind: "dialog", render: (p) => <Dialog {...p} onClose={noop} title="確認" /> },
  { name: "Dialog position=fullscreen", kind: "dialog", render: (p) => <Dialog {...p} onClose={noop} title="編集" position="fullscreen" /> },
  { name: "AlertDialog", kind: "dialog", render: (p) => <AlertDialog {...p} onClose={noop} title="削除しますか？" /> },
  { name: "ConfirmDialog", kind: "dialog", render: (p) => <ConfirmDialog {...p} onClose={noop} title="送信しますか？" /> },
  { name: "ResponsiveDialog（広い画面 = Dialog）", kind: "dialog", width: 820, render: (p) => <ResponsiveDialog {...p} onClose={noop} title="表示名" /> },
  { name: "ResponsiveDialog（スマホ幅 = Sheet）", kind: "sheet", width: 375, render: (p) => <ResponsiveDialog {...p} onClose={noop} title="表示名" /> },
  { name: "Sheet", kind: "sheet", render: (p) => <Sheet {...p} onClose={noop} title="詳細" /> },
  { name: "Sheet side=right", kind: "sheet", render: (p) => <Sheet {...p} onClose={noop} side="right" /> },
  { name: "Sheet snapPoints", kind: "sheet", render: (p) => <Sheet {...p} onClose={noop} snapPoints={[0.5, 0.9]} title="詳細" /> },
  { name: "BottomSheetForm", kind: "sheet", render: (p) => <BottomSheetForm {...p} onClose={noop} title="入力">{null}</BottomSheetForm> },
  { name: "MenuDrawer", kind: "sheet", render: (p) => <MenuDrawer {...p} onClose={noop} sections={[]} /> },
  { name: "ReviewOverlay", kind: "sheet", render: (p) => <ReviewOverlay {...p} onClose={noop} /> },
]
const dialogPart = parts[0]
const sheetPart = parts.find((p) => p.name === "Sheet")!
const snapPart = parts.find((p) => p.name === "Sheet snapPoints")!

let host: HTMLDivElement
let root: Root
let strict = false
let events: string[]
let spies: Omit<TransitionSpies, "open">

function setWidth(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width })
  Object.defineProperty(document.documentElement, "clientWidth", { configurable: true, value: width })
  // react-native-web の Dimensions は resize で読み直す
  act(() => {
    window.dispatchEvent(new Event("resize"))
  })
}

function show(part: Part, open: boolean, overrides: Partial<TransitionSpies> = {}) {
  const node = <ThemeProvider>{part.render({ open, ...spies, ...overrides })}</ThemeProvider>
  act(() => root.render(strict ? <React.StrictMode>{node}</React.StrictMode> : node))
}

/** いま描かれている Modal（部品ごとに 1 つ） */
function modal(): ModalRecord {
  const list = [...env.modals]
  expect(list).toHaveLength(1)
  return list[0]
}

function fire(name: "onShow" | "onDismiss", record: ModalRecord = modal()) {
  act(() => record[name]?.())
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

/** 視差効果を減らす設定の取得（Promise）を届ける */
async function flushReduceMotion() {
  await act(async () => {
    await Promise.resolve()
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  env.os = "ios"
  env.reduceMotion = false
  env.modals.clear()
  strict = false
  setWidth(375)
  Object.defineProperty(document.documentElement, "clientHeight", { configurable: true, value: 812 })
  events = []
  spies = {
    onOpenComplete: (e) => events.push(e.shown ? "open" : "open(fallback)"),
    onCloseComplete: () => events.push("close"),
  }
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.useRealTimers()
})

describe.each(parts)("$name", (part) => {
  beforeEach(() => {
    if (part.width) setWidth(part.width)
  })

  it("iOS: 開いて onShow が届いたら開き終わり 1 回、閉じて onDismiss が届いたら閉じ終わり 1 回", () => {
    show(part, true)
    expect(events).toEqual([])
    fire("onShow")
    expect(events).toEqual(["open"])
    show(part, false)
    advance(DISMISS_FALLBACK - 1)
    expect(events).toEqual(["open"])
    fire("onDismiss")
    advance(10_000)
    expect(events).toEqual(["open", "close"])
  })

  it("iOS が出すのを断った（知らせが来ない）: 上限で shown=false の開き終わり、閉じたら上限で閉じ終わり", () => {
    show(part, true)
    const showFallback = part.kind === "dialog" ? DIALOG_SHOW_FALLBACK : SHEET_SHOW_FALLBACK
    advance(showFallback - 1)
    expect(events).toEqual([])
    advance(1)
    expect(events).toEqual(["open(fallback)"])
    fire("onShow") // 遅れて届いても 2 回目にしない
    show(part, false)
    advance(DISMISS_FALLBACK - 1)
    expect(events).toEqual(["open(fallback)"])
    advance(1)
    expect(events).toEqual(["open(fallback)", "close"])
  })

  it("Android: onDismiss が無くても閉じ終わりが届く（Dialog はフェード 200ms 後、Sheet はすぐ）", () => {
    env.os = "android"
    show(part, true)
    fire("onShow")
    if (part.kind === "dialog") {
      advance(ANDROID_FADE - 1)
      expect(events).toEqual([])
      advance(1)
    }
    expect(events).toEqual(["open"])
    show(part, false)
    if (part.kind === "dialog") {
      advance(ANDROID_FADE - 1)
      expect(events).toEqual(["open"])
      advance(1)
    } else {
      expect(events).toEqual(["open"])
      advance(0)
    }
    expect(events).toEqual(["open", "close"])
  })

  it("既定の動き・見た目は変えない: Modal の visible は open のまま、animationType も従来どおり", () => {
    show(part, false)
    expect(modal()).toMatchObject({ visible: false, animationType: part.kind === "dialog" ? "fade" : "none" })
    show(part, true)
    expect(modal()).toMatchObject({ visible: true, animationType: part.kind === "dialog" ? "fade" : "none" })
  })
})

describe("Android の Dialog: 視差効果を減らす設定ではフェードを待たない", () => {
  it("開き終わりは onShow ですぐ、閉じ終わりは次の tick", async () => {
    env.os = "android"
    env.reduceMotion = true
    show(dialogPart, false)
    await flushReduceMotion()
    show(dialogPart, true)
    fire("onShow")
    expect(events).toEqual(["open"])
    show(dialogPart, false)
    advance(0)
    expect(events).toEqual(["open", "close"])
  })
})

describe.each([dialogPart, sheetPart, snapPart])("$name: 途中の切り替え・連打・親ごと消えた", (part) => {
  it("開いている途中で閉じた: 開き終わりは知らせず、閉じ終わりだけ 1 回（遅れた onShow は捨てる）", () => {
    show(part, true)
    const record = modal()
    show(part, false)
    fire("onShow", record)
    fire("onDismiss", record)
    advance(10_000)
    expect(events).toEqual(["close"])
  })

  it("閉じている途中で開いた: 開く前に前の閉じ終わりを 1 回。前の回の遅れた onDismiss は捨てる", () => {
    show(part, true)
    fire("onShow")
    show(part, false)
    show(part, true)
    expect(events).toEqual(["open", "close"])
    fire("onDismiss")
    fire("onShow")
    show(part, false)
    fire("onDismiss")
    advance(10_000)
    expect(events).toEqual(["open", "close", "open", "close"])
  })

  it("連打（5 往復）: 閉じ終わりは 5 回、開き終わりが 2 回続くことはない", () => {
    for (let i = 0; i < 5; i += 1) {
      show(part, true)
      if (i % 2 === 0) fire("onShow")
      advance(40)
      show(part, false)
      if (i % 3 === 0) fire("onDismiss")
      advance(20)
    }
    advance(10_000)
    expect(events.filter((e) => e === "close")).toHaveLength(5)
    for (let i = 1; i < events.length; i += 1) {
      expect(events[i - 1].startsWith("open") && events[i].startsWith("open")).toBe(false)
    }
  })

  it("開いたまま親ごと消えた（iOS）: 上限の後に閉じ終わりを 1 回だけ", () => {
    show(part, true)
    fire("onShow")
    act(() => root.render(<ThemeProvider>{null}</ThemeProvider>))
    advance(DISMISS_FALLBACK - 1)
    expect(events).toEqual(["open"])
    advance(1)
    advance(10_000)
    expect(events).toEqual(["open", "close"])
  })

  it("開く途中で親ごと消えた（Android）: 開き終わりは知らせず、閉じ終わりを 1 回", () => {
    env.os = "android"
    show(part, true)
    act(() => root.render(<ThemeProvider>{null}</ThemeProvider>))
    advance(10_000)
    expect(events).toEqual(["close"])
  })

  it("開いている間に親が描き直して別の関数を渡しても、数は変わらない（最新の関数を呼ぶ）", () => {
    show(part, true)
    const later: string[] = []
    const next = {
      onOpenComplete: () => later.push("open"),
      onCloseComplete: () => later.push("close"),
    }
    show(part, true, next)
    show(part, true, next)
    fire("onShow")
    show(part, false, next)
    fire("onDismiss")
    advance(10_000)
    expect(events).toEqual([])
    expect(later).toEqual(["open", "close"])
  })

  it("StrictMode で onShow が来なくても（iOS が断った）、上限で shown=false の開き終わりを 1 回", () => {
    // Sheet は入場の保険（createRevealLifecycle）の後始末が仮の外しで走るが、open の layout effect の付け直しで張り直される
    strict = true
    show(part, true)
    advance(10_000)
    expect(events).toEqual(["open(fallback)"])
  })

  it("StrictMode（effect の仮の外し・付け直し）でも、開いたまま余計な閉じ終わりを出さない", () => {
    strict = true
    show(part, true)
    fire("onShow")
    advance(10_000)
    expect(events).toEqual(["open"])
    show(part, false)
    fire("onDismiss")
    expect(events).toEqual(["open", "close"])
  })
})

describe("ResponsiveDialog: 開いたまま幅が変わり、閉じた瞬間に形が入れ替わった", () => {
  it("開いていた形が外れた扱いで、閉じ終わりを 1 回だけ（iOS は上限の後）", () => {
    const part = parts.find((p) => p.name.startsWith("ResponsiveDialog（スマホ幅"))!
    setWidth(375)
    show(part, true)
    fire("onShow")
    expect(events).toEqual(["open"])
    setWidth(820)
    act(() => {
      window.dispatchEvent(new Event("resize"))
    })
    show(part, false)
    advance(DISMISS_FALLBACK)
    advance(10_000)
    expect(events).toEqual(["open", "close"])
  })
})
