/**
 * @file Button のストーリー
 * @description Button variants and sizes.
 */
import type { Meta, StoryObj } from "@storybook/react"
import * as React from "react"
import { Add } from "iconsax-reactjs"
import { expect, fn, userEvent, within } from "storybook/test"
import { Button } from "./button"
import { useBfcacheRestore } from "./use-bfcache-restore"

const meta: Meta<typeof Button> = {
  title: "Components/Button",
  component: Button,
  argTypes: {
    variant: {
      control: "select",
      options: [
        "default",
        "secondary",
        "secondary-switch",
        "tertiary",
        "ghost",
        "ghost-neutral",
        "ghost-destructive",
        "ghost-success",
        "destructive",
        "info",
        "warning",
        "success",
        "link",
        "glass",
        "glass-inverse",
        "glass-accent",
        "accent",
        "inverse",
        "ghost-inverse",
      ],
    },
    size: {
      control: "select",
      options: ["xs", "sm", "default", "lg", "xl", "icon", "icon-sm", "icon-lg", "icon-xl"],
    },
    disabled: { control: "boolean" },
  },
}
export default meta

type Story = StoryObj<typeof Button>

export const Default: Story = {
  args: { children: "ボタン", variant: "default", size: "default" },
}

export const Secondary: Story = {
  args: { children: "ボタン", variant: "secondary" },
}

export const SecondarySwitch: Story = {
  args: { children: "ボタン", variant: "secondary-switch" },
}

export const Tertiary: Story = {
  args: { children: "ボタン", variant: "tertiary" },
}

export const Ghost: Story = {
  args: { children: "ボタン", variant: "ghost" },
}

export const Destructive: Story = {
  args: { children: "削除する", variant: "destructive" },
}

export const Link: Story = {
  args: { children: "リンクボタン", variant: "link" },
}

export const AllVariants: Story = {
  tags: ["vrt"],
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="default">Default</Button>
      <Button variant="secondary">Secondary</Button>
      <Button variant="secondary-switch">Sec-Switch</Button>
      <Button variant="tertiary">Tertiary</Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="ghost-neutral">Ghost Neutral</Button>
      <Button variant="ghost-destructive">Ghost Destructive</Button>
      <Button variant="ghost-success">Ghost Success</Button>
      <Button variant="destructive">Destructive</Button>
      <Button variant="info">Info</Button>
      <Button variant="warning">Warning</Button>
      <Button variant="success">Success</Button>
      <Button variant="link">Link</Button>
    </div>
  ),
}

/**
 * 状態色のボタン（issue #598）。種類ごとの色分け（打ち合わせメモ＝info、
 * ふだんのメモ＝warning 等）に使う。hover / active / disabled / focus ring は DS が持つので、
 * className で背景色を上書きしない。取り消せない操作は destructive を使う。
 */
export const StatusVariants: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      {(["info", "warning", "success", "destructive"] as const).map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-3">
          <Button variant={variant} size="lg">{variant}</Button>
          <Button variant={variant}>{variant}</Button>
          <Button variant={variant} size="sm">{variant}</Button>
          <Button variant={variant} disabled>disabled</Button>
          <Button variant={variant} size="icon" aria-label={`${variant} を追加`}>
            <Add size={20} />
          </Button>
        </div>
      ))}
    </div>
  ),
}

/**
 * 文字だけの弱いボタン（issue #664 / #671）。背景も枠も無く、hover で薄い面が出る。
 *
 * - `ghost-neutral`: スキップ・あとで・閉じる・解約手続きなど、押してほしくない補助・離脱の操作
 * - `ghost-destructive`: 確認を挟む削除の 1 段目・取り消し（確認側の最終ボタンは `destructive`）
 * - `ghost-success`: 「解決」「承認」など、弱く肯定する操作
 *
 * className で文字色を上書きしない（`text-[var(--Text-Medium-Emphasis)]` 等の被せは不要）。
 */
