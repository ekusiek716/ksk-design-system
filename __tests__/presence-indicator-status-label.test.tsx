/**
 * @vitest-environment jsdom
 *
 * Web PresenceIndicator のオンライン / オフラインの読み上げ。
 *
 * これまでは状態をドットの色（緑 / 灰）だけで示し、aria-label は「名前: 補足」だけだった。
 * 色が見分けにくい人・読み上げの利用者には、オンラインかどうかが伝わらなかった（色だけで状態を伝えない）。
 *
 * - statusText が無いときは、DS の既定の文言（KskLabels の presenceOnline / presenceOffline）を読み上げ名に入れる
 * - statusText を渡したときは、従来どおりそちらが勝つ（「名前: 補足」。使う側の文言を上書きしない）
 * - 文言は KskLabelsProvider（locale・labels）で差し替えられる
 * - 見た目（ドットの色・表示している文字）は変えない
 */
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { PresenceIndicator } from "../src/components/patterns/presence-indicator"
import { KSK_DEFAULT_LABELS, KskLabelsProvider } from "../src/components/ui/ksk-labels"

const render = (ui: React.ReactElement) => {
  const host = document.createElement("div")
  host.innerHTML = renderToStaticMarkup(ui)
  return host.querySelector<HTMLElement>('[data-slot="presence-indicator"]')!
}

describe("Provider 無し（日本語の既定）", () => {
  it("online（既定）は「名前: オンライン」", () => {
    const el = render(<PresenceIndicator name="田中" />)
    expect(el.getAttribute("role")).toBe("status")
    expect(el.getAttribute("aria-label")).toBe("田中: オンライン")
  })

  it("online={false} は「名前: オフライン」", () => {
    expect(render(<PresenceIndicator name="田中" online={false} />).getAttribute("aria-label")).toBe("田中: オフライン")
  })

  it("既定の文言は KSK_DEFAULT_LABELS の ja / en にある", () => {
    expect(KSK_DEFAULT_LABELS.ja.presenceOnline).toBe("オンライン")
    expect(KSK_DEFAULT_LABELS.ja.presenceOffline).toBe("オフライン")
    expect(KSK_DEFAULT_LABELS.en.presenceOnline).toBe("Online")
    expect(KSK_DEFAULT_LABELS.en.presenceOffline).toBe("Offline")
  })
})

describe("statusText を渡したときは従来どおりそちらが勝つ", () => {
  it("online / offline どちらでも「名前: 補足」", () => {
    expect(render(<PresenceIndicator name="田中" statusText="編集中" />).getAttribute("aria-label")).toBe("田中: 編集中")
    expect(
      render(<PresenceIndicator name="田中" statusText="3日前にログイン" online={false} />).getAttribute("aria-label"),
    ).toBe("田中: 3日前にログイン")
  })

  it('statusText="" は渡していないのと同じ（既定の状態の文言を読む。画面の補足も出さない）', () => {
    const el = render(<PresenceIndicator name="田中" statusText="" online={false} />)
    expect(el.getAttribute("aria-label")).toBe("田中: オフライン")
    expect(el.querySelector(".truncate")).toBeNull()
  })

  it("Provider の文言より statusText が勝つ", () => {
    const el = render(
      <KskLabelsProvider locale="en">
        <PresenceIndicator name="Kei" statusText="Editing" />
      </KskLabelsProvider>,
    )
    expect(el.getAttribute("aria-label")).toBe("Kei: Editing")
  })
})

describe("KskLabelsProvider で差し替えられる", () => {
  it('locale="en" は Online / Offline', () => {
    const en = (node: React.ReactElement) => render(<KskLabelsProvider locale="en">{node}</KskLabelsProvider>)
    expect(en(<PresenceIndicator name="Kei" />).getAttribute("aria-label")).toBe("Kei: Online")
    expect(en(<PresenceIndicator name="Kei" online={false} />).getAttribute("aria-label")).toBe("Kei: Offline")
  })

  it("labels で個別に差し替えた文言を使う", () => {
    const el = (online: boolean) =>
      render(
        <KskLabelsProvider labels={{ presenceOnline: "在席", presenceOffline: "不在" }}>
          <PresenceIndicator name="田中" online={online} />
        </KskLabelsProvider>,
      )
    expect(el(true).getAttribute("aria-label")).toBe("田中: 在席")
    expect(el(false).getAttribute("aria-label")).toBe("田中: 不在")
  })
})

describe("見た目は変えない", () => {
  it("ドットの色は従来どおり（online: Object-Success / offline: Object-Low-Emphasis）で aria-hidden", () => {
    const dot = (online: boolean) =>
      render(<PresenceIndicator name="田中" online={online} />).querySelector<HTMLElement>('span[aria-hidden="true"]')!
    expect(dot(true).className).toContain("bg-[var(--Object-Success)]")
    expect(dot(false).className).toContain("bg-[var(--Object-Low-Emphasis)]")
  })

  it("状態の文言は画面に表示しない（読み上げ名にだけ入る）", () => {
    expect(render(<PresenceIndicator name="田中" />).textContent).not.toContain("オンライン")
    expect(render(<PresenceIndicator name="田中" online={false} />).textContent).not.toContain("オフライン")
  })
})
