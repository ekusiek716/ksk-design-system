import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  Text as RNText,
  View,
  type ViewStyle,
} from "react-native"
import { useLatestRef } from "../../lib/use-latest-ref"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { useReduceMotionState } from "./use-reduce-motion"
import { useEmojiBounce } from "./use-emoji-bounce"
import { createRevealLifecycle } from "../modal-reveal-lifecycle"
import { ToastOutlet } from "./Toast"

export type CelebrationTrigger = "confetti" | "emoji" | "both" | "none"
export type CelebrationPlacement = "overlay" | "inline"
/**
 * confetti の演出モード。
 * - "fall"（既定）: 上から降ってくる既存挙動（後方互換）
 * - "burst": 中央から全方位（360°）に放射状に弾ける party popper（クラッカー）演出
 */
export type CelebrationEffect = "fall" | "burst"

export interface CelebrationProps {
  active?: boolean
  trigger?: CelebrationTrigger
  placement?: CelebrationPlacement
  /** confetti の演出モード。"fall"（既定・後方互換）または "burst"（クラッカー演出）。 */
  effect?: CelebrationEffect
  emoji?: string
  title?: string
  description?: string
  actions?: React.ReactNode
  interactive?: boolean
  cardless?: boolean
  particleCount?: number
  durationMs?: number
  /**
   * confetti 1 粒あたりのアニメーション時間（ms）。未指定時は
   * effect="fall" では durationMs（autoDismissMs 優先）から算出される既存挙動を維持し、
   * effect="burst" では 900〜1400ms 程度（seededRatio でばらつき）を既定値とする。
   */
  duration?: number
  /**
   * confetti カラーパレット。テーマの色トークン名（"brand"/"success"/"warning"/
   * "caution"/"info"）または任意の色文字列（#hex 等）を指定可能。
   * 未指定時は既定の 5 色を使用（後方互換）。
   */
  colors?: string[]
  /**
   * confetti の左右ドリフト幅（px）。粒ごとに ±driftRange/2 の範囲でランダム化。
   * 未指定時は既定の 160px を維持する。
   * effect="burst" では飛距離（120〜280px 基準）のばらつき幅としても再利用する。
   */
  driftRange?: number
  /**
   * emoji 表示アニメーション。
   * - "pop"（既定）: 既存のフェード＋スケールイン（opacity/pop の Animated.spring）のみ
   * - "bounce": emoji のみに弾むイージング（0→1.4→0.9→1 のスケール）を追加で適用
   */
  emojiAnimation?: "pop" | "bounce"
  autoDismissMs?: number
  onTapDismiss?: () => void
  /**
   * durationMs（autoDismissMs 優先）経過後に 1 回呼ばれる。その場の関数で渡してよい
   * （参照が変わってもタイマーは巻き戻らず、期限時に最新の関数を呼ぶ。#812）
   */
  onDone?: () => void
  style?: ViewStyle
  cardStyle?: ViewStyle
  testID?: string
}

const CONFETTI_COLORS = [
  "brand",
  "success",
  "warning",
  "caution",
  "info",
] as const

const CONFETTI_TOKEN_NAMES: readonly string[] = CONFETTI_COLORS

function seededRatio(seed: number) {
  const x = Math.sin(seed * 999) * 10000
  return x - Math.floor(x)
}

function useAnimatedValue(initialValue: number) {
  const [value] = useState(() => new Animated.Value(initialValue))
  return value
}

const BURST_DURATION_MS = 1150
/**
 * overlay 配置は Modal 越しに描画されるため、Modal 表示前に入口アニメーションを
 * 走らせると iOS でカードが opacity 0 のまま残り、透明な Modal だけが操作を
 * 遮断する（#248 と同じ機構 / #250）。onShow 起点にして二重の保険を張る。
 */
