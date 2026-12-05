/**
 * @vitest-environment jsdom
 *
 * Web SettingsListRow を押せる行（onClick / interactive。行全体が <button>）で使うと、
 * 一緒に渡した props（aria-label・aria-current・aria-describedby・id・data-*・ref・onKeyDown 等）が
 * 黙って捨てられていた。
 *
 * 型は React.ComponentProps<"div"> を受け付けるので書いた側は気づけない。押せない行（<div>）には
 * `{...props}` を渡しているが、<button> の分岐だけ渡していなかった（Chip の href 版 #876 と同じ型）。
 * 設定の目次で「今開いている項目」を aria-current で伝える・テストの data-testid で行を掴む・
 * ref でフォーカスを戻す、がどれも効かなかった。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SettingsListRow } from "../src/components/patterns/settings-section"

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
    root.render(node)
  })
  return container.querySelector<HTMLElement>('[data-slot="settings-list-row"]')!
}

describe("SettingsListRow（押せる行）に渡した props", () => {
  it("aria-*・id・data-* が <button> に付く", () => {
    const row = render(
      <SettingsListRow
        title="通知"
        onClick={() => {}}
        aria-current="page"
        aria-describedby="hint"
        id="row-notify"
        data-testid="settings-notify"
      />
    )
    expect(row.tagName).toBe("BUTTON")
    expect(row.getAttribute("aria-current")).toBe("page")
    expect(row.getAttribute("aria-describedby")).toBe("hint")
    expect(row.id).toBe("row-notify")
    expect(row.getAttribute("data-testid")).toBe("settings-notify")
  })

  it("ref が <button> を指す（フォーカスを戻せる）", () => {
    const ref = React.createRef<HTMLDivElement>()
    const row = render(<SettingsListRow title="通知" interactive onClick={() => {}} ref={ref} />)
    expect(ref.current).toBe(row)
  })

  it("onKeyDown などのイベントも呼ばれ、onClick も従来どおり呼ばれる", () => {
    const onKeyDown = vi.fn()
    const onClick = vi.fn()
    const row = render(<SettingsListRow title="通知" onClick={onClick} onKeyDown={onKeyDown} />)
    act(() => {
      row.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }))
      row.click()
    })
    expect(onKeyDown).toHaveBeenCalledTimes(1)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it("DS が決める属性（data-slot・type・disabled）は props で上書きされない", () => {
    const row = render(
      <SettingsListRow
        title="通知"
        onClick={() => {}}
        disabled
        // @ts-expect-error -- 型では渡せないが、実行時に紛れ込んでも DS の値を守る
        type="submit"
        data-slot="custom"
      />
    )
    expect(row.getAttribute("data-slot")).toBe("settings-list-row")
    expect((row as HTMLButtonElement).type).toBe("button")
    expect((row as HTMLButtonElement).disabled).toBe(true)
  })

  it("比較: 押せない行（<div>）は従来どおり props が付く", () => {
    const row = render(<SettingsListRow title="バージョン" aria-describedby="hint" data-testid="version" />)
    expect(row.tagName).toBe("DIV")
    expect(row.getAttribute("data-testid")).toBe("version")
  })
})
