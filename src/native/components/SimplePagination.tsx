import React from "react"
import { Pressable, View, Text as RNText } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { webAriaFromState } from "../web-aria"

export interface SimplePaginationProps {
  page: number
  total: number
  onChange?: (page: number) => void
}

/** モバイル向けの「‹ 3/10 ›」型ページャ。 */
export function SimplePagination({ page, total, onChange }: SimplePaginationProps) {
  const { theme, scales } = useTheme()

  // 記号（‹ ›）だけでは読み上げで意味が伝わらないため、role と名前を部品が持つ。
  // 名前は Web の SimplePagination の既定文言（simplePaginationPrevious / Next）と同じ。
  const renderBtn = (label: string, a11yLabel: string, target: number, disabled: boolean) => (
    <Pressable
      onPress={() => !disabled && onChange?.(target)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ disabled }}
      // react-native-web は accessibilityState を aria-* に変換しないため併記する（issue #808）
      {...webAriaFromState("button", { disabled })}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: scales.borderRadius.full,
        backgroundColor: pressed ? theme.active["tertiary-button"] : theme.surface.secondary,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <RNText style={[resolveTypo("label.md"), { color: theme.text["high-emphasis"] }]}>{label}</RNText>
    </Pressable>
  )

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: scales.spacing.scale[3],
        alignSelf: "center",
      }}
    >
      {renderBtn("‹", "前へ", page - 1, page <= 1)}
      <RNText style={[resolveTypo("label.md"), { color: theme.text["medium-emphasis"] }]}>
        {page} / {total}
      </RNText>
      {renderBtn("›", "次へ", page + 1, page >= total)}
    </View>
  )
}
