import React from "react"
import { View } from "react-native"
import { Dialog } from "./Dialog"
import { Button } from "./Button"
import { type ModalTransitionProps } from "../modal-transition-events"

/** 開き終わった・閉じ終わったの口 `onOpenComplete` / `onCloseComplete` は中の Dialog に渡す（issue #1094） */
export interface AlertDialogProps extends ModalTransitionProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm?: () => void
  destructive?: boolean
}

export function AlertDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel = "OK",
  cancelLabel = "キャンセル",
  onConfirm,
  destructive = false,
  onOpenComplete,
  onCloseComplete,
}: AlertDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      onOpenComplete={onOpenComplete}
      onCloseComplete={onCloseComplete}
      title={title}
      description={description}
      dismissOnBackdrop={false}
      footer={
        <>
          {/* flexShrink: 1 は、1 行に 1 つでも入りきらない長い文言のとき、行の幅まで縮めて文字を折り返すため
              （横にはみ出さない。issue #1024）。文字がアクセシビリティの大きさでは Dialog が縦に積み、全幅にする */}
          <View style={{ minWidth: 100, flexShrink: 1 }}>
            <Button variant="tertiary" onPress={onClose}>
              {cancelLabel}
            </Button>
          </View>
          <View style={{ minWidth: 100, flexShrink: 1 }}>
            <Button
              variant={destructive ? "destructive" : "primary"}
              onPress={() => {
                onConfirm?.()
                onClose()
              }}
            >
              {confirmLabel}
            </Button>
          </View>
        </>
      }
    />
  )
}
