import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import { page } from "vitest/browser"
import { AppHeader } from "@/components/patterns/app-header"
import "@/index.css"

/**
 * AppHeader の SP/PC 切り替えと sticky を実ブラウザで固定する。
 *
 * JSDoc は「利用側で @container を宣言した親要素の中に置く必要がある」と案内していたが、
 * 実際は <header> 自身が @container で、PC 用 inline nav の表示はヘッダー自身の幅で決まる。
 * 案内どおり `<div className="@container">` で包むと、sticky はその div（ヘッダーと同じ高さ）
 * の中でしか貼り付かず、スクロールでヘッダーごと流れる（pawly の AppHeader が該当）。
 * 直し方は JSDoc・contracts・ストーリーの案内を正すこと（部品の挙動は変えない）。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  window.scrollTo(0, 0)
})

async function mount(node: React.ReactElement, width: number) {
  await page.viewport(width, 600)
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

function Header() {
  return (
    <AppHeader
      layout="logo"
      sticky
      logo={<span>Logo</span>}
      nav={[{ label: "ガイド", href: "/guide" }]}
    />
  )
}

async function scrollAndMeasure() {
  window.scrollTo(0, 500)
  // スクロールできない環境で「上端に残る」が素通りしないよう、実際に動いたことを確かめる
  expect(window.scrollY).toBe(500)
  const header = container!.querySelector<HTMLElement>('[data-slot="app-header"]')!
  const nav = header.querySelector("nav")!
  return { top: header.getBoundingClientRect().top, navDisplay: getComputedStyle(nav).display }
}

describe("AppHeader の @container と sticky", () => {
  it("親で @container を用意しなくても、PC 幅では inline nav が出て、SP 幅では隠れる", async () => {
    await mount(<Header />, 1024)
    expect(getComputedStyle(container!.querySelector("nav")!).display).toBe("flex")
    act(() => root!.unmount())
    container!.remove()

    await mount(<Header />, 390)
    expect(getComputedStyle(container!.querySelector("nav")!).display).toBe("none")
  })

  it("ページの直下に置いた sticky のヘッダーは、スクロールしても上端に残る", async () => {
    await mount(
      <div>
        <Header />
        <div style={{ height: 3000 }}>本文</div>
      </div>,
      390,
    )
    const { top } = await scrollAndMeasure()
    expect(top).toBe(0)
  })

  it("ヘッダーと同じ高さの要素で包むと、sticky は効かずに流れる（JSDoc で包まないよう案内する理由）", async () => {
    await mount(
      <div>
        <div className="@container">
          <Header />
        </div>
        <div style={{ height: 3000 }}>本文</div>
      </div>,
      390,
    )
    const { top } = await scrollAndMeasure()
    expect(top).toBeLessThan(0)
  })
})
