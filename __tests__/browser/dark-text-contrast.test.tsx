import { describe, expect, it, afterEach } from "vitest"
import { createRoot, type Root } from "react-dom/client"
import { act } from "react"
import * as React from "react"
import axe from "axe-core"
import { Footer } from "@/components/patterns/footer"
import { StatCard } from "@/components/patterns/stat-card"
import { QuickActionGrid, ActionTile } from "@/components/patterns/quick-action-grid"
import { CountdownTimer } from "@/components/ui/countdown-timer"
import "@/index.css"

/**
 * ダークモードでだけ AA（4.5:1）に届かなかった文字を、実ブラウザ（chromium）の axe-core で固定する（issue #1066）。
 *
 * a11y の axe 検査（vitest.a11y.config.ts）は Storybook の既定（ライト）だけで回っていて、次を見逃していた:
 *   - Footer の見出し（Text-on-Inverse を 50% に薄めた文字。ダークは白の面に灰色で 3.39:1）と
 *     支払い方法の札（60%。4.34:1）
 *   - StatCard accent の増減の補足（ダークの Text-Low を Brand-900 の面に重ねて 3.65:1）
 *   - 選択中の ActionTile の meta（同じ組で 3.65:1）
 *   - CountdownTimer の終了表示（ダークの Text-Low を Surface-Tertiary に重ねて 3.77:1）
 *
 * 直し方はダークだけの上書きで、ライトの見た目は変えない。ライトでも違反が無いことを同じ検査で確かめる。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const html = document.documentElement

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
  html.classList.remove("dark")
})

async function mount(node: React.ReactElement, mode: "light" | "dark") {
  if (mode === "dark") html.classList.add("dark")
  container = document.createElement("div")
  container.className = "bg-[var(--Surface-Primary)] p-4"
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(node)
  })
}

/** color-contrast だけを回し、違反した文字と比を返す */
async function contrastViolations(): Promise<string[]> {
  const result = await axe.run(container!, { runOnly: { type: "rule", values: ["color-contrast"] } })
  return result.violations.flatMap((v) =>
    v.nodes.map((n) => `${n.target.join(" ")}: ${n.any.map((a) => a.message).join(" / ")}`),
  )
}

/** mustFind: 検査の対象が本当に描かれていることを確かめるセレクタ（終了表示が出る前に測らない） */
const cases: Array<{ name: string; node: () => React.ReactElement; mustFind?: string }> = [
  {
    name: "Footer の見出し・支払い方法の札・リンク・著作権表示",
    node: () => (
      <Footer
        linkGroups={[
          { title: "プロダクト", links: [{ label: "機能", href: "#" }, { label: "料金", href: "#" }] },
          { title: "サポート", links: [{ label: "ヘルプ", href: "#" }] },
        ]}
        paymentIcons={["VISA", "Master", "JCB"]}
        copyright="© 2027 KSK Inc."
      />
    ),
  },
  {
    name: "StatCard accent の増減の補足",
    node: () => <StatCard variant="accent" label="売上" value="1,234" unit="万円" trend={{ value: 12, label: "前月比" }} />,
  },
  {
    name: "選択中の ActionTile の meta",
    node: () => (
      <QuickActionGrid columns={2}>
        <ActionTile label="キック" description="胎動カウント" meta="12" selected />
        <ActionTile label="水分" description="今日の目標" meta="80%" />
      </QuickActionGrid>
    ),
  },
  {
    name: "CountdownTimer の終了表示（日の刻み）",
    node: () => <CountdownTimer granularity="day" targetDate={new Date(Date.now() - 86_400_000 * 2)} endedLabel="受付終了" />,
    mustFind: '[data-slot="countdown-timer"][data-granularity="day"][data-state="ended"]',
  },
  {
    name: "CountdownTimer の終了表示（秒の刻み）",
    node: () => <CountdownTimer targetDate={new Date(Date.now() - 1000)} endedLabel="受付終了" />,
    mustFind: '[data-slot="countdown-timer"][data-granularity="second"][data-state="ended"]',
  },
]

describe("ダークモードの文字のコントラスト（#1066）", () => {
  for (const mode of ["dark", "light"] as const) {
    for (const c of cases) {
      it(`${mode}: ${c.name} が AA（color-contrast）を満たす`, async () => {
        await mount(c.node(), mode)
        if (c.mustFind) expect(container!.querySelector(c.mustFind)).not.toBeNull()
        expect(await contrastViolations()).toEqual([])
      })
    }
  }
})