export const GhostTones: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      {(["ghost", "ghost-neutral", "ghost-destructive", "ghost-success"] as const).map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-3">
          <Button variant={variant}>{variant}</Button>
          <Button variant={variant} size="sm">{variant}</Button>
          <Button variant={variant} disabled>disabled</Button>
          <Button variant={variant} size="icon" aria-label={`${variant} を追加`}>
            <Add size={20} />
          </Button>
        </div>
      ))}
      <div className="flex flex-col gap-2">
        <Button variant="default" className="w-full">登録する</Button>
        <Button variant="ghost-neutral" className="w-full">あとで</Button>
      </div>
    </div>
  ),
}

export const AllSizes: Story = {
  tags: ["vrt"],
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button size="xs">XS</Button>
      <Button size="sm">SM</Button>
      <Button size="default">Default</Button>
      <Button size="lg">LG</Button>
      <Button size="xl">XL</Button>
      <Button size="hero">Hero CTA</Button>
    </div>
  ),
}

/** hero: pill 型 56px の特大 CTA。トップページの主要動線・final-CTA 専用。 */
export const Hero: Story = {
  args: { children: "今すぐ始める", size: "hero" },
}

/**
 * inverse / ghost-inverse: 暗背景・ヒーローセクション上に乗せる CTA。
 * 通常背景では他バリアントを使う。
 */
export const InverseOnDark: Story = {
  name: "Inverse on Dark Background",
  render: () => (
    <div className="p-8 rounded-2xl bg-[var(--Surface-Inverse,#111)] flex flex-wrap items-center gap-3">
      <Button variant="inverse">Inverse</Button>
      <Button variant="ghost-inverse">Ghost Inverse</Button>
      <Button variant="inverse" size="hero">Hero (Inverse)</Button>
    </div>
  ),
  globals: {
    backgrounds: {
      value: "dark"
    }
  },
}

/** リアル UI ：ヒーローセクション上の CTA ペア */
export const RealHeroCTAs: Story = {
  name: "Real UI — Hero Section CTAs",
  render: () => (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[var(--Brand-Primary)] to-[var(--Primitive-Brand-700,#1D4ED8)] p-12 text-center">
      <h2 className="typo-heading-2xl text-[var(--Text-on-Inverse)] mb-3">
        フリーランス案件、最短即日マッチ。
      </h2>
      <p className="typo-body-md text-[var(--Text-on-Inverse)]/90 mb-8">
        登録 60 秒。スカウト多数。
      </p>
      <div className="flex items-center justify-center gap-3">
        <Button variant="inverse" size="hero">無料で始める</Button>
        <Button variant="ghost-inverse" size="hero">資料請求</Button>
      </div>
    </div>
  ),
}

export const Disabled: Story = {
  args: { children: "無効", disabled: true },
}

export const DisabledAllVariants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="default" disabled>Default</Button>
      <Button variant="secondary" disabled>Secondary</Button>
      <Button variant="tertiary" disabled>Tertiary</Button>
      <Button variant="ghost" disabled>Ghost</Button>
      <Button variant="ghost-neutral" disabled>Ghost Neutral</Button>
      <Button variant="ghost-destructive" disabled>Ghost Destructive</Button>
      <Button variant="ghost-success" disabled>Ghost Success</Button>
      <Button variant="destructive" disabled>Destructive</Button>
      <Button variant="info" disabled>Info</Button>
      <Button variant="warning" disabled>Warning</Button>
      <Button variant="success" disabled>Success</Button>
      <Button variant="link" disabled>Link</Button>
    </div>
  ),
}

export const IconButton: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <Button size="icon-sm" variant="ghost" aria-label="設定">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.5" /><path d="M8 1V3M8 13V15M1 8H3M13 8H15" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </Button>
      <Button size="icon" variant="secondary" aria-label="編集">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5L13.5 4.5L5 13H3V11L11.5 2.5Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
      </Button>
      <Button size="icon-lg" variant="default" aria-label="追加">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 4V16M4 10H16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
      </Button>
    </div>
  ),
}

// ─── Liquid Glass ─────────────────────────────────────────────────────────────

const ShareIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path d="M12 3v12M8 7l4-4 4 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7 11H5a2 2 0 00-2 2v6a2 2 0 002 2h14a2 2 0 002-2v-6a2 2 0 00-2-2h-2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)
const CloseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
    <path d="M18 6L6 18M6 6l12 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

export const Glass: Story = {
  name: "Glass — Liquid Glass (iOS 26)",
  parameters: { layout: "fullscreen" },
  render: () => (
    <div
      className="flex flex-col items-center justify-center gap-8 min-h-screen p-8"
      style={{ background: "linear-gradient(160deg, #a8c8f8 0%, #3b82f6 60%, #1e40af 100%)" }}
    >
      <p className="text-white typo-label-sm opacity-60">variant="glass" — グラデーション・写真背景上で使用</p>
      {/* アイコンボタン */}
      <div className="flex items-center gap-4">
        <Button variant="glass" size="icon-xl" aria-label="閉じる"><CloseIcon /></Button>
        <Button variant="glass" size="icon-xl" aria-label="シェア"><ShareIcon /></Button>
        <Button variant="glass" size="icon-lg" aria-label="シェア"><ShareIcon /></Button>
        <Button variant="glass" size="icon" aria-label="シェア"><ShareIcon /></Button>
      </div>
      {/* テキストボタン */}
      <div className="flex items-center gap-3">
        <Button variant="glass" size="sm">キャンセル</Button>
        <Button variant="glass" size="default">アクション</Button>
        <Button variant="glass" size="lg">実行する</Button>
      </div>
    </div>
  ),
}

export const GlassInverseOnDark: Story = {
  name: "Glass Inverse on Dark Background",
  parameters: { layout: "fullscreen" },
  render: () => (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--Surface-Inverse)] p-8">
      <div className="absolute inset-0 bg-[var(--Surface-VideoOverlay-Strong)]" />
      <div className="absolute inset-0 bg-[var(--Overlay-Dark)]" />
      <div className="relative flex flex-wrap items-center justify-center gap-3">
        <Button variant="glass-inverse" size="sm">キャンセル</Button>
        <Button variant="glass-inverse" size="default">サンプルデータで試す</Button>
        <Button variant="glass-inverse" size="lg">今すぐ始める</Button>
        <Button variant="glass-inverse" size="icon-xl" aria-label="シェア"><ShareIcon /></Button>
      </div>
    </div>
  ),
}

export const GlassAccentFab: Story = {
  name: "Glass Accent — FAB (Floating Action Button)",
  parameters: { layout: "fullscreen" },
  render: () => (
    <div
      className="relative flex min-h-screen items-center justify-center overflow-hidden p-8"
      style={{ background: "linear-gradient(160deg, #dbeafe 0%, #93c5fd 60%, #3b82f6 100%)" }}
    >
      <p className="absolute top-8 left-1/2 -translate-x-1/2 text-[var(--Text-High-Emphasis)] typo-label-sm opacity-70">
        variant="glass-accent" — ブランドカラーをティントした glass。FAB 等の主要アクションに
      </p>
      <Button variant="glass-accent" size="icon-xl" aria-label="新規作成" className="size-16">
        <Add size={28} variant="Linear" color="currentColor" />
      </Button>
    </div>
  ),
}

