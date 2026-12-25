import React from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { page } from "vitest/browser"

/**
 * native の Dialog は、中の入力欄でキーボードが出ても、footer の確定ボタンがキーボードに隠れないこと（issue #1032）。
 *
 * react-native は react-native-web に差し替えて描く（vitest.forced-colors.config.ts の alias）。
 * react-native-web の KeyboardAvoidingView はただの View で、キーボードのイベントも来ないので、
 * RN 0.86 の KeyboardAvoidingView の behavior="padding" と同じ式（`max(frame.y + frame.height - keyboardY, 0)`。
 * frame は onLayout の親からの位置、keyboardY はキーボードの上端の画面の座標）で下を空ける代役に差し替える。
 * キーボードの上端は、iOS の標準のキーボード（予測変換の帯つき）の高さ（SE 260pt・iPhone 15 336pt・16 Pro Max 346pt）を
 * 画面の下から引いた推定（issue #1032 の実測と同じ）。Platform.OS は "ios" にする（react-native-web は "web"）。
 *
 * 文言はぴたDIY のプロジェクトの「名前を変える」（apps/mobile/app/(tabs)/build.tsx:163-181）。
 * 文字の倍率（RN の fontScale）は native-dialog-large-text.test.tsx と同じく、`resolveTypo` の fontSize / lineHeight を
 * 倍率倍にして再現する。ブラウザと実機（Yoga）では文字の幅が数 px ずれうるので、ここで固定するのは
 * 「キーボードの上に残る・画面の中に残る・キーボードが出ていない間は位置が変わらない」という形。
 * iPhone の実機・シミュレーターでの確認は contracts/native-device-verification.json の keyboard が担う。
 */

const env = vi.hoisted(() => ({
  fontScale: 1,
  os: "ios" as string,
  keyboard: { height: 0, listeners: new Set<() => void>() },
}))

vi.mock("@/native/typography", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/native/typography")>()
  return {
    ...orig,
    resolveTypo: (variant: Parameters<typeof orig.resolveTypo>[0]) => {
      const style = orig.resolveTypo(variant)
      const k = env.fontScale
      return {
        ...style,
        fontSize: typeof style.fontSize === "number" ? style.fontSize * k : style.fontSize,
        lineHeight: typeof style.lineHeight === "number" ? style.lineHeight * k : style.lineHeight,
      }
    },
  }
})

vi.mock("react-native", async (importOriginal) => {
  const orig = await importOriginal<typeof import("react-native")>()
  const ReactModule = await import("react")
  type KavProps = React.ComponentProps<typeof orig.KeyboardAvoidingView>
  /** RN 0.86 の KeyboardAvoidingView（behavior="padding"）の代役。キーボードは env.keyboard で出し入れする */
  function KeyboardAvoidingView({
    behavior,
    enabled = true,
    keyboardVerticalOffset = 0,
    style,
    children,
    onLayout,
    ...rest
  }: KavProps) {
    const [frame, setFrame] = ReactModule.useState<{ y: number; height: number } | null>(null)
    const [, rerender] = ReactModule.useReducer((n: number) => n + 1, 0)
    ReactModule.useEffect(() => {
      env.keyboard.listeners.add(rerender)
      return () => {
        env.keyboard.listeners.delete(rerender)
      }
    }, [])
    const keyboardY = window.innerHeight - env.keyboard.height - keyboardVerticalOffset
    const bottom = env.keyboard.height > 0 && frame ? Math.max(frame.y + frame.height - keyboardY, 0) : 0
    return ReactModule.createElement(
      orig.View,
      {
        ...rest,
        style: behavior === "padding" ? [style, { paddingBottom: enabled ? bottom : 0 }] : style,
        onLayout: (e: Parameters<NonNullable<KavProps["onLayout"]>>[0]) => {
          setFrame({ y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height })
          onLayout?.(e)
        },
      },
      children,
    )
  }
  return {
    ...orig,
    KeyboardAvoidingView,
    Platform: new Proxy(orig.Platform, {
      get: (target, key) => (key === "OS" ? env.os : Reflect.get(target, key)),
    }),
    useWindowDimensions: () => ({ ...orig.useWindowDimensions(), fontScale: env.fontScale }),
  }
})

import { KeyboardAvoidingView, Text } from "react-native"
import { AlertDialog } from "@/native/components/AlertDialog"
import { Button } from "@/native/components/Button"
import { Dialog, type DialogPosition } from "@/native/components/Dialog"
import { FormField } from "@/native/components/FormField"
import { Input } from "@/native/components/Input"
import { Stack } from "@/native/components/Stack"
import { ThemeProvider } from "@/native/theme/ThemeProvider"
import { SafeAreaInsetsProvider } from "@/native/theme/SafeAreaInsetsProvider"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | undefined
let container: HTMLDivElement | undefined

