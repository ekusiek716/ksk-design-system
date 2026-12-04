import React from "react"
import { View, Text as RNText, type AccessibilityProps } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"

/**
 * `AccessibilityProps` を継承しているため `accessibilityLabel` /
 * `accessibilityHint` をそのまま渡せる（issue #298①）。`accessibilityLabel`
 * を渡すと icon/title/description が1つの読み上げ要素にまとまる。
 * `action` はグルーピングの外に置くため、ボタンは個別にフォーカスできる。
 */
export interface EmptyStateProps extends AccessibilityProps {
  title: string
  description?: string
  /**
   * 見出しの上の絵。飾りとして読み上げから隠す（Web の EmptyState と同じ）。
   * 意味は title / description に書く。未指定（undefined / null）は既定の絵文字、false で絵なし。
   */
  icon?: React.ReactNode
  action?: React.ReactNode
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  accessibilityLabel,
  accessibilityHint,
  ...accessibilityProps
}: EmptyStateProps) {
  const { theme, scales } = useTheme()
  // 絵は飾り。読み上げから隠す（隠さないと見出しの前に「閉じた郵便受け」など絵文字の名前が読まれる）。
  // Web の EmptyState も icon を IconBadge（aria-hidden）で隠している。
  // icon={false} 等で何も描かないときは包みも置かない（空の View が gap ぶんの余白を作るため）。
  const iconSlot =
    icon === false || icon === true || icon === "" ? null : (
      <View
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        // 包みを内側の列と同じ幅にし、icon の配置（alignSelf・割合の幅）の基準を従来と同じに保つ
        style={{ alignSelf: "stretch", alignItems: "center" }}
      >
        {icon ?? (
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: theme.surface.secondary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <RNText style={{ fontSize: 28, color: theme.text["low-emphasis"] }}>📭</RNText>
          </View>
        )}
      </View>
    )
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
        {iconSlot}
        <RNText
          style={[resolveTypo("heading.md"), { color: theme.text["high-emphasis"], textAlign: "center" }]}
        >
          {title}
        </RNText>
        {description && (
          <RNText
            style={[resolveTypo("body.md"), { color: theme.text["medium-emphasis"], textAlign: "center" }]}
          >
            {description}
          </RNText>
        )}
      </View>
      {action}
    </View>
  )
}
