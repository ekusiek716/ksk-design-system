import React from "react"
import { Modal, View, Pressable } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { ToastOutlet } from "./Toast"

export interface CoachMarkOverlayProps {
  open: boolean
  onClose: () => void
  /** ハイライト対象の画面座標。指定するとそのエリアだけ暗くしない */
  highlight?: { x: number; y: number; width: number; height: number; radius?: number }
  children: React.ReactNode
}

/**
 * 背景を暗くしてフォーカスしたい領域だけ残す簡易オーバーレイ。
 * ハイライト穴は4枚の View でスポットを囲う形（Mask 非依存）。
 */
export function CoachMarkOverlay({ open, onClose, highlight, children }: CoachMarkOverlayProps) {
  const { theme } = useTheme()
  const overlay = theme.overlay.dark

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      {/*
        包みの Pressable 2 つ（背景をタップで閉じる・中のタップを止める）は accessible={false}。
        RN の Pressable は省略時 accessible=true で、iOS はそれを isAccessibilityElement にし、
        中の子を VoiceOver から見せない（「次へ」などのボタンに届かない。Popover #890 と同じ）。
        読み上げ中に閉じる操作は VoiceOver の「戻る」ジェスチャ（onAccessibilityEscape）で残す。
      */}
      <Pressable onPress={onClose} accessible={false} onAccessibilityEscape={onClose} style={{ flex: 1 }}>
        {highlight ? (
          <>
            <View
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: highlight.y,
                backgroundColor: overlay,
              }}
            />
            <View
              style={{
                position: "absolute",
                top: highlight.y,
                left: 0,
                width: highlight.x,
                height: highlight.height,
                backgroundColor: overlay,
              }}
            />
            <View
              style={{
                position: "absolute",
                top: highlight.y,
                left: highlight.x + highlight.width,
                right: 0,
                height: highlight.height,
                backgroundColor: overlay,
              }}
            />
            <View
              style={{
                position: "absolute",
                top: highlight.y + highlight.height,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: overlay,
              }}
            />
            <View
              style={{
                position: "absolute",
                top: highlight.y,
                left: highlight.x,
                width: highlight.width,
                height: highlight.height,
                borderRadius: highlight.radius ?? 12,
                borderWidth: 2,
                borderColor: theme.brand.primary,
              }}
            />
          </>
        ) : (
          <View style={{ flex: 1, backgroundColor: overlay }} />
        )}
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 80, alignItems: "center" }}>
          <Pressable onPress={() => {}} accessible={false}>{children}</Pressable>
        </View>
      </Pressable>
      {/* 開いている間の通知をこの Modal の最前面に描く（issue #820） */}
      <ToastOutlet active={open} />
    </Modal>
  )
}