function cleanup() {
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
  container = undefined
}

afterEach(() => {
  cleanup()
  env.fontScale = 1
  env.os = "ios"
  env.keyboard.height = 0
})

const settle = async () => {
  // onLayout（ResizeObserver）→ 代役の KeyboardAvoidingView の余白 → ScrollView の onLayout の順に落ち着くのを待つ
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r, 50))
    act(() => {})
  }
}

async function mount(node: React.ReactNode, width: number, height: number, scale = 1) {
  cleanup()
  await page.viewport(width, height)
  env.fontScale = scale
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<ThemeProvider>{node}</ThemeProvider>))
  await settle()
}

/** キーボードを出す（height 0 で閉じる）。autoFocus の欄はダイアログが開いた直後に出る */
async function setKeyboard(height: number) {
  env.keyboard.height = height
  act(() => env.keyboard.listeners.forEach((l) => l()))
  await settle()
}

/** 文字だけを持つ要素（react-native-web の Text）。Modal は body 直下に描かれる */
function textEl(text: string) {
  const el = Array.from(document.body.querySelectorAll<HTMLElement>("*")).find(
    (n) => n.children.length === 0 && n.textContent === text,
  )
  if (!el) throw new Error(`text "${text}" not found`)
  return el
}

function buttonOf(text: string) {
  const el = textEl(text).closest<HTMLElement>('[role="button"]')
  if (!el) throw new Error(`button "${text}" not found`)
  return el
}

/** パネル（角丸 22 の面。fullscreen は角丸 0 なので使わない） */
function panelOf(text: string) {
  let el: HTMLElement | null = textEl(text).parentElement
  while (el && getComputedStyle(el).borderTopLeftRadius !== "22px") el = el.parentElement
  if (!el) throw new Error("panel not found")
  return el
}

/** 見出し・説明・children を包むスクロールの枠 */
function scrollerOf(text: string) {
  let el: HTMLElement | null = textEl(text).parentElement
  while (el && !["auto", "scroll", "hidden"].includes(getComputedStyle(el).overflowY)) el = el.parentElement
  if (!el) throw new Error("scroller not found")
  return el
}

function inputOf(label: string) {
  const el = document.body.querySelector<HTMLElement>(`input[aria-label="${label}"], textarea[aria-label="${label}"]`)
  if (!el) throw new Error(`input "${label}" not found`)
  return el
}

type Rect = { top: number; bottom: number; left: number; right: number }
const rectOf = (el: HTMLElement): Rect => {
  const b = el.getBoundingClientRect()
  return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }
}

function expectSameRect(actual: Rect, expected: Rect) {
  expect(Math.abs(actual.top - expected.top)).toBeLessThanOrEqual(0.6)
  expect(Math.abs(actual.bottom - expected.bottom)).toBeLessThanOrEqual(0.6)
  expect(Math.abs(actual.left - expected.left)).toBeLessThanOrEqual(0.6)
  expect(Math.abs(actual.right - expected.right)).toBeLessThanOrEqual(0.6)
}

// ---------------------------------------------------------------------------
// ぴたDIY の「名前を変える」
// ---------------------------------------------------------------------------

const TITLE = "名前を変える"
const FIELD = "プロジェクトの名前"
const CANCEL = "やめる"
const CONFIRM = "変える"

function RenameDialog({
  position,
  wrapChildren = false,
  children,
}: {
  position?: DialogPosition
  wrapChildren?: boolean
  children?: React.ReactNode
}) {
  const field = (
    <FormField label={FIELD} description="40文字まで">
      <Input value="本棚" onChangeText={() => {}} maxLength={40} accessibilityLabel={FIELD} />
    </FormField>
  )
  return (
    <Dialog
      open
      onClose={() => {}}
      title={TITLE}
      position={position}
      footer={
        <Stack direction="row" gap={2} justify="flex-end">
          <Button variant="ghost-neutral" onPress={() => {}}>
            {CANCEL}
          </Button>
          <Button variant="primary" onPress={() => {}}>
            {CONFIRM}
          </Button>
        </Stack>
      }
    >
      {children}
      {wrapChildren ? <KeyboardAvoidingView behavior="padding">{field}</KeyboardAvoidingView> : field}
    </Dialog>
  )
}

