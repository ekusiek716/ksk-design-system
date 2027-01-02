import React from "react"
import { View, Text as RNText, useWindowDimensions } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { Dialog, type DialogProps } from "./Dialog"
import { Sheet } from "./Sheet"

/**
 * 開いている間は開いた時点の値を返し続け、閉じている間は今の値（live）を返す。
 * 「前の描画から覚えておく値」は描画中の setState で更新する（effect で更新すると、
 * 開いた直後の 1 回だけ古い形で描いてしまう）。
 */
function useShapeHeldWhileOpen(open: boolean, live: boolean): boolean {
  const [held, setHeld] = React.useState<boolean | null>(open ? live : null)
  if (open && held === null) setHeld(live)
  if (!open && held !== null) setHeld(null)
  return open && held !== null ? held : live
}

export interface ResponsiveDialogProps extends DialogProps {
  /** width <= breakpoint で BottomSheet 化（既定 600） */
  breakpoint?: number
}

/**
 * sm 以下では Sheet(bottom)、それ以上は Dialog。
 * Sheet 側でも Dialog と同じく description を表示し、本文とフッターの間に
 * scale[3]、フッター内の要素間に scale[2] の余白を取る（issue #604）。
 * スマホ幅ではフッターのボタンは縦積み（全幅）になる。
 * `dismissOnBackdrop` は Sheet 側でも `dismissible` として効く（既定 true。#823）。
 * 幅は `useWindowDimensions` で購読する。**開いている間は開いた時点の形（Sheet / Dialog）を
 * 固定し、閉じている間だけ幅に追従する**（Web 版の ResponsiveDialog と同じ）。
 * Sheet と Dialog は別の部品なので、開いたまま入れ替えると中身が作り直され、入力途中の
 * TextInput・スクロール位置が消える（画面の回転・iPad の Split View・Expo web のブラウザの
 * 幅の変更で起きる）。開いている間に幅が変わっても今の形のまま見せ、次に開いたときに
 * その時点の幅で選び直す。親が描き直しても開いている間は入れ替わらない。
 * 開いたまま幅が変わり、そのまま閉じたときは、閉じた瞬間に今の幅の形へ切り替わるので
 * 退場のアニメーションは出ない。
 * `onOpenComplete` / `onCloseComplete`（issue #1094）は Sheet・Dialog のどちらの形でも同じく 1 回ずつ届く。
 * 開いたまま幅が変わって閉じた瞬間に形が入れ替わったときは、開いていた形が外れた扱いで閉じ終わりを 1 回知らせる
 * （iOS は OS の閉じる動きの終わりを待てないので上限の 1 秒後）。
 */
export function ResponsiveDialog({ breakpoint = 600, ...props }: ResponsiveDialogProps) {
  const { theme, scales } = useTheme()
  const { width } = useWindowDimensions()
  const isSheet = useShapeHeldWhileOpen(props.open, width <= breakpoint)
  if (isSheet) {
    return (
      <Sheet
        open={props.open}
        onClose={props.onClose}
        side="bottom"
        title={props.title}
        dismissible={props.dismissOnBackdrop ?? true}
        onOpenComplete={props.onOpenComplete}
        onCloseComplete={props.onCloseComplete}
      >
        <View style={{ gap: scales.spacing.scale[3] }}>
          {props.description ? (
            <RNText style={[resolveTypo("body.md"), { color: theme.text["medium-emphasis"] }]}>
              {props.description}
            </RNText>
          ) : null}
          {props.children}
          {props.footer ? <View style={{ gap: scales.spacing.scale[2] }}>{props.footer}</View> : null}
        </View>
      </Sheet>
    )
  }
  return <Dialog {...props} />
}
