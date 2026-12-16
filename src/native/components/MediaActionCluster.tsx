import React from "react"
import {
  Linking,
  Pressable,
  Text as RNText,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native"
import { useLatestRef } from "../../lib/use-latest-ref"
import { useTheme } from "../theme/ThemeProvider"
import { webAriaFromState } from "../web-aria"
import { resolveTypo } from "../typography"
import { GlassView } from "./GlassView"
import { usePressScale } from "./use-press-scale"

export type MediaActionClusterOrientation = "vertical" | "horizontal" | "auto"
export type MediaActionClusterAnchor =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "center-left"
  | "center-right"
export type MediaActionClusterPosition = "absolute" | "fixed" | "relative"
export type MediaActionClusterLabelPosition = "below" | "side" | "auto"

export interface MediaActionClusterItem {
  id?: string
  label: string
  accessibilityLabel?: string
  ariaLabel?: string
  icon: React.ReactNode
  href?: string
  onPress?: () => void
  onClick?: () => void
  active?: boolean
  badge?: React.ReactNode
  disabled?: boolean
}

export interface MediaActionClusterProps {
  items: MediaActionClusterItem[]
  orientation?: MediaActionClusterOrientation
  anchor?: MediaActionClusterAnchor
  position?: MediaActionClusterPosition
  labelPosition?: MediaActionClusterLabelPosition
  autoHideMs?: number | null
  defaultVisible?: boolean
  /**
   * 自動非表示・再表示で表示状態が変わったときに呼ばれる。その場の関数で渡してよい
   * （参照が変わっても autoHideMs のタイマーは巻き戻らない。#812）
   */
  onVisibleChange?: (visible: boolean) => void
  accessibilityLabel?: string
  style?: StyleProp<ViewStyle>
}

const ABSOLUTE_FILL_ANCHOR: Record<MediaActionClusterAnchor, ViewStyle> = {
  "top-left": { top: 16, left: 16 },
  "top-right": { top: 16, right: 16 },
  "bottom-left": { bottom: 16, left: 16 },
  "bottom-right": { bottom: 16, right: 16 },
  "center-left": { top: "50%", left: 16, transform: [{ translateY: -48 }] },
  "center-right": { top: "50%", right: 16, transform: [{ translateY: -48 }] },
}

function displayBadge(badge: React.ReactNode) {
  if (typeof badge === "number" && badge > 99) return "99+"
  return badge
}

function directionFor(
  orientation: MediaActionClusterOrientation,
  labelPosition: MediaActionClusterLabelPosition,
) {
  const clusterDirection: "row" | "column" = orientation === "horizontal" ? "row" : "column"
  if (labelPosition === "side") return { clusterDirection, itemDirection: "row" as const }
  if (labelPosition === "below") return { clusterDirection, itemDirection: "column" as const }
  return {
    clusterDirection,
    itemDirection: orientation === "horizontal" ? "row" as const : "column" as const,
  }
}

export function MediaActionCluster({
  items,
  orientation = "vertical",
  anchor = "bottom-right",
  position = "absolute",
  labelPosition = "auto",
  autoHideMs = 5000,
  defaultVisible = true,
  onVisibleChange,
  accessibilityLabel = "メディアアクション",
  style,
}: MediaActionClusterProps) {
  const { scales } = useTheme()
  const autoHideEnabled = autoHideMs != null && autoHideMs > 0
  const [visibility, setVisibility] = React.useState({
    autoHideEnabled,
    value: defaultVisible,
  })
  if (visibility.autoHideEnabled !== autoHideEnabled) {
    setVisibility({ autoHideEnabled, value: true })
  }
  const visible = autoHideEnabled ? visibility.value : true
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const { clusterDirection, itemDirection } = directionFor(orientation, labelPosition)

  const clearTimer = React.useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
  }, [])

  // onVisibleChange は ref 越しに呼び、タイマーの依存から外す。依存に入れると、その場の
  // 関数で渡されたとき親の再描画のたびに自動非表示のタイマーが巻き戻る（#812）。
  // 通知は updater の外で、現在の表示状態（visibleRef）と比べて変わったときだけ行う
  // （updater 内の副作用は StrictMode で二重に呼ばれうるため）。Web 版と同じ形。
  const onVisibleChangeRef = useLatestRef(onVisibleChange)
  const visibleRef = useLatestRef(visible)

  const setVisibleState = React.useCallback(
    (next: boolean) => {
      setVisibility((current) =>
        current.autoHideEnabled === autoHideEnabled && current.value === next
          ? current
          : { autoHideEnabled, value: next },
      )
      if (visibleRef.current === next) return
      // 次の描画より前に続けて呼ばれても二重に通知しないよう、先に進めておく
      visibleRef.current = next
      onVisibleChangeRef.current?.(next)
    },
    [autoHideEnabled, onVisibleChangeRef, visibleRef],
  )

  const scheduleHide = React.useCallback(() => {
    clearTimer()
    if (!autoHideEnabled) return
    timerRef.current = setTimeout(() => setVisibleState(false), autoHideMs)
  }, [autoHideEnabled, autoHideMs, clearTimer, setVisibleState])

  const reveal = React.useCallback(() => {
    setVisibleState(true)
    scheduleHide()
  }, [scheduleHide, setVisibleState])

  React.useEffect(() => {
    if (!autoHideEnabled) {
      clearTimer()
      return
    }
    scheduleHide()
    return clearTimer
  }, [autoHideEnabled, clearTimer, scheduleHide])

  return (
    <View
      accessibilityRole="toolbar"
      accessibilityLabel={accessibilityLabel}
      style={[
        position === "relative"
          ? undefined
          : {
              position: "absolute",
              // Web の media-action-cluster と同じ段（--Z-Nav）。値は scales.zIndex.nav（src/styles/z-index.css 由来）
              zIndex: scales.zIndex.nav,
              ...ABSOLUTE_FILL_ANCHOR[anchor],
            },
        {
          flexDirection: clusterDirection,
          alignItems: "center",
          gap: scales.spacing.scale[3],
          opacity: visible ? 1 : 0.4,
        },
        style,
      ]}
    >
      {items.map((item, index) => (
        <MediaActionClusterButton
          key={item.id ?? `${item.label}-${index}`}
          item={item}
          itemDirection={itemDirection}
          onReveal={reveal}
        />
      ))}
    </View>
  )
}

