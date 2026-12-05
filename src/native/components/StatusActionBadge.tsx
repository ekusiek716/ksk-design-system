import React from "react"
import {
  ActivityIndicator,
  Pressable,
  Text as RNText,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { webAriaFromState } from "../web-aria"
import { resolveTypo } from "../typography"

export type StatusActionBadgeState = "idle" | "pending" | "syncing" | "success" | "warning" | "error" | "offline"

export interface StatusActionBadgeProps extends Omit<PressableProps, "children" | "style"> {
  state?: StatusActionBadgeState
  label: string
  count?: number
  /**
   * ラベルを視覚的に隠し、アイコン（未指定ならドット）だけの丸いバッジにする。
   * `label` は読み上げ用として残る。
   *
   * **`icon` を渡すこと。** 省略するとドットだけになり、見た目からは何を表しているか
   * 分からなくなる（特に `asStatus` と併用すると押せもしないただの点になる）。
   * @default false
   */
  compact?: boolean
  loading?: boolean
  icon?: React.ReactNode
  asStatus?: boolean
  style?: StyleProp<ViewStyle>
}

/**
 * 表示だけのバッジ（View）へ渡す props を rest から選ぶ。rest は Pressable の props なので、
 * 押下系（onPressIn・onLongPress・android_ripple 等）は View へ渡さず、読み上げ・テスト用の
 * props だけを通す。
 */
function pickStatusViewProps(rest: Record<string, unknown>): Record<string, unknown> {
  const picked: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(rest)) {
    // 明示の undefined（accessibilityLabel={undefined} 等）で既定の名前を消さない
    if (value === undefined) continue
    if (
      key.startsWith("accessibility") ||
      key.startsWith("aria-") ||
      key === "accessible" ||
      key === "importantForAccessibility" ||
      key === "role" ||
      key === "testID" ||
      key === "nativeID" ||
      key === "id" ||
      key === "onAccessibilityAction" ||
      key === "onLayout"
    ) {
      picked[key] = value
    }
  }
  return picked
}

export function StatusActionBadge({
  state = "idle",
  label,
  count,
  compact = false,
  loading = false,
  icon,
  asStatus = false,
  style,
  onPress,
  disabled,
  ...rest
}: StatusActionBadgeProps) {
  const { theme, scales } = useTheme()
  // 枠線は状態色を持たず常に中立にする。状態はドットの色・文字色・背景ティントで伝わっており、
  // 枠まで状態色にすると小さなバッジの輪郭だけが強く出て主張が過剰になる。
  // 枠線自体は残す（背景ティントが淡く、白背景では輪郭が無いとバッジの形が見えないため）。
  const borderColor = theme.border["low-emphasis"]
  const palette = {
    idle: { bg: theme.surface.secondary, fg: theme.text["medium-emphasis"] },
    pending: { bg: theme.surface.warning, fg: theme.text.warning },
    syncing: { bg: theme.surface.info, fg: theme.text.info },
    success: { bg: theme.surface.success, fg: theme.text.success },
    warning: { bg: theme.surface.warning, fg: theme.text.warning },
    error: { bg: theme.surface.caution, fg: theme.text.caution },
    offline: { bg: theme.surface.secondary, fg: theme.text["low-emphasis"] },
  }[state]

  const content = (
    <>
      {/* label で全体を1つの意味として読み上げるため、装飾用のインジケータ/ドットは
          a11y ツリーから外す（react-native-web は accessibilityElementsHidden /
          importantForAccessibility を尊重しないため aria-hidden を併記。CheckboxField の
          装飾チェックと同じパターン）。ActivityIndicator は role="progressbar" が固定で
          出るため、aria-hidden を渡さないと名前なしの progressbar として axe に検出される */}
      {icon ?? (loading || state === "syncing" ? (
        <ActivityIndicator
          size="small"
          color={palette.fg}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
        />
      ) : (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          aria-hidden
          style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: palette.fg }}
        />
      ))}
      {!compact && (
        <RNText numberOfLines={1} style={[resolveTypo("label.xs"), { color: palette.fg }]}>
          {label}
        </RNText>
      )}
      {count != null && count > 0 && (
        <RNText style={[resolveTypo("label.xs"), { color: theme.text["high-emphasis"] }]}>
          {count > 99 ? "99+" : count}
        </RNText>
      )}
    </>
  )

  // 押せるときだけタップ最小寸法を適用する。asStatus / onPress 無しは非対話（下の分岐で
  // accessibilityRole="text" の View になる）ので、36 を残すと中身に対して上下が余って
  // 縦に間延びする（issue #316）。
  const isInteractive = !asStatus && !!onPress
  // compact（ドットのみ）の非対話は、下限を外すと左右パディングだけが残って横長の楕円になる。
  // aspectRatio に頼ると padding 非対称のぶん挙動が実装依存になるので、水平パディングを
  // 垂直と同値にして正円を作る（6pt のドット + 4pt×2 = 14pt の正円）。
  const isCompactStatus = compact && !isInteractive
  const baseStyle: StyleProp<ViewStyle> = [
    {
      minHeight: isInteractive ? 36 : undefined,
      minWidth: compact && isInteractive ? 36 : undefined,
      paddingHorizontal: isCompactStatus ? scales.spacing.scale[1] : scales.spacing.scale[2],
      paddingVertical: scales.spacing.scale[1],
      borderRadius: scales.borderRadius.full,
      borderWidth: 1,
      borderColor,
      backgroundColor: palette.bg,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: scales.spacing.scale[1],
      maxWidth: "100%",
    },
    style,
  ]

  if (!isInteractive) {
    // accessibilityRole="text" は react-native-web の ARIA role マッピング表で null
    // （web には role を出さない）ため、aria-label だけが残り axe の aria-prohibited-attr
    // に引っかかる。role="status" を併記して web でも有効な role を出す（バッジは状態表示
    // なので意味的にも妥当）
    // accessible: iOS は accessible でない View の accessibilityLabel を読まない（子の文字を
    // 1 つずつ読む）。1 つの要素にして名前で読む。名前の既定は label、件数があれば件数も足す
    // （1 つの要素にすると子の件数は読まれなくなるため）。
    // 呼び出し側の accessibilityLabel 等（資格アプリの「連続学習 5 日」など）は後ろで上書きする。
    const statusLabel = count != null && count > 0 ? `${label} ${count > 99 ? "99+" : count}` : label
    return (
      <View
        accessible
        accessibilityRole="text"
        role="status"
        accessibilityLabel={statusLabel}
        {...pickStatusViewProps(rest)}
        style={baseStyle}
      >
        {content}
      </View>
    )
  }

  // 読み込み中は押下を止める（Web 版の disabled={disabled || loading} と同じ）。止めないと
  // 再試行・同期の処理中にもう一度押せて、onPress が二重に呼ばれる。syncing は止めない（Web と同じ）。
  const isDisabled = Boolean(disabled) || loading
  // 止めないときは disabled を出さない（呼び出し側が accessibilityState / aria-disabled で
  // 伝えた使用不可を false で打ち消さない。修正前と同じ合成）
  const a11yState = { busy: loading || state === "syncing", disabled: isDisabled || undefined }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={a11yState}
      // react-native-web は accessibilityState を aria-* に変換しないため併記する（issue #808）
      {...webAriaFromState("button", a11yState)}
      disabled={isDisabled || undefined}
      onPress={onPress}
      style={({ pressed }) => [baseStyle, pressed && { opacity: 0.82 }]}
      {...rest}
    >
      {content}
    </Pressable>
  )
}

export const SyncStatusButton = StatusActionBadge