function renameRects() {
  return {
    panel: rectOf(panelOf(TITLE)),
    title: rectOf(textEl(TITLE)),
    input: rectOf(inputOf(FIELD)),
    cancel: rectOf(buttonOf(CANCEL)),
    confirm: rectOf(buttonOf(CONFIRM)),
  }
}

/** [幅, 高さ, キーボードの高さ（予測変換の帯つき）, safe-area の上, 下] */
const PHONES: [string, number, number, number, number, number][] = [
  ["iPhone SE", 375, 667, 260, 20, 0],
  ["iPhone 15", 393, 852, 336, 59, 34],
  ["iPhone 16 Pro Max", 440, 956, 346, 62, 34],
]
const SCALES = [1, 1.235, 1.353]

describe("キーボードが出ても「変える」「やめる」がキーボードの上に残る（#1032）", () => {
  for (const [name, w, h, kb] of PHONES) {
    it.each(SCALES)(`${name}（${w}×${h}・キーボード ${kb}）・倍率 %s`, async (k) => {
      await mount(<RenameDialog />, w, h, k)
      await setKeyboard(kb)
      const keyboardTop = h - kb
      const r = renameRects()
      // 以前は SE・倍率 1 で「変える」が 388〜432 にあり、キーボード（上端 407）に 25px 隠れていた
      for (const key of ["confirm", "cancel", "input", "title"] as const) {
        expect(r[key].bottom).toBeLessThanOrEqual(keyboardTop + 0.5)
      }
      // パネルは画面の上にはみ出さない（外側の余白 16 の内側）
      expect(r.panel.top).toBeGreaterThanOrEqual(16 - 0.5)
      expect(r.panel.bottom).toBeLessThanOrEqual(keyboardTop - 16 + 0.5)
      // 中身は収まっているので、スクロールは止めたまま
      expect(getComputedStyle(scrollerOf(TITLE)).overflowY).toBe("hidden")
    })
  }

  it("safe-area を供給した iPhone 15 でも、ボタンはキーボードの上に残る", async () => {
    await mount(
      <SafeAreaInsetsProvider insets={{ top: 59, bottom: 34 }}>
        <RenameDialog />
      </SafeAreaInsetsProvider>,
      393,
      852,
      1.353,
    )
    await setKeyboard(336)
    expect(rectOf(buttonOf(CONFIRM)).bottom).toBeLessThanOrEqual(852 - 336 + 0.5)
    expect(rectOf(panelOf(TITLE)).top).toBeGreaterThanOrEqual(16 + 59 - 0.5)
  })

  it("キーボードを閉じると、開く前と同じ位置に戻る", async () => {
    await mount(<RenameDialog />, 375, 667)
    const before = renameRects()
    await setKeyboard(260)
    expect(rectOf(buttonOf(CONFIRM)).bottom).toBeLessThan(before.confirm.bottom)
    await setKeyboard(0)
    const after = renameRects()
    for (const key of ["panel", "title", "input", "cancel", "confirm"] as const) expectSameRect(after[key], before[key])
  })
})

// ---------------------------------------------------------------------------
// キーボードが出ていない間・Android は従来どおり
// ---------------------------------------------------------------------------

