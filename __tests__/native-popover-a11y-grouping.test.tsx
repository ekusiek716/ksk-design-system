/**
 * @vitest-environment jsdom
 *
 * native Popover（と、その上に作られた DropdownMenu）の中身が、iOS の読み上げで
 * ひとつの塊にまとめられず、中の項目を 1 つずつ選べる。
 *
 * RN の Pressable は accessible を省略すると true になる（react-native の Pressable.js:
 * `accessible: accessible !== false`）。iOS はそれを isAccessibilityElement にそのまま渡し
 * （RCTViewComponentView.mm）、UIKit は accessibility element の中の子を VoiceOver から見せない。
 * Popover は「外側をタップで閉じる」全画面の Pressable と「中のタップを止める」Pressable で
 * 中身を包んでいたため、iOS では Popover 全体が 1 つの要素になり（読み上げ名は中の文字の連結）、
 * DropdownMenu の項目を個別に選べなかった。ダブルタップは外側の「閉じる」になる。
 *
 * 包みの Pressable を accessible={false} にし、閉じる操作は VoiceOver の「戻る」ジェスチャ
 * （onAccessibilityEscape）で残す。Android の戻るは従来どおり Modal の onRequestClose。
 *
 * react-native は react-native-web に差し替え、Modal を素の div に、Pressable を
 * 「RN と同じく accessible の既定を true にした」div に置き換えて、iOS の規則
 * （accessibility element の子孫は読み上げに出ない）で項目に届くかを確かめる。
 * 限界: 確かめているのは accessible の指定どおりに組まれているかまで。iOS / Android の実機の
 * 読み上げ（View が省かれないこと、TalkBack の止まり方）はここでは再現しない。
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
import { DropdownMenu } from "../src/native/components/DropdownMenu"
import { Popover } from "../src/native/components/Popover"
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

/** iOS の規則: 自分が accessibility element で、祖先に accessibility element が無いときだけ VoiceOver に出る */
function reachableByVoiceOver(el: HTMLElement): boolean {
  if (el.getAttribute("data-a11y-element") !== "true") return false
  let p = el.parentElement
  while (p) {
    if (p.getAttribute("data-a11y-element") === "true") return false
    p = p.parentElement
  }
  return true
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

const items = [
  { key: "edit", label: "編集", onSelect: vi.fn() },
  { key: "delete", label: "削除", destructive: true, onSelect: vi.fn() },
]

describe("native DropdownMenu / Popover の読み上げのまとまり（iOS）", () => {
  it("DropdownMenu の各項目に VoiceOver が届く", () => {
    render(<DropdownMenu open onClose={() => {}} items={items} />)
    expect(reachableByVoiceOver(pressableWithText("編集"))).toBe(true)
    expect(reachableByVoiceOver(pressableWithText("削除"))).toBe(true)
  })

  it("Popover の中に置いたボタンに VoiceOver が届く", () => {
    render(
      <Popover open onClose={() => {}}>
        <Pressable onPress={() => {}} accessibilityRole="button">
          <Text>共有</Text>
        </Pressable>
      </Popover>,
    )
    expect(reachableByVoiceOver(pressableWithText("共有"))).toBe(true)
  })

  it("中身を包むだけの Pressable（外側の閉じる・中のタップ止め）は読み上げの要素にならない", () => {
    render(<DropdownMenu open onClose={() => {}} items={items} />)
    const wrappers = Array.from(host.querySelectorAll<HTMLElement>("[data-pressable]")).filter(
      (e) => e.textContent !== "編集" && e.textContent !== "削除",
    )
    expect(wrappers.length).toBeGreaterThan(0)
    for (const w of wrappers) expect(w.getAttribute("data-a11y-element")).toBe("false")
  })

  it("VoiceOver の「戻る」ジェスチャで閉じられる（項目にフォーカスがある状態から）", () => {
    const onClose = vi.fn()
    render(<DropdownMenu open onClose={onClose} items={items} />)
    expect(performEscapeFrom(pressableWithText("編集"))).toBe(true)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("目で見て使うときの挙動は変わらない: 外側を押すと閉じ、項目を押すと選んで閉じる", () => {
    const onClose = vi.fn()
    const onSelect = vi.fn()
    render(<DropdownMenu open onClose={onClose} items={[{ key: "a", label: "編集", onSelect }]} />)
    const backdrop = host.querySelector<HTMLElement>("[data-rn-modal] [data-pressable]")!
    act(() => backdrop.click())
    expect(onClose).toHaveBeenCalledTimes(1)
    act(() => pressableWithText("編集").click())
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
