import React from "react"
import { View, Text as RNText, useWindowDimensions } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { Dialog, type DialogProps } from "./Dialog"
import { Sheet } from "./Sheet"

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
 * 幅は `useWindowDimensions` で購読するので、開いたまま画面幅が変わったとき
 * （Web 版のブラウザの幅の変更・iPad の Split View など）も、親の再描画を待たずに
 * Sheet / Dialog が切り替わる（Web 版の ResponsiveDialog の matchMedia と同じ）。
 * 切り替わると中身は作り直されるので、入力途中の値は呼び出し側の state で持つこと。
 */
export function ResponsiveDialog({ breakpoint = 600, ...props }: ResponsiveDialogProps) {
  const { theme, scales } = useTheme()
  const { width } = useWindowDimensions()
  if (width <= breakpoint) {
    return (
      <Sheet
        open={props.open}
        onClose={props.onClose}
        side="bottom"
        title={props.title}
        dismissible={props.dismissOnBackdrop ?? true}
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
