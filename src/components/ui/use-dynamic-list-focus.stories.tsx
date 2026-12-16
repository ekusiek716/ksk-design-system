/**
 * @file useDynamicListFocus のストーリー
 * @description 行を追加・削除できる入力リストで、追加したら新しい行へ、削除したら直前の行（先頭なら追加ボタン）へ
 * フォーカスを移し、「「○○」を削除しました」を読み上げる。キーボードで確かめる（Tab で削除ボタンへ → Enter）。
 */
import type { Meta, StoryObj } from "@storybook/react"
import * as React from "react"
import { Button } from "./button"
import { Input } from "./input"
import { useDynamicListFocus } from "./use-dynamic-list-focus"

const meta: Meta = {
  title: "Hooks/useDynamicListFocus",
  parameters: { layout: "padded" },
}
export default meta

type Story = StoryObj

type Row = { id: string; value: string }

function Demo() {
  const [rows, setRows] = React.useState<Row[]>([
    { id: "r1", value: "山田 太郎" },
    { id: "r2", value: "佐藤 花子" },
    { id: "r3", value: "鈴木 一郎" },
  ])
  const counter = React.useRef(4)
  const addRef = React.useRef<HTMLButtonElement>(null)
  const list = useDynamicListFocus({ keys: rows.map((r) => r.id), fallback: addRef })

  return (
    <div className="flex max-w-md flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <li key={row.id} ref={list.itemRef(row.id)} className="flex items-center gap-2">
            <Input
              aria-label={`宛先 ${index + 1}`}
              value={row.value}
              onChange={(e) => {
                const value = e.target.value
                setRows((cur) => cur.map((r) => (r.id === row.id ? { ...r, value } : r)))
              }}
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                list.focusAfterRemove(row.id, row.value || `宛先 ${index + 1}`)
                setRows((cur) => cur.filter((r) => r.id !== row.id))
              }}
            >
              削除
            </Button>
          </li>
        ))}
      </ul>
      <Button
        ref={addRef}
        type="button"
        variant="secondary"
        className="self-start"
        onClick={() => {
          const id = `r${counter.current++}`
          list.focusAfterAdd(id)
          setRows((cur) => [...cur, { id, value: "" }])
        }}
      >
        宛先を追加
      </Button>
      {/* 読み上げ用（画面には出ない）。常に描画しておく */}
      <div {...list.statusProps} />
    </div>
  )
}

export const AddAndRemove: Story = {
  render: () => <Demo />,
}
