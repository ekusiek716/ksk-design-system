/** @vitest-environment jsdom */
import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Alert, AlertDescription, AlertTitle } from "../src/components/ui/alert"

// Alert の読み上げの強さ。エラー・注意だけ割り込み、成功・情報は割り込まない。
// Banner の `live`（#740）と同じ語彙・同じ既定。
const roleOf = (ui: React.ReactElement) => {
  const host = document.createElement("div")
  host.innerHTML = renderToStaticMarkup(ui)
  return host.querySelector('[data-slot="alert"]')!.getAttribute("role")
}

const ASSERTIVE = ["error", "warning", "inline-caution", "inline-warning"] as const
const POLITE = ["success", "info", "inline-info"] as const

// prop ベース（bordered / inline）と composable（children）の 3 通りの書き方
const forms: Record<string, (variant: (typeof ASSERTIVE | typeof POLITE)[number], extra?: object) => React.ReactElement> = {
  "prop ベース": (variant, extra) => <Alert variant={variant} title="見出し" description="説明" {...extra} />,
  composable: (variant, extra) => (
    <Alert variant={variant} {...extra}>
      <AlertTitle>見出し</AlertTitle>
      <AlertDescription>説明</AlertDescription>
    </Alert>
  ),
}

describe("Alert の読み上げの強さ（既定は variant から決める）", () => {
  for (const [name, make] of Object.entries(forms)) {
    describe(name, () => {
      it.each(ASSERTIVE)("%s は role=alert（割り込む）", (variant) => {
        expect(roleOf(make(variant))).toBe("alert")
      })
      it.each(POLITE)("%s は role=status（割り込まない）", (variant) => {
        expect(roleOf(make(variant))).toBe("status")
      })
      it("live で上書きできる（assertive=alert / polite=status / off=role なし）", () => {
        expect(roleOf(make("success", { live: "assertive" }))).toBe("alert")
        expect(roleOf(make("error", { live: "polite" }))).toBe("status")
        expect(roleOf(make("error", { live: "off" }))).toBeNull()
        expect(roleOf(make("info", { live: "off" }))).toBeNull()
      })
      it("role を明示したらそちらが優先（live は無視）", () => {
        expect(roleOf(make("info", { role: "alert", live: "off" }))).toBe("alert")
        expect(roleOf(make("error", { role: "note" }))).toBe("note")
      })
    })
  }

  it("variant 未指定（既定の info）は role=status", () => {
    expect(roleOf(<Alert title="お知らせ" />)).toBe("status")
  })
  it("title / description も children も無い空の Alert でも live は効く", () => {
    expect(roleOf(<Alert variant="error" />)).toBe("alert")
    expect(roleOf(<Alert variant="error" live="off" />)).toBeNull()
  })
  it("live は DOM 属性に漏れない", () => {
    const host = document.createElement("div")
    host.innerHTML = renderToStaticMarkup(<Alert variant="info" live="assertive" title="t" />)
    expect(host.innerHTML).not.toContain("live=")
  })
})