const CARD_REVEAL_ANIMATION_FALLBACK_DELAY = 600
const CARD_REVEAL_SHOW_FALLBACK_DELAY = 800
// 0°〜360° 全方位。中央発生源から均等に放射状へ飛び散らせる。
const BURST_ANGLE_MIN_DEG = 0
const BURST_ANGLE_MAX_DEG = 360
const BURST_DISTANCE_MIN = 120
const BURST_DISTANCE_MAX = 280
// 全方位のため重力 droop は控えめ（上向きに飛んだ粒子の軌道が不自然にならない範囲）。
const BURST_GRAVITY_DROOP_MIN = 12
const BURST_GRAVITY_DROOP_MAX = 28

function Celebration({
  active = true,
  trigger = "confetti",
  placement = "overlay",
  effect = "fall",
  emoji = "🎉",
  title,
  description,
  actions,
  interactive = false,
  cardless = false,
  particleCount = 36,
  durationMs = 2600,
  duration,
  colors,
  driftRange = 160,
  emojiAnimation = "pop",
  autoDismissMs,
  onTapDismiss,
  onDone,
  style,
  cardStyle,
  testID,
}: CelebrationProps) {
  const { theme, scales } = useTheme()
  // OS の「視差効果を減らす」。オンの間と、取得前（!resolved）の間は紙吹雪もカードの弾みも
  // 始めない（use-reduce-motion の約束。Web 版の prefers-reduced-motion と同じ扱い。#802）
  const { reduceMotion, resolved } = useReduceMotionState()
  const suppressMotion = !resolved || reduceMotion
  const resolvedDurationMs = autoDismissMs ?? durationMs
  const isBurst = effect === "burst"
  const particleDurationBase = duration ?? (isBurst ? BURST_DURATION_MS : resolvedDurationMs)
  const palette = colors && colors.length > 0 ? colors : CONFETTI_COLORS
  const showConfetti = !suppressMotion && (trigger === "confetti" || trigger === "both")
  const showMessage = !cardless && (trigger === "confetti" || trigger === "emoji" || trigger === "both")
  const canTapDismiss = Boolean(onTapDismiss || interactive)
  const overlay = placement === "overlay"
  const pop = useAnimatedValue(0.94)
  const opacity = useAnimatedValue(0)
  const emojiScale = useAnimatedValue(0)

  const particles = useMemo(
    () =>
      Array.from({ length: particleCount }, (_, index) => {
        const base = {
          id: index,
          delay: isBurst
            ? Math.round(seededRatio(index + 11) * 80)
            : Math.round(seededRatio(index + 11) * 420),
          duration: Math.round(particleDurationBase * (0.78 + seededRatio(index + 21) * 0.44)),
          rotate: Math.round(seededRatio(index + 41) * 720),
          size: 6 + Math.round(seededRatio(index + 51) * 6),
          color: palette[index % palette.length],
        }

        if (isBurst) {
          const angleDeg =
            BURST_ANGLE_MIN_DEG + seededRatio(index + 61) * (BURST_ANGLE_MAX_DEG - BURST_ANGLE_MIN_DEG)
          const angleRad = (angleDeg * Math.PI) / 180
          const distanceJitter = (seededRatio(index + 31) - 0.5) * driftRange
          const distance = Math.max(
            40,
            BURST_DISTANCE_MIN +
              seededRatio(index + 71) * (BURST_DISTANCE_MAX - BURST_DISTANCE_MIN) +
              distanceJitter,
          )
          const droop =
            BURST_GRAVITY_DROOP_MIN +
            seededRatio(index + 81) * (BURST_GRAVITY_DROOP_MAX - BURST_GRAVITY_DROOP_MIN)
          const finalX = Math.round(Math.cos(angleRad) * distance)
          const finalY = Math.round(Math.sin(angleRad) * distance + droop)
          return { ...base, left: 0, drift: 0, finalX, finalY }
        }

        return {
          ...base,
          left: Math.round(seededRatio(index + 1) * 100),
          drift: Math.round((seededRatio(index + 31) - 0.5) * driftRange),
          finalX: 0,
          finalY: 0,
        }
      }),
    [particleCount, particleDurationBase, driftRange, palette, isBurst],
  )

  const activeRef = useRef(active)
  const reduceMotionRef = useLatestRef(reduceMotion)
  // overlay の Modal が表示を終えたか（onShow 済みか）。開くたびに戻す
  const modalShownRef = useRef(false)
  // この表示でカードの入場を始めたか。onShow と OS 設定の取得のどちらが後に来ても 1 回だけ始める
  const entranceRequestedRef = useRef(false)
  const [revealLifecycle] = useState(() =>
    createRevealLifecycle({
      animationFallbackDelay: CARD_REVEAL_ANIMATION_FALLBACK_DELAY,
      showFallbackDelay: CARD_REVEAL_SHOW_FALLBACK_DELAY,
    }),
  )

  const revealCard = useCallback(() => {
    if (!activeRef.current) return
    opacity.stopAnimation()
    pop.stopAnimation()
    opacity.setValue(1)
    pop.setValue(1)
  }, [opacity, pop])

  const startCardEntrance = useCallback(
    (complete: (finished: boolean) => void) => {
      if (reduceMotionRef.current) {
        // 「視差効果を減らす」がオン: 弾ませず最終状態で静止表示する（#802。Web 版と同じ）
        opacity.setValue(1)
        pop.setValue(1)
        complete(true)
        return
      }
      pop.setValue(0.94)
      opacity.setValue(0)
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 160,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.spring(pop, {
          toValue: 1,
          friction: 7,
          tension: 110,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => complete(finished))
    },
    [opacity, pop, reduceMotionRef],
  )

  const beginCardEntrance = useCallback(() => {
    if (entranceRequestedRef.current) return
    entranceRequestedRef.current = true
    revealLifecycle.onModalShow(startCardEntrance, revealCard)
  }, [revealCard, revealLifecycle, startCardEntrance])

  // onShow より先に走らせるため layout effect（#753。理由は createRevealLifecycle の注記）
  useLayoutEffect(() => {
    activeRef.current = active
    modalShownRef.current = false
    entranceRequestedRef.current = false
    revealLifecycle.cancel()
    if (!active) return
    // overlay は Modal 表示完了（onShow）を、inline・overlay とも OS のモーション設定の取得を
    // 待ってから入場を始める（#802）。待つ間は不可視なので、どちらかが届かなくても最終状態で
    // 出す保険を張る。
    pop.setValue(0.94)
    opacity.setValue(0)
    revealLifecycle.onOpen(revealCard)
  }, [active, overlay, opacity, pop, revealCard, revealLifecycle])

  useEffect(() => {
    // 「視差効果を減らす」の取得前（!resolved）は入場を始めない（use-reduce-motion の約束。#802）。
    // inline は Modal を挟まないので取得しだい始める。overlay は onShow 済みのときだけここで始め、
    // 取得が onShow より先なら handleModalShow が始める。開始の時機は従来どおり useEffect（#753）
    if (!active || !resolved) return
    if (overlay && !modalShownRef.current) return
    beginCardEntrance()
  }, [active, overlay, resolved, beginCardEntrance])

  useEffect(() => {
    // 表示中に設定がオンになったら、入場中の動きを止めて最終状態で静止させる（#802）
    if (active && reduceMotion) revealCard()
  }, [active, reduceMotion, revealCard])

  useEffect(() => () => revealLifecycle.cancel(), [revealLifecycle])

  const handleModalShow = () => {
    modalShownRef.current = true
    if (resolved) beginCardEntrance()
  }

  useEmojiBounce(emojiScale, {
    enabled: active && emojiAnimation === "bounce",
    reduceMotion,
  })

  const onDoneRef = useLatestRef(onDone)
  const hasOnDone = Boolean(onDone)

  useEffect(() => {
    // onDone は ref 越しに呼び、依存から外す。依存に入れると、その場の関数で渡されたとき
    // 親の再描画のたびにタイマーが巻き戻り、期限が来なくなる（#812。Web 版と同じ形）。
    if (!active || !hasOnDone) return
    const id = setTimeout(() => onDoneRef.current?.(), resolvedDurationMs)
    return () => clearTimeout(id)
  }, [active, hasOnDone, resolvedDurationMs, onDoneRef])

  if (!active || trigger === "none") return null

  const handleTapDismiss = () => {
    if (onTapDismiss) {
      onTapDismiss()
      return
    }
    if (interactive) onDone?.()
  }

  const content = (
    <View
      pointerEvents="box-none"
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        overlay
          ? {
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
            }
          : {
              position: "relative",
              minHeight: showMessage ? 180 : 80,
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            },
        style,
      ]}
    >
      {showConfetti && (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" }}>
          {particles.map((piece) =>
            isBurst ? (
              <ConfettiBurstPiece
                key={piece.id}
                color={resolveConfettiColor(theme, piece.color as string)}
                delay={piece.delay}
                duration={piece.duration}
                finalX={piece.finalX}
                finalY={piece.finalY}
                rotate={piece.rotate}
                size={piece.size}
              />
            ) : (
              <ConfettiPiece
                key={piece.id}
                color={resolveConfettiColor(theme, piece.color as string)}
                delay={piece.delay}
                duration={piece.duration}
                drift={piece.drift}
                left={`${piece.left}%` as `${number}%`}
                rotate={piece.rotate}
                size={piece.size}
              />
            )
          )}
        </View>
      )}

      {canTapDismiss && (
        <Pressable
          accessibilityLabel="閉じる"
          onPress={handleTapDismiss}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        />
      )}

      {showMessage && (
        <Animated.View style={{ opacity, transform: [{ scale: pop }] }}>
          {/*
            actions があるカードは accessible={false}。RN の Pressable は省略時 accessible=true で、
            iOS はそれを isAccessibilityElement にし、中の actions のボタンを VoiceOver から見せない。
            actions が無いカードは従来どおり 1 つの要素として読む。タップで閉じられるとき（onTapDismiss / interactive）は、
            閉じる面（「閉じる」）が中身と兄弟並びで別にある。
          */}
          <Pressable
            onPress={canTapDismiss ? handleTapDismiss : undefined}
            accessible={actions ? false : undefined}
            style={[
              {
                width: "100%",
                maxWidth: 360,
                marginHorizontal: scales.spacing.scale[4],
                alignItems: "center",
                borderRadius: scales.borderRadius["2xl"],
                borderWidth: 1,
                borderColor: theme.border["low-emphasis"],
                backgroundColor: theme.surface.primary,
                paddingHorizontal: scales.spacing.scale[6],
                paddingVertical: scales.spacing.scale[5],
                shadowColor: theme.overlay.dark,
                shadowOffset: { width: 0, height: 12 },
                shadowOpacity: 0.14,
                shadowRadius: 24,
                elevation: 10,
              },
              cardStyle,
            ]}
          >
            {emoji && (
              <Animated.Text
                style={[
                  resolveTypo("display.lg"),
                  { marginBottom: scales.spacing.scale[3] },
                  emojiAnimation === "bounce" ? { transform: [{ scale: emojiScale }] } : null,
                ]}
              >
                {emoji}
              </Animated.Text>
            )}
            {title && (
              <RNText
                style={[
                  resolveTypo("heading.md"),
                  { color: theme.text["high-emphasis"], textAlign: "center" },
                ]}
              >
                {title}
              </RNText>
            )}
            {description && (
              <RNText
                style={[
                  resolveTypo("body.sm"),
                  {
                    color: theme.text["medium-emphasis"],
                    marginTop: scales.spacing.scale[1],
                    textAlign: "center",
                  },
                ]}
              >
                {description}
              </RNText>
            )}
            {actions && (
              <Pressable onPress={() => {}} accessible={false} style={{ marginTop: scales.spacing.scale[4], width: "100%" }}>
                {actions}
              </Pressable>
            )}
          </Pressable>
        </Animated.View>
      )}
    </View>
  )

  if (!overlay) return content

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onShow={handleModalShow}
      onRequestClose={handleTapDismiss}
    >
      <View style={{ flex: 1, backgroundColor: "transparent" }}>{content}</View>
      {/* 開いている間の通知をこの Modal の最前面に描く（issue #820） */}
      <ToastOutlet />
    </Modal>
  )
}

