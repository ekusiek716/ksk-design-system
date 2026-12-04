import React from "react"
import { Pressable, TextInput, View, Text as RNText, type AccessibilityProps } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { webAriaFromState } from "../web-aria"
import { resolveTypo } from "../typography"

/**
 * `AccessibilityProps` を継承しているため、`accessibilityLabel` /
 * `accessibilityHint` / `accessibilityState` / `accessibilityRole` を
 * そのまま渡せる（issue #465）。内部の `TextInput` へそのまま転送する。
 */
export interface SearchBarProps extends AccessibilityProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  onSubmit?: () => void
  onClear?: () => void
  autoFocus?: boolean
}

export function SearchBar({
  value,
  onChange,
  placeholder = "検索",
  onSubmit,
  onClear,
  autoFocus,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole,
  accessibilityState,
  ...accessibilityProps
}: SearchBarProps) {
  const { theme, scales } = useTheme()
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: scales.spacing.scale[2],
        paddingHorizontal: scales.spacing.scale[3],
        height: 44,
        backgroundColor: theme.surface.secondary,
        borderRadius: scales.borderRadius.full,
      }}
    >
      {/* 飾りの絵文字。読み上げから隠す（隠さないと入力欄の前で「虫眼鏡」と読まれる） */}
      <RNText
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={[resolveTypo("label.md"), { color: theme.text["low-emphasis"] }]}
      >
        🔍
      </RNText>
      <TextInput
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor={theme.text["low-emphasis"]}
        returnKeyType="search"
        autoFocus={autoFocus}
        accessibilityLabel={accessibilityLabel ?? placeholder}
        accessibilityHint={accessibilityHint}
        accessibilityRole={accessibilityRole}
        accessibilityState={accessibilityState}
        // react-native-web は accessibilityState を aria-* に変換しないため併記する（issue #808）
        {...webAriaFromState(accessibilityRole, accessibilityState)}
        {...accessibilityProps}
        style={[
          resolveTypo("body.md"),
          { flex: 1, color: theme.text["high-emphasis"], paddingVertical: 0 },
        ]}
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => {
            onChange("")
            onClear?.()
          }}
          hitSlop={8}
          // 中身は「×」の文字だけなので、role と名前を部品側で持つ（無いと「×」としか読まれない）
          accessibilityRole="button"
          accessibilityLabel="入力をクリア"
        >
          <View
            style={{
              width: 20,
              height: 20,
              borderRadius: 10,
              backgroundColor: theme.surface.tertiary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <RNText style={[resolveTypo("label.xs"), { color: theme.text["medium-emphasis"] }]}>×</RNText>
          </View>
        </Pressable>
      )}
    </View>
  )
}
