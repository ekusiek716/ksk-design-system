/**
 * @vitest-environment jsdom
 *
 * native の CoachMarkOverlay・CelebrationDialog・Celebration（actions 付きのカード）の中身が、
 * iOS の読み上げでひとつの塊にまとめられず、中のボタンに 1 つずつ届く
 * （Popover #890・Dialog / Sheet と同じ原因の残り）。
 *
 * RN の Pressable は accessible を省略すると true になり、iOS はそれを isAccessibilityElement にする。
 * UIKit は accessibility element の中の子を VoiceOver から見せない。3 部品とも「背景をタップで閉じる」
 * Pressable や「中のタップを止める」Pressable で中身を包んでいたため、コーチマークの「次へ」、
 * お祝いダイアログ・カードの actions のボタンに VoiceOver が届かなかった。
 *
 * 包みの Pressable を accessible={false} にする。全面で閉じる包み（CoachMarkOverlay・CelebrationDialog）は、
 * 読み上げ中に閉じる操作を VoiceOver の「戻る」ジェスチャ（onAccessibilityEscape）で残す。
 * Celebration は閉じる面（タップで閉じられるときの「閉じる」）が中身と兄弟並びなので、カードの包みだけ外す
 * （actions が無いカードは従来どおり 1 つの要素として読む）。
 *
 * react-native は react-native-web に差し替え、Modal を素の div に、Pressable を
 * 「RN と同じく accessible の既定を true にした」div に置き換えて、iOS の規則で確かめる。
 * 限界: 確かめているのは accessible の指定どおりに組まれているかまで。実機の読み上げは再現しない。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const escapeHandlers = vi.hoisted(() => new Map<string, () => void>())

vi.hoisted(() => {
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

vi.mock("react-native", async () => {
  const ReactModule = await import("react")
  const actual = await vi.importActual<Record<string, unknown>>("react-native-web")
  let nextId = 0
  function Modal({ visible, children }: { visible?: boolean; children?: React.ReactNode }) {
    if (visible === false) return null
    return ReactModule.createElement("div", { "data-rn-modal": "" }, children)
  }
  function Pressable({
    children,
    onPress,
    accessible,
    accessibilityLabel,
    accessibilityRole,
    onAccessibilityEscape,
    disabled,
  }: {
    children?: React.ReactNode
    onPress?: () => void
    accessible?: boolean
    accessibilityLabel?: string
    accessibilityRole?: string
    onAccessibilityEscape?: () => void
    disabled?: boolean
  }) {
    const [id] = ReactModule.useState(() => String(++nextId))
    if (onAccessibilityEscape) escapeHandlers.set(id, onAccessibilityEscape)
    return ReactModule.createElement(
      "div",
      {
        "data-pressable": id,
        // RN の Pressable と同じ既定: 省略時は accessibility element
        "data-a11y-element": String(accessible !== false),
        "data-role": accessibilityRole,
        "aria-label": accessibilityLabel,
        "aria-disabled": disabled ? "true" : undefined,
        // RN の responder は内側の Pressable だけが押下を受け取る（DOM のように外へ伝わらない）
        onClick: (e: { stopPropagation: () => void }) => {
          e.stopPropagation()
          if (!disabled) onPress?.()
        },
      },
      typeof children === "function" ? (children as (s: { pressed: boolean }) => React.ReactNode)({ pressed: false }) : children,
    )
  }
  return { ...actual, Modal, Pressable }
})

import { Pressable, Text } from "react-native"
import { Celebration } from "../src/native/components/Celebration"
import { CelebrationDialog } from "../src/native/components/CelebrationDialog"
import { CoachMarkOverlay } from "../src/native/components/CoachMarkOverlay"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  escapeHandlers.clear()
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

function render(node: React.ReactNode) {
  act(() => root.render(<ThemeProvider>{node}</ThemeProvider>))
}

/** 祖先に accessibility element（iOS で子を隠す要素）が無いか */
function noAccessibleAncestor(el: HTMLElement): boolean {
  let p = el.parentElement
  while (p) {
    if (p.getAttribute("data-a11y-element") === "true") return false
    p = p.parentElement
  }
  return true
}

/** iOS の規則: 自分が accessibility element で、祖先に accessibility element が無いときだけ VoiceOver に出る */
function reachableByVoiceOver(el: HTMLElement): boolean {
  return el.getAttribute("data-a11y-element") === "true" && noAccessibleAncestor(el)
}

/** その文字だけを持つ、いちばん内側の Pressable（包みの Pressable が同じ文字だけを持つ場合があるため） */
function pressableWithText(text: string): HTMLElement {
  const el = Array.from(host.querySelectorAll<HTMLElement>("[data-pressable]"))
    .filter((e) => e.textContent === text)
    .at(-1)
  if (!el) throw new Error(`pressable "${text}" not found`)
  return el
}

