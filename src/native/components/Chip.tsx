import React from "react"
import { Pressable, View, Text as RNText, useWindowDimensions, type PressableProps } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { capPillRadius, singleLineHeightOf } from "../pill-radius"
import { webAriaFromState } from "../web-aria"

export type ChipVariant = "filled" | "accent" | "outline"
export type ChipSize = "sm" | "md" | "lg"
export type ChipShape = "pill" | "square"
/**
 * 選択中の見た目（issue #858・Web の `selectedAppearance` と同じ語彙）。
 * - `"primary"`（既定）: Brand 色の塗り + 白文字。`Button variant="primary"` と同じ面
 * - `"subtle"`: 淡いブランド面 + ブランド文字 + 枠。`Button variant="secondary"` と同じ面・文字・枠
 */
export type ChipSelectedAppearance = "primary" | "subtle"

export interface ChipProps extends Omit<PressableProps, "children" | "style"> {
  variant?: ChipVariant
  size?: ChipSize
  shape?: ChipShape
  /**
   * 選択中。未指定は見た目・native の accessibilityState とも「未選択」と同じ。
   * Web ビルド（react-native-web）では、渡したときだけ aria-pressed を出す（issue #808）。
   * 選択に使わないチップ（削除ボタン付きタグ・単なる操作）は渡さないこと。false を渡すと
   * 「押されていないトグルボタン」と読み上げられる。Web 版 Chip と同じ挙動。
   */
  selected?: boolean
  /**
   * 選択中の見た目（issue #858）。既定は `"primary"`（Brand 色の塗り）。primary ボタンと同じ画面に並ぶ
   * 絞り込み・トグルは `"subtle"`（ctaHierarchy: 目立つ塗りは主な操作 1 つだけ）。
   * `selected` が false / 未指定のときは見た目に影響しない。
   * @default "primary"
   */
  selectedAppearance?: ChipSelectedAppearance
  /**
   * 長い文言を折り返して親の幅に収める（opt-in・既定 false。Web の `wrap` と同じ名前・意味）。
   *
   * 既定の Chip は 1 行で、幅の狭い画面に置いたり OS の文字サイズ設定を上げたりすると、長いラベルが
   * 横に枠からはみ出す。**文字を大きくする設定に対応する画面**の、ラベルが長くなりうる Chip に付ける。
   * true のとき、ラベルが折り返し、高さは内容に合わせて伸び（最低の高さは size ごとの今の高さ）、
   * 親の幅を超えない。`removable` の × も同じ高さに伸びる。1 行に収まるときは見た目も寸法も
   * `wrap` 無しと同じ。付けないと従来どおり 1 行。
   *
   * 縦のはみ出しは `wrap` が無くても起きない: 既定の Chip も高さは「今の高さ（28 / 32 / 36）が下限」で、
   * 文字を大きくして 1 行の文字が今の高さを超えたときだけ面が伸びる（issue #1039。標準の文字の大きさでは寸法は同じ）。
   */
  wrap?: boolean
  disabled?: boolean
  count?: number
  removable?: boolean
  onRemove?: () => void
  children?: React.ReactNode
}

const heightMap: Record<ChipSize, number> = { sm: 28, md: 32, lg: 36 }
const padHMap: Record<ChipSize, number> = { sm: 10, md: 12, lg: 16 }

