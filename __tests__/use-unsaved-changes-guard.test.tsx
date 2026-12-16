/**
 * @vitest-environment jsdom
 *
 * 未保存の変更がある画面からの離脱確認。
 * - 再読み込み・タブを閉じる（beforeunload）: dirty の間だけ張る。
 * - ブラウザの戻る・アプリ内リンク: 利用側が requestLeave を呼ぶ。ブロック中は ConfirmDialog を出す。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ConfirmDialog } from "../src/components/patterns/confirm-dialog"
import { KskLabelsProvider } from "../src/components/ui/ksk-labels"
import { useUnsavedChangesGuard, type UnsavedChangesGuard } from "../src/components/ui/use-unsaved-changes-guard"
import * as PublicApi from "../src/index"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

function fireBeforeUnload() {
  const event = new Event("beforeunload", { cancelable: true }) as BeforeUnloadEvent
  window.dispatchEvent(event)
  return event
}

const guardRef: { current: UnsavedChangesGuard | null } = { current: null }

function Form({ dirty, beforeUnload }: { dirty: boolean; beforeUnload?: boolean }) {
  const guard = useUnsavedChangesGuard({ dirty, beforeUnload })
  React.useEffect(() => {
    guardRef.current = guard
  })
  return <ConfirmDialog {...guard.dialogProps} onConfirm={guard.dialogProps.onConfirm} />
}

function buttonByText(text: string) {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent === text)
  if (!btn) throw new Error(`button "${text}" not found`)
  return btn
}

describe("useUnsavedChangesGuard — beforeunload", () => {
  it("dirty の間だけ beforeunload を止める", () => {
    act(() => root.render(<Form dirty={false} />))
    expect(fireBeforeUnload().defaultPrevented).toBe(false)

    act(() => root.render(<Form dirty />))
    expect(fireBeforeUnload().defaultPrevented).toBe(true)

    act(() => root.render(<Form dirty={false} />))
    expect(fireBeforeUnload().defaultPrevented).toBe(false)
  })

  it("beforeUnload={false} なら張らない", () => {
    act(() => root.render(<Form dirty beforeUnload={false} />))
    expect(fireBeforeUnload().defaultPrevented).toBe(false)
  })

  it("unmount で外す", () => {
    act(() => root.render(<Form dirty />))
    act(() => root.render(null))
    expect(fireBeforeUnload().defaultPrevented).toBe(false)
  })
})

describe("useUnsavedChangesGuard — requestLeave", () => {
  it("変更が無ければ proceed をすぐ呼び、ダイアログは出ない", () => {
    act(() => root.render(<Form dirty={false} />))
    const proceed = vi.fn()
    let result: boolean | undefined
    act(() => {
      result = guardRef.current!.requestLeave(proceed)
    })
    expect(result).toBe(true)
    expect(proceed).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
  })

  it("変更があれば止めてダイアログを出す（proceed はまだ呼ばない）", () => {
    act(() => root.render(<Form dirty />))
    const proceed = vi.fn()
    let result: boolean | undefined
    act(() => {
      result = guardRef.current!.requestLeave(proceed)
    })
    expect(result).toBe(false)
    expect(proceed).not.toHaveBeenCalled()
    expect(guardRef.current!.blocked).toBe(true)
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
    expect(document.body.textContent).toContain("変更を保存していません")
  })

  it("「変更を破棄して移動」で proceed を呼び、閉じる（cancel は呼ばない）", async () => {
    act(() => root.render(<Form dirty />))
    const proceed = vi.fn()
    const cancel = vi.fn()
    act(() => {
      guardRef.current!.requestLeave(proceed, cancel)
    })
    await act(async () => {
      buttonByText("変更を破棄して移動").click()
    })
    expect(proceed).toHaveBeenCalledTimes(1)
    expect(cancel).not.toHaveBeenCalled()
    expect(guardRef.current!.blocked).toBe(false)
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
  })

  it("「編集を続ける」で cancel を呼び、proceed は呼ばない", async () => {
    act(() => root.render(<Form dirty />))
    const proceed = vi.fn()
    const cancel = vi.fn()
    act(() => {
      guardRef.current!.requestLeave(proceed, cancel)
    })
    await act(async () => {
      buttonByText("編集を続ける").click()
    })
    expect(proceed).not.toHaveBeenCalled()
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(guardRef.current!.blocked).toBe(false)
  })

  it("Esc でも「編集を続ける」と同じ（cancel）", async () => {
    act(() => root.render(<Form dirty />))
    const proceed = vi.fn()
    const cancel = vi.fn()
    act(() => {
      guardRef.current!.requestLeave(proceed, cancel)
    })
    await act(async () => {
      ;(document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })
      )
    })
    expect(proceed).not.toHaveBeenCalled()
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it("確認待ちの間にもう一度呼ぶと、前の要求の cancel を呼んで差し替える", () => {
    act(() => root.render(<Form dirty />))
    const cancelA = vi.fn()
    const proceedB = vi.fn()
    act(() => {
      guardRef.current!.requestLeave(vi.fn(), cancelA)
    })
    act(() => {
      guardRef.current!.requestLeave(proceedB)
    })
    expect(cancelA).toHaveBeenCalledTimes(1)
    act(() => guardRef.current!.confirmLeave())
    expect(proceedB).toHaveBeenCalledTimes(1)
  })

  it("確認待ち中に保存して dirty が false になったら、確認待ちを外す", () => {
    act(() => root.render(<Form dirty />))
    const proceed = vi.fn()
    act(() => {
      guardRef.current!.requestLeave(proceed)
    })
    act(() => root.render(<Form dirty={false} />))
    expect(guardRef.current!.blocked).toBe(false)
    act(() => guardRef.current!.confirmLeave())
    expect(proceed).not.toHaveBeenCalled()
  })

  it("確認待ち中に dirty が false になると cancel を呼ぶ（ルーターの blocker を残さない）", () => {
    act(() => root.render(<Form dirty />))
    const proceed = vi.fn()
    const cancel = vi.fn()
    act(() => {
      guardRef.current!.requestLeave(proceed, cancel)
    })
    act(() => root.render(<Form dirty={false} />))
    expect(cancel).toHaveBeenCalledTimes(1)
    expect(proceed).not.toHaveBeenCalled()
  })

  it("「破棄して移動」の proceed の間は beforeunload を出さない（ページ遷移で二重に確認しない）", () => {
    act(() => root.render(<Form dirty />))
    let prevented: boolean | undefined
    act(() => {
      guardRef.current!.requestLeave(() => {
        // location.assign 相当: 遷移の直前にブラウザが beforeunload を送る
        prevented = fireBeforeUnload().defaultPrevented
      })
    })
    act(() => guardRef.current!.confirmLeave())
    expect(prevented).toBe(false)
  })

  it("bfcache から復元されたら beforeunload を張り直す（無効化を戻す）", () => {
    act(() => root.render(<Form dirty />))
    act(() => {
      guardRef.current!.requestLeave(() => {})
    })
    act(() => guardRef.current!.confirmLeave())
    expect(fireBeforeUnload().defaultPrevented).toBe(false)
    const pageshow = new Event("pageshow")
    Object.defineProperty(pageshow, "persisted", { value: true })
    act(() => {
      window.dispatchEvent(pageshow)
    })
    expect(fireBeforeUnload().defaultPrevented).toBe(true)
  })
})

describe("useUnsavedChangesGuard — 文言", () => {
  it("locale=en の既定文言", () => {
    act(() =>
      root.render(
        <KskLabelsProvider locale="en">
          <Form dirty />
        </KskLabelsProvider>
      )
    )
    act(() => {
      guardRef.current!.requestLeave(() => {})
    })
    expect(document.body.textContent).toContain("You have unsaved changes")
    expect(buttonByText("Keep editing")).toBeTruthy()
    expect(buttonByText("Discard changes and leave")).toBeTruthy()
  })

  it("オプションで文言を差し替えられる", () => {
    function Custom() {
      const guard = useUnsavedChangesGuard({ dirty: true, title: "下書きを破棄しますか？", leaveLabel: "破棄", stayLabel: "戻る" })
      React.useEffect(() => {
        guardRef.current = guard
      })
      return <ConfirmDialog {...guard.dialogProps} />
    }
    act(() => root.render(<Custom />))
    act(() => {
      guardRef.current!.requestLeave(() => {})
    })
    expect(document.body.textContent).toContain("下書きを破棄しますか？")
    expect(buttonByText("破棄")).toBeTruthy()
    expect(buttonByText("戻る")).toBeTruthy()
  })
})

describe("useUnsavedChangesGuard — 公開 API", () => {
  it("index から import できる", () => {
    expect(typeof PublicApi.useUnsavedChangesGuard).toBe("function")
  })
})
