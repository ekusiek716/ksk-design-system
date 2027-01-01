import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { NavigationBar } from "@/components/ui/navigation-bar"
import "@/index.css"

/**
 * NavigationBar で題名と文字付きの戻るボタン（leftLabelVisible）を両方出したとき、スマホの幅でも戻るの文字と
 * 題名が重ならないことを実ブラウザ（chromium）で固定する（issue #1064）。
 *
 * 以前は 3 列の grid（`grid-cols-[1fr_minmax(0,auto)_1fr]`）の左の列は縮むのに、戻るボタンは
 * `justify-self-start` で中身の幅のまま描かれ、列からはみ出して題名の列に重なっていた。文字の省略（truncate）は
 * ボタンが `max-w-44`（176px）を超えたときしか働かなかった。「メニューに戻る」＋「ゲスト一覧の編集」で、
 * 幅 390 で 11px・幅 320 で 46px 重なり、どちらも「…」で省略されなかった。
 *
 * 確かめること:
 * 1. 幅 320 / 375 / 390 で、題名の左端 ≥ 戻るボタンの右端、題名の右端 ≤ 右のボタンの左端
 * 2. 入りきらないときは戻るの文字が「…」で省略される
 * 3. 広い幅では従来どおり、戻るボタンは 176px（11rem）で止まる
 * 4. 題名がとても長くても、戻るボタンは押せる大きさ（44px）より細くならない（列の幅で省略するようにしたので、
 *    下限が無いと左の列ごと 22px まで潰れていた）
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
})

async function mount(node: React.ReactElement, width: number) {
  await page.viewport(width, 640)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

function Bar({ back, title }: { back: string; title: string }) {
  return (
    <NavigationBar title={title} leftIcon="back" leftLabel={back} leftLabelVisible onLeft={() => {}} onShare={() => {}} />
  )
}

function parts(back: string, title: string) {
  const header = container!.querySelector<HTMLElement>('[data-slot="navigation-bar"]')!
  const backButton = header.querySelector<HTMLElement>("button[data-label-visible]")!
  const backLabel = Array.from(backButton.querySelectorAll("span")).find((s) => s.textContent === back)!
  const titleText = Array.from(header.querySelectorAll("span")).find((s) => s.textContent === title)!
  const share = header.querySelector<HTMLElement>('button[aria-label]:not([data-label-visible])')!
  return { header, backButton, backLabel, titleText, share }
}

describe("NavigationBar: 題名と文字付きの戻るボタン（#1064）", () => {
  const cases: Array<{ back: string; title: string }> = [
    { back: "メニューに戻る", title: "設定" },
    { back: "メニューに戻る", title: "ゲスト一覧の編集" },
    { back: "戻る", title: "プロフィールの編集" },
    { back: "一覧へ", title: "ゲストの詳細情報" },
  ]
  for (const width of [320, 375, 390]) {
    for (const c of cases) {
      it(`幅 ${width}・「${c.back}」＋「${c.title}」: 戻るの文字・題名・右のボタンが重ならない`, async () => {
        await mount(<Bar back={c.back} title={c.title} />, width)
        const { header, backButton, titleText, share } = parts(c.back, c.title)
        const b = backButton.getBoundingClientRect()
        const t = titleText.getBoundingClientRect()
        const s = share.getBoundingClientRect()
        expect(t.left, "題名の左端 ≥ 戻るボタンの右端").toBeGreaterThanOrEqual(b.right - 0.5)
        expect(t.right, "題名の右端 ≤ 右のボタンの左端").toBeLessThanOrEqual(s.left + 0.5)
        expect(b.left).toBeGreaterThanOrEqual(header.getBoundingClientRect().left - 0.5)
      })
    }
  }

  it("幅 320 で入りきらない「メニューに戻る」は「…」で省略される（全文は title 属性）", async () => {
    await mount(<Bar back="メニューに戻る" title="ゲスト一覧の編集" />, 320)
    const { backLabel } = parts("メニューに戻る", "ゲスト一覧の編集")
    expect(backLabel.scrollWidth).toBeGreaterThan(backLabel.clientWidth)
    expect(backLabel.getAttribute("title")).toBe("メニューに戻る")
  })

  for (const width of [320, 390]) {
    it(`幅 ${width}・とても長い題名: 戻るボタンは押せる大きさ（44px）を保ち、重ならず、題名は中央のまま省略される`, async () => {
      const title = "ゲスト一覧とテーブル配置の詳細な編集画面です"
      await mount(<Bar back="メニューに戻る" title={title} />, width)
      const { header, backButton, titleText, share } = parts("メニューに戻る", title)
      const b = backButton.getBoundingClientRect()
      const t = titleText.getBoundingClientRect()
      const s = share.getBoundingClientRect()
      const h = header.getBoundingClientRect()
      expect(b.width).toBeGreaterThanOrEqual(44 - 0.5)
      expect(t.left).toBeGreaterThanOrEqual(b.right - 0.5)
      expect(t.right).toBeLessThanOrEqual(s.left + 0.5)
      expect(titleText.scrollWidth).toBeGreaterThan(titleText.clientWidth)
      expect(Math.abs((t.left + t.right) / 2 - (h.left + h.right) / 2)).toBeLessThan(2)
    })
  }

  it("幅 320・右のボタンなし: 戻るの文字と題名が重ならず、バーの中に収まる", async () => {
    await mount(
      <NavigationBar title="ゲスト一覧の編集" leftIcon="back" leftLabel="メニューに戻る" leftLabelVisible onLeft={() => {}} />,
      320,
    )
    const header = container!.querySelector<HTMLElement>('[data-slot="navigation-bar"]')!
    const b = header.querySelector<HTMLElement>("button[data-label-visible]")!.getBoundingClientRect()
    const t = Array.from(header.querySelectorAll("span"))
      .find((x) => x.textContent === "ゲスト一覧の編集")!
      .getBoundingClientRect()
    expect(t.left).toBeGreaterThanOrEqual(b.right - 0.5)
    expect(t.right).toBeLessThanOrEqual(header.getBoundingClientRect().right + 0.5)
  })

  it("広い幅では従来どおり、戻るボタンは 176px（11rem）で止まり、題名は中央のまま", async () => {
    const long = "メニューに戻る一覧へメニューに戻る一覧へ"
    await mount(<Bar back={long} title="設定" />, 1280)
    const { header, backButton, titleText } = parts(long, "設定")
    expect(Math.round(backButton.getBoundingClientRect().width)).toBe(176)
    const t = titleText.getBoundingClientRect()
    const h = header.getBoundingClientRect()
    expect(Math.abs((t.left + t.right) / 2 - (h.left + h.right) / 2)).toBeLessThan(2)
  })
})