export const GlassBlurDemo: Story = {
  name: "Glass — ボケ感デモ（動くコンテンツ上）",
  parameters: { layout: "fullscreen" },
  render: () => (
    <div className="relative min-h-screen w-full overflow-hidden bg-[var(--Surface-Inverse)]">
      <style>{`@keyframes glass-blur-demo-scroll { from { transform: translateY(0); } to { transform: translateY(-45%); } }`}</style>
      {/* glass の backdrop blur / saturate はコンテンツが下を通過して初めて分かるため、
          カラフルなカード列を自動スクロールさせてボタンの下をくぐらせる */}
      <div
        className="absolute inset-x-0 top-0 flex flex-col gap-4 p-6"
        style={{ animation: "glass-blur-demo-scroll 16s linear infinite alternate" }}
        aria-hidden="true"
      >
        {Array.from({ length: 14 }, (_, i) => (
          <div
            key={i}
            className="flex h-32 items-center justify-between rounded-2xl px-6"
            style={{
              background: `linear-gradient(120deg, var(--Categorical-${(i % 8) + 1}), var(--Categorical-${((i + 3) % 8) + 1}-Subtle))`,
            }}
          >
            <span className="typo-heading-xl text-[var(--Text-on-Inverse)] opacity-90">Aa あア 09</span>
            <span className="size-16 rounded-full" style={{ background: `var(--Categorical-${((i + 5) % 8) + 1}-Bold)` }} />
          </div>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-20 flex items-center justify-center gap-3">
        <Button variant="glass" size="lg">キャンセル</Button>
        <Button variant="glass-accent" size="icon-fab" aria-label="新規作成">
          <Add size={26} variant="Linear" color="currentColor" />
        </Button>
        <Button variant="glass-inverse" size="lg">実行する</Button>
      </div>
      <p className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-[var(--Surface-VideoOverlay-Strong,rgba(0,0,0,0.6))] px-4 py-1.5 typo-label-sm text-[var(--Text-on-Inverse)]">
        下のコンテンツが動くと blur / saturate の質感が見える
      </p>
    </div>
  ),
}

// ─── Glass — カーソル追従スペキュラ（#3: interactive light response）──────────
// スペキュラのハイライト中心（--glass-hl-x / --glass-hl-y）を pointer 位置に
// 追従させ、"生きたガラス" の光応答を出す。CSS 変数の受け皿は glass.css 側に
// あり、ここでは onPointerMove で % を書き込むだけ。押下時は .glass-interactive
// が軽く縮む（ゲル）。
export const GlassPointerLensing: Story = {
  name: "Glass — カーソル追従スペキュラ",
  parameters: { layout: "fullscreen" },
  render: () => (
    <div className="relative min-h-screen w-full overflow-hidden bg-[var(--Surface-Inverse)]">
      <div className="absolute inset-0 grid grid-cols-3 gap-4 p-6" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <div
            key={i}
            className="rounded-2xl"
            style={{ background: `linear-gradient(140deg, var(--Categorical-${(i % 8) + 1}), var(--Categorical-${((i + 4) % 8) + 1}-Bold))` }}
          />
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center">
        <div
          className="glass-strong glass-specular glass-interactive ksk-squircle flex h-56 w-80 flex-col items-center justify-center gap-2 rounded-[var(--Radius-Sheet)] p-6 text-[var(--Text-High-Emphasis)]"
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            e.currentTarget.style.setProperty("--glass-hl-x", `${((e.clientX - r.left) / r.width) * 100}%`)
            e.currentTarget.style.setProperty("--glass-hl-y", `${((e.clientY - r.top) / r.height) * 100}%`)
          }}
          onPointerLeave={(e) => {
            e.currentTarget.style.removeProperty("--glass-hl-x")
            e.currentTarget.style.removeProperty("--glass-hl-y")
          }}
        >
          <span className="typo-heading-md">カーソルを重ねて動かす</span>
          <span className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">ハイライトがカーソルに追従・押下で軽く縮む</span>
        </div>
      </div>
    </div>
  ),
}

export const WithIcon: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8 2V14M2 8H14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        追加する
      </Button>
      <Button variant="destructive">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M3 5H13M5 5V13H11V5M7 7V11M9 7V11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        削除する
      </Button>
    </div>
  ),
}

// ─────────────────────────────────────────────────────────────
// interaction 回帰テスト（issue #256 / `npm run test:interaction`）
// ─────────────────────────────────────────────────────────────

/**
 * レイアウト（周囲の要素の位置）を動かしてしまう CSS プロパティ。
 * transform / opacity / color 系は合成のみで済むので対象外。
 */
