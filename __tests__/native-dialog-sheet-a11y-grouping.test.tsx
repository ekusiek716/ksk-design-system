/**
 * @vitest-environment jsdom
 *
 * native Dialog / Sheet（通常版）の中身が、iOS の読み上げでひとつの塊にまとめられず、
 * フッターのボタン・入力欄・選択肢に 1 つずつ届く（#890 の Popover と同じ原因）。
 *
 * RN の Pressable は accessible を省略すると true になる（react-native の Pressable.js:
 * `accessible: accessible !== false`）。iOS はそれを isAccessibilityElement にそのまま渡し
 * （RCTViewComponentView.mm）、UIKit は accessibility element の中の子を VoiceOver から見せない。
 * Dialog / Sheet は「背景をタップで閉じる」全画面の Pressable と「中のタップを止める」Pressable で
 * 中身を包んでいたため、iOS では Dialog / Sheet 全体が 1 つの要素になり（読み上げ名は中の文字の連結）、
 * フッターのボタンや入力欄に届かなかった。土台にした AlertDialog / Select なども同じ。
 *
 * 包みの Pressable を accessible={false} にし、閉じる操作は VoiceOver の「戻る」ジェスチャ
 * （onAccessibilityEscape）で残す。戻るは Android の戻る（Modal の onRequestClose）と同じく
 * 常に onClose を呼ぶ（Dialog の dismissOnBackdrop・Sheet の dismissible は背景タップだけに効く）。
 *
 * Sheet の snap 版（#999）は背景が中身を包まない兄弟なので塊にはならないが、背景の Pressable が
 * 名前の無い要素として VoiceOver の順番に入る点と、「戻る」の受け手（背景とパネル・footer の共通の祖先の
 * View）を同じ仕掛けで確かめる。
 *
 * react-native は react-native-web に差し替え、Modal を素の div に、Pressable を
 * 「RN と同じく accessible の既定を true にした」div に置き換えて、iOS の規則
 * （accessibility element の子孫は読み上げに出ない）で中身に届くかを確かめる。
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
  // View の onAccessibilityEscape も記録する（snap 版の Sheet は Pressable ではなく View で受ける。#999）。
  // react-native-web の View は onAccessibilityEscape を DOM に出さないので、dataSet で目印を付ける
  const ActualView = actual.View as React.ComponentType<Record<string, unknown>>
  const View = ReactModule.forwardRef<unknown, Record<string, unknown>>(function View(props, ref) {
    const { onAccessibilityEscape, dataSet, ...rest } = props as {
      onAccessibilityEscape?: () => void
      dataSet?: Record<string, string>
    }
    const [id] = ReactModule.useState(() => String(++nextId))
    if (onAccessibilityEscape) escapeHandlers.set(id, onAccessibilityEscape)
    return ReactModule.createElement(ActualView, {
      ...rest,
      ref,
      dataSet: onAccessibilityEscape ? { ...dataSet, escapeHandler: id } : dataSet,
    })
  })
  return { ...actual, Modal, Pressable, View }
})

import { Pressable, Text, TextInput } from "react-native"
import { AlertDialog } from "../src/native/components/AlertDialog"
import { Dialog } from "../src/native/components/Dialog"
import { Select } from "../src/native/components/Select"
import { Sheet } from "../src/native/components/Sheet"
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
    const id = p.getAttribute("data-pressable") ?? p.getAttribute("data-escape-handler")
    const handler = id ? escapeHandlers.get(id) : undefined
    if (handler) {
      act(() => handler())
      return true
    }
    p = p.parentElement
  }
  return false
}

function FooterButton({ label, onPress = () => {} }: { label: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <Text>{label}</Text>
    </Pressable>
  )
}

const positions = ["center", "top", "fullscreen"] as const

describe("native Dialog の読み上げのまとまり（iOS）", () => {
  it.each(positions)("position=%s: フッターのボタンと本文の入力欄に VoiceOver が届く", (position) => {
    render(
      <Dialog
        open
        onClose={() => {}}
        position={position}
        title="名前を変更"
        footer={
          <>
            <FooterButton label="キャンセル" />
            <FooterButton label="保存" />
          </>
        }
      >
        <TextInput testID="name-input" />
      </Dialog>,
    )
    expect(reachableByVoiceOver(pressableWithText("キャンセル"))).toBe(true)
    expect(reachableByVoiceOver(pressableWithText("保存"))).toBe(true)
    const input = host.querySelector<HTMLElement>('[data-testid="name-input"]')!
    expect(input).not.toBeNull()
    expect(noAccessibleAncestor(input)).toBe(true)
  })

  it("見出し・説明の文字が、包みの要素の読み上げ名にまとめられない", () => {
    render(<Dialog open onClose={() => {}} title="削除しますか" description="元に戻せません" />)
    const wrappers = Array.from(host.querySelectorAll<HTMLElement>("[data-pressable]"))
    expect(wrappers.length).toBeGreaterThan(0)
    for (const w of wrappers) expect(w.getAttribute("data-a11y-element")).toBe("false")
  })

  it("AlertDialog（Dialog の上に作った部品）のボタンにも届く", () => {
    render(
      <AlertDialog
        open
        onClose={() => {}}
        title="削除しますか"
        confirmLabel="削除する"
        cancelLabel="やめる"
        onConfirm={() => {}}
      />,
    )
    expect(reachableByVoiceOver(pressableWithText("削除する"))).toBe(true)
    expect(reachableByVoiceOver(pressableWithText("やめる"))).toBe(true)
  })

  it.each([true, false])(
    "VoiceOver の「戻る」ジェスチャで閉じられる（dismissOnBackdrop=%s。Android の戻ると同じ）",
    (dismissOnBackdrop) => {
      const onClose = vi.fn()
      render(
        <Dialog open onClose={onClose} dismissOnBackdrop={dismissOnBackdrop} footer={<FooterButton label="保存" />} />,
      )
      expect(performEscapeFrom(pressableWithText("保存"))).toBe(true)
      expect(onClose).toHaveBeenCalledTimes(1)
    },
  )

  it("目で見て使うときの挙動は変わらない: 背景を押すと閉じ、パネルを押しても閉じない", () => {
    const onClose = vi.fn()
    const onSave = vi.fn()
    render(<Dialog open onClose={onClose} title="t" footer={<FooterButton label="保存" onPress={onSave} />} />)
    const [backdrop, panel] = Array.from(host.querySelectorAll<HTMLElement>("[data-rn-modal] [data-pressable]"))
    act(() => panel.click())
    expect(onClose).not.toHaveBeenCalled()
    act(() => pressableWithText("保存").click())
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    act(() => backdrop.click())
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it("dismissOnBackdrop={false} と fullscreen は、背景を押しても閉じない（従来どおり）", () => {
    const onClose = vi.fn()
    render(<Dialog open onClose={onClose} dismissOnBackdrop={false} title="t" />)
    act(() => host.querySelector<HTMLElement>("[data-rn-modal] [data-pressable]")!.click())
    render(<Dialog open onClose={onClose} position="fullscreen" title="t" />)
    act(() => host.querySelector<HTMLElement>("[data-rn-modal] [data-pressable]")!.click())
    expect(onClose).not.toHaveBeenCalled()
  })
})

const sides = ["bottom", "top", "left", "right"] as const

describe("native Sheet（通常版）の読み上げのまとまり（iOS）", () => {
  it.each(sides)("side=%s: 中のボタンと入力欄に VoiceOver が届く", (side) => {
    render(
      <Sheet open onClose={() => {}} side={side} title="絞り込み">
        <TextInput testID="sheet-input" />
        <FooterButton label="適用" />
      </Sheet>,
    )
    expect(reachableByVoiceOver(pressableWithText("適用"))).toBe(true)
    const input = host.querySelector<HTMLElement>('[data-testid="sheet-input"]')!
    expect(input).not.toBeNull()
    expect(noAccessibleAncestor(input)).toBe(true)
  })

  it("Select（Sheet の上に作った部品）の選択肢に届く", () => {
    const options = [
      { value: "a", label: "りんご" },
      { value: "b", label: "みかん" },
    ]
    render(<Select value="a" onChange={() => {}} options={options} placeholder="果物" />)
    // トリガ（読み上げ名＝選択中のラベル）を押して開く
    act(() => host.querySelector<HTMLElement>('[data-pressable][aria-label="りんご"]')!.click())
    const optionEls = Array.from(host.querySelectorAll<HTMLElement>("[data-rn-modal] [data-pressable]")).filter(
      (e) => e.getAttribute("data-role") === "radio",
    )
    expect(optionEls.length).toBe(2)
    for (const o of optionEls) expect(reachableByVoiceOver(o)).toBe(true)
  })

  it.each([true, false])(
    "VoiceOver の「戻る」ジェスチャで閉じられる（dismissible=%s。Android の戻ると同じ）",
    (dismissible) => {
      const onClose = vi.fn()
      render(
        <Sheet open onClose={onClose} dismissible={dismissible}>
          <FooterButton label="適用" />
        </Sheet>,
      )
      expect(performEscapeFrom(pressableWithText("適用"))).toBe(true)
      expect(onClose).toHaveBeenCalledTimes(1)
    },
  )

  it("目で見て使うときの挙動は変わらない: 背景を押すと閉じ、パネルを押しても閉じない。dismissible={false} は背景でも閉じない", () => {
    const onClose = vi.fn()
    render(
      <Sheet open onClose={onClose} title="t">
        <FooterButton label="適用" />
      </Sheet>,
    )
    const [backdrop, panel] = Array.from(host.querySelectorAll<HTMLElement>("[data-rn-modal] [data-pressable]"))
    act(() => panel.click())
    expect(onClose).not.toHaveBeenCalled()
    act(() => backdrop.click())
    expect(onClose).toHaveBeenCalledTimes(1)

    render(
      <Sheet open onClose={onClose} dismissible={false} title="t">
        <FooterButton label="適用" />
      </Sheet>,
    )
    act(() => host.querySelector<HTMLElement>("[data-rn-modal] [data-pressable]")!.click())
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe("native Sheet（snap 版）の読み上げ（iOS・#999）", () => {
  function SnapSheet({ onClose = () => {}, dismissible }: { onClose?: () => void; dismissible?: boolean }) {
    return (
      <Sheet
        open
        onClose={onClose}
        dismissible={dismissible}
        title="カメラの操作"
        snapPoints={[0.3, 0.62, 0.9]}
        initialSnap={0.62}
        footer={<FooterButton label="隠す" />}
      >
        <FooterButton label="本文のボタン" />
      </Sheet>
    )
  }

  it("背景の Pressable が名前の無い accessibility element にならない（通常版と同じ）", () => {
    render(<SnapSheet />)
    const all = Array.from(host.querySelectorAll<HTMLElement>("[data-rn-modal] [data-pressable]"))
    expect(all.length).toBeGreaterThan(0)
    const unnamed = all.filter(
      (e) => reachableByVoiceOver(e) && !e.getAttribute("aria-label") && (e.textContent ?? "") === "",
    )
    expect(unnamed).toHaveLength(0)
    // 中のボタンには届く（snap 版は scrim が中身を包まないので、もとから届いていた）
    expect(reachableByVoiceOver(pressableWithText("本文のボタン"))).toBe(true)
    expect(reachableByVoiceOver(pressableWithText("隠す"))).toBe(true)
  })

  it.each([true, false])(
    "VoiceOver の「戻る」ジェスチャで、本文・footer のどちらにフォーカスがあっても閉じられる（dismissible=%s。Android の戻ると同じ）",
    (dismissible) => {
      const onClose = vi.fn()
      render(<SnapSheet onClose={onClose} dismissible={dismissible} />)
      expect(performEscapeFrom(pressableWithText("本文のボタン"))).toBe(true)
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(performEscapeFrom(pressableWithText("隠す"))).toBe(true)
      expect(onClose).toHaveBeenCalledTimes(2)
    },
  )

  it("目で見て使うときの挙動は変わらない: 背景を押すと閉じ、dismissible={false} は背景でも閉じない", () => {
    const onClose = vi.fn()
    render(<SnapSheet onClose={onClose} />)
    const backdrop = () => {
      const el = Array.from(host.querySelectorAll<HTMLElement>("[data-rn-modal] [data-pressable]")).find(
        (e) => (e.textContent ?? "") === "" && !e.getAttribute("aria-label"),
      )
      if (!el) throw new Error("backdrop not found")
      return el
    }
    act(() => backdrop().click())
    expect(onClose).toHaveBeenCalledTimes(1)

    render(<SnapSheet onClose={onClose} dismissible={false} />)
    act(() => backdrop().click())
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