function MediaActionClusterButton({
  item,
  itemDirection,
  onReveal,
}: {
  item: MediaActionClusterItem
  itemDirection: "row" | "column"
  onReveal: () => void
}) {
  const { theme, scales } = useTheme()
  const pressScale = usePressScale("strong")
  const handlePress = () => {
    onReveal()
    if (item.disabled) return
    item.onPress?.()
    item.onClick?.()
    if (item.href) Linking.openURL(item.href)
  }

  return (
    <Pressable
      disabled={item.disabled}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={item.accessibilityLabel ?? item.ariaLabel ?? item.label}
      accessibilityState={{ disabled: item.disabled, selected: item.active }}
      // react-native-web は accessibilityState を aria-* に変換しないため併記する（issue #808）。
      // Web の MediaActionCluster と同じく active は aria-pressed。
      {...webAriaFromState("button", { disabled: item.disabled, selected: item.active })}
      style={({ pressed }) => ({
        minWidth: scales.touchTargets.iconButton.min,
        minHeight: scales.touchTargets.iconButton.min,
        flexDirection: itemDirection,
        alignItems: "center",
        justifyContent: "center",
        gap: scales.spacing.scale[1],
        opacity: item.disabled ? 0.5 : 1,
        transform: [{ scale: pressScale(pressed && !item.disabled) }],
      })}
    >
      <GlassView
        tint="dark"
        intensity="regular"
        borderRadius={scales.borderRadius.full}
        style={{
          width: 48,
          height: 48,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: item.active ? 2 : 1,
          borderColor: item.active ? theme.border["accent-primary"] : theme.text["on-media-secondary"],
        }}
      >
        {item.icon}
        {item.badge != null && (
          <View
            style={{
              position: "absolute",
              top: -4,
              right: -4,
              minWidth: 20,
              height: 20,
              borderRadius: 10,
              paddingHorizontal: 4,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.surface["caution-strong"],
            }}
          >
            <RNText style={[resolveTypo("label.xs"), { color: theme.text["on-media"] }]}>
              {displayBadge(item.badge)}
            </RNText>
          </View>
        )}
      </GlassView>
      <RNText
        numberOfLines={1}
        style={[
          resolveTypo("label.xs"),
          {
            maxWidth: 96,
            color: theme.text["on-media"],
            textAlign: "center",
          },
        ]}
      >
        {item.label}
      </RNText>
    </Pressable>
  )
}