/** el から上へたどって、最初に見つかった onAccessibilityEscape を呼ぶ（UIKit が祖先へ順に送るのと同じ） */
function performEscapeFrom(el: HTMLElement): boolean {
  let p: HTMLElement | null = el
  while (p) {
    const id = p.getAttribute("data-pressable")
    const handler = id ? escapeHandlers.get(id) : undefined
    if (handler) {
      act(() => handler())
      return true
    }
    p = p.parentElement
  }
  return false
}

function ActionButton({ label, onPress = () => {} }: { label: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <Text>{label}</Text>
    </Pressable>
  )
}

describe("native CoachMarkOverlay の読み上げのまとまり（iOS）", () => {
  it.each([undefined, { x: 10, y: 20, width: 100, height: 40 }])("中のボタンに VoiceOver が届く（highlight=%o）", (highlight) => {
    render(
      <CoachMarkOverlay open onClose={() => {}} highlight={highlight}>
        <Text>ここから予定を追加できます</Text>
        <ActionButton label="次へ" />
      </CoachMarkOverlay>,
    )
    expect(reachableByVoiceOver(pressableWithText("次へ"))).toBe(true)
  })

  it("VoiceOver の「戻る」ジェスチャで閉じられる", () => {
    const onClose = vi.fn()
    render(
      <CoachMarkOverlay open onClose={onClose}>
        <ActionButton label="次へ" />
      </CoachMarkOverlay>,
    )
    expect(performEscapeFrom(pressableWithText("次へ"))).toBe(true)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("目で見て使うときの挙動は変わらない: 背景を押すと閉じ、中のボタンを押しても閉じない", () => {
    const onClose = vi.fn()
    const onNext = vi.fn()
    render(
      <CoachMarkOverlay open onClose={onClose}>
        <ActionButton label="次へ" onPress={onNext} />
      </CoachMarkOverlay>,
    )
    act(() => pressableWithText("次へ").click())
    expect(onNext).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    act(() => host.querySelector<HTMLElement>("[data-rn-modal] [data-pressable]")!.click())
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe("native CelebrationDialog の読み上げのまとまり（iOS）", () => {
  it("actions のボタンに VoiceOver が届く", () => {
    render(
      <CelebrationDialog
        open
        onOpenChange={() => {}}
        title="合格ライン到達"
        description="この調子で続けましょう"
        actions={<ActionButton label="続ける" />}
      />,
    )
    expect(reachableByVoiceOver(pressableWithText("続ける"))).toBe(true)
  })

  it("VoiceOver の「戻る」ジェスチャで閉じられる", () => {
    const onOpenChange = vi.fn()
    render(<CelebrationDialog open onOpenChange={onOpenChange} title="t" actions={<ActionButton label="続ける" />} />)
    expect(performEscapeFrom(pressableWithText("続ける"))).toBe(true)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it("目で見て使うときの挙動は変わらない: 背景を押すと閉じ、カードを押しても閉じない", () => {
    const onOpenChange = vi.fn()
    render(<CelebrationDialog open onOpenChange={onOpenChange} title="t" />)
    const [backdrop, card] = Array.from(host.querySelectorAll<HTMLElement>("[data-rn-modal] [data-pressable]"))
    act(() => card.click())
    expect(onOpenChange).not.toHaveBeenCalled()
    act(() => backdrop.click())
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})

describe("native Celebration（カード）の読み上げのまとまり（iOS）", () => {
  it.each(["overlay", "inline"] as const)("placement=%s: actions のボタンに VoiceOver が届く", (placement) => {
    render(
      <Celebration
        placement={placement}
        trigger="emoji"
        title="連続 7 日"
        interactive
        actions={<ActionButton label="シェアする" />}
      />,
    )
    expect(reachableByVoiceOver(pressableWithText("シェアする"))).toBe(true)
  })

  it("actions が無いカードは、従来どおり 1 つの要素として読む", () => {
    render(<Celebration placement="inline" trigger="emoji" title="連続 7 日" description="すごい" />)
    const card = Array.from(host.querySelectorAll<HTMLElement>("[data-pressable]")).find((e) =>
      (e.textContent ?? "").includes("連続 7 日"),
    )!
    expect(reachableByVoiceOver(card)).toBe(true)
  })

  it("目で見て使うときの挙動は変わらない: カードを押すと閉じる（interactive）", () => {
    const onTapDismiss = vi.fn()
    render(
      <Celebration
        placement="inline"
        trigger="emoji"
        title="連続 7 日"
        onTapDismiss={onTapDismiss}
        actions={<ActionButton label="シェアする" />}
      />,
    )
    const card = Array.from(host.querySelectorAll<HTMLElement>("[data-pressable]")).filter((e) =>
      (e.textContent ?? "").includes("連続 7 日"),
    ).at(-1)!
    act(() => card.click())
    expect(onTapDismiss).toHaveBeenCalledTimes(1)
  })
})