const LAYOUT_AFFECTING = [
  "margin", "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "top", "right", "bottom", "left", "inset",
  "border-width", "border-top-width", "border-right-width",
  "border-bottom-width", "border-left-width",
  "width", "height", "min-width", "min-height", "max-width", "max-height",
  "gap", "row-gap", "column-gap", "font-size", "line-height",
]

/**
 * 要素にマッチする `:active` の CSS ルールのうち、レイアウトを動かす
 * プロパティを宣言しているものを列挙する。
 *
 * :active は JS から強制できず、userEvent の合成イベントでも成立しないため、
 * 「押してみて測る」ではなく「押されたときに何が適用されるか」を
 * スタイルシート側から静的に検証する。
 */
function activeRulesThatShiftLayout(el: HTMLElement): string[] {
  const found: string[] = []

  // Tailwind v4 は `.active\:mt-\[2px\] { &:active { ... } }` のように
  // ネストして出力するため、親セレクタを引き回して `&` を解決する。
  const visit = (rules: CSSRuleList, parent: string) => {
    for (const rule of Array.from(rules)) {
      const styleRule = rule as CSSStyleRule
      const selector = styleRule.selectorText
      const resolved = selector
        ? parent
          ? selector.replace(/&/g, `:is(${parent})`)
          : selector.replace(/&/g, ":scope")
        : parent

      if ("cssRules" in rule && (rule as CSSGroupingRule).cssRules) {
        visit((rule as CSSGroupingRule).cssRules, resolved)
      }
      if (!selector || !styleRule.style) continue
      // エスケープされていない `:active` を含むセレクタだけを見る
      if (!/(^|[^\\]):active\b/.test(resolved)) continue

      // `:active` を外した状態でこの要素にマッチするか
      const base = resolved.replace(/(^|[^\\]):active\b/g, "$1")
      let matches: boolean
      try {
        matches = base.trim() !== "" && el.matches(base)
      } catch {
        continue
      }
      if (!matches) continue

      for (const prop of Array.from(styleRule.style)) {
        if (LAYOUT_AFFECTING.includes(prop)) {
          found.push(`${resolved} { ${prop}: ${styleRule.style.getPropertyValue(prop)} }`)
        }
      }
    }
  }

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      visit(sheet.cssRules, "")
    } catch {
      // cross-origin のスタイルシートは読めないのでスキップ
    }
  }
  return found
}

/**
 * 押下（:active）でレイアウトが沈まない / 動かないことの回帰テスト。
 *
 * 由来: v1.48.2 `fix(native/Button): elevation="raised" の押下でレイアウトが沈む`(d9a93d5)。
 * transform（scale 等）の押下演出は許容し、margin / padding / border-width /
 * top のようにレイアウトボックスを動かす押下スタイルだけを落とす。
 */
export const PressDoesNotShiftLayout: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <div className="flex flex-col items-start gap-3 p-6">
      <Button data-testid="press-default">押下テスト（default）</Button>
      <Button data-testid="press-secondary" variant="secondary">押下テスト（secondary）</Button>
      <Button data-testid="press-glass" variant="glass">押下テスト（glass）</Button>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)

    for (const id of ["press-default", "press-secondary", "press-glass"]) {
      const btn = canvas.getByTestId(id) as HTMLButtonElement
      const offenders = activeRulesThatShiftLayout(btn)
      await expect(
        offenders,
        `${id}: 押下時にレイアウトを動かす CSS が適用される → ${offenders.join(" / ")}`
      ).toEqual([])

      // 押下から離すまでの一連の pointer 操作でクラッシュしないことも確認
      await userEvent.pointer({ keys: "[MouseLeft>]", target: btn })
      await userEvent.pointer({ keys: "[/MouseLeft]", target: btn })
      await expect(btn).toBeVisible()
    }
  },
}

