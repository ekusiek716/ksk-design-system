import React, { useEffect, useMemo, useRef, useState } from "react"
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
import { createVelocityTracker, decelerationRates, pickSnapPoint, rubberBandClamp } from "../../lib/motion"
import { rubberBandClampInverse } from "../../lib/motion/rubber-band"
import { scales } from "../../tokens/native"
import { useHaptic } from "./Haptics"
import { useReduceMotionState } from "./use-reduce-motion"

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

/** ドラッグとみなす横の移動量（px） */
const DRAG_THRESHOLD = 8
/** Animated.spring の止まる判定（px・px/秒）。土台の createSpringAnimator の既定と同じ */
const SPRING_REST = { restDisplacementThreshold: 0.5, restSpeedThreshold: 5 }

/**
 * 右からスワイプして action を出す簡易行。Animated.Value + PanResponder のみで実装。
 *
 * 動き（docs/motion-feel.md）:
 * - 掴んでいる間は指に 1:1。開く側・閉じる側の端を越えた分は rubberBandClamp で粘る。
 * - 離したら、離した瞬間の速度から勢いのまま止まる位置を予測し（decelerationRates.fast）、
 *   近い方（開く・閉じる）へ、その速度を初速にした Animated.spring（scales.motion.spring）で落ち着く。
 * - 開いた行・動いている途中の行を掴むと、その位置から指に付いてくる（跳ばない）。
 * - 開閉が決まって状態が変わったとき、触覚（"light"）を出す（HapticsProvider / configureHaptics）。
 * - 視差効果を減らす設定のときは、離した後のばねを使わず行き先へ置く。
 */
