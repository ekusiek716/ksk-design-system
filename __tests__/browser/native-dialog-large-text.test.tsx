import { afterEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { ScrollView, View } from "react-native"
import { page } from "vitest/browser"

/**
 * native の Dialog・AlertDialog・ConfirmDialog は、文字を大きくして中身が画面より高くなっても、
 * footer のボタンが画面の中に残り、見出し・説明はスクロールで読めること（issue #1024）。
 * 標準の文字の範囲（倍率 1〜1.353）では、見た目（位置・大きさ）が直す前と同じであること。
 *
 * 文字の倍率（RN の fontScale）は、`resolveTypo` が返す fontSize と lineHeight だけを倍率倍にして
 * 再現する（iOS・Android の RN は Text の文字と行の高さだけを倍率倍にし、余白・枠・gap は変えない）。
 * Dialog が footer を縦に積むかの判断に使う `useWindowDimensions().fontScale` も同じ倍率にする
 * （react-native-web は常に 1 を返すため）。
 * 倍率は iOS の本文（17pt）の段階 1.647 / 1.941 / 2.353 / 2.765 / 3.118（AX1〜AX5。issue の実測と同じ）と、
 * RN が iOS で返す fontScale 1.786 / 2.143 / 2.643 / 3.143 / 3.571（AX1〜AX5）の両方。
 *
 * 文言は資格アプリの模試の提出の確認（exam-kit MockExamScreen → ConfirmModal → DS の ConfirmDialog）。
 * react-native は react-native-web に差し替えて描く（vitest.forced-colors.config.ts の alias）。
 * ブラウザと実機（Yoga）では文字の幅が数 px ずれうるので、ここで固定するのは「画面の中に残る・
 * 重ならない・スクロールで届く」という形と、標準の文字のときの寸法。実機での確認は
 * contracts/native-device-verification.json の font-scale が担う。
 */

const fontScale = vi.hoisted(() => ({ value: 1 }))
vi.mock("@/native/typography", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/native/typography")>()
  return {
    ...orig,
    resolveTypo: (variant: Parameters<typeof orig.resolveTypo>[0]) => {
      const style = orig.resolveTypo(variant)
      const k = fontScale.value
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
  return {
    ...orig,
    useWindowDimensions: () => ({ ...orig.useWindowDimensions(), fontScale: fontScale.value }),
  }
})

import { AlertDialog } from "@/native/components/AlertDialog"
import { ConfirmDialog } from "@/native/components/ConfirmDialog"
import { Dialog } from "@/native/components/Dialog"
import { Button } from "@/native/components/Button"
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
  fontScale.value = 1
})

async function mount(node: React.ReactNode, width: number, height: number, scale: number) {
  cleanup()
  await page.viewport(width, height)
  fontScale.value = scale
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<ThemeProvider>{node}</ThemeProvider>))
  // ScrollView の onLayout / onContentSizeChange（ResizeObserver）でスクロールの可否が決まるのを待つ
  await new Promise((r) => setTimeout(r, 50))
  act(() => {})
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

/** パネル（角丸 22 の面） */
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

const box = (el: HTMLElement) => el.getBoundingClientRect()

function expectInside(inner: DOMRect, outer: { top: number; bottom: number; left: number; right: number }) {
  expect(inner.top).toBeGreaterThanOrEqual(outer.top - 0.5)
  expect(inner.bottom).toBeLessThanOrEqual(outer.bottom + 0.5)
  expect(inner.left).toBeGreaterThanOrEqual(outer.left - 0.5)
  expect(inner.right).toBeLessThanOrEqual(outer.right + 0.5)
}

const TITLE = "提出しますか？"
const DESC = "未回答は不正解として採点されます。（未回答 12問）\n見直しマークの付いた問題が 3問あります。"
const CONFIRM = "提出する"
const CANCEL = "まだ見直す"

const submitDialog = (
  <ConfirmDialog open onClose={() => {}} title={TITLE} description={DESC} confirmLabel={CONFIRM} cancelLabel={CANCEL} />
)

// ---------------------------------------------------------------------------
// 標準の文字の範囲: 直す前（main@db919f6）と同じ寸法
// ---------------------------------------------------------------------------

