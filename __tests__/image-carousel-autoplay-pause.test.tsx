/**
 * @vitest-environment jsdom
 *
 * Web ImageCarousel の自動送り（autoPlay）が、操作中・「視差効果を減らす」設定で止まる
 *
 * 同じ内部の仕組みを使う ContentCarousel は、ホバー中・フォーカス中・
 * prefers-reduced-motion のときに自動送りを止める。ImageCarousel だけ止めて
 * いなかったため、
 *   - キーボードでスライドの中のリンクへ移っても、次のスライドへ送られて
 *     フォーカス中のリンクが画面の外へ流れる
 *   - マウスを載せて読んでいる途中でも送られる
 *   - 動きを減らす設定の利用者にも自動で動き続ける（WCAG 2.2.2）
 * という状態になっていた。
 *
 * 固定する契約: ContentCarousel と同じく、ホバー中・フォーカス中・reduced motion
 * では送らない。離れたら再開する。何も無ければ従来どおり送る。
 * ホバーとフォーカスは別々に見る（フォーカスが中に残ったままマウスが離れても再開しない）。
 * この最後の点は ContentCarousel にも同じ不具合があったので、あわせて固定する。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ImageCarousel } from "../src/components/patterns/commerce/image-carousel"
import { ContentCarousel } from "../src/components/patterns/content-carousel"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const images = [
  { src: "/one.jpg", alt: "1", href: "/one" },
  { src: "/two.jpg", alt: "2", href: "/two" },
]

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  )
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function mount(props: Partial<React.ComponentProps<typeof ImageCarousel>> = {}) {
  act(() => root.render(<ImageCarousel images={images} autoPlay={1000} {...props} />))
  const carousel = container.querySelector<HTMLElement>('[data-slot="image-carousel"]')!
  const viewport = carousel.querySelector<HTMLDivElement>('[role="region"]')!
  const scrollTo = vi.fn()
  viewport.scrollTo = scrollTo
  return { carousel, viewport, scrollTo }
}

function stubReducedMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

describe("ImageCarousel の自動送りの停止", () => {
  it("何もしていなければ、従来どおり自動で送る", () => {
    const { scrollTo } = mount()
    act(() => vi.advanceTimersByTime(1500))
    expect(scrollTo).toHaveBeenCalled()
  })

  it("スライドの中のリンクにフォーカスがある間は送らず、外れたら再開する", () => {
    const { scrollTo } = mount()
    const link = container.querySelector<HTMLAnchorElement>('a[href="/one"]')!
    act(() => link.focus())
    act(() => vi.advanceTimersByTime(3000))
    expect(scrollTo).not.toHaveBeenCalled()

    act(() => link.blur())
    act(() => vi.advanceTimersByTime(1500))
    expect(scrollTo).toHaveBeenCalled()
  })

  it("ホバー中は送らず、離れたら再開する", () => {
    const { carousel, scrollTo } = mount()
    act(() => {
      carousel.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }))
    })
    act(() => vi.advanceTimersByTime(3000))
    expect(scrollTo).not.toHaveBeenCalled()

    act(() => {
      carousel.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }))
    })
    act(() => vi.advanceTimersByTime(1500))
    expect(scrollTo).toHaveBeenCalled()
  })

  it("フォーカスが中に残ったままマウスが離れても、再開しない", () => {
    const { carousel, scrollTo } = mount()
    const link = container.querySelector<HTMLAnchorElement>('a[href="/one"]')!
    act(() => link.focus())
    act(() => {
      carousel.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }))
    })
    act(() => {
      carousel.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }))
    })
    act(() => vi.advanceTimersByTime(3000))
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it("カルーセルの中でフォーカスが移る間は、再開しない", () => {
    const { viewport, scrollTo } = mount()
    act(() => viewport.focus())
    act(() => container.querySelector<HTMLAnchorElement>('a[href="/one"]')!.focus())
    act(() => container.querySelector<HTMLButtonElement>('button[aria-label="スライド 2"]')!.focus())
    act(() => vi.advanceTimersByTime(3000))
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it("reduced motion では自動で送らない", () => {
    stubReducedMotion(true)
    const { scrollTo } = mount()
    act(() => vi.advanceTimersByTime(3000))
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it("呼び出し側の onMouseEnter / onMouseLeave / onFocusCapture / onBlurCapture も呼ばれる", () => {
    const onMouseEnter = vi.fn()
    const onMouseLeave = vi.fn()
    const onFocusCapture = vi.fn()
    const onBlurCapture = vi.fn()
    const { carousel } = mount({ onMouseEnter, onMouseLeave, onFocusCapture, onBlurCapture })
    act(() => {
      carousel.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }))
    })
    act(() => {
      carousel.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }))
    })
    const link = container.querySelector<HTMLAnchorElement>('a[href="/one"]')!
    act(() => link.focus())
    act(() => link.blur())
    expect(onMouseEnter).toHaveBeenCalledTimes(1)
    expect(onMouseLeave).toHaveBeenCalledTimes(1)
    expect(onFocusCapture).toHaveBeenCalledTimes(1)
    expect(onBlurCapture).toHaveBeenCalledTimes(1)
  })
})

describe("ContentCarousel: フォーカスが中に残ったままマウスが離れても、再開しない", () => {
  it("スライドにフォーカス → マウスが通り抜けても送らない", () => {
    act(() =>
      root.render(
        <ContentCarousel
          slides={[<article key="a">A</article>, <article key="b">B</article>]}
          autoPlay={1000}
        />,
      ),
    )
    const carousel = container.querySelector<HTMLElement>('[data-slot="content-carousel"]')!
    const viewport = carousel.firstElementChild as HTMLDivElement
    const scrollTo = vi.fn()
    viewport.scrollTo = scrollTo
    const slide = viewport.querySelector<HTMLElement>("[data-slide]")!
    act(() => slide.focus())
    act(() => {
      carousel.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }))
    })
    act(() => {
      carousel.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }))
    })
    act(() => vi.advanceTimersByTime(3000))
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