export function Chip({
  variant = "filled",
  size = "md",
  shape = "pill",
  selected: selectedProp,
  selectedAppearance = "primary",
  wrap = false,
  disabled = false,
  count,
  removable = false,
  onRemove,
  children,
  accessibilityRole,
  accessibilityState,
  ...rest
}: ChipProps) {
  const { theme, scales, mode } = useTheme()
  const { fontScale } = useWindowDimensions()

  const palette = {
    filled: { bg: theme.surface.secondary, fg: theme.text["high-emphasis"], border: "transparent" },
    accent: {
      bg: theme.surface["accent-primary-light"],
      fg: theme.text["accent-primary"],
      border: "transparent",
    },
    outline: { bg: "transparent", fg: theme.text["high-emphasis"], border: theme.border["medium-emphasis"] },
  }[variant]

  // web 版と同じ既定: ラベルが文字列ならそれを含めて読み上げる（「削除: タグ名」）。
  const removeLabel =
    typeof children === "string" || typeof children === "number"
      ? `削除: ${children}`
      : "削除"

  // 支援技術への既定値（issue #311）。role が無いとスクリーンリーダーが
  // ただのテキストとして扱い、selected も読み上げられない。呼び出し側の
  // 明示値が常に優先される（後方互換）。
  const role = accessibilityRole ?? "button"
  // 見た目と native の accessibilityState は従来どおり「未指定 = 未選択」で扱う（後方互換）。
  const selected = selectedProp ?? false
  const state = { selected, disabled, ...accessibilityState }
  // Web の aria-pressed は、選択状態を制御しているチップ（selected を渡したとき）だけに出す
  // （issue #808）。削除ボタン付きタグや単なる操作チップに aria-pressed="false" が付くと、
  // 支援技術に「押されていないトグルボタン」と読まれ、押しても状態が変わらない部品が
  // 切り替えボタンに見えるため。Web 版 Chip（src/components/patterns/chip.tsx）と同じ挙動。
  // 呼び出し側が accessibilityState.selected を明示したときはそれを使う。
  const webState =
    selectedProp === undefined ? { ...state, selected: accessibilityState?.selected } : state

  // 選択中の面。subtle は Button の secondary（Web の secondary-switch）と同じ面・文字・枠。
  // ダークの accent 文字は淡い面の上で 4.5:1 に届かないので、Button と同じく high-emphasis にする（#537）。
  const selectedPalette =
    selectedAppearance === "subtle"
      ? {
          bg: theme.surface["accent-primary-light"],
          fg: mode === "dark" ? theme.text["high-emphasis"] : theme.text["accent-primary"],
          border: theme.border["accent-primary"],
        }
      : { bg: theme.brand.primary, fg: theme.text["on-inverse"], border: theme.brand.primary }

  // ピルの角丸。wrap のときだけ上限を付ける（1 行のときの高さの半分）。折り返して背が高くなっても
  // 両端が大きな半円にならず、チップ全体が円・楕円に見えて文字がはみ出すのを防ぐ。wrap でなければ従来どおり。
  // 1 行の高さは、最低の高さと「文字 1 行（文字を大きくする設定 fontScale を含む）+ 縦余白 8 + 枠」の大きい方。
  // 標準の文字サイズでは最低の高さ（28 / 32 / 36）に収まり、1 行のとき react-native が角丸を高さの半分に丸めるのと同じ値になる。
  const borderWidth = variant === "outline" || selected ? 1 : 0
  const pillRadius = wrap
    ? capPillRadius(
        scales.borderRadius.full,
        singleLineHeightOf(heightMap[size], resolveTypo("label.sm").lineHeight, fontScale, 8 + borderWidth * 2),
      )
    : scales.borderRadius.full

  const bg = selected ? selectedPalette.bg : palette.bg
  const fg = selected ? selectedPalette.fg : disabled ? theme.text.disable : palette.fg
  const border = selected ? selectedPalette.border : palette.border

  return (
    <View style={wrap ? { flexDirection: "row", alignSelf: "flex-start", maxWidth: "100%" } : { flexDirection: "row", alignSelf: "flex-start" }}>
      <Pressable
        disabled={disabled}
        accessibilityRole={role}
        accessibilityState={state}
        // react-native-web は accessibilityState を aria-* に変換しないため併記する（issue #808）。
        // role が radio / checkbox / switch なら aria-checked、button なら aria-pressed になる
        // （ChipSelector の単一選択・CollapsibleChipField の展開中は radio で渡ってくる）。
        // 呼び出し側の明示 aria-* は後ろの {...rest} が優先する。
        {...webAriaFromState(role, webState)}
        style={({ pressed }) => [
          {
            // wrap: 今の高さを下限にして内容に合わせて伸ばす（縮めて親の幅に収める）。
            // wrap なし: 今の高さを下限にする（issue #1039）。高さ固定だと、文字を大きくしたとき文字だけが
            // 大きくなって面から上下にはみ出し、折り返して並べた下の行のチップに隠れていた。文字が今の高さに
            // 収まる間は高さも見た目も従来と同じで、超えたときだけ文字の高さまで伸びる（縦の余白は足さない）
            ...(wrap
              ? { minHeight: heightMap[size], paddingVertical: 4, flexShrink: 1 }
              : { minHeight: heightMap[size] }),
            paddingHorizontal: padHMap[size],
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: scales.spacing.scale[1],
            borderRadius: shape === "pill" ? pillRadius : scales.borderRadius.sm,
            borderWidth,
            borderColor: border,
            backgroundColor: pressed && !disabled ? theme.active["secondary-button"] : bg,
            opacity: disabled ? 0.6 : 1,
          },
          removable && { borderTopRightRadius: 0, borderBottomRightRadius: 0 },
        ]}
        {...rest}
      >
        <RNText style={[resolveTypo("label.sm"), { color: fg }, wrap && { flexShrink: 1 }]}>{children}</RNText>
        {count !== undefined && (
          <View
            style={{
              minWidth: 20,
              paddingHorizontal: 6,
              borderRadius: scales.borderRadius.full,
              backgroundColor: selected ? theme.surface.primary : theme.surface.tertiary,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <RNText
              style={[
                resolveTypo("label.xs"),
                { color: selected ? theme.text["accent-primary"] : theme.text["medium-emphasis"] },
              ]}
            >
              {count}
            </RNText>
          </View>
        )}
      </Pressable>
      {removable && (
        <Pressable
          onPress={onRemove}
          disabled={disabled}
          // ×だけの表示は読み上げで意味が取れないため、role とラベルを既定で持つ。
          accessibilityRole="button"
          accessibilityLabel={removeLabel}
          accessibilityState={{ disabled }}
          {...webAriaFromState("button", { disabled })}
          style={({ pressed }) => ({
            // 本体が伸びたら × も同じ高さに伸ばす（wrap なしも、文字を大きくしたとき本体が伸びる。issue #1039）
            minHeight: heightMap[size],
            alignSelf: "stretch" as const,
            paddingHorizontal: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: pressed ? theme.active["tertiary-button"] : bg,
            borderTopRightRadius: shape === "pill" ? pillRadius : scales.borderRadius.sm,
            borderBottomRightRadius: shape === "pill" ? pillRadius : scales.borderRadius.sm,
            borderWidth: variant === "outline" || selected ? 1 : 0,
            borderLeftWidth: 0,
            borderColor: border,
            opacity: disabled ? 0.6 : 1,
          })}
        >
          <RNText style={[resolveTypo("label.md"), { color: fg, lineHeight: 14 }]}>×</RNText>
        </Pressable>
      )}
    </View>
  )
}