type Rect = { top: number; bottom: number; left: number; right: number }
/** main@db919f6（直す前）の同じテストの実測。横並び・右寄せ・パネルは中央 */
const BEFORE_FIX: { w: number; h: number; k: number; panel: Rect; title: Rect; desc: Rect; cancel: Rect; confirm: Rect }[] = [
  {
    w: 375, h: 667, k: 1,
    panel: { top: 224, bottom: 443, left: 16, right: 359 },
    title: { top: 244, bottom: 271, left: 36, right: 339 },
    desc: { top: 283, bottom: 367, left: 36, right: 339 },
    cancel: { top: 379, bottom: 423, left: 121.6, right: 231 },
    confirm: { top: 379, bottom: 423, left: 239, right: 339 },
  },
  {
    w: 393, h: 852, k: 1,
    panel: { top: 316.5, bottom: 535.5, left: 16, right: 377 },
    title: { top: 336.5, bottom: 363.5, left: 36, right: 357 },
    desc: { top: 375.5, bottom: 459.5, left: 36, right: 357 },
    cancel: { top: 471.5, bottom: 515.5, left: 139.6, right: 249 },
    confirm: { top: 471.5, bottom: 515.5, left: 257, right: 357 },
  },
  {
    w: 375, h: 667, k: 1.353,
    panel: { top: 185.5, bottom: 481.5, left: 16, right: 359 },
    title: { top: 205.5, bottom: 242, left: 36, right: 339 },
    desc: { top: 254, bottom: 405.5, left: 36, right: 339 },
    cancel: { top: 417.5, bottom: 461.5, left: 84.5, right: 216.8 },
    confirm: { top: 417.5, bottom: 461.5, left: 224.8, right: 339 },
  },
]

function expectSameRect(actual: DOMRect, expected: Rect) {
  expect(Math.abs(actual.top - expected.top)).toBeLessThanOrEqual(0.6)
  expect(Math.abs(actual.bottom - expected.bottom)).toBeLessThanOrEqual(0.6)
  expect(Math.abs(actual.left - expected.left)).toBeLessThanOrEqual(0.6)
  expect(Math.abs(actual.right - expected.right)).toBeLessThanOrEqual(0.6)
}

describe("標準の文字の範囲では、見た目が直す前と同じ（#1024）", () => {
  for (const b of BEFORE_FIX) {
    it(`${b.w}×${b.h}・倍率 ${b.k}: パネル・見出し・説明・ボタンの位置と大きさが同じ`, async () => {
      await mount(submitDialog, b.w, b.h, b.k)
      expectSameRect(box(panelOf(TITLE)), b.panel)
      expectSameRect(box(textEl(TITLE)), b.title)
      expectSameRect(box(textEl(DESC)), b.desc)
      expectSameRect(box(buttonOf(CANCEL)), b.cancel)
      expectSameRect(box(buttonOf(CONFIRM)), b.confirm)
      // 中身は収まっているのでスクロールは止めたまま
      expect(getComputedStyle(scrollerOf(TITLE)).overflowY).toBe("hidden")
    })
  }

  it("safe-area を供給しても、center のパネルの位置は変わらない（上下に同じ量を空ける）", async () => {
    await mount(
      <SafeAreaInsetsProvider insets={{ top: 59, bottom: 34 }}>{submitDialog}</SafeAreaInsetsProvider>,
      393,
      852,
      1,
    )
    expectSameRect(box(panelOf(TITLE)), BEFORE_FIX[1].panel)
    expectSameRect(box(buttonOf(CONFIRM)), BEFORE_FIX[1].confirm)
  })
})

// ---------------------------------------------------------------------------
// 大きな文字: ボタンは画面の中、中身はスクロールで届く
// ---------------------------------------------------------------------------

const LARGE_SCALES = [1.647, 1.786, 1.941, 2.143, 2.353, 2.643, 2.765, 3.118, 3.143, 3.571]
const VIEWPORTS: [number, number][] = [
  [375, 667], // iPhone SE
  [393, 852], // iPhone 15
  [320, 568], // iPhone SE（第 1 世代）
]

