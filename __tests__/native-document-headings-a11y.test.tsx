/**
 * @vitest-environment jsdom
 *
 * native DocumentScreen の画面タイトルと、Prose の節の見出しが、読み上げで「見出し」になる。
 *
 * 以前はどちらもただの Text で、VoiceOver のローター（見出しで移動）・TalkBack の
 * 見出しナビゲーションで節を飛ばせなかった。プライバシーポリシー・利用規約のような長い
 * 文書で、目的の節へ移るには全段落を 1 つずつ読み進めるしかなかった。
 * Web の DocumentPage はタイトルを h1、Prose は節の見出しを h2 にしている。
 *
 * native は accessibilityRole="header"（iOS: UIAccessibilityTraitHeader / Android: heading）。
 * Web ビルド（react-native-web）では Web 版と同じ h1 / h2 になるよう aria-level を添える。
 * react-native を react-native-web に差し替えて実物の DOM で確かめる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.hoisted(() => {
  // react-native-web の AccessibilityInfo / Dimensions が読み込み時に参照する。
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
vi.mock("react-native", async () => await vi.importActual("react-native-web"))

import { DocumentScreen } from "../src/native/components/DocumentScreen"
import { Prose } from "../src/native/components/Prose"
import { ThemeProvider } from "../src/native/theme/ThemeProvider"

let container: HTMLElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
})

function render(node: React.ReactElement) {
  act(() => {
    root.render(<ThemeProvider>{node}</ThemeProvider>)
  })
}

const sections = [
  { title: "1. 取得する情報", body: ["本アプリは学習履歴を端末内に保存します。", "外部へは送信しません。"] },
  { title: "2. 問い合わせ", body: ["お問い合わせはサポート窓口へ。"] },
]

/** 読み上げの見出し（role=heading / h1〜h6）を、レベルと文字の組で返す */
function headings(): Array<[number, string]> {
  return Array.from(container.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6, [role='heading']")).map((el) => {
    const level = /^H([1-6])$/.exec(el.tagName)?.[1] ?? el.getAttribute("aria-level") ?? "0"
    return [Number(level), el.textContent ?? ""]
  })
}

describe("native DocumentScreen / Prose の見出し", () => {
  it("Prose: 節の見出しがレベル 2 の見出しになり、段落は見出しにならない", () => {
    render(<Prose sections={sections} />)
    expect(headings()).toEqual([
      [2, "1. 取得する情報"],
      [2, "2. 問い合わせ"],
    ])
  })

  it("DocumentScreen: 画面タイトルがレベル 1、最終更新日は見出しにならない", () => {
    render(
      <DocumentScreen title="プライバシーポリシー" lastUpdated="2026年7月7日">
        <Prose sections={sections} />
      </DocumentScreen>,
    )
    expect(headings()).toEqual([
      [1, "プライバシーポリシー"],
      [2, "1. 取得する情報"],
      [2, "2. 問い合わせ"],
    ])
  })

  it("見た目の文字はそのまま（タイトル・最終更新日・段落）", () => {
    render(
      <DocumentScreen title="利用規約" lastUpdated="2026年7月7日">
        <Prose sections={sections} />
      </DocumentScreen>,
    )
    const text = container.textContent ?? ""
    expect(text).toContain("利用規約")
    expect(text).toContain("最終更新日：2026年7月7日")
    expect(text).toContain("外部へは送信しません。")
  })
})
