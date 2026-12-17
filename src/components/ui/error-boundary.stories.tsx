/**
 * @file ErrorBoundary のストーリー
 * @description 子が例外を投げたときの表示。既定の表示 / 埋め込み + 再試行 / fallback の差し替え
 */
import * as React from "react"
import type { Meta, StoryObj } from "@storybook/react"
import { expect, userEvent, within } from "storybook/test"
import { ErrorBoundary } from "./error-boundary"
import { Button } from "./button"

/** story の中で意図して投げる例外の目印。console.error の抑制もこの文言で絞る。 */
const THROWN_MESSAGE = "ErrorBoundary story: intentional error"

/**
 * 描画中に例外を投げる子。ErrorBoundary は「子が投げた後」にだけ表示が変わるので、
 * 見本は子を story の中で作る。`shouldThrow` を外から切り替えると再試行を見せられる。
 */
function Bomb({ shouldThrow = true }: { shouldThrow?: boolean }) {
  if (shouldThrow) throw new Error(THROWN_MESSAGE)
  return (
    <p className="typo-body-md text-[var(--Text-High-Emphasis)]" data-testid="recovered">
      元の画面に戻りました。
    </p>
  )
}

/** この story が意図して投げた例外のログかどうか（他のエラーは抑制しない）。 */
function isIntentionalLog(args: unknown[]): boolean {
  return args.some((arg) => {
    if (arg instanceof Error) return arg.message === THROWN_MESSAGE
    return typeof arg === "string" && (arg.includes(THROWN_MESSAGE) || arg.startsWith("[ksk-ds ErrorBoundary]"))
  })
}

const meta: Meta<typeof ErrorBoundary> = {
  title: "Components/ErrorBoundary",
  component: ErrorBoundary,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  // 子が投げると React と ErrorBoundary（dev）が console.error に出力する。意図した例外のログだけ
  // 抑え、それ以外の console.error は元のまま通す（Storybook の画面と axe の検査を静かに保つ）。
  beforeEach: () => {
    const original = console.error
    console.error = (...args: unknown[]) => {
      if (isIntentionalLog(args)) return
      original(...args)
    }
    return () => {
      console.error = original
    }
  },
}
export default meta

type Story = StoryObj<typeof ErrorBoundary>

/**
 * 既定の表示。子が例外を投げると、画面全体を使うフォールバック（`role="alert"`）に切り替わる。
 * 文言は `labels` で差し替える（i18n はアプリ側で解決した string を渡す）。
 * 全画面の表示なので、Docs では別枠で開く。
 */
export const Default: Story = {
  tags: ["interaction-demo"],
  parameters: { docs: { story: { inline: false, iframeHeight: 420 } } },
  render: () => (
    <ErrorBoundary>
      <Bomb />
    </ErrorBoundary>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const alert = await canvas.findByRole("alert")
    await expect(alert).toHaveTextContent("Something went wrong")
    await expect(canvas.getByRole("button", { name: "Reload" })).toBeInTheDocument()
    // onReset を渡していないので「再試行」は出ない
    await expect(canvas.queryByRole("button", { name: "Try again" })).toBeNull()
  },
}

/**
 * 埋め込み領域 + 再試行。`embedded` で画面全体ではなく領域の中に収め、`onReset` を渡すと「再試行」が出る。
 * 再試行は catch 状態をリセットして子をもう一度マウントする。原因を直す処理（ここでは子が投げる条件を外す）は
 * `onReset` に書く。再読込が要らない領域は `reload={false}` で全ページ再読込を隠す。
 */
export const EmbeddedWithRetry: Story = {
  tags: ["interaction-demo"],
  parameters: { layout: "padded" },
  render: function Render() {
    const [shouldThrow, setShouldThrow] = React.useState(true)
    return (
      <div className="max-w-xl rounded-lg border border-[var(--Border-Low-Emphasis)]">
        <ErrorBoundary
          embedded
          reload={false}
          onReset={() => setShouldThrow(false)}
          labels={{
            emoji: "🛠️",
            title: "この領域を表示できませんでした",
            description: "入力した内容は残っています。もう一度お試しください。",
            resetLabel: "もう一度試す",
          }}
        >
          <Bomb shouldThrow={shouldThrow} />
        </ErrorBoundary>
      </div>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByRole("alert")).toHaveTextContent("この領域を表示できませんでした")
    // reload={false} なので再読込ボタンは出ない
    await expect(canvas.queryByRole("button", { name: "Reload" })).toBeNull()
    await userEvent.click(canvas.getByRole("button", { name: "もう一度試す" }))
    await expect(await canvas.findByTestId("recovered")).toBeInTheDocument()
    await expect(canvas.queryByRole("alert")).toBeNull()
  },
}

/**
 * fallback を渡した表示。`fallback` は `labels` より優先され、ReactNode か
 * `(error, reset) => ReactNode` を渡せる。関数形は投げられたエラーと、catch 状態を戻す `reset` を受け取る。
 */
export const CustomFallback: Story = {
  tags: ["interaction-demo"],
  parameters: { layout: "padded" },
  render: function Render() {
    const [shouldThrow, setShouldThrow] = React.useState(true)
    return (
      <div className="max-w-xl">
        <ErrorBoundary
          fallback={(error, reset) => (
            <div
              role="alert"
              className="flex flex-col items-start gap-3 rounded-lg border border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Secondary)] p-4"
            >
              <p className="typo-label-md text-[var(--Text-High-Emphasis)]">カードを読み込めませんでした</p>
              <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">{error?.message}</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setShouldThrow(false)
                  reset()
                }}
              >
                再読み込み
              </Button>
            </div>
          )}
        >
          <Bomb shouldThrow={shouldThrow} />
        </ErrorBoundary>
      </div>
    )
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const alert = await canvas.findByRole("alert")
    await expect(alert).toHaveTextContent("カードを読み込めませんでした")
    // 既定のフォールバック（labels の表示）には置き換わらない
    await expect(canvas.queryByText("Something went wrong")).toBeNull()
    await userEvent.click(canvas.getByRole("button", { name: "再読み込み" }))
    await expect(await canvas.findByTestId("recovered")).toBeInTheDocument()
  },
}