describe("大きな文字でも、模試の「提出しますか？」のボタンが画面の中に残る（#1024）", () => {
  for (const [w, h] of VIEWPORTS) {
    it.each(LARGE_SCALES)(`${w}×${h}・倍率 %s: 「提出する」「まだ見直す」が画面とパネルの中・縦に積んで重ならない`, async (k) => {
      await mount(submitDialog, w, h, k)
      const screen = { top: 0, bottom: h, left: 0, right: w }
      const panel = box(panelOf(TITLE))
      // 以前はパネルが画面の上下へはみ出した（375×667・2.765 で −74 〜 741）
      expectInside(panel, { top: 16, bottom: h - 16, left: 16, right: w - 16 })
      const confirm = box(buttonOf(CONFIRM))
      const cancel = box(buttonOf(CANCEL))
      expectInside(confirm, screen)
      expectInside(cancel, screen)
      expectInside(confirm, panel)
      expectInside(cancel, panel)
      // 縦に積む: 確定が上・取り消しが下（Web の flex-col-reverse と同じ順）、全幅で重ならない
      expect(confirm.bottom).toBeLessThanOrEqual(cancel.top + 0.5)
      expect(Math.abs(confirm.width - cancel.width)).toBeLessThanOrEqual(0.5)
    })

    it.each(LARGE_SCALES)(`${w}×${h}・倍率 %s: 見出しの頭から説明の終わりまで、スクロールで読める`, async (k) => {
      await mount(submitDialog, w, h, k)
      const scroller = scrollerOf(TITLE)
      const view = box(scroller)
      // 見出しの頭はスクロールの枠の中（以前は画面の上へはみ出して見えなかった）
      expect(box(textEl(TITLE)).top).toBeGreaterThanOrEqual(view.top - 0.5)
      if (scroller.scrollHeight > scroller.clientHeight + 1) {
        expect(getComputedStyle(scroller).overflowY).toBe("auto")
        scroller.scrollTop = scroller.scrollHeight
        await new Promise((r) => setTimeout(r, 0))
        expect(box(textEl(DESC)).bottom).toBeLessThanOrEqual(box(scroller).bottom + 0.5)
      } else {
        expect(box(textEl(DESC)).bottom).toBeLessThanOrEqual(view.bottom + 0.5)
      }
      // スクロールの枠は footer と重ならない（footer はスクロールの外）
      expect(view.bottom).toBeLessThanOrEqual(box(buttonOf(CONFIRM)).top + 0.5)
    })
  }

  it("中身が短いときは、大きな文字でもパネルは中身の高さのまま・スクロールしない", async () => {
    await mount(
      <AlertDialog open onClose={() => {}} title="削除しますか？" confirmLabel="削除" destructive />,
      375,
      667,
      2.765,
    )
    const panel = box(panelOf("削除しますか？"))
    expect(panel.top).toBeGreaterThan(16)
    expect(panel.bottom).toBeLessThan(667 - 16)
    expect(getComputedStyle(scrollerOf("削除しますか？")).overflowY).toBe("hidden")
    expect(box(buttonOf("削除")).bottom).toBeLessThanOrEqual(box(buttonOf("キャンセル")).top + 0.5)
  })

  it("標準の文字でも 1 行に入りきらない狭い画面（320・倍率 1.353）では、ボタンを折り返して横にはみ出さない", async () => {
    await mount(submitDialog, 320, 568, 1.353)
    const panel = box(panelOf(TITLE))
    for (const label of [CONFIRM, CANCEL]) {
      const b = box(buttonOf(label))
      expectInside(b, { top: 0, bottom: 568, left: panel.left + 20, right: panel.right - 20 })
    }
  })

  it("safe-area を供給すると、画面いっぱいのパネルはノッチとホームインジケータを避ける", async () => {
    await mount(
      <SafeAreaInsetsProvider insets={{ top: 59, bottom: 34 }}>{submitDialog}</SafeAreaInsetsProvider>,
      393,
      852,
      3.571,
    )
    const panel = box(panelOf(TITLE))
    // 上下とも 16 + 大きい方の inset（59）
    expect(Math.abs(panel.top - 75)).toBeLessThanOrEqual(0.6)
    expect(Math.abs(panel.bottom - (852 - 75))).toBeLessThanOrEqual(0.6)
    expectInside(box(buttonOf(CONFIRM)), panel)
    expectInside(box(buttonOf(CANCEL)), panel)
  })

  it("Dialog（children と footer を渡す形・position top）も、大きな文字で footer が画面の中に残る", async () => {
    await mount(
      <SafeAreaInsetsProvider insets={{ top: 47, bottom: 34 }}>
        <Dialog
          open
          onClose={() => {}}
          position="top"
          title="問題一覧"
          description="タップで移動。青＝回答済み"
          footer={
            <View style={{ width: "100%" }}>
              <Button variant="tertiary" onPress={() => {}}>
                閉じる
              </Button>
            </View>
          }
        >
          <View style={{ height: 360 }} />
        </Dialog>
      </SafeAreaInsetsProvider>,
      375,
      667,
      3.118,
    )
    const panel = box(panelOf("問題一覧"))
    expect(Math.abs(panel.top - (16 + 47))).toBeLessThanOrEqual(0.6)
    expect(panel.bottom).toBeLessThanOrEqual(667 - 16 - 34 + 0.5)
    expectInside(box(buttonOf("閉じる")), panel)
    expect(getComputedStyle(scrollerOf("問題一覧")).overflowY).toBe("auto")
  })
})