export function SwipeRow({
  rightActions = [],
  actionWidth = 80,
  children,
  accessibilityActions,
  onAccessibilityAction,
  accessible,
}: SwipeRowProps) {
  const { theme } = useTheme()
  const haptic = useHaptic()
  const { reduceMotion } = useReduceMotionState()
  // render 中の ref 読み取りを避けるため useState の lazy initializer で一度だけ生成
  const [translateX] = useState(() => new Animated.Value(0))
  const [tracker] = useState(() => createVelocityTracker())
  const openedWidth = rightActions.length * actionWidth
  // PanResponder は最初の描画で 1 回だけ作るので、開く幅・設定・触覚は最新の値を ref 越しに読む
  // （アクションが後から付いた・無くなった・actionWidth が変わった行でも、今の幅で開閉する）。
  const openedWidthRef = useLatestRef(openedWidth)
  const reduceMotionRef = useLatestRef(reduceMotion)
  const hapticRef = useLatestRef(haptic)
  /** 最後に置いた位置（px、開くと負）。ばねの途中は行き先 */
  const positionRef = useRef(0)
  const openRef = useRef(false)
  /** start: 掴んだ時点の位置。native driver の値が届くまでは null（その間は動かさない） */
  const dragRef = useRef<{ start: number | null; grantDx: number; openAtGrab: boolean }>({
    start: null,
    grantDx: 0,
    openAtGrab: false,
  })

  const settle = (open: boolean, velocity = 0) => {
    openRef.current = open
    const toValue = open ? -openedWidthRef.current : 0
    positionRef.current = toValue
    if (reduceMotionRef.current) {
      translateX.stopAnimation()
      translateX.setValue(toValue)
      return
    }
    const spring = velocity !== 0 ? scales.motion.spring.momentum : scales.motion.spring.standard
    Animated.spring(translateX, {
      toValue,
      // 指を離した瞬間の速度（px/秒）を初速にする
      velocity,
      stiffness: spring.stiffness,
      damping: spring.damping,
      mass: spring.mass,
      ...SPRING_REST,
      useNativeDriver: true,
    }).start()
  }
  const settleRef = useLatestRef(settle)

  const place = (raw: number) => {
    const width = openedWidthRef.current
    const next = width > 0 ? rubberBandClamp(raw, -width, 0, width) : 0
    positionRef.current = next
    translateX.setValue(next)
  }
  const placeRef = useLatestRef(place)

  // ref を読むのはドラッグのイベントの中だけ（描画中には読まない）。hooks の規則はその境界を
  // 見分けられず、render 中の ref 読み取りとして扱うため止める（Sheet.tsx と同じ）。
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > DRAG_THRESHOLD && Math.abs(g.dx) > Math.abs(g.dy ?? 0),
      onPanResponderGrant: (e, g) => {
        const drag = dragRef.current
        drag.grantDx = g.dx
        drag.openAtGrab = openRef.current
        tracker.reset()
        tracker.add(g.dx, e?.nativeEvent?.timestamp ?? Date.now())
        // 動いている途中・開いた行を掴んだら、見えている位置から付いてくる（以前は g.dx だけで置き、
        // 開いた行を掴むと閉じた位置へ跳んでいた）。native driver の値は非同期でしか読めないので、
        // 届くまでは動かさない（止めた位置のまま）
        drag.start = null
        translateX.stopAnimation((value) => {
          if (dragRef.current !== drag) return
          // 端を越えた位置で掴んだら、抵抗を掛ける前の位置を起点にする（もう一度抵抗が掛かって跳ばないように）
          const width = openedWidthRef.current
          drag.start = width > 0 ? rubberBandClampInverse(value, -width, 0, width) : value
        })
      },
      onPanResponderMove: (e, g) => {
        tracker.add(g.dx, e?.nativeEvent?.timestamp ?? Date.now())
        const drag = dragRef.current
        if (drag.start === null) return
        placeRef.current(drag.start + g.dx - drag.grantDx)
      },
      onPanResponderRelease: (e) => {
        const width = openedWidthRef.current
        const velocity = tracker.velocity(e?.nativeEvent?.timestamp ?? Date.now())
        const { index } = pickSnapPoint(positionRef.current, velocity, [0, -width], decelerationRates.fast)
        const open = width > 0 && index === 1
        if (open !== dragRef.current.openAtGrab) hapticRef.current("light")
        dragRef.current = { start: null, grantDx: 0, openAtGrab: open }
        settleRef.current(open, velocity)
      },
      onPanResponderTerminate: () => {
        dragRef.current = { start: null, grantDx: 0, openAtGrab: openRef.current }
        settleRef.current(openRef.current)
      },
    }),
  )

  // 開く幅が変わったら閉じる（開いたままアクションが無くなると空の帯が残り、
  // 増えると隠れていたアクションが半端に見えるため）。最初の描画では何もしない。
  const prevOpenedWidthRef = useRef(openedWidth)
  useEffect(() => {
    if (prevOpenedWidthRef.current === openedWidth) return
    prevOpenedWidthRef.current = openedWidth
    openRef.current = false
    positionRef.current = 0
    translateX.setValue(0)
  }, [openedWidth, translateX])

  // 開く側の端を越えている間だけ 1（隙間を埋める帯の濃さ）。描画ごとに Animated のノードを作り直さない
  const overshootOpacity = useMemo(
    () =>
      translateX.interpolate({
        inputRange: [-openedWidth - 1, -openedWidth],
        outputRange: [1, 0],
        extrapolate: "clamp",
      }),
    [translateX, openedWidth],
  )

  const runAction = (a: SwipeAction) => {
    settle(false)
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
      {openedWidth > 0 && (
        // 開く側へ引きすぎたとき（端の抵抗）、行とアクションの間に見える隙間を一番左のアクションの色で埋める。
        // 越えた量は rubberBand で開く幅を超えないので、右端から開く幅の 2 倍を覆えば足りる。
        // 開く側の端を越えている間だけ見せる（閉じる側へ引いたときの左の隙間・行が狭いときにも出さない）
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            width: openedWidth * 2,
            backgroundColor: rightActions[0].color ?? theme.caution.base,
            opacity: overshootOpacity,
          }}
        />
      )}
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
