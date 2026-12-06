/** @vitest-environment jsdom */
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it } from "vitest"

import { CheckboxField } from "../src/components/ui/checkbox-field"

// CheckboxField の description は <Label> の外に描かれ、チェックボックスとも aria-describedby で
// 結ばれていなかった。読み上げでは「同意する、チェックボックス」だけになり、補足（例: 「規約は〜」）が
// 一切読まれなかった。error と同じく aria-describedby で結ぶ。
const host = (ui: React.ReactElement) => {
  const el = document.createElement("div")
  el.innerHTML = renderToStaticMarkup(ui)
  return el
}

/** aria-describedby が指す要素の文字を、並び順につないだもの。 */
function description(el: Element) {
  const ids = (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean)
  return ids.map((id) => el.ownerDocument.getElementById(id)?.textContent ?? `<missing ${id}>`).join(" / ")
}

afterEach(() => {
  document.body.innerHTML = ""
})

function mount(ui: React.ReactElement) {
  const el = host(ui)
  document.body.appendChild(el)
  return { el, checkbox: el.querySelector('[role="checkbox"]')!, cleanup: () => {} }
}

describe("CheckboxField: description を読み上げに結ぶ", () => {
  it("description をチェックボックスの説明として結ぶ", () => {
    const { checkbox, cleanup } = mount(<CheckboxField label="同意する" description="規約は設定から読めます" />)
    expect(description(checkbox)).toBe("規約は設定から読めます")
    cleanup()
  })

  it("error と description の両方があるときは、エラー → 説明の順に結ぶ", () => {
    const { checkbox, cleanup } = mount(
      <CheckboxField label="同意する" description="規約は設定から読めます" error="同意が必要です" />,
    )
    expect(description(checkbox)).toBe("同意が必要です / 規約は設定から読めます")
    expect(checkbox.getAttribute("aria-invalid")).toBe("true")
    cleanup()
  })

  it("呼び出し側の aria-describedby を捨てずに後ろへつなぐ", () => {
    const { checkbox, cleanup } = mount(
      <>
        <p id="extra">外の補足</p>
        <CheckboxField label="同意する" error="同意が必要です" aria-describedby="extra" />
      </>,
    )
    expect(description(checkbox)).toBe("同意が必要です / 外の補足")
    cleanup()
  })

  it("description も error も無ければ aria-describedby を付けない", () => {
    const { checkbox, cleanup } = mount(<CheckboxField label="同意する" />)
    expect(checkbox.hasAttribute("aria-describedby")).toBe(false)
    cleanup()
  })

  it("id を渡したとき・ReactNode の description でも結ぶ。空文字の description は結ばない", () => {
    const { el, cleanup } = mount(
      <>
        <CheckboxField id="agree" label="同意する" description={<>規約は<a href="/terms">こちら</a></>} />
        <CheckboxField id="empty" label="空" description="" />
      </>,
    )
    const agree = el.querySelector("#agree")!
    expect(agree.getAttribute("aria-describedby")).toBe("agree-description")
    expect(description(agree)).toBe("規約はこちら")
    expect(el.querySelector("#empty")!.hasAttribute("aria-describedby")).toBe(false)
    cleanup()
  })
})

describe("CheckboxField: description={0}", () => {
  it("0 を説明の span の中に描き、チェックボックスの説明として結ぶ（素の「0」を外に出さない）", () => {
    const { el, checkbox } = mount(<CheckboxField label="同意する" description={0} />)
    expect(description(checkbox)).toBe("0")
    const field = el.querySelector('[data-slot="checkbox-field"]')!
    // 説明の span 以外に「0」というテキストノードが無い
    const stray = Array.from(field.querySelectorAll("*"))
      .flatMap((node) => Array.from(node.childNodes))
      .filter((n) => n.nodeType === Node.TEXT_NODE && n.textContent === "0" && !(n.parentElement?.id ?? "").endsWith("-description"))
    expect(stray).toEqual([])
  })

  it("真偽値 / 空文字は説明なし扱い（span も aria-describedby も出さない）", () => {
    for (const value of [false, true, ""] as const) {
      const { el, checkbox } = mount(<CheckboxField label="同意する" description={value} />)
      expect(checkbox.hasAttribute("aria-describedby")).toBe(false)
      expect(el.querySelector('[id$="-description"]')).toBeNull()
      document.body.innerHTML = ""
    }
  })
})
