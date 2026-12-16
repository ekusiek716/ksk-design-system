/**
 * @vitest-environment jsdom
 *
 * ResponsiveDialog（Web）は matchMedia を購読して、幅に応じて Dialog と下からのシート（Sheet）を
 * 切り替える。開いている間に画面を回す・Split View で幅が変わると、Dialog と Sheet は別の部品なので
 * 中身が作り直され、制御していない入力欄の入力が消えていた。
 *
 * 契約: 開いている間は開いた時点の形（Dialog / Sheet）を固定し、閉じている間だけ幅に追従する。
 * 次に開いたときは、その時点の幅で形を選び直す。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "../src/components/ui/responsive-dialog"

/** `(min-width: Npx)` に応答し、幅を変えたら change を配る matchMedia。 */
let viewportWidth = 1024
const mediaListeners = new Set<() => void>()

function installMatchMedia() {
  vi.stubGlobal("matchMedia", (query: string) => {
    const match = /min-width:\s*(\d+(?:\.\d+)?)px/.exec(query)
    const min = match ? Number(match[1]) : Number.POSITIVE_INFINITY
    return {
      get matches() {
        return viewportWidth >= min
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: () => void) => mediaListeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => mediaListeners.delete(listener),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }
  })
}

function resizeTo(width: number) {
  viewportWidth = width
  act(() => {
    for (const listener of [...mediaListeners]) listener()
  })
}

let host: HTMLDivElement
let root: Root

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  viewportWidth = 1024
  mediaListeners.clear()
  installMatchMedia()
  host = document.createElement("div")
  document.body.appendChild(host)
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

/** 今の形。Dialog は data-slot="dialog-content"、Sheet は data-slot="sheet-content"。 */
function kind(): "dialog" | "sheet" | null {
  if (document.querySelector('[data-slot="dialog-content"]')) return "dialog"
  if (document.querySelector('[data-slot="sheet-content"]')) return "sheet"
  return null
}

function nameInput() {
  return document.querySelector<HTMLInputElement>('input[name="memo"]')
}

function Body() {
  return (
    <ResponsiveDialogContent>
      <ResponsiveDialogTitle>メモ</ResponsiveDialogTitle>
      <ResponsiveDialogDescription>入力途中の内容が消えないこと</ResponsiveDialogDescription>
      {/* 制御していない入力欄（値は DOM だけが持つ） */}
      <input name="memo" aria-label="メモ" defaultValue="" />
    </ResponsiveDialogContent>
  )
}

function Controlled({ open, onOpenChange }: { open: boolean; onOpenChange?: (open: boolean) => void }) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange ?? (() => {})}>
      <Body />
    </ResponsiveDialog>
  )
}

describe("ResponsiveDialog — 開いたまま幅が変わる", () => {
  it("Dialog で開いたまま狭くなっても Dialog のままで、制御していない入力が残る", () => {
    resizeTo(1024)
    act(() => root.render(<Controlled open />))
    expect(kind()).toBe("dialog")
    const input = nameInput()!
    input.value = "書きかけ"

    resizeTo(390)
    expect(kind()).toBe("dialog")
    expect(nameInput()).toBe(input)
    expect(nameInput()!.value).toBe("書きかけ")
  })

  it("Sheet で開いたまま広くなっても Sheet のままで、制御していない入力が残る", () => {
    resizeTo(390)
    act(() => root.render(<Controlled open />))
    expect(kind()).toBe("sheet")
    const input = nameInput()!
    input.value = "書きかけ"

    resizeTo(1280)
    expect(kind()).toBe("sheet")
    expect(nameInput()).toBe(input)
    expect(nameInput()!.value).toBe("書きかけ")
  })

  it("閉じている間は幅に追従し、次に開くときはその時点の幅で選び直す", () => {
    resizeTo(1024)
    act(() => root.render(<Controlled open />))
    expect(kind()).toBe("dialog")
    resizeTo(390)
    expect(kind()).toBe("dialog")

    // 閉じた瞬間に今の幅の形（Sheet・閉じた状態）へ切り替わる
    act(() => root.render(<Controlled open={false} />))
    expect(kind()).toBeNull()
    act(() => root.render(<Controlled open />))
    expect(kind()).toBe("sheet")

    act(() => root.render(<Controlled open={false} />))
    resizeTo(1280)
    act(() => root.render(<Controlled open />))
    expect(kind()).toBe("dialog")
  })

  it("制御していない開閉（Trigger で開く）でも、開いたまま幅が変わって閉じない・入力が残る", () => {
    resizeTo(1024)
    act(() =>
      root.render(
        <ResponsiveDialog>
          <ResponsiveDialogTrigger>開く</ResponsiveDialogTrigger>
          <Body />
        </ResponsiveDialog>,
      ),
    )
    expect(kind()).toBeNull()
    act(() => {
      host.querySelector("button")!.click()
    })
    expect(kind()).toBe("dialog")
    const input = nameInput()!
    input.value = "書きかけ"

    resizeTo(390)
    expect(kind()).toBe("dialog")
    expect(nameInput()!.value).toBe("書きかけ")
  })

  it("開いていないときの Trigger は幅に追従する（従来どおり）", () => {
    resizeTo(1024)
    act(() =>
      root.render(
        <ResponsiveDialog>
          <ResponsiveDialogTrigger>開く</ResponsiveDialogTrigger>
          <Body />
        </ResponsiveDialog>,
      ),
    )
    resizeTo(390)
    act(() => {
      host.querySelector("button")!.click()
    })
    expect(kind()).toBe("sheet")
  })

  it("snapPoints 付きは幅に関係なく Sheet のまま（従来どおり）", () => {
    resizeTo(1280)
    act(() =>
      root.render(
        <ResponsiveDialog open onOpenChange={() => {}} snapPoints={[0.5, 1]}>
          <Body />
        </ResponsiveDialog>,
      ),
    )
    expect(kind()).toBe("sheet")
  })

  it("SSR で開いたまま始まっても、hydration の仮の形（Sheet）では固定せず、本当の幅で選び直す", () => {
    resizeTo(1024)
    const element = (
      <div id="ssr-root">
        <Controlled open />
      </div>
    )
    // サーバーでは matchMedia が無い前提の描画（useSyncExternalStore の server snapshot = Sheet）
    const html = renderToString(element)
    const container = document.createElement("div")
    container.innerHTML = html
    document.body.appendChild(container)
    const errors = vi.spyOn(console, "error").mockImplementation(() => {})
    let hydrated: Root | null = null
    act(() => {
      hydrated = hydrateRoot(container, element)
    })
    try {
      expect(kind()).toBe("dialog")
      expect(errors.mock.calls.filter((call) => String(call[0]).includes("hydrat"))).toEqual([])
      // hydration 後は固定される
      resizeTo(390)
      expect(kind()).toBe("dialog")
    } finally {
      act(() => hydrated!.unmount())
      container.remove()
      errors.mockRestore()
    }
  })
})
