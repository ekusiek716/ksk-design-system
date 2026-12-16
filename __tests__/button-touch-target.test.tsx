import * as React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { Button } from "../src/components/ui/button"
import { buttonVariants } from "../src/lib/server-variants/button-variants"

// issue #601: 見た目が 44px 未満のサイズは透明な before 擬似要素で当たり判定を 44×44px に広げる。
// 実体は共通クラス ksk-tap-target（src/styles/tap-target.css）。before の寸法・位置と host の relative は
// そのクラスが持つ（実ブラウザでの中身は __tests__/browser/tap-target.test.tsx）。
const HIT = "ksk-tap-target"

const classesOf = (cls: string) => cls.split(/\s+/)

describe("Button の当たり判定拡張（#601）", () => {
  it.each(["xs", "sm", "icon-sm"] as const)("%s は 44px の当たり判定（ksk-tap-target）を持つ", (size) => {
    expect(classesOf(buttonVariants({ size }))).toContain(HIT)
  })

  it.each(["default", "lg", "xl", "hero", "icon", "icon-lg", "icon-xl", "icon-fab", "match"] as const)(
    "%s には付けない（見た目の寸法そのままで判定する）",
    (size) => {
      const cls = classesOf(buttonVariants({ size }))
      expect(cls).not.toContain(HIT)
      expect(cls).not.toContain("relative")
    },
  )

  it.each(["secondary", "tertiary", "ghost", "destructive", "link", "inverse", "ghost-inverse", "accent"] as const)(
    "variant=%s の sm でも付く",
    (variant) => {
      expect(classesOf(buttonVariants({ variant, size: "sm" }))).toContain(HIT)
    },
  )

  // .glass-specular は非レイヤー CSS で ::before / ::after と overflow:hidden を使うため、
  // before: の拡張を混ぜるとスペキュラ層がずれる。glass 系には付けない。
  it.each(["glass", "glass-inverse", "glass-accent"] as const)("variant=%s には付けない", (variant) => {
    for (const size of ["xs", "sm", "icon-sm"] as const) {
      const cls = classesOf(buttonVariants({ variant, size }))
      expect(cls.some((c) => c.startsWith("before:"))).toBe(false)
      expect(cls).not.toContain(HIT)
    }
  })

  // relative は ksk-tap-target が @layer components で持つので、className の absolute は
  // tailwind-merge ではなくレイヤで勝つ（実ブラウザでの確認は browser/tap-target.test.tsx）。
  it("consumer の position 指定（absolute）はそのまま渡り、当たり判定も残る", () => {
    const html = renderToStaticMarkup(
      <Button size="icon-sm" aria-label="閉じる" className="absolute right-2 top-2" />,
    )
    const cls = /class="([^"]+)"/.exec(html)?.[1] ?? ""
    expect(classesOf(cls)).toContain("absolute")
    expect(classesOf(cls)).toContain(HIT)
  })

  it("asChild の <a> にも同じ当たり判定が付く", () => {
    const html = renderToStaticMarkup(
      <Button asChild size="sm" variant="link">
        <a href="/terms">利用規約</a>
      </Button>,
    )
    expect(html).toMatch(/^<a /)
    expect(html).toContain(HIT)
  })
})