function resolveConfettiColor(
  theme: ReturnType<typeof useTheme>["theme"],
  color: string,
) {
  if (color === "brand") return theme.brand.primary
  if (color === "success") return theme.success.base
  if (color === "warning") return theme.warning.base
  if (color === "caution") return theme.caution.base
  if (color === "info") return theme.info.base
  // colors prop で任意色（#hex 等）が渡された場合はそのまま使う。
  // 既知のトークン名以外は CONFETTI_TOKEN_NAMES に含まれないため、ここに到達する。
  if (!CONFETTI_TOKEN_NAMES.includes(color)) return color
  return theme.info.base
}

function ConfettiPiece({
  color,
  delay,
  duration,
  drift,
  left,
  rotate,
  size,
}: {
  color: string
  delay: number
  duration: number
  drift: number
  left: `${number}%`
  rotate: number
  size: number
}) {
  const progress = useAnimatedValue(0)

  useEffect(() => {
    progress.setValue(0)
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [delay, duration, progress])

  return (
    <Animated.View
      style={{
        position: "absolute",
        top: -12,
        left,
        width: size,
        height: Math.max(4, size - 2),
        borderRadius: 2,
        backgroundColor: color,
        opacity: progress.interpolate({ inputRange: [0, 0.08, 0.92, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          {
            translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 760] }),
          },
          {
            translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, drift] }),
          },
          {
            rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${rotate}deg`] }),
          },
        ],
      }}
    />
  )
}

function ConfettiBurstPiece({
  color,
  delay,
  duration,
  finalX,
  finalY,
  rotate,
  size,
}: {
  color: string
  delay: number
  duration: number
  finalX: number
  finalY: number
  rotate: number
  size: number
}) {
  const progress = useAnimatedValue(0)
  // 序盤は勢いよく飛び出して減速する強い ease-out。web 版 keyframe（0%→60%→100%）と
  // 揃えるため、60% 地点（web の mid 相当）までに全距離の 85% へ到達させる。
  const midX = Math.round(finalX * 0.85)
  const midY = Math.round(finalY * 0.85 - finalY * 0.02)

  useEffect(() => {
    progress.setValue(0)
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
  }, [delay, duration, progress])

  return (
    <Animated.View
      style={{
        position: "absolute",
        top: "50%",
        left: "50%",
        width: size,
        height: Math.max(4, size - 2),
        borderRadius: 2,
        backgroundColor: color,
        opacity: progress.interpolate({
          inputRange: [0, 0.08, 0.6, 0.8, 1],
          outputRange: [0, 1, 1, 0.9, 0],
        }),
        transform: [
          {
            translateX: progress.interpolate({
              inputRange: [0, 0.6, 1],
              outputRange: [0, midX, finalX],
            }),
          },
          {
            translateY: progress.interpolate({
              inputRange: [0, 0.6, 1],
              outputRange: [0, midY, finalY],
            }),
          },
          {
            scale: progress.interpolate({
              inputRange: [0, 0.6, 1],
              outputRange: [0.7, 1, 1],
            }),
          },
          {
            rotate: progress.interpolate({
              inputRange: [0, 1],
              outputRange: ["0deg", `${rotate}deg`],
            }),
          },
        ],
      }}
    />
  )
}

export { Celebration }
