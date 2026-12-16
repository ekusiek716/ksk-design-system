/** @vitest-environment jsdom */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { Toaster, toast } from "../src/components/ui/toast"

/**
 * Toast の読み上げ領域。polite と assertive の空の live region を通知より先に置き、
 * 通知の文言はそこへ足す。見た目のカードと入れ物には読み上げのロール・aria-live を付けない
 * （入れ子だと二重に読まれる。後から差し込んだ領域は読み上げない SR がある）。
 */
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const flush = async () => {
  for (let i = 0; i < 3; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
  }
}

const polite = () => document.querySelector<HTMLElement>('[data-slot="toast-live-polite"]')
const assertive = () => document.querySelector<HTMLElement>('[data-slot="toast-live-assertive"]')

let roots: Root[] = []
function render(ui: React.ReactNode) {
  const root = createRoot(document.body.appendChild(document.createElement("div")))
  roots.push(root)
  act(() => root.render(ui))
  return root
}

async function dismissAll() {
  await flush()
  await act(async () => {
    document.querySelectorAll<HTMLButtonElement>("[data-slot='toast'] [data-slot='button']").forEach((b) => b.click())
  })
  await flush()
}

beforeAll(async () => {
  await import("react-dom/client")
})

afterEach(async () => {
  await dismissAll()
  act(() => roots.forEach((r) => r.unmount()))
  roots = []
  await flush()
  document.body.replaceChildren()
})

describe("Toast の読み上げ領域", () => {
  it("<Toaster> は通知が出る前から、空の polite / assertive の領域を置く", () => {
    render(<Toaster />)
    expect(polite()).not.toBeNull()
    expect(assertive()).not.toBeNull()
    expect(polite()!.getAttribute("aria-live")).toBe("polite")
    expect(assertive()!.getAttribute("aria-live")).toBe("assertive")
    // role="status" / "alert" は aria-atomic=true を含意して 2 件目で 1 件目から読み直すので使わない
    expect(polite()!.hasAttribute("role")).toBe(false)
    expect(assertive()!.hasAttribute("role")).toBe(false)
    expect(polite()!.getAttribute("aria-atomic")).toBe("false")
    expect(polite()!.textContent).toBe("")
    expect(assertive()!.textContent).toBe("")
  })

  it("通知の文言は既存の領域へ足される（領域そのものは差し替えない）", async () => {
    render(<Toaster />)
    const politeBefore = polite()
    const assertiveBefore = assertive()
    act(() => {
      toast.success("保存しました", { description: "変更が反映されました", duration: 0 })
    })
    await flush()
    expect(polite()).toBe(politeBefore)
    expect(polite()!.textContent).toContain("保存しました")
    expect(polite()!.textContent).toContain("変更が反映されました")
    expect(assertive()!.textContent).toBe("")

    act(() => {
      toast.caution("通信に失敗しました", { duration: 0 })
    })
    await flush()
    expect(assertive()).toBe(assertiveBefore)
    expect(assertive()!.textContent).toContain("通信に失敗しました")
    expect(polite()!.textContent).not.toContain("通信に失敗しました")
  })

  it("見た目のカードと入れ物には読み上げのロール・aria-live を付けない", async () => {
    render(<Toaster />)
    act(() => {
      toast("お知らせ", { duration: 0 })
      toast.caution("エラー", { duration: 0 })
      toast.warning("注意", { duration: 0 })
    })
    await flush()
    const viewport = document.querySelector('[data-slot="toast-viewport"]')!
    expect(viewport.hasAttribute("aria-live")).toBe(false)
    const cards = document.querySelectorAll('[data-slot="toast"]')
    expect(cards).toHaveLength(3)
    cards.forEach((card) => {
      expect(card.hasAttribute("role")).toBe(false)
      expect(card.hasAttribute("aria-live")).toBe(false)
    })
    // 読み上げの領域は見た目の入れ物（landmark）の外にある（入れ子にしない）
    expect(viewport.contains(polite())).toBe(false)
    expect(document.querySelectorAll("[aria-live]")).toHaveLength(2)
    expect(document.querySelectorAll('[role="alert"], [role="status"]')).toHaveLength(0)
  })

  it("action の文言も読み上げ領域に入る（押せる操作があることを伝える）", async () => {
    render(<Toaster />)
    act(() => {
      toast("削除しました", { duration: 0, action: { label: "元に戻す", onClick: () => {} } })
    })
    await flush()
    expect(polite()!.textContent).toContain("削除しました")
    expect(polite()!.textContent).toContain("元に戻す")
  })

  it("通知が消えたら、その文言も領域から外れる", async () => {
    render(<Toaster />)
    let id = ""
    act(() => {
      id = toast("一時的な通知", { duration: 0 })
    })
    await flush()
    expect(polite()!.textContent).toContain("一時的な通知")
    act(() => toast.dismiss(id))
    await flush()
    expect(polite()!.textContent).toBe("")
  })

  it("<Toaster> 無し（自動で作る表示）でも、最初の通知は空の領域ができた後に入る", async () => {
    const seen: { politeText: string | null }[] = []
    const observer = new MutationObserver(() => {
      const region = polite()
      if (region && seen.length === 0) seen.push({ politeText: region.textContent })
    })
    observer.observe(document.body, { childList: true, subtree: true })
    act(() => {
      toast("自動の表示", { duration: 0 })
    })
    await flush()
    observer.disconnect()
    // 領域が DOM に現れた最初の時点では中身は空で、文言はその後に足される
    expect(seen[0]?.politeText).toBe("")
    expect(polite()!.textContent).toContain("自動の表示")
  })
})
