/**
 * @vitest-environment jsdom
 *
 * ブラウザの戻るで bfcache から復元されたとき、「処理中」のまま固まる Button を戻せる。
 * 外へ移るボタンは移る直前に loading にするが、bfcache は JS の状態ごと復元するので、
 * そのままだと loading が残る。`pageshow` の `persisted` で復元を検知して状態を戻す。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Button } from "../src/components/ui/button"
import { useBfcacheRestore } from "../src/components/ui/use-bfcache-restore"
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

function firePageShow(persisted: boolean) {
  const event = new Event("pageshow")
  Object.defineProperty(event, "persisted", { value: persisted })
  act(() => {
    window.dispatchEvent(event)
  })
}

function LeaveButton({ onNavigate }: { onNavigate: () => void }) {
  const [leaving, setLeaving] = React.useState(false)
  useBfcacheRestore(() => setLeaving(false))
  return (
    <Button
      loading={leaving}
      onClick={() => {
        setLeaving(true)
        onNavigate()
      }}
    >
      お支払いへ進む
    </Button>
  )
}

describe("useBfcacheRestore", () => {
  it("bfcache から復元（persisted: true）されたら loading が戻る", () => {
    const onNavigate = vi.fn()
    act(() => root.render(<LeaveButton onNavigate={onNavigate} />))
    const button = container.querySelector("button")!
    expect(button.getAttribute("aria-busy")).toBeNull()

    act(() => button.click())
    expect(onNavigate).toHaveBeenCalledTimes(1)
    expect(button.getAttribute("aria-busy")).toBe("true")

    firePageShow(true)
    expect(button.getAttribute("aria-busy")).toBeNull()
    expect(button.getAttribute("aria-disabled")).toBeNull()
  })

  it("通常の表示（persisted: false。初回読み込み・リロード）では呼ばない", () => {
    const onRestore = vi.fn()
    function Probe() {
      useBfcacheRestore(onRestore)
      return null
    }
    act(() => root.render(<Probe />))
    firePageShow(false)
    expect(onRestore).not.toHaveBeenCalled()
    firePageShow(true)
    expect(onRestore).toHaveBeenCalledTimes(1)
  })

  it("インラインの関数で渡しても最新の関数が呼ばれ、購読は張り直さない", () => {
    const add = vi.spyOn(window, "addEventListener")
    const calls: number[] = []
    function Probe({ n }: { n: number }) {
      useBfcacheRestore(() => calls.push(n))
      return null
    }
    act(() => root.render(<Probe n={1} />))
    const subscribed = add.mock.calls.filter(([type]) => type === "pageshow").length
    act(() => root.render(<Probe n={2} />))
    expect(add.mock.calls.filter(([type]) => type === "pageshow").length).toBe(subscribed)
    firePageShow(true)
    expect(calls).toEqual([2])
    add.mockRestore()
  })

  it("unmount したら購読を外す", () => {
    const onRestore = vi.fn()
    function Probe() {
      useBfcacheRestore(onRestore)
      return null
    }
    act(() => root.render(<Probe />))
    act(() => root.render(null))
    firePageShow(true)
    expect(onRestore).not.toHaveBeenCalled()
  })

  it("公開 API に含まれる", () => {
    expect(typeof PublicApi.useBfcacheRestore).toBe("function")
  })
})