const listDialog = (
  <Dialog
    open
    onClose={() => {}}
    title="問題一覧"
    description="タップで移動。青＝回答済み"
    footer={
      <View style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Button variant="secondary" onPress={() => {}} accessibilityLabel="縮小">
          ー
        </Button>
        <Button variant="secondary" onPress={() => {}} accessibilityLabel="拡大">
          ＋
        </Button>
        <View style={{ flex: 1 }}>
          <Button variant="primary" onPress={() => {}}>
            閉じる
          </Button>
        </View>
      </View>
    }
  >
    <ScrollView testID="inner-list" style={{ maxHeight: 360 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {Array.from({ length: 60 }, (_, i) => (
          <View key={i} style={{ width: 44, height: 44 }} />
        ))}
      </View>
    </ScrollView>
  </Dialog>
)

/** main@db919f6（直す前）の同じテストの実測 */
const LIST_BEFORE_FIX: { w: number; h: number; panel: Rect; inner: Rect; minus: Rect; plus: Rect; close: Rect }[] = [
  {
    w: 375, h: 667,
    panel: { top: 66, bottom: 601, left: 16, right: 359 },
    inner: { top: 165, bottom: 525, left: 36, right: 339 },
    minus: { top: 537, bottom: 581, left: 36, right: 91.5 },
    plus: { top: 537, bottom: 581, left: 99.5, right: 155 },
    close: { top: 537, bottom: 581, left: 163, right: 339 },
  },
  {
    w: 393, h: 852,
    panel: { top: 158.5, bottom: 693.5, left: 16, right: 377 },
    inner: { top: 257.5, bottom: 617.5, left: 36, right: 357 },
    minus: { top: 629.5, bottom: 673.5, left: 36, right: 91.5 },
    plus: { top: 629.5, bottom: 673.5, left: 99.5, right: 155 },
    close: { top: 629.5, bottom: 673.5, left: 163, right: 357 },
  },
]

describe("children に ScrollView・footer に flex: 1 の行を渡す Dialog（資格アプリの「問題一覧」「図の拡大表示」の形）も、標準の文字では直す前と同じ（#1024）", () => {
  for (const b of LIST_BEFORE_FIX) {
    it(`${b.w}×${b.h}・倍率 1: 位置と大きさが同じ・スクロールするのは中の一覧だけ`, async () => {
      await mount(listDialog, b.w, b.h, 1)
      const inner = document.querySelector<HTMLElement>('[data-testid="inner-list"]')!
      expectSameRect(box(panelOf("問題一覧")), b.panel)
      expectSameRect(box(inner), b.inner)
      expectSameRect(box(buttonOf("ー")), b.minus)
      expectSameRect(box(buttonOf("＋")), b.plus)
      expectSameRect(box(buttonOf("閉じる")), b.close)
      // 外側（Dialog の中身の枠）はスクロールを止め、中の一覧が従来どおりスクロールする
      expect(getComputedStyle(scrollerOf("問題一覧")).overflowY).toBe("hidden")
      expect(inner.scrollHeight).toBeGreaterThan(inner.clientHeight)
      expect(getComputedStyle(inner).overflowY).toBe("auto")
    })
  }

  it("大きな文字（375×667・倍率 3.118）では、footer の行が画面の中に残り、外側がスクロールする", async () => {
    await mount(listDialog, 375, 667, 3.118)
    const panel = box(panelOf("問題一覧"))
    expectInside(panel, { top: 16, bottom: 651, left: 16, right: 359 })
    expectInside(box(buttonOf("閉じる")), panel)
    expectInside(box(buttonOf("ー")), panel)
    expect(getComputedStyle(scrollerOf("問題一覧")).overflowY).toBe("auto")
  })
})
