import React from "react"
import { View, Text as RNText, ScrollView } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { Sheet } from "./Sheet"
import { type ModalTransitionProps } from "../modal-transition-events"

/** 開き終わった・閉じ終わったの口 `onOpenComplete` / `onCloseComplete` は中の Sheet に渡す（issue #1094） */
export interface BottomSheetFormProps extends ModalTransitionProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  footer?: React.ReactNode
  children: React.ReactNode
}

export function BottomSheetForm({
  open,
  onClose,
  title,
  description,
  footer,
  children,
  onOpenComplete,
  onCloseComplete,
}: BottomSheetFormProps) {
  const { theme, scales } = useTheme()
  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="bottom"
      title={title}
      onOpenComplete={onOpenComplete}
      onCloseComplete={onCloseComplete}
    >
      {description && (
        <RNText style={[resolveTypo("body.sm"), { color: theme.text["medium-emphasis"] }]}>
          {description}
        </RNText>
      )}
      <ScrollView style={{ maxHeight: 420 }}>
        <View style={{ gap: scales.spacing.scale[3], paddingVertical: scales.spacing.scale[2] }}>
          {children}
        </View>
      </ScrollView>
      {footer && (
        <View
          style={{
            flexDirection: "row",
            justifyContent: "flex-end",
            gap: scales.spacing.scale[2],
            marginTop: scales.spacing.scale[3],
          }}
        >
          {footer}
        </View>
      )}
    </Sheet>
  )
}