/** disabled / aria-disabled のボタンはクリックしても onClick が発火しない。 */
export const DisabledIsNotClickable: Story = {
  tags: ["interaction", "!autodocs"],
  args: { onClick: fn() },
  render: (args) => (
    <div className="flex gap-3 p-6">
      <Button data-testid="disabled-btn" disabled onClick={args.onClick}>
        送信する
      </Button>
      <Button data-testid="aria-disabled-btn" aria-disabled onClick={args.onClick}>
        送信する（aria-disabled）
      </Button>
    </div>
  ),
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const disabled = canvas.getByTestId("disabled-btn") as HTMLButtonElement
    const ariaDisabled = canvas.getByTestId("aria-disabled-btn") as HTMLButtonElement

    await expect(disabled).toBeDisabled()
    await expect(ariaDisabled).toHaveAttribute("aria-disabled", "true")

    // disabled は pointer-events:none なのでチェックを外して強制クリックする。
    // aria-disabled は DOM 上クリック可能だが Button 側で握り潰す実装。
    await userEvent.click(disabled, { pointerEventsCheck: 0 })
    await userEvent.click(ariaDisabled, { pointerEventsCheck: 0 })

    // どちらも onClick は発火しない
    await expect(args.onClick).not.toHaveBeenCalled()
  },
}

/** キーボードフォーカスでフォーカスリング（focus-visible）が描画される。 */
export const FocusRingIsVisible: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <div className="p-6">
      <Button data-testid="focus-btn">フォーカステスト</Button>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const btn = canvas.getByTestId("focus-btn") as HTMLButtonElement

    btn.focus()
    await expect(btn).toHaveFocus()

    const style = getComputedStyle(btn)
    const hasRing =
      (style.outlineStyle !== "none" && parseFloat(style.outlineWidth || "0") > 0) ||
      (style.boxShadow !== "none" && style.boxShadow !== "")
    await expect(
      hasRing,
      `フォーカス時にリングが描画されていない outline=${style.outline} boxShadow=${style.boxShadow}`
    ).toBe(true)
  },
}

/**
 * 小さいサイズ（xs / sm / icon-sm）の当たり判定は 44×44px（issue #601）。
 *
 * 見た目の寸法は変えず、透明な before 擬似要素で中心から 44px 四方へ広げる。
 * 隣と重ねないには、見た目の端同士を「44px − 見た目の寸法」以上空ける
 * （sm / icon-sm: gap-3、xs: gap-5）。このストーリーはその推奨間隔で並べ、
 * - 見た目の高さは 32px / 24px のまま
 * - 当たり判定は縦横とも 44px 以上
 * - 隣同士の当たり判定が重ならない
 * - 見た目の外側（拡張部分）を押しても、そのボタン自身に当たる
 * を固定する。並べ方は Chip の WrappedRowsDoNotOverlap と同じ検査。
 */
export const TouchTargetsDoNotOverlap: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    // 点線は当たり判定（before 擬似要素）の可視化。見た目の寸法には影響しない。
    <div className="flex flex-col items-start gap-8 p-6 [&_[data-slot=button]]:before:outline-dashed [&_[data-slot=button]]:before:outline-1 [&_[data-slot=button]]:before:outline-[var(--Border-Medium-Emphasis)]">
      <div data-testid="icon-row" className="flex items-center gap-3">
        {["設定", "編集", "共有", "削除"].map((label) => (
          <Button key={label} size="icon-sm" variant="ghost" aria-label={label}>
            <Add size={16} />
          </Button>
        ))}
      </div>
      <div data-testid="sm-stack" className="flex flex-col items-start gap-3">
        <Button size="sm" variant="secondary">保存</Button>
        <Button size="sm" variant="link">利用規約</Button>
        <Button size="sm">送信</Button>
      </div>
      <div data-testid="xs-stack" className="flex flex-col items-start gap-5">
        <Button size="xs" variant="tertiary">OK</Button>
        <Button size="xs" variant="ghost">詳細</Button>
      </div>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const groups = [
      { id: "icon-row", visual: 32 },
      { id: "sm-stack", visual: 32 },
      { id: "xs-stack", visual: 24 },
    ]

    for (const { id, visual } of groups) {
      const buttons = [
        ...canvas.getByTestId(id).querySelectorAll<HTMLElement>('[data-slot="button"]'),
      ]
      await expect(buttons.length).toBeGreaterThan(1)

      const boxes = buttons.map((el) => {
        const r = el.getBoundingClientRect()
        const before = getComputedStyle(el, "::before")
        const w = parseFloat(before.width) || 0
        const h = parseFloat(before.height) || 0
        const cx = r.left + r.width / 2
        const cy = r.top + r.height / 2
        return { el, r, w, h, left: cx - w / 2, right: cx + w / 2, top: cy - h / 2, bottom: cy + h / 2 }
      })

      for (const b of boxes) {
        // 見た目は変えない
        await expect(Math.round(b.r.height)).toBe(visual)
        // 当たり判定は縦横 44px 以上
        await expect(Math.round(b.h)).toBeGreaterThanOrEqual(44)
        await expect(Math.round(b.w)).toBeGreaterThanOrEqual(44)
        // 拡張部分（見た目の上端より 4px 外）を押してもそのボタンに当たる
        const hitAbove = document.elementFromPoint(b.r.left + b.r.width / 2, b.r.top - 4)
        await expect(hitAbove?.closest('[data-slot="button"]')).toBe(b.el)
      }

      // 隣同士の当たり判定が重ならない
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i]
          const c = boxes[j]
          const v = a.bottom > c.top + 0.5 && c.bottom > a.top + 0.5
          const hz = a.right > c.left + 0.5 && c.right > a.left + 0.5
          await expect(v && hz, `${id}: ${i} と ${j} の当たり判定が重なる`).toBe(false)
        }
      }
    }
  },
}