describe("キーボードが出ていない間は、位置・見た目が変わらない（#1032）", () => {
  it.each(SCALES)("iPhone SE・倍率 %s: iOS（キーボードなし）と、キーボードを避けない Android で同じ位置", async (k) => {
    env.os = "android"
    await mount(<RenameDialog />, 375, 667, k)
    const android = renameRects()
    env.os = "ios"
    await mount(<RenameDialog />, 375, 667, k)
    const ios = renameRects()
    for (const key of ["panel", "title", "input", "cancel", "confirm"] as const) expectSameRect(ios[key], android[key])
  })

  it("入力欄の無い AlertDialog も、iOS と Android で同じ位置（キーボードが出ていなければ何もしない）", async () => {
    const node = (
      <AlertDialog open onClose={() => {}} title="削除しますか？" description="元に戻せません。" confirmLabel="削除" destructive />
    )
    env.os = "android"
    await mount(node, 375, 667)
    const android = { panel: rectOf(panelOf("削除しますか？")), confirm: rectOf(buttonOf("削除")) }
    env.os = "ios"
    await mount(node, 375, 667)
    expectSameRect(rectOf(panelOf("削除しますか？")), android.panel)
    expectSameRect(rectOf(buttonOf("削除")), android.confirm)
  })

  it("背景の暗い幕は 1 枚で、キーボードの裏（空けた分）まで続く", async () => {
    await mount(<RenameDialog />, 375, 667)
    await setKeyboard(260)
    /** その点の一番手前の要素から body までで、色を持つ要素 */
    const paintedAt = (x: number, y: number) => {
      const painted: string[] = []
      for (let el = document.elementFromPoint(x, y) as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
        const bg = getComputedStyle(el).backgroundColor
        if (bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") painted.push(bg)
      }
      return painted
    }
    // パネルの外の上端: 幕が 1 枚だけ（重ねて濃くならない）
    const top = paintedAt(187, 4)
    expect(top).toHaveLength(1)
    // 画面の下端のすぐ上（キーボードの裏）にも同じ幕がある
    expect(paintedAt(187, 660)).toEqual(top)
  })
})

describe("Android は Sheet（#791）と同じく Modal の adjustResize に任せ、Dialog は何もしない（#1032）", () => {
  it("キーボードの通知が来ても、Dialog の位置は変わらない", async () => {
    env.os = "android"
    await mount(<RenameDialog />, 375, 667)
    const before = renameRects()
    await setKeyboard(260)
    expectSameRect(renameRects().confirm, before.confirm)
  })
})

// ---------------------------------------------------------------------------
// 位置・中身の長さ・使う側の包み
// ---------------------------------------------------------------------------

const LONG = Array.from(
  { length: 8 },
  (_, i) => `${i + 1}. 板の厚みと棚の奥行きを確かめてから、柱の位置を決めます。ネジは下穴を開けてから締めます。`,
)

describe("位置と中身の長さ（#1032）", () => {
  it("top: キーボードが出てもパネルの上端は動かず、ボタンはキーボードの上", async () => {
    await mount(<RenameDialog position="top" />, 375, 667)
    const before = renameRects()
    await setKeyboard(260)
    const after = renameRects()
    expect(Math.abs(after.panel.top - before.panel.top)).toBeLessThanOrEqual(0.6)
    expect(after.confirm.bottom).toBeLessThanOrEqual(667 - 260 + 0.5)
  })

  it("中身が長いとき: パネルはキーボードの上の高さに縮み、ボタンは見えたまま、本文はスクロールで入力欄まで届く", async () => {
    await mount(
      <RenameDialog>
        {LONG.map((line) => (
          <Text key={line}>{line}</Text>
        ))}
      </RenameDialog>,
      375,
      667,
    )
    await setKeyboard(260)
    const keyboardTop = 667 - 260
    const panel = rectOf(panelOf(TITLE))
    expect(panel.top).toBeGreaterThanOrEqual(16 - 0.5)
    expect(panel.bottom).toBeLessThanOrEqual(keyboardTop - 16 + 0.5)
    const confirm = rectOf(buttonOf(CONFIRM))
    expect(confirm.bottom).toBeLessThanOrEqual(keyboardTop + 0.5)
    expect(confirm.top).toBeGreaterThanOrEqual(panel.top)
    const scroller = scrollerOf(TITLE)
    expect(getComputedStyle(scroller).overflowY).toBe("auto")
    scroller.scrollTop = scroller.scrollHeight
    await new Promise((r) => setTimeout(r, 0))
    expect(rectOf(inputOf(FIELD)).bottom).toBeLessThanOrEqual(rectOf(scroller).bottom + 0.5)
    // スクロールの枠は footer と重ならない
    expect(rectOf(scroller).bottom).toBeLessThanOrEqual(confirm.top + 0.5)
  })

  it("fullscreen: footer はキーボードの上", async () => {
    await mount(<RenameDialog position="fullscreen" />, 375, 667)
    await setKeyboard(260)
    expect(rectOf(buttonOf(CONFIRM)).bottom).toBeLessThanOrEqual(667 - 260 + 0.5)
    expect(rectOf(inputOf(FIELD)).bottom).toBeLessThanOrEqual(667 - 260 + 0.5)
  })
})

// Dialog の外（画面）を包む KeyboardAvoidingView は、RN では Modal が別の根（iOS は別の view controller）に描かれるので
// Dialog の中身に届かない（react-native-web でも Modal は body 直下に描かれる）。どの実装でも通るため、ここでは検査しない
describe("使う側がすでに KeyboardAvoidingView で包んでいても、二重に動かない（#1032）", () => {
  it("children の入力欄を包んでいても、ボタンの位置は包まないときと同じ", async () => {
    await mount(<RenameDialog />, 375, 667)
    await setKeyboard(260)
    const plain = renameRects()
    await mount(<RenameDialog wrapChildren />, 375, 667)
    await setKeyboard(260)
    const wrapped = renameRects()
    for (const key of ["panel", "input", "confirm"] as const) expectSameRect(wrapped[key], plain[key])
  })
})
