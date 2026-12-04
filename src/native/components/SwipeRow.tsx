import React, { useEffect, useRef, useState } from "react"
import {
  Animated,
  PanResponder,
  Pressable,
  View,
  Text as RNText,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
} from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { useLatestRef } from "../../lib/use-latest-ref"

export interface SwipeAction {
  label: string
  color?: string
  textColor?: string
  onPress: () => void
  /** VoiceOver/TalkBack 用のアクションラベル・ボタンラベル。既定は label。 */
  accessibilityLabel?: string
}

export interface SwipeRowProps {
  rightActions?: SwipeAction[]
  actionWidth?: number
  children: React.ReactNode
  /**
   * 行本体の accessibilityActions（VoiceOver のローターから rightActions を
   * 実行できるようにする、issue #342）。既定は rightActions から自動生成。
   * 呼び出し側が明示した場合はそちらを優先する。
   */
  accessibilityActions?: AccessibilityActionInfo[]
  /** accessibilityActions のハンドラ。既定は actionName === label で rightActions の onPress を呼ぶ。 */
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void
  /**
   * 行本体を1つの支援技術要素として扱うか（`accessible`）。
   * rightActions があるとき既定 true。iOS のカスタムアクションは
   * 「アクセシビリティ要素」に紐づくため、これが false だとローターに
   * アクションが出ない。
   *
   * ただし true にすると行の中の子要素（リンク・チェックボックス等）が
   * 1つの塊にまとめられ、個別に読み上げ・操作できなくなる。行の中に
   * 操作可能な子を置く場合は false にし、その子ごとに a11y を設計すること。
   */
  accessible?: boolean
}

/** 右からスワイプして action を出す簡易行。Animated.Value + PanResponder のみで実装。 */
export function SwipeRow({
  rightActions = [],
  actionWidth = 80,
  children,
  accessibilityActions,
  onAccessibilityAction,
  accessible,
}: SwipeRowProps) {
  const { theme } = useTheme()
  // render 中の ref 読み取りを避けるため useState の lazy initializer で一度だけ生成
  const [translateX] = useState(() => new Animated.Value(0))
  const openedWidth = rightActions.length * actionWidth
  // PanResponder は最初の描画で 1 回だけ作るので、開く幅は最新の値を ref 越しに読む
  // （アクションが後から付いた・無くなった・actionWidth が変わった行でも、今の幅で開閉する）。
  const openedWidthRef = useLatestRef(openedWidth)

  // ref を読むのはドラッグのイベントの中だけ（描画中には読まない）。hooks の規則はその境界を
  // 見分けられず、render 中の ref 読み取りとして扱うため止める（Sheet.tsx と同じ）。
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8,
      onPanResponderMove: (_, g) => {
        const next = Math.min(0, Math.max(-openedWidthRef.current, g.dx))
        translateX.setValue(next)
      },
      onPanResponderRelease: (_, g) => {
        const openedWidth = openedWidthRef.current
        const open = g.dx < -openedWidth / 2
        Animated.spring(translateX, {
          toValue: open ? -openedWidth : 0,
          useNativeDriver: true,
        }).start()
      },
    }),
  )

  // 開く幅が変わったら閉じる（開いたままアクションが無くなると空の帯が残り、
  // 増えると隠れていたアクションが半端に見えるため）。最初の描画では何もしない。
  const prevOpenedWidthRef = useRef(openedWidth)
  useEffect(() => {
    if (prevOpenedWidthRef.current === openedWidth) return
    prevOpenedWidthRef.current = openedWidth
    translateX.setValue(0)
  }, [openedWidth, translateX])

  const runAction = (a: SwipeAction) => {
    Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start()
    a.onPress()
  }

  // 支援技術からスワイプ操作を代替する既定値（issue #342）。PanResponder の
  // ドラッグは VoiceOver/TalkBack から実行できないため、行本体に
  // accessibilityActions を持たせ rightActions を実行可能にする。
  // 呼び出し側の明示値が常に優先される。
  const defaultAccessibilityActions: AccessibilityActionInfo[] = rightActions.map((a) => ({
    name: a.label,
    label: a.accessibilityLabel ?? a.label,
  }))
  const defaultOnAccessibilityAction = (event: AccessibilityActionEvent) => {
    const action = rightActions.find((a) => a.label === event.nativeEvent.actionName)
    if (action) runAction(action)
  }

  return (
    <View style={{ position: "relative", overflow: "hidden" }}>
      <View
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          flexDirection: "row",
        }}
      >
        {rightActions.map((a, i) => (
          <Pressable
            key={i}
            onPress={() => runAction(a)}
            accessibilityRole="button"
            accessibilityLabel={a.accessibilityLabel ?? a.label}
            style={{
              width: actionWidth,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: a.color ?? theme.caution.base,
            }}
          >
            <RNText style={[resolveTypo("label.md"), { color: a.textColor ?? theme.text["on-inverse"] }]}>
              {a.label}
            </RNText>
          </Pressable>
        ))}
      </View>
      <Animated.View
        accessible={accessible ?? (rightActions.length > 0 ? true : undefined)}
        accessibilityActions={
          rightActions.length > 0 ? accessibilityActions ?? defaultAccessibilityActions : undefined
        }
        onAccessibilityAction={
          rightActions.length > 0 ? onAccessibilityAction ?? defaultOnAccessibilityAction : undefined
        }
        style={{
          transform: [{ translateX }],
          backgroundColor: theme.surface.primary,
        }}
        {...responder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  )
}