/**
 * 長い文言を折り返して窓に収める（`wrap`・opt-in。issue はこの story の PR を参照）。
 *
 * **文字を大きくする設定に対応する画面**（`--Product-Type-Unit` で文字が root に追随する製品など）で、
 * 文言が長くなりうるボタンに付ける。既定の Button は 1 行固定・高さ固定なので、ブラウザの文字を 200% に
 * した幅 390px 等で長いラベルが窓から出て横スクロールになる。`wrap` を付けると、ラベルが折り返し、
 * 高さは内容に合わせて伸びる（最低の高さは size ごとの今の高さ。xs / sm の押せる範囲 44px も保つ）。
 * 1 行に収まるときは付けなくても付けても同じ見た目。付けないと従来どおり（下の 1 つ目は付けない例・2 つ目以降は付けた例）。
 */
export const WrapAtNarrowWidth: Story = {
  tags: ["interaction", "!autodocs"],
  render: () => (
    <div data-testid="wrap-host" className="flex w-[220px] flex-col items-start gap-3 p-4">
      <Button data-testid="no-wrap">組み合わせをすべて見る（既定は 1 行のまま）</Button>
      <Button data-testid="wrap" wrap>組み合わせをすべて見る（wrap は折り返す）</Button>
      <Button data-testid="wrap-sm" size="sm" variant="secondary" wrap>この箱を置いて、残りの幅で探す</Button>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const host = canvasElement.querySelector<HTMLElement>('[data-testid="wrap-host"]')!
    const limit = host.getBoundingClientRect().right
    const noWrap = canvasElement.querySelector<HTMLElement>('[data-testid="no-wrap"]')!
    const wrap = canvasElement.querySelector<HTMLElement>('[data-testid="wrap"]')!
    const wrapSm = canvasElement.querySelector<HTMLElement>('[data-testid="wrap-sm"]')!
    // 既定は従来どおり窓から出る（既定の挙動を変えていない）
    await expect(noWrap.getBoundingClientRect().right).toBeGreaterThan(limit)
    // wrap は窓に収まり、高さが伸びる
    await expect(wrap.getBoundingClientRect().right).toBeLessThanOrEqual(limit + 0.5)
    await expect(wrap.getBoundingClientRect().height).toBeGreaterThan(40)
    await expect(wrapSm.getBoundingClientRect().right).toBeLessThanOrEqual(limit + 0.5)
  },
}

