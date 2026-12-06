import React from "react"
import { Pressable, Text as RNText } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { webAriaFromState } from "../web-aria"

export interface FileUploadProps {
  title?: string
  /** 見出しの下の補足（形式・上限など）。読み上げでは名前の後ろに「title、description」と続けて読む */
  description?: string
  /** ファイル選択を起動するコールバック（Expo: expo-image-picker / DocumentPicker を呼び出す等） */
  onPress?: () => void
  disabled?: boolean
}

/**
 * ファイルピッカーをトリガするタッチ領域。実際の選択は consumer 側で
 * expo-image-picker / expo-document-picker を起動して使う。
 */
export function FileUpload({
  title = "ファイルを選択",
  description = "タップしてアップロード",
  onPress,
  disabled = false,
}: FileUploadProps) {
  const { theme, scales } = useTheme()
  // 中身は絵文字と文字だけなので、role・名前・無効の状態は部品が持つ。
  // 無いとボタンと読まれず、名前が絵文字込みの文字の連結になる。
  // description は hint にせず名前へ続ける: react-native-web は accessibilityHint を DOM に出さず、
  // aria-label を持つ button の中の文字も読まれないため、hint だと Web で「最大10MB」等の補足が消える
  const a11yState = { disabled: disabled || undefined }
  const a11yLabel = description ? `${title}、${description}` : title
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={a11yState}
      // react-native-web は accessibilityState を aria-* に変換しないため併記する（issue #808）
      {...webAriaFromState("button", a11yState)}
      style={({ pressed }) => ({
        borderWidth: 2,
        borderStyle: "dashed",
        borderColor: pressed ? theme.brand.primary : theme.border["medium-emphasis"],
        borderRadius: scales.borderRadius.lg,
        padding: scales.spacing.scale[6],
        alignItems: "center",
        justifyContent: "center",
        gap: scales.spacing.scale[1],
        backgroundColor: pressed ? theme.surface.secondary : theme.surface.primary,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <RNText
        // 飾りの絵文字。読み上げから外す（react-native-web は前の 2 つを尊重しないため aria-hidden も併記）
        accessibilityElementsHidden
        importantForAccessibility="no"
        aria-hidden
        style={{ fontSize: 28, color: theme.text["low-emphasis"] }}
      >
        📤
      </RNText>
      <RNText style={[resolveTypo("label.md"), { color: theme.text["high-emphasis"] }]}>{title}</RNText>
      <RNText style={[resolveTypo("body.sm"), { color: theme.text["medium-emphasis"] }]}>
        {description}
      </RNText>
    </Pressable>
  )
}
