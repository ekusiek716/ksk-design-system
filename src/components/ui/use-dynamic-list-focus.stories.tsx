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
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component: [
          "行を追加・削除できるリスト（入力行・宛先・タグなど）のフォーカスと読み上げを扱うフックです。",
          "削除すると、押した × が DOM から外れてフォーカスが画面の先頭へ落ち、何が消えたのかも伝わりません。",
          "追加したら新しい行の最初の入力欄へ、削除したら直前の行（無ければ `fallback` の追加ボタン、それも無ければ直後の行）へフォーカスを移し、「「○○」を削除しました」を読み上げます。",
          "",
          "使い方: 行の要素に `ref={list.itemRef(id)}`、追加・削除の state 更新と同じイベントハンドラの中で `list.focusAfterAdd(id)` / `list.focusAfterRemove(id, name)` を呼び、読み上げ用に `<div {...list.statusProps} />` を常に描画します。",
        ].join("\n"),
      },
    },
  },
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