/**
 * 処理中（`loading`）。ラベルを透明にしてスピナーを重ねるので幅が変わらない。
 * `loadingLabel` を渡すとスピナーの横に文言を出す（i18n 用・既定なし）。
 * スピナーの色はボタンの文字色に追従する。
 */
export const Loading: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-4 p-6">
      <div className="flex flex-wrap items-center gap-3">
        <Button loading>保存する</Button>
        <Button variant="secondary" loading>保存する</Button>
        <Button variant="tertiary" loading>保存する</Button>
        <Button variant="destructive" loading>削除する</Button>
        <Button variant="ghost" loading>保存する</Button>
        <Button size="icon" aria-label="追加" loading>
          <Add size={20} />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button loading loadingLabel="保存中…">保存する</Button>
        <Button size="sm" loading loadingLabel="送信中…">送信</Button>
      </div>
    </div>
  ),
}

/**
 * 外のページへ移るボタン（決済・外部の認証など）。移る直前に loading にして二度押しを防ぐ。
 * ブラウザの「戻る」でページが bfcache から復元されると JS の状態ごと戻り、loading のまま固まる。
 * `useBfcacheRestore` で復元（`pageshow` の `persisted`）を検知して loading を戻す。
 * ここでは遷移の代わりに、復元を模した `pageshow` を発火するボタンを置いている。
 */
export const LeavingPage: Story = {
  render: () => {
    function Demo() {
      const [leaving, setLeaving] = React.useState(false)
      useBfcacheRestore(() => setLeaving(false))
      return (
        <div className="flex flex-col items-start gap-3 p-6">
          <Button loading={leaving} onClick={() => setLeaving(true)}>
            お支払いへ進む
          </Button>
          <Button
            variant="tertiary"
            size="sm"
            onClick={() => {
              const event = new Event("pageshow")
              Object.defineProperty(event, "persisted", { value: true })
              window.dispatchEvent(event)
            }}
          >
            ブラウザの戻る（bfcache 復元）を再現
          </Button>
        </div>
      )
    }
    return <Demo />
  },
}

/**
 * loading の回帰テスト（stract-ui #181 / baseconnect #183 #184 の逆輸入）。
 * - 幅が変わらない（ラベルを DOM に残して透明にしている）
 * - aria-busy / aria-disabled を持ち、disabled 属性は付けない（フォーカスを保つ）
 * - クリックしても onClick が発火しない
 * - アクセシブルネームは元のラベルのまま
 */
export const LoadingKeepsWidthAndBlocksClick: Story = {
  tags: ["interaction", "!autodocs"],
  args: { onClick: fn() },
  render: (args) => {
    const [loading, setLoading] = React.useState(false)
    return (
      <div className="flex flex-col items-start gap-3 p-6">
        <Button data-testid="loading-btn" loading={loading} onClick={args.onClick}>
          変更を保存する
        </Button>
        <Button data-testid="toggle" variant="secondary" onClick={() => setLoading((v) => !v)}>
          切り替え
        </Button>
      </div>
    )
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const btn = canvas.getByTestId("loading-btn")
    const before = btn.getBoundingClientRect()

    btn.focus()
    await userEvent.click(canvas.getByTestId("toggle"))
    btn.focus()

    await expect(btn).toHaveAttribute("aria-busy", "true")
    await expect(btn).toHaveAttribute("aria-disabled", "true")
    await expect(btn).not.toBeDisabled()
    await expect(btn).toHaveFocus()
    await expect(btn).toHaveAccessibleName("変更を保存する")

    const after = btn.getBoundingClientRect()
    await expect(Math.round(after.width)).toBe(Math.round(before.width))
    await expect(Math.round(after.height)).toBe(Math.round(before.height))

    await userEvent.click(btn)
    await userEvent.keyboard("{Enter}")
    await expect(args.onClick).not.toHaveBeenCalled()

    // 解除後は再び押せる
    await userEvent.click(canvas.getByTestId("toggle"))
    await expect(btn).not.toHaveAttribute("aria-busy")
    await userEvent.click(btn)
    await expect(args.onClick).toHaveBeenCalledTimes(1)
  },
}
