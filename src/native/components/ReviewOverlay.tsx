import React, { useState } from "react"
import { View } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { Sheet } from "./Sheet"
import { StarRating } from "./StarRating"
import { Textarea } from "./Textarea"
import { Button } from "./Button"
import { type ModalTransitionProps } from "../modal-transition-events"

/** 開き終わった・閉じ終わったの口 `onOpenComplete` / `onCloseComplete` は中の Sheet に渡す（issue #1094） */
export interface ReviewOverlayProps extends ModalTransitionProps {
  open: boolean
  onClose: () => void
  title?: string
  onSubmit?: (rating: number, comment: string) => void
}

export function ReviewOverlay({
  open,
  onClose,
  title = "レビューを投稿",
  onSubmit,
  onOpenComplete,
  onCloseComplete,
}: ReviewOverlayProps) {
  const { scales } = useTheme()
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState("")

  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="bottom"
      title={title}
      onOpenComplete={onOpenComplete}
      onCloseComplete={onCloseComplete}
    >
      <View style={{ alignItems: "center", marginVertical: scales.spacing.scale[3] }}>
        <StarRating value={rating} onChange={setRating} size={32} />
      </View>
      <Textarea
        value={comment}
        onChangeText={setComment}
        placeholder="コメントを入力"
        minHeight={120}
      />
      <View style={{ flexDirection: "row", gap: scales.spacing.scale[2], marginTop: scales.spacing.scale[3] }}>
        <View style={{ flex: 1 }}>
          <Button variant="tertiary" onPress={onClose}>
            キャンセル
          </Button>
        </View>
        <View style={{ flex: 1 }}>
          <Button
            variant="primary"
            disabled={rating === 0}
            onPress={() => {
              onSubmit?.(rating, comment)
              onClose()
            }}
          >
            送信
          </Button>
        </View>
      </View>
    </Sheet>
  )
}
