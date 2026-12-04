import React from "react"
import { View, Text as RNText, type AccessibilityProps } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"

/**
 * `AccessibilityProps` を継承しているため `accessibilityLabel` /
 * `accessibilityHint` をそのまま渡せる（issue #298①）。`accessibilityLabel`
 * を渡すと icon/title/description が1つの読み上げ要素にまとまる。
 * `action`（再試行ボタン等）はグルーピングの外に置くため個別にフォーカスできる。
 */
export interface ErrorStateProps extends AccessibilityProps {
  title?: string
  description?: string
  /**
   * 見出しの上の絵。未指定（undefined / null）は既定の「!」で、読み上げから隠す。false で絵なし。
   * 渡した icon は隠さない（Web の ErrorState と同じ）。飾りなら EmojiIcon / SemanticIcon など、自分で隠れる部品を使う。
   */
  icon?: React.ReactNode
  action?: React.ReactNode
}

export function ErrorState({
  title = "エラーが発生しました",
  description = "しばらくしてからもう一度お試しください",
  icon,
  action,
  accessibilityLabel,
  accessibilityHint,
  ...accessibilityProps
}: ErrorStateProps) {
  const { theme, scales } = useTheme()
  // hint だけ渡された場合も読み上げ対象にする（accessible が付かないと
  // hint はスクリーンリーダーに届かない）。
  const grouped = accessibilityLabel !== undefined || accessibilityHint !== undefined
  return (
    <View
      style={{
        alignItems: "center",
        justifyContent: "center",
        padding: scales.spacing.scale[8],
        gap: scales.spacing.scale[3],
      }}
    >
      <View
        accessible={grouped ? true : undefined}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        {...accessibilityProps}
        style={{ alignItems: "center", gap: scales.spacing.scale[3] }}
      >
        {icon ?? (
          // 既定の「!」は飾り。読み上げから隠す（隠さないと見出しの前に「感嘆符」と読まれる）。
          // Web の ErrorState は既定の絵を出さない。呼び出し側の icon は Web と同じく隠さない
          <View
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            aria-hidden
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: theme.surface.caution,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <RNText style={{ fontSize: 28, color: theme.text.caution }}>!</RNText>
          </View>
        )}
        <RNText
          style={[resolveTypo("heading.md"), { color: theme.text["high-emphasis"], textAlign: "center" }]}
        >
          {title}
        </RNText>
        <RNText
          style={[resolveTypo("body.md"), { color: theme.text["medium-emphasis"], textAlign: "center" }]}
        >
          {description}
        </RNText>
      </View>
      {action}
    </View>
  )
}
