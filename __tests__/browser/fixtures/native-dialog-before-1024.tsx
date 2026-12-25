/**
 * main@db919f6（issue #1024 を直す前）の native Dialog / AlertDialog をそのまま写したもの。
 * `__tests__/browser/native-dialog-large-text.test.tsx` が、標準の文字の大きさで「直す前と同じ見た目」かを
 * 同じブラウザ・同じ書体で描き比べるためだけに置く（書体で寸法が変わるので、数値を固定せず並べて比べる）。
 * 部品の本体ではない。import 先だけを "@/native/..." に書き換えている。
 */
import React from "react"
import { Modal, View, Pressable, Text as RNText } from "react-native"
import { useTheme } from "@/native/theme/ThemeProvider"
import { useSafeAreaInsets } from "@/native/theme/SafeAreaInsetsProvider"
import { resolveFullscreenDialogPadding, resolveInsetEdge } from "@/native/safe-area"
import { resolveTypo } from "@/native/typography"
import { ToastOutlet } from "@/native/components/Toast"
import { Button } from "@/native/components/Button"

type DialogPosition = "center" | "top" | "fullscreen"

interface DialogProps {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  footer?: React.ReactNode
  children?: React.ReactNode
  /**
   * 背景のタップで閉じるか。Android の戻るボタン（Modal の onRequestClose）と
   * VoiceOver の「戻る」ジェスチャは対象外で、常に onClose を呼ぶ。
   */
  dismissOnBackdrop?: boolean
  /**
   * パネルの配置。既定 "center"（従来の挙動）。
   * - "center": 画面中央のカード
   * - "top": 上寄せのカード（キーボードで隠れやすい入力用）
   * - "fullscreen": 全画面（ウィザード／エディタ等）。角丸を持たず四辺の
   *   safe-area を避ける。web の `DialogContent position="fullscreen"` に対応。
   */
  position?: DialogPosition
  /**
   * safe-area（ノッチ・ステータスバー・ホームインジケータ）の回避を
   * 有効にするか。既定 true。実測 inset は `SafeAreaInsetsProvider` から供給する
   * （未供給なら回避量 0＝従来どおりの見た目）。
   * 効果があるのは `position="top"` / `"fullscreen"` だけ。
   */
  safeArea?: boolean
}

export function DialogBefore1024({
  open,
  onClose,
  title,
  description,
  footer,
  children,
  dismissOnBackdrop = true,
  position = "center",
  safeArea = true,
}: DialogProps) {
  const { theme, scales, mode } = useTheme()
  const insets = useSafeAreaInsets()
  const isFullscreen = position === "fullscreen"
  const fullscreenPadding = resolveFullscreenDialogPadding(
    scales.spacing.scale[5],
    insets,
    safeArea,
  )

  return (
    <Modal visible={open} transparent={!isFullscreen} animationType="fade" onRequestClose={onClose}>
      {/*
        包みの Pressable 2 つ（背景をタップで閉じる・中のタップを止める）は accessible={false}。
        RN の Pressable は省略時 accessible=true で、iOS はそれを isAccessibilityElement にし、
        中の子を VoiceOver から見せない（Dialog 全体が 1 つの要素になり、フッターのボタンや
        入力欄に届かない。Popover #890 と同じ）。
        読み上げ中に閉じる操作は VoiceOver の「戻る」ジェスチャ（onAccessibilityEscape）で残す。
        Android の戻る（Modal の onRequestClose）と同じく常に onClose を呼ぶ
        （dismissOnBackdrop は背景タップだけに効く）。
      */}
      <Pressable
        onPress={() => dismissOnBackdrop && !isFullscreen && onClose()}
        accessible={false}
        onAccessibilityEscape={onClose}
        style={{
          flex: 1,
          backgroundColor: isFullscreen ? theme.surface.primary : theme.overlay.dark,
          alignItems: "center",
          justifyContent: position === "top" ? "flex-start" : "center",
          ...(isFullscreen
            ? { padding: 0 }
            : {
                padding: scales.spacing.scale[4],
                // "top" は画面上端寄せなので、ステータスバー分を余白に足す
                ...(position === "top"
                  ? {
                      paddingTop:
                        scales.spacing.scale[4] + resolveInsetEdge(insets, "top", safeArea),
                    }
                  : null),
              }),
        }}
      >
        <Pressable
          onPress={() => {}}
          accessible={false}
          style={{
            width: "100%",
            // Dark primary matches the scrim over a primary screen; lift floating panels (#529).
            backgroundColor: !isFullscreen && mode === "dark" ? theme.surface.secondary : theme.surface.primary,
            gap: scales.spacing.scale[3],
            ...(isFullscreen
              ? { flex: 1, borderRadius: 0, ...fullscreenPadding }
              : {
                  maxWidth: 480,
                  borderRadius: scales.borderRadius["2xl"],
                  padding: scales.spacing.scale[5],
                }),
          }}
        >
          {title && (
            <RNText style={[resolveTypo("heading.lg"), { color: theme.text["high-emphasis"] }]}>
              {title}
            </RNText>
          )}
          {description && (
            <RNText style={[resolveTypo("body.md"), { color: theme.text["medium-emphasis"] }]}>
              {description}
            </RNText>
          )}
          {children}
          {footer && (
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: scales.spacing.scale[2] }}>
              {footer}
            </View>
          )}
        </Pressable>
      </Pressable>
      {/* 開いている間の通知をこの Modal の最前面に描く（issue #820） */}
      <ToastOutlet active={open} />
    </Modal>
  )
}

interface AlertDialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm?: () => void
  destructive?: boolean
}

export function AlertDialogBefore1024({
  open,
  onClose,
  title,
  description,
  confirmLabel = "OK",
  cancelLabel = "キャンセル",
  onConfirm,
  destructive = false,
}: AlertDialogProps) {
  return (
    <DialogBefore1024
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      dismissOnBackdrop={false}
      footer={
        <>
          <View style={{ minWidth: 100 }}>
            <Button variant="tertiary" onPress={onClose}>
              {cancelLabel}
            </Button>
          </View>
          <View style={{ minWidth: 100 }}>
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
