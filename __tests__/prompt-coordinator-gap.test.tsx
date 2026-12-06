/**
 * @vitest-environment jsdom
 *
 * PromptCoordinatorProvider の表示間隔（gapMs）が、待ちの間に別の request が来ると飛ばされていた。
 *
 * 表示中のプロンプトを閉じると、次のプロンプトは gapMs（既定 400ms）待ってから出す。ところが
 * その待ちの間に、別の id の request（新しいプロンプトの登録や、待機中のものの再 request）が来ると、
 * request が「0ms 後に昇格」のタイマーで間隔のタイマーを上書きし、間隔を空けずに次のプロンプトが
 * 出ていた。閉じたダイアログの退場アニメーションと次のダイアログが重なる（ninshin-todo は
 * 招待・通知・コーチマーク・データ統合のシートをこの仕組みで順番に出している）。
 *
 * 直し方:
 * - 昇格のタイマーが既に待っているときは、request・抑制の解除で短くしない
 * - 間隔を空けるのは「表示中のものを閉じたとき」だけにする。表示していない id の取り消し
 *   （usePromptSlot はアンマウント時に必ず cancel する）で間隔のタイマーを張ると、上の直しと
 *   合わさって直後の request が理由なく待たされるため（下の退行防止のテスト）
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  PromptCoordinatorProvider,
  suppressAutoPrompts,
  usePromptSlot,
} from "../src/lib/prompt-coordinator"

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.useFakeTimers()
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
})

type SlotHandle = ReturnType<typeof usePromptSlot>
const slots: Record<string, SlotHandle> = {}

function Slot({ id, priority }: { id: string; priority: number }) {
  const slot = usePromptSlot(id, { priority })
  React.useEffect(() => {
    slots[id] = slot
  })
  return <span data-prompt={id} data-status={slot.status} />
}

function status(id: string) {
  return container.querySelector(`[data-prompt="${id}"]`)?.getAttribute("data-status")
}

function renderSlots() {
  act(() => {
    root.render(
      <PromptCoordinatorProvider gapMs={400}>
        <Slot id="a" priority={50} />
        <Slot id="b" priority={30} />
        <Slot id="c" priority={10} />
      </PromptCoordinatorProvider>,
    )
  })
}

/** a を表示、b を待機にしてから a を閉じる */
function showAThenClose() {
  act(() => {
    slots.a.request()
    slots.b.request()
  })
  act(() => vi.runOnlyPendingTimers())
  expect(status("a")).toBe("active")
  expect(status("b")).toBe("queued")
  act(() => slots.a.release())
}

describe("PromptCoordinator の表示間隔（gapMs）", () => {
  it("間隔の待ちの間に別の id が request しても、次のプロンプトは gapMs 経つまで出ない", () => {
    renderSlots()
    showAThenClose()
    act(() => vi.advanceTimersByTime(100))
    act(() => slots.c.request())
    act(() => vi.advanceTimersByTime(1))
    expect(status("b")).toBe("queued")
    act(() => vi.advanceTimersByTime(298))
    expect(status("b")).toBe("queued")
    act(() => vi.advanceTimersByTime(1))
    expect(status("b")).toBe("active")
    expect(status("c")).toBe("queued")
  })

  it("待機中のプロンプトが同じ id で request し直しても、間隔は短くならない", () => {
    renderSlots()
    showAThenClose()
    act(() => vi.advanceTimersByTime(100))
    act(() => slots.b.request())
    act(() => vi.advanceTimersByTime(1))
    expect(status("b")).toBe("queued")
    act(() => vi.advanceTimersByTime(299))
    expect(status("b")).toBe("active")
  })

  it("間隔の待ちの間に抑制して解除しても、間隔は短くならない", () => {
    renderSlots()
    showAThenClose()
    act(() => vi.advanceTimersByTime(100))
    act(() => {
      const unsuppress = suppressAutoPrompts("test")
      unsuppress()
    })
    act(() => vi.advanceTimersByTime(1))
    expect(status("b")).toBe("queued")
    act(() => vi.advanceTimersByTime(299))
    expect(status("b")).toBe("active")
  })

  it("表示していないプロンプトがアンマウント（取り消し）された直後の request は、待たされずに表示する", () => {
    function App({ showB }: { showB: boolean }) {
      return (
        <PromptCoordinatorProvider gapMs={400}>
          {showB && <Slot id="b" priority={30} />}
          <Slot id="c" priority={10} />
        </PromptCoordinatorProvider>
      )
    }
    act(() => root.render(<App showB />))
    act(() => root.render(<App showB={false} />))
    act(() => slots.c.request())
    act(() => vi.advanceTimersByTime(0))
    expect(status("c")).toBe("active")
  })

  it("待機中のプロンプトを取り消しても、表示中のものを閉じた後の間隔は保たれる", () => {
    renderSlots()
    act(() => {
      slots.a.request()
      slots.b.request()
      slots.c.request()
    })
    act(() => vi.runOnlyPendingTimers())
    act(() => slots.a.release())
    act(() => vi.advanceTimersByTime(100))
    act(() => slots.c.cancel())
    act(() => vi.advanceTimersByTime(1))
    expect(status("b")).toBe("queued")
    act(() => vi.advanceTimersByTime(299))
    expect(status("b")).toBe("active")
  })

  it("順番が来た直後に子の effect で release しても（出すものが無いので返す）、次は gapMs 待つ", () => {
    function SkipWhenActive({ id, priority }: { id: string; priority: number }) {
      const slot = usePromptSlot(id, { priority })
      const { active, release } = slot
      React.useEffect(() => {
        slots[id] = slot
      })
      React.useEffect(() => {
        if (active) release()
      }, [active, release])
      return <span data-prompt={id} data-status={slot.status} />
    }
    act(() => {
      root.render(
        <PromptCoordinatorProvider gapMs={400}>
          <SkipWhenActive id="a" priority={50} />
          <Slot id="b" priority={30} />
        </PromptCoordinatorProvider>,
      )
    })
    act(() => {
      slots.a.request()
      slots.b.request()
    })
    act(() => vi.advanceTimersByTime(0))
    act(() => vi.advanceTimersByTime(1))
    expect(status("a")).toBe("idle")
    expect(status("b")).toBe("queued")
    act(() => vi.advanceTimersByTime(399))
    expect(status("b")).toBe("active")
  })

  it("何も表示していないときの request は、今までどおりすぐ（次のタイマーで）表示する", () => {
    renderSlots()
    act(() => slots.c.request())
    act(() => vi.advanceTimersByTime(0))
    expect(status("c")).toBe("active")
  })
})
