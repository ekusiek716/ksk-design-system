/**
 * @file useUnsavedChangesGuard のストーリー
 * @description 未保存の変更がある画面からの離脱確認。入力すると dirty になり、「アプリ内リンク」を押すと確認ダイアログが出る。
 * 再読み込み・タブを閉じるはブラウザ標準の確認（beforeunload）。
 */
import type { Meta, StoryObj } from "@storybook/react"
import * as React from "react"
import { ConfirmDialog } from "../patterns/confirm-dialog"
import { Button } from "./button"
import { Input } from "./input"
import { useUnsavedChangesGuard } from "./use-unsaved-changes-guard"

const meta: Meta = {
  title: "Hooks/useUnsavedChangesGuard",
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: [
          "保存していない変更がある画面から離れようとしたとき、「変更を破棄して移動 / 編集を続ける」を選ばせるフックです。",
          "`dirty` の間だけ `beforeunload` を張り（再読み込み・タブを閉じる）、アプリ内リンクとブラウザの戻るは、ルーターのつなぎから `guard.requestLeave(proceed, cancel)` を呼びます。",
          "確認中は `<ConfirmDialog {...guard.dialogProps} />` が文言付きで出ます。React Router・Next.js のつなぎ方は `docs/unsaved-changes-guard.md`。",
        ].join("\n"),
      },
    },
  },
}
export default meta

type Story = StoryObj

function Demo() {
  const [value, setValue] = React.useState("")
  const [saved, setSaved] = React.useState("")
  const [destination, setDestination] = React.useState("（まだ移動していません）")
  const dirty = value !== saved
  const guard = useUnsavedChangesGuard({ dirty })

  return (
    <div className="flex max-w-sm flex-col gap-4">
      <Input aria-label="メモ" value={value} onChange={(e) => setValue(e.target.value)} placeholder="入力すると未保存になります" />
      <div className="flex gap-2">
        <Button onClick={() => setSaved(value)} disabled={!dirty}>
          保存する
        </Button>
        <Button
          variant="tertiary"
          onClick={() => guard.requestLeave(() => setDestination("一覧へ移動しました"), () => setDestination("移動をやめました"))}
        >
          一覧へ戻る（アプリ内リンクの代わり）
        </Button>
      </div>
      <p className="typo-body-sm text-[var(--Text-Medium-Emphasis)]">
        {dirty ? "未保存の変更があります" : "変更はありません"} / {destination}
      </p>
      <ConfirmDialog {...guard.dialogProps} />
    </div>
  )
}

export const Default: Story = {
  name: "未保存の変更の離脱確認",
  render: () => <Demo />,
}
