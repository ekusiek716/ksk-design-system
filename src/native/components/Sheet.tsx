import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import {
  Animated,
  Dimensions,
  Modal,
  KeyboardAvoidingView,
  Keyboard,
  TextInput,
  Platform,
  PanResponder,
  Pressable,
  ScrollView,
  Text as RNText,
  View,
  type GestureResponderEvent,
  type PanResponderCallbacks,
  type PanResponderGestureState,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { useSafeAreaInsets } from "../theme/SafeAreaInsetsProvider"
import { resolveBottomSheetTopInset, resolveInsetEdge, resolveTopSheetPaddingTop } from "../safe-area"
import { resolveTypo } from "../typography"
import { resolveSheetViewportLayout } from "../sheet-viewport-layout"
import { createRevealLifecycle } from "../modal-reveal-lifecycle"
import { useModalTransitionEvents, type ModalTransitionProps } from "../modal-transition-events"
import {
  canHandOffBouncePull,
  canStartBouncePull,
  captureDragRefusal,
  chooseReleaseVelocity,
  CLOSE_OVERSHOOT_RATIO,
  contentFitsViewport,
  decideRelease,
  DRAG_THRESHOLD,
  estimateFingerFromBounce,
  fingerYAtScrollTop,
  LOCK_SETTLE_VELOCITY,
  resolveDragTranslateY,
  resolveGrabStartTranslateY,
  resolveRejectedClose,
  SCROLL_CAPTURE_MIN_DY,
  SCROLL_TOP_EPSILON,
  shouldCaptureDrag,
  shouldLockContentScroll,
  shouldStartHandleDrag,
  smoothBouncePull,
  snapToTranslateY,
  type ReleaseClock,
  type SheetMotionPhase,
  type SnapGestureConfig,
} from "../sheet-snap-gesture"
import {
  createSheetBodyTouchTracer,
  createSheetGestureTracer,
  isSheetModalTakesTouch,
  sheetDebugContentOffsetOnOpen,
  renderSheetReleaseDebugOverlay,
  reportSheetGestureAbandoned,
  reportSheetRelease,
  type SheetBodyAskReason,
  type SheetFingerMovedReason,
  type SheetGestureTrace,
} from "../sheet-release-debug"
import { createVelocityTracker } from "../../lib/motion"
import { useLatestRef } from "../../lib/use-latest-ref"
import { useHaptic } from "./Haptics"
import { ToastOutlet } from "./Toast"
import { useReduceMotionState } from "./use-reduce-motion"
import { useScreenReaderState } from "./use-screen-reader"

export type SheetSide = "bottom" | "top" | "left" | "right"

/**
 * 開き終わった・閉じ終わったの口 `onOpenComplete` / `onCloseComplete`（issue #1094）は ModalTransitionProps から。
 * 開き終わりは入場の動き（ばね・視差効果を減らす設定ではフェード）が止まった所。
 */
export interface SheetProps extends ModalTransitionProps {
  open: boolean
  /**
   * 閉じる要求（scrim タップ・Android の戻る・snap 版の下スワイプ）の通知。
   * 閉じるかどうかは親が `open` で決める。snap 版を下スワイプで閉じたのに
   * 親が `open` を false にしなかった場合（未保存の確認・送信中など）は、
   * パネルはドラッグ開始時の snap へ戻る（#797）。
   */
  onClose: () => void
  side?: SheetSide
  title?: string
  children?: React.ReactNode
  /**
   * Bottom-sheet snap points (0..1 of viewport height).
   * Provide e.g. `[0.55, 0.92]` to enable snap mode:
   * シートはドラッグハンドル経由でハーフ／フル相当に切替可能、
   * 下方向に minSnap × 0.5 を下回ると close する。
   * `side="bottom"` でのみ有効。未指定なら従来の単純スライドアニメ。
   */
  snapPoints?: number[]
  /** Initial snap (must match one of `snapPoints`). Default = first entry. */
  initialSnap?: number
  /**
   * シート下端に固定で表示する要素（例：「つづける」ボタン）。
   * children の ScrollView と分離されるためコンテンツのスクロールに
   * 追従しない。snap mode（bottom + snapPoints）でのみ有効。
   * 段の間の移動では画面の下端に固定し、一番下の段より下（入場・閉じる途中）では
   * パネルと一緒に動く（#1001）。
   * ソフトキーボード表示中はその上に固定し、本文を一時拡張する。
   * キーボード回避は Sheet が所有するため footer に追加 inset は不要。
   */
  footer?: React.ReactNode
  /**
   * scrim タップや下方向スワイプで閉じれるか。default true。
   * false の場合、スワイプダウンは最小 snap まで戻る（rubber-band）。
   * 通常版（snapPoints なし）・snap 版のどちらでも scrim タップに効く（#823）。
   * Android の戻るボタン（Modal の onRequestClose）と VoiceOver の
   * 「戻る」ジェスチャ（通常版・snap 版とも。#999）は対象外で、常に onClose を呼ぶ。
   */
  dismissible?: boolean
  /**
   * safe-area（ステータスバー・ノッチ・ダイナミックアイランド）の回避を
   * 有効にするか。既定 true。実測 inset は `SafeAreaInsetsProvider` から供給する
   * （未供給なら回避量 0＝従来どおりの見た目）。
   * - `side="top"`: 上端に inset 分の内側余白を確保
   * - `side="bottom"`: パネル上端が safe-area に食い込む分だけ内容を退避
   *   （ハーフシート等、上端が届かない場合は何もしない）。通常版（snapPoints なし）は
   *   キーボードで縮んだパネルが top inset より上へ伸びないようにする（#791）
   * - `side="left"` / `"right"`: 効果を持たない
   */
  safeArea?: boolean
  /**
   * パネル（および snap モードの footer）の面色。既定は `theme.surface.primary`
   * （従来どおり）。テーマ tint を持つプロダクトが、シートだけ自前の面色に
   * 寄せられるようにするための口（issue #448）。
   * scrim の色は変えない。
   */
  surfaceColor?: string
}

/**
 * Modal の onShow が届かなかった場合に最終状態へ復旧するまでの猶予。
 * iOS の Modal presentation は数百 ms かかるため十分に長く取る。ここが早すぎると
 * 入口アニメーションが省略され、遅すぎると不可視 Modal が操作を遮断する時間が伸びる。
 */
const REVEAL_SHOW_FALLBACK_DELAY = 800

/**
 * 入口のばねが止まらなかった場合に最終状態へ復旧するまでの猶予（#248）。
 * ばね standard（減衰比 1・応答 0.35 秒）は、画面の高さほどの距離でも約 0.55 秒で止まる。
 * それより十分長く取る（短いと、動いている途中で最終位置へ跳ぶ）。
 */
const SPRING_REVEAL_FALLBACK_DELAY = 1000

/** scales.motion.spring.standard / momentum のうち Animated.spring に渡す値 */
interface SpringPreset {
  readonly stiffness: number
  readonly damping: number
  readonly mass: number
}

/** Animated.spring に渡すばねの 3 値（scales.motion.spring の換算値） */
function springParams(preset: SpringPreset) {
  return { stiffness: preset.stiffness, damping: preset.damping, mass: preset.mass }
}

/** px で動かすばねの止まる判定（px・px/秒）。土台の createSpringAnimator の既定と同じ */
const PX_SPRING_REST = { restDisplacementThreshold: 0.5, restSpeedThreshold: 5 }
/** 0〜1 で動かすばね（plain の入場）の止まる判定。画面の高さ 800px で約 0.8px・8px/秒に当たる */
const UNIT_SPRING_REST = { restDisplacementThreshold: 0.001, restSpeedThreshold: 0.01 }

export function Sheet(props: SheetProps) {
  const { side = "bottom", snapPoints } = props
  if (snapPoints && snapPoints.length > 0 && side === "bottom") {
    return <SnapBottomSheet {...props} />
  }
  return <PlainSheet {...props} />
}

/* ───────────────────────────────────────────── plain sheet (既存挙動) */

function PlainSheet({
  open,
  onClose,
  side = "bottom",
  title,
  children,
  dismissible = true,
  safeArea = true,
  surfaceColor,
  onOpenComplete,
  onCloseComplete,
}: SheetProps) {
  const { theme, scales } = useTheme()
  const insets = useSafeAreaInsets()
  // 視差効果を減らす設定では、入場の移動をやめて Crossfade のフェードにする（docs/motion-feel.md）
  const { reduceMotion } = useReduceMotionState()
  const reduceMotionRef = useLatestRef(reduceMotion)
  // 開き終わった（入場が止まった）・閉じ終わった（Modal が消えた）の知らせ（issue #1094）
  const transition = useModalTransitionEvents({
    open,
    onOpenComplete,
    onCloseComplete,
    animationType: "none",
    reduceMotion,
    openFallbackDelay: null,
  })
  // useRef(new Animated.Value()).current は render 中の ref 読み取りになるため
  // useState の lazy initializer で一度だけ生成する（react-hooks/refs）
  const [anim] = useState(() => new Animated.Value(0))
  const openRef = useRef(open)
  // snap mode と同様、Modal 表示前にアニメーションを走らせると iOS で
  // パネルが画面外（anim=0）に残るため onShow を起点にする（#248 / #250）
  const [revealLifecycle] = useState(() =>
    createRevealLifecycle({
      animationFallbackDelay: SPRING_REVEAL_FALLBACK_DELAY,
      showFallbackDelay: REVEAL_SHOW_FALLBACK_DELAY,
    }),
  )

  // 入場が終わったらパネルを animated transform から外し、固定の 0 で描く。
  // iOS の Modal 内では Animated.View の transform の最終値が見た目に反映されず、
  // パネルが初期値（画面外）に残ることがある（#588。native / JS どちらの driver でも
  // 再現し、onShow 起点（#248 / #250）でも直らない）。完了後は animated node に頼らない。
  const [revealed, setRevealed] = useState(false)
  // open が変わったら入場前（animated transform）へ戻す。effect 内 setState を避け、
  // render 中に前回値と比べてリセットする。
  const [prevOpen, setPrevOpen] = useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    setRevealed(false)
  }

  const revealOpened = useCallback(() => {
    if (!openRef.current) return
    anim.stopAnimation()
    anim.setValue(1)
    setRevealed(true)
  }, [anim])

  // 入場の途中で視差効果を減らす設定が有効になった（初回の取得が onShow より遅れた・開いている間に変えた）:
  // 動いているばねを止めて最終状態に置く（設定が確定したのに滑り続けない）
  const revealedRef = useLatestRef(revealed)
  useEffect(() => {
    if (reduceMotion && openRef.current && !revealedRef.current) revealOpened()
  }, [reduceMotion, revealOpened, revealedRef])

  // onShow より先に走らせるため layout effect（#753。理由は createRevealLifecycle の注記）
  useLayoutEffect(() => {
    openRef.current = open
    revealLifecycle.cancel()
    anim.stopAnimation()
    anim.setValue(0)
    if (open) revealLifecycle.onOpen(revealOpened, transition.settleOpen)
  }, [open, anim, revealLifecycle, revealOpened, transition])

  useEffect(() => () => revealLifecycle.cancel(), [revealLifecycle])

  const handleModalShow = () => {
    revealLifecycle.onModalShow((complete) => {
      anim.stopAnimation()
      anim.setValue(0)
      // 入場はばね standard（Web の下シートと同じ。行き過ぎない）。視差効果を減らす設定では
      // 位置を動かさず、不透明度だけを Crossfade（150ms）で上げる
      const reveal = reduceMotionRef.current
        ? Animated.timing(anim, {
            toValue: 1,
            duration: scales.motion.duration.crossfade,
            useNativeDriver: true,
          })
        : Animated.spring(anim, {
            toValue: 1,
            ...springParams(scales.motion.spring.standard),
            ...UNIT_SPRING_REST,
            useNativeDriver: true,
          })
      reveal.start(({ finished }) => {
        complete(finished)
        // 未完了（中断）なら complete 側が revealOpened で最終状態へ復旧する
        if (finished && openRef.current) setRevealed(true)
      })
    }, revealOpened)
  }

  const { width: W, height: H } = Dimensions.get("window")
  const offset: Record<SheetSide, { translateX?: Animated.AnimatedInterpolation<number>; translateY?: Animated.AnimatedInterpolation<number> }> = {
    bottom: { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [H, 0] }) },
    top: { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-H, 0] }) },
    left: { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [-W, 0] }) },
    right: { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [W, 0] }) },
  }

  const align: Record<SheetSide, { alignItems?: "flex-start" | "center" | "flex-end" | "stretch"; justifyContent?: "flex-start" | "center" | "flex-end" }> = {
    bottom: { justifyContent: "flex-end" },
    top: { justifyContent: "flex-start" },
    left: { alignItems: "flex-start" },
    right: { alignItems: "flex-end" },
  }

  // side="bottom" はキーボードで作業領域が狭まったとき、パネルを縮めて本文の
  // ScrollView（BottomSheetForm 等）に高さを譲る。RN の既定 flexShrink は 0 なので
  // パネル → 内側 Pressable → 本文ラッパーの順に明示する（#791）。
  const shrinkWhenBottom = side === "bottom" ? { flexShrink: 1 } : null

  // 視差効果を減らす設定の入場は、位置を固定して不透明度だけを animated 値にする。
  // 入場後（revealed）は #588 と同じく animated 値に頼らず固定値（不透明度 1・translate 0）で描く。
  const fadeEntry = reduceMotion && !revealed
  const panel = (
    <Animated.View
      style={{
        ...shrinkWhenBottom,
        opacity: fadeEntry ? anim : 1,
        transform: revealed || reduceMotion
          ? [{ translateX: 0 }, { translateY: 0 }]
          : [
              offset[side].translateX ? { translateX: offset[side].translateX } : { translateX: 0 },
              offset[side].translateY ? { translateY: offset[side].translateY } : { translateY: 0 },
            ],
        backgroundColor: surfaceColor ?? theme.surface.primary,
        ...(side === "bottom" || side === "top"
          ? { width: "100%", borderTopLeftRadius: scales.borderRadius["2xl"], borderTopRightRadius: scales.borderRadius["2xl"] }
          : { height: "100%", width: "85%" }),
        padding: scales.spacing.scale[4],
        // side="top" のパネルは画面上端に貼り付くため、ステータスバー／
        // ダイナミックアイランド分を上端余白に足す（inset 未供給なら加算 0）。
        ...(side === "top"
          ? {
              paddingTop: resolveTopSheetPaddingTop(
                scales.spacing.scale[4],
                insets,
                safeArea,
              ),
            }
          : null),
        gap: scales.spacing.scale[3],
      }}
    >
      <Pressable onPress={() => {}} accessible={false} style={shrinkWhenBottom}>
        {side === "bottom" && (
          <View
            style={{
              width: 40,
              height: 4,
              borderRadius: 2,
              backgroundColor: theme.border["medium-emphasis"],
              alignSelf: "center",
              marginBottom: scales.spacing.scale[2],
            }}
          />
        )}
        {title && (
          <RNText style={[resolveTypo("heading.md"), { color: theme.text["high-emphasis"] }]}>
            {title}
          </RNText>
        )}
        <View style={{ marginTop: scales.spacing.scale[2], ...shrinkWhenBottom }}>{children}</View>
      </Pressable>
    </Animated.View>
  )

  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      onShow={handleModalShow}
      onDismiss={transition.handleDismiss}
      onRequestClose={onClose}
    >
      {/* dismissible={false} のときは scrim タップで閉じない（snap 版と同じ。#823） */}
      {/*
        包みの Pressable 2 つ（scrim をタップで閉じる・パネル内のタップを止める）は accessible={false}。
        RN の Pressable は省略時 accessible=true で、iOS はそれを isAccessibilityElement にし、
        中の子を VoiceOver から見せない（Sheet 全体が 1 つの要素になり、中のボタンや入力欄に
        届かない。Popover #890 と同じ）。
        読み上げ中に閉じる操作は VoiceOver の「戻る」ジェスチャ（onAccessibilityEscape）で残す。
        Android の戻る（Modal の onRequestClose）と同じく常に onClose を呼ぶ
        （dismissible は scrim タップだけに効く）。
      */}
      <Pressable
        onPress={dismissible ? onClose : () => {}}
        accessible={false}
        onAccessibilityEscape={onClose}
        style={{ flex: 1, backgroundColor: theme.overlay.dark, ...align[side] }}
      >
        {/* iOS overlays the keyboard; Android Modal already uses adjustResize (#791).
            This wrapper is the sole keyboard inset owner of the plain bottom sheet:
            consumers (BottomSheetForm, ResponsiveDialog, Combobox, ReviewOverlay)
            must not add it again. top / left / right sheets keep the old layout. */}
        {side === "bottom" ? (
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            enabled={Platform.OS === "ios"}
            pointerEvents="box-none"
            style={{
              flex: 1,
              justifyContent: "flex-end",
              // 縮んだパネルがステータスバー／ダイナミックアイランドの下に潜らない
              paddingTop: resolveInsetEdge(insets, "top", safeArea),
            }}
          >
            {panel}
          </KeyboardAvoidingView>
        ) : (
          panel
        )}
      </Pressable>
      {/* 開いている間の通知をこの Modal の最前面に描く（issue #820） */}
      <ToastOutlet active={open} />
    </Modal>
  )
}

/* ───────────────────────────────────────────── snap mode（web版踏襲） */

/**
 * 閉じるばねの止まる判定。閉じた位置（目標の 1 割手前）に届いた所で終える。
 * 速さは見ない（届いた時点ではまだ速い）。Infinity は native driver へ渡せないので大きな有限値。
 */
function closeSpringRest(target: number) {
  return {
    restDisplacementThreshold: Math.max(PX_SPRING_REST.restDisplacementThreshold, target - target / (1 + CLOSE_OVERSHOOT_RATIO)),
    restSpeedThreshold: 1e6,
  }
}

/** 掴んでいる間の状態。start は掴んだ時点の位置（native driver の値が届くまでは null＝動かさない） */
interface SheetDrag {
  start: number | null
  /** grant の時点の g.dy（遊び幅の分を指の移動から引き、掴んだ瞬間に跳ばないようにする） */
  grantDy: number
  /** 掴んだ時点の段（動いている途中なら行き先） */
  startActive: number
  /** 動いている途中を掴んだか（動かさずに離したら続きをする） */
  wasMoving: boolean
  /** 遊び幅を越えて動かしたか（越えていなければタップ扱い） */
  moved: boolean
  /** 最後に受け取った g.dy（掴んだ位置が届く前の指の移動を、届いた時点で追いつかせる） */
  lastDy: number
  /** 掴んだ位置が届く前に指を離した: 届いたらこの速度（px/秒）で離した処理を続ける */
  releasedVelocity: number | null
  /** 掴んだ時刻（タッチの時計 / JS が受け取った時計。ms） */
  grantEventTime: number
  grantReceivedTime: number
  /**
   * 掴んだタッチの touchHistory.mostRecentTimeStamp（responder の grant のときだけ）。同じタッチの move が grant の直後に
   * 届いたら、そこを起点に置き直す（下の onPanResponderMove）
   */
  grantStamp?: number
  /** 離した瞬間に測った速度の内訳（-debugSheet の表示用） */
  measure: {
    clock: ReleaseClock
    eventVelocity: number
    eventSpan: number
    receivedVelocity: number
    receivedSpan: number
    gesture?: SheetGestureTrace
  } | null
  /** 開閉・キーボード・次の掴みで捨てた（遅れて届いた掴んだ位置を使わない） */
  cancelled: boolean
}

/**
 * 中身を速く弾いて離した（onScrollEndDrag）のに慣性のスクロール（onMomentumScrollBegin）が始まらなかったとき、
 * 中身のスクロールを止めるかを決め直すまでの猶予（ms）。慣性の始まりは離した直後に届く
 */
const LOCK_SETTLE_FALLBACK_DELAY = 150

/** 掴んだ位置（native driver の stopAnimation）が届かなかったときに、掴んだ時点の段へ戻すまでの猶予 */
const GRAB_VALUE_FALLBACK_DELAY = 300

/**
 * タッチの時刻（ms）。iOS（Fabric）は UITouch.timestamp × 1000（RCTSurfaceTouchHandler.mm・BaseTouch.cpp）、
 * Android は MotionEvent の時刻。無ければ受け取った時刻。
 */
function eventTime(e: { nativeEvent?: { timestamp?: number } } | undefined): number {
  return e?.nativeEvent?.timestamp ?? Date.now()
}

/** JS がイベントを受け取った時刻（ms）。タッチの時計が食い違ったときの代わり（chooseReleaseVelocity） */
function receivedTime(): number {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now()
}

interface ResponderEventShape {
  nativeEvent?: { timestamp?: number; contentOffset?: unknown }
  touchHistory?: {
    mostRecentTimeStamp?: number
    numberActiveTouches?: number
    indexOfSingleActiveTouch?: number
    touchBank?: Array<{ startPageX?: number; startPageY?: number; currentPageX?: number; currentPageY?: number } | undefined>
  }
}

/**
 * 掴んだ時刻（ms、タッチの時計）。中身のスクロールで掴んだときの nativeEvent は ScrollView の metrics で、
 * timestamp は秒（CACurrentMediaTime）なのでタッチの時計と混ぜない。そのときは touchHistory の最後のタッチの時刻を使う。
 */
function grantTime(e: ResponderEventShape | undefined): number {
  if (e?.nativeEvent?.contentOffset !== undefined) {
    const t = e.touchHistory?.mostRecentTimeStamp
    return typeof t === "number" && Number.isFinite(t) && t > 0 ? t : Date.now()
  }
  return eventTime(e)
}

/** 指 1 本で触れているときの、触れた所からの移動量（touchHistory から）。2 本以上・読めないときは null */
function singleTouchDelta(e: ResponderEventShape | undefined): { dx: number; dy: number } | null {
  const history = e?.touchHistory
  if (!history || history.numberActiveTouches !== 1) return null
  const index = history.indexOfSingleActiveTouch
  const touch = typeof index === "number" && index >= 0 ? history.touchBank?.[index] : undefined
  if (!touch) return null
  const { startPageX, startPageY, currentPageX, currentPageY } = touch
  if (typeof startPageY !== "number" || typeof currentPageY !== "number") return null
  const dx = typeof startPageX === "number" && typeof currentPageX === "number" ? currentPageX - startPageX : 0
  return { dx, dy: currentPageY - startPageY }
}

/** 中身のネイティブのドラッグでシートを動かす状態（nativePullRef）の初期値 */
function createNativePullState() {
  return {
    dragging: false,
    eligible: false,
    armed: false,
    topBaseKnown: false,
    pulling: false,
    usesTouch: false,
    touchBaseY: 0,
    estimateOffset: 0,
    lastEstimate: 0,
    lastFinger: 0,
  }
}

/** 本文に触れている指が何を動かしたか（fingerMovedRef） */
function createFingerMoved() {
  return { travel: 0, touch: false, sheet: false, bounce: false, scroll: false }
}

/** 動かした指を離した後、遅れて入るフォーカスを見張る時間（ms。-debugSheet の診断だけ） */
const LATE_FOCUS_WATCH_MS = 300

/**
 * 触れた所の部品の種類（-debugSheet）。RN の合成イベントの target（Fabric では部品の公開インスタンス）の部品名。
 * 文字は RCTParagraph、ふつうの View は RCTView。分からなければ「不明」
 */
function describeTouchTarget(e: GestureResponderEvent): string {
  const target = (e as unknown as { target?: unknown }).target
  if (typeof target === "number") return `tag ${target}`
  if (target == null || typeof target !== "object") return "不明"
  const t = target as { viewConfig?: { uiViewClassName?: unknown }; nodeName?: unknown; tagName?: unknown }
  const name = t.viewConfig?.uiViewClassName ?? t.nodeName ?? t.tagName
  return typeof name === "string" && name ? name : "不明"
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v))
}

function SnapBottomSheet({
  open,
  onClose,
  title,
  children,
  snapPoints,
  initialSnap,
  footer,
  dismissible = true,
  safeArea = true,
  surfaceColor,
  onOpenComplete,
  onCloseComplete,
}: SheetProps) {
  const { theme, scales } = useTheme()
  const insets = useSafeAreaInsets()
  const haptic = useHaptic()
  const hapticRef = useLatestRef(haptic)
  // 視差効果を減らす設定: 入場はフェード、離した後の着地は動かさずに置く（指に 1:1 の動きはそのまま）
  const { reduceMotion } = useReduceMotionState()
  const reduceMotionRef = useLatestRef(reduceMotion)
  // 開き終わった（初めの段に止まった）・閉じ終わった（Modal が消えた）の知らせ（issue #1094）
  const transition = useModalTransitionEvents({
    open,
    onOpenComplete,
    onCloseComplete,
    animationType: "none",
    reduceMotion,
    openFallbackDelay: null,
  })
  const springsRef = useLatestRef(scales.motion.spring)
  const points = useMemo(() => {
    const sorted = [...(snapPoints ?? [0.55, 0.92])]
      .map((p) => clamp(p, 0.1, 0.99))
      .sort((a, b) => a - b)
    return sorted.length > 0 ? sorted : [0.55, 0.92]
  }, [snapPoints])
  const minSnap = points[0]
  const maxSnap = points[points.length - 1]

  // 画面高。RN-web の Modal portal 初期描画では Dimensions が 0 を返す瞬間が
  // あるため window.innerHeight にフォールバック。回転には未対応（初期値固定）。
  const dimsH = Dimensions.get("window").height
  const winH =
    typeof globalThis !== "undefined" &&
    (globalThis as unknown as { window?: { innerHeight?: number } }).window
      ?.innerHeight
  const [H] = useState(() => dimsH > 0 ? dimsH : winH && winH > 0 ? winH : 700)
  const panelH = Math.round(H * maxSnap)
  const [viewportHeight, setViewportHeight] = useState<number | null>(null)
  const [fullViewportHeight, setFullViewportHeight] = useState<number | null>(null)
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  const scrollRef = useRef<ScrollView>(null)
  const scrollTopRef = useRef(0)
  // 指を置いた時点の中身のスクロール位置。本文で掴むかはこの値で決める（指が動いてからのスクロール・バウンスで
  // 揺れない。iOS 標準のシートと同じく、スクロールの途中から始めた指は中身のもの。その指で中身が一番上に着いた後は、
  // 下の nativePullRef のバウンスの経路でシートへ渡す）
  const touchStartScrollTopRef = useRef(0)
  // この指の間に中身が上へスクロールした（一番上より先へ動いた）。中身のスクロールが始まった指は、一番上へ戻って
  // バウンスしても中身のもの（本文は掴もうとしない。掴んでも、スクロールを見た ScrollView に断られるだけ）
  const scrolledThisTouchRef = useRef(false)
  // 中身の高さと、中身が見えている高さ。中身が収まっていてスクロールしないかを決める（contentFitsViewport）
  const scrollContentHRef = useRef(0)
  const scrollViewportHRef = useRef(0)
  // 確認用（-debugSheet の -sheetScrollY）: 開いた後、中身を指定の量だけスクロールしたか（開くたびに 1 回）
  const debugOffsetAppliedRef = useRef(false)
  // 本文が指を持っている間は中身のスクロールを止める。Fabric（新しい描画の仕組み）の ScrollView は、祖先が JS の
  // responder になってもネイティブのスクロール（一番上ならバウンス）を止めないので、止めないとシートと中身が
  // 二重に動く。React の描き直しは掴んだときと離したときだけ（指が動く間は描き直さない）
  const [bodyDragging, setBodyDragging] = useState(false)
  // 低い段で中身が一番上に止まっているので、中身のスクロールを止めている（段と中身の位置で決めた分。環境とキーボードは
  // 描くときに掛ける。決め方は下の refreshScrollLock）
  const [snapScrollLock, setSnapScrollLock] = useState(false)
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setKeyboardOpen(true))
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardOpen(false))
    return () => { show.remove(); hide.remove() }
  }, [])
  const {
    availableHeight,
    panelHeight: visiblePanelHeight,
    expandToViewport: keyboardReducedViewport,
  } = resolveSheetViewportLayout(fullViewportHeight ?? H, panelH, viewportHeight, keyboardOpen)
  // Keep the user's snap translation intact while the keyboard temporarily
  // expands the panel. Restoring the viewport restores the previous snap.
  const safeAreaTopInset = resolveBottomSheetTopInset(
    insets, safeArea, availableHeight, visiblePanelHeight,
  )

  // footer の実測高。onLayout で取得し ScrollView の paddingBottom に反映する。
  const [footerH, setFooterH] = useState(0)
  // Measure the actual visible body, not screen keyboard coordinates: the
  // Modal has already been resized and its header/footer occupy part of it.
  const revealFocusedInput = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput?.()
    const scroll = scrollRef.current
    if (!input || !scroll || !keyboardOpen) return
    scroll.getNativeScrollRef()?.measureInWindow((_x, bodyTop, _width, bodyHeight) => {
      input.measureInWindow((_inputX, inputTop, _inputWidth, inputHeight) => {
        if (TextInput.State.currentlyFocusedInput?.() !== input || scrollRef.current !== scroll) return
        const visibleBottom = bodyTop + bodyHeight - footerH - scales.spacing.scale[4]
        const delta = inputTop < bodyTop
          ? inputTop - bodyTop
          : Math.max(0, inputTop + inputHeight - visibleBottom)
        if (delta !== 0) scroll.scrollTo({ y: Math.max(0, scrollTopRef.current + delta), animated: true })
      })
    })
  }, [keyboardOpen, footerH, scales.spacing.scale])
  useEffect(() => {
    if (!keyboardOpen) return
    const frame = requestAnimationFrame(revealFocusedInput)
    return () => cancelAnimationFrame(frame)
  }, [keyboardOpen, viewportHeight, revealFocusedInput])
  // footer 下に取る追加マージン（コンテンツ末尾と footer の物理的距離）
  const FOOTER_GAP = 60

  // active snap ratio
  const initialActive = clamp(initialSnap ?? minSnap, minSnap, maxSnap)
  const initialTranslateY = (maxSnap - initialActive) * H
  const activeRef = useRef(initialActive)
  // translateY: 0=フル、(maxSnap-active)*H で snap 位置、panelH で完全閉
  // useNativeDriver: true でカクつき無し。
  const [translateY] = useState(() => new Animated.Value(panelH))
  // translateY の JS 側ミラー。native driver 実行中は Animated.Value の内部値が
  // 更新されない（RN は終了時にだけ JS へ同期する）ため、止まっているときの gesture の
  // 開始位置は内部値ではなくこの ref を正本にする。動いている途中を掴んだときは
  // stopAnimation のコールバックで受け取った値を使う（native driver では非同期）。
  const translateYRef = useRef(panelH)
  // 今の動き。closing（閉じる途中）だけは掴めない。moving（入場・段の移動）は掴み直せる。
  const phaseRef = useRef<SheetMotionPhase>("idle")
  // 動きの世代。古いばねの完了コールバックが新しい動きの状態を書き換えないようにする。
  const animTokenRef = useRef(0)
  // 掴んで止めたばねの世代（止めた理由が掴み直しなら、入場は「完了」として扱い保険で跳ばさない）
  const grabbedTokenRef = useRef(-1)
  const dragRef = useRef<SheetDrag | null>(null)
  // 今の指を持っている Sheet の PanResponder（本文かハンドル）。掴みの有無（dragRef）とは別に持つ:
  // 掴んだ位置が届かず保険で掴みを捨てた後も、指はハンドルが持ったまま
  // scroll: 中身のネイティブのドラッグのバウンスでシートを動かしている（下の nativePullRef）
  // touch: 低い段で中身のスクロールを止めている間に、本文の grant が来ないまま本文に届いた指の位置で動かしている（保険）
  const heldByRef = useRef<"body" | "handle" | "scroll" | "touch" | null>(null)
  // この指で、本文の掴みが今の持ち主（スクロールした ScrollView 等）に断られたか。断られたら、この指の間は
  // 本文で掴もうとしない（move のたびに grant → 断られる、を繰り返して動きを止め直さない）
  const bodyRejectedRef = useRef(false)
  // 掴んだ位置が届くのを待っている掴み（native driver）と、その保険
  const pendingGrabRef = useRef<SheetDrag | null>(null)
  const grabFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancelPendingGrab = useCallback(() => {
    const pending = pendingGrabRef.current
    if (pending) pending.cancelled = true
    pendingGrabRef.current = null
    clearTimeout(grabFallbackTimerRef.current)
  }, [])
  useEffect(() => () => clearTimeout(grabFallbackTimerRef.current), [])
  // 速度は 2 つの時計で測る。ふだんはタッチの時刻（tracker）、タッチの時刻の進みが実際と食い違っていたら
  // 受け取った時刻（receivedTracker）を使う（chooseReleaseVelocity）
  const [tracker] = useState(() => createVelocityTracker())
  const [receivedTracker] = useState(() => createVelocityTracker())
  // -debugSheet の診断（掴みの回数・指の移動量の内訳）。登録が無ければ何もしない
  const [tracer] = useState(() => createSheetGestureTracer())
  // -debugSheet の診断（本文に届いたタッチと、中身のネイティブのドラッグ。どこで指が切れたか）
  const [bodyTracer] = useState(() => createSheetBodyTouchTracer())
  // 本文に届いている指（onTouch*。responder の有無に関係なく届く分）。iOS ではネイティブのスクロールが始まると
  // JS に指が届かなくなる（受付の実測 2026-12-17 で確かめたのは「本文に grant も reject も来ない」まで。touchCancel で
  // 切れるのは仮説で、-debugSheet の「中身の指」の行で確かめる）。届いていれば、バウンスの代わりにこの位置でシートを動かす
  const bodyTouchRef = useRef({ alive: false, startPageY: 0, lastPageY: 0 })
  // 本文に触れている指が何を動かしたか（指ごと。onTouchStart で消す）。travel: 触れた所からの縦横の最大の移動（pt）。
  // touch / sheet / bounce: 保険の経路・本文やつまみの responder・中身のバウンスでシートを動かした、scroll: 中身をスクロールした。
  // 遊び幅（6pt）を越えて何かを動かした指を離したとき、その指で入った入力欄のフォーカスを外す（iOS 標準のシートと同じく、
  // 引いた・スクロールした指ではフォーカスしない）
  const fingerMovedRef = useRef(createFingerMoved())
  // 動かした指を離した後、遅れて入るフォーカスを見張る時間（診断だけ。外さない）
  const lateFocusTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(lateFocusTimerRef.current), [])
  // 中身のネイティブのドラッグ（onScrollBeginDrag〜onScrollEndDrag）でシートを動かす状態。
  // eligible: このドラッグのバウンスでシートを動かしてよい（中身が一番上から始まった canStartBouncePull、または途中で
  // 一番上に着いた）。armed: 中身が一番上でない所から始まったドラッグで、一番上に着いたら eligible にする
  // （canHandOffBouncePull。iOS 標準のシートと同じく、同じ指のままシートが下がる）。topBaseKnown: armed の間に、一番上に
  // 着く指の位置（touchBaseY）を指の位置から求めた。pulling: バウンスでシートを動かしている。
  // usesTouch: JS に指が届いているので、その位置で動かす。touchBaseY: ネイティブのドラッグが始まった時点の指の位置
  // （指の量の起点。スクロールの遊び幅の分は数えない）。estimateOffset: 途中で指が切れたときに続きから推定するための差。
  // lastEstimate: 最後の推定（または指の位置）の量。lastFinger: 最後にシートへ渡した量（推定はならしてから渡す）
  const nativePullRef = useRef(createNativePullState())
  // 中身の contentOffset.y（native driver で受け取る）と、バウンスを打ち消す係数（0/1）。バウンスでシートを動かす
  // ドラッグの間だけ 1 にして、中身を負の contentOffset.y の分だけ上へ戻す（中身はシートに付いて動き、シートの中で
  // 下へずれて見えない）。native driver なので、JS の遅れで中身が揺れない
  const [scrollY] = useState(() => new Animated.Value(0))
  const [bounceGate] = useState(() => new Animated.Value(0))
  const bounceGateOnRef = useRef(false)
  const setBounceGate = useCallback(
    (on: boolean) => {
      if (bounceGateOnRef.current === on) return
      bounceGateOnRef.current = on
      bounceGate.setValue(on ? 1 : 0)
    },
    [bounceGate],
  )
  const contentCounterY = useMemo(
    () =>
      Animated.multiply(
        bounceGate,
        scrollY.interpolate({ inputRange: [-1, 0], outputRange: [-1, 0], extrapolateRight: "clamp" }),
      ),
    [bounceGate, scrollY],
  )
  // 視差効果を減らす設定の入場フェード。終わったら #588 と同じく animated 値に頼らず固定値で描く。
  const [fade] = useState(() => new Animated.Value(1))
  const [entryFaded, setEntryFaded] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)
  if (prevOpen !== open) {
    setPrevOpen(open)
    setEntryFaded(false)
    // 開閉で指の記録は捨てる（下の layout effect）。中身のスクロールも戻す
    setBodyDragging(false)
    setSnapScrollLock(false)
  }
  const openRef = useRef(open)
  // 下スワイプの close を親が拒否したときに snap へ戻す timer（#797）
  const rejectedCloseTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const keyboardReducedViewportRef = useRef(false)
  useEffect(() => {
    keyboardReducedViewportRef.current = keyboardReducedViewport
  }, [keyboardReducedViewport])
  // PanResponder / onShow のクロージャは生成時の props を掴み続けるため、
  // 可変値はこの ref 経由で読む（dismissible の後からの切り替え・onClose の
  // 最新参照が gesture に反映されないのを防ぐ）。
  const configRef = useRef<SnapGestureConfig & { onClose: () => void }>({
    points,
    minSnap,
    maxSnap,
    panelH,
    H,
    dismissible,
    onClose,
  })
  const [revealLifecycle] = useState(() =>
    createRevealLifecycle({
      animationFallbackDelay: SPRING_REVEAL_FALLBACK_DELAY,
      showFallbackDelay: REVEAL_SHOW_FALLBACK_DELAY,
    }),
  )

  // 低い段で中身から上へ引いたら、先にシートを広げる（iOS 標準のシートの prefersScrollingExpandsWhenScrolledToEdge と同じ）。
  // 低い段で中身が一番上に止まっている間は、中身のスクロールを止める（scrollEnabled=false）。iOS では中身のネイティブの
  // スクロールが始まると本文に grant が来ない（受付の実測 2026-12-17、#988）ので、スクロールの方を始めさせず、中身から引いた
  // 指を本文（つまみと同じ共有の処理）に受け取らせる。止めるかは、段・中身の位置・中身のドラッグと慣性の有無が変わったときだけ
  // 決め直す（指が動く間は描き直さない・中身のドラッグや慣性を途中で断ち切らない）。
  // - Android は確かめていないので今までどおり（中身が先にスクロールする）。react-native-web（テスト）は iOS と同じに扱う
  // - 画面の読み上げ中は止めない（3 本指のスクロール等で中身を読めるように。確かめられるまでは止めない）
  const screenReaderState = useScreenReaderState()
  const allowContentScrollLock = Platform.OS !== "android" && screenReaderState.resolved && !screenReaderState.screenReader
  const allowContentScrollLockRef = useLatestRef(allowContentScrollLock)
  // snapScrollLock（上の宣言）の写し。指のコールバックから読む
  const snapScrollLockRef = useRef(false)
  // 中身の慣性のスクロールの途中（onMomentumScrollBegin〜End）
  const momentumRef = useRef(false)
  // 速く弾いて離したのに慣性が始まらなかったときに決め直す保険
  const lockSettleTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const refreshScrollLock = useCallback(() => {
    clearTimeout(lockSettleTimerRef.current)
    const next = shouldLockContentScroll({
      allowed: true,
      active: activeRef.current,
      maxSnap: configRef.current.maxSnap,
      scrollTop: scrollTopRef.current,
      scrolling: nativePullRef.current.dragging || momentumRef.current,
      keyboardReducedViewport: false,
    })
    if (snapScrollLockRef.current === next) return
    snapScrollLockRef.current = next
    setSnapScrollLock(next)
  }, [setSnapScrollLock])
  useEffect(() => () => clearTimeout(lockSettleTimerRef.current), [])
  const contentScrollLocked = allowContentScrollLock && !keyboardReducedViewport && snapScrollLock
  // 指を置いた時点で中身のスクロールを止めていたか（本文が掴んだときの記録と、grant が来ないときの保険の条件）
  const touchStartLockedRef = useRef(false)

  // 下の open 処理（layout effect）と onShow が同じ commit の最新値を読めるよう、
  // こちらも layout effect で先に更新する（#753）
  useLayoutEffect(() => {
    configRef.current = { points, minSnap, maxSnap, panelH, H, dismissible, onClose }
  }, [points, minSnap, maxSnap, panelH, H, dismissible, onClose])

  const setTranslateY = useCallback(
    (value: number) => {
      translateYRef.current = value
      translateY.setValue(value)
    },
    [translateY],
  )

  useEffect(() => {
    if (!keyboardReducedViewport) return
    // A keyboard can appear in the middle of a drag. Discard the transient
    // gesture offset so dismissal restores an actual snap, not a half-drag.
    animTokenRef.current += 1
    cancelPendingGrab()
    translateY.stopAnimation()
    phaseRef.current = "idle"
    dragRef.current = null
    setTranslateY((maxSnap - activeRef.current) * H)
  }, [keyboardReducedViewport, translateY, setTranslateY, maxSnap, H, cancelPendingGrab])

  /**
   * ばねで toValue へ動かす。velocity は指を離した瞬間の速度（px/秒。RN の spring は秒で計算する）。
   * closing は閉じる動き（掴めない・閉じた位置に届いた所で終える）。
   * onComplete の finished は、掴み直しで止めたときも true（入場の保険で最終位置へ跳ばさない）。
   * superseded は、このコンポーネント自身が次の動き・開閉・キーボードで止めた（世代が進んだ）か。
   */
  const animateTo = useCallback(
    (
      toValue: number,
      options: {
        velocity?: number
        spring?: SpringPreset
        closing?: boolean
        onComplete?: (finished: boolean, superseded: boolean) => void
      } = {},
    ) => {
      const { velocity = 0, closing = false, onComplete } = options
      const spring = options.spring ?? springsRef.current.standard
      animTokenRef.current += 1
      const token = animTokenRef.current
      phaseRef.current = closing ? "closing" : "moving"
      translateYRef.current = toValue
      Animated.spring(translateY, {
        toValue,
        velocity,
        ...springParams(spring),
        ...(closing ? closeSpringRest(toValue) : PX_SPRING_REST),
        useNativeDriver: true,
      }).start(({ finished }) => {
        const grabbed = !finished && grabbedTokenRef.current === token
        if (animTokenRef.current === token) phaseRef.current = "idle"
        onComplete?.(finished || grabbed, animTokenRef.current !== token)
      })
    },
    [translateY, springsRef],
  )

  /**
   * 段へ動かす。速度があれば（投げた）momentum、無ければ standard のばね。
   * 視差効果を減らす設定では、ばねを使わずその場で置く。
   */
  const moveTo = useCallback(
    (
      targetActive: number,
      velocity = 0,
      onComplete?: (finished: boolean) => void,
    ) => {
      activeRef.current = targetActive
      refreshScrollLock()
      const toValue = snapToTranslateY(targetActive, configRef.current)
      if (reduceMotionRef.current) {
        animTokenRef.current += 1
        translateY.stopAnimation()
        phaseRef.current = "idle"
        setTranslateY(toValue)
        onComplete?.(true)
        return
      }
      animateTo(toValue, {
        velocity,
        spring: velocity !== 0 ? springsRef.current.momentum : springsRef.current.standard,
        onComplete,
      })
    },
    [animateTo, translateY, setTranslateY, reduceMotionRef, springsRef, refreshScrollLock],
  )

  // 動いている途中（入場・段の移動）で視差効果を減らす設定が有効になった（初回の取得が onShow より
  // 遅れた・開いている間に変えた）: ばねを止めて行き先の段に置く。掴んでいる間・閉じる途中はそのまま。
  // 入場を止めた場合は、入場の保険（revealAtFinalState）が初期 snap に置いて表示を確定する。
  useEffect(() => {
    if (!reduceMotion) return
    if (phaseRef.current !== "moving" || dragRef.current) return
    animTokenRef.current += 1
    translateY.stopAnimation()
    phaseRef.current = "idle"
    setTranslateY(snapToTranslateY(activeRef.current, configRef.current))
  }, [reduceMotion, translateY, setTranslateY])

  // 入口アニメーションが走れなかった時の復旧先（初期 snap 位置で即表示）。
  // ref 経由にして「open の遷移以外で再実行されない」効果を保つ。
  const revealAtInitialSnapRef = useRef<() => void>(() => {})
  useEffect(() => {
    revealAtInitialSnapRef.current = () => {
      if (!openRef.current) return
      animTokenRef.current += 1
      translateY.stopAnimation()
      phaseRef.current = "idle"
      activeRef.current = initialActive
      refreshScrollLock()
      setTranslateY(initialTranslateY)
      fade.stopAnimation()
      fade.setValue(1)
      setEntryFaded(true)
    }
  }, [initialActive, initialTranslateY, translateY, setTranslateY, fade, refreshScrollLock])

  // onShow より先に走らせるため layout effect（#753。理由は createRevealLifecycle の注記）
  useLayoutEffect(() => {
    openRef.current = open
    clearTimeout(rejectedCloseTimerRef.current)
    revealLifecycle.cancel()
    animTokenRef.current += 1
    cancelPendingGrab()
    translateY.stopAnimation()
    phaseRef.current = "idle"
    dragRef.current = null
    heldByRef.current = null
    bodyRejectedRef.current = false
    nativePullRef.current = createNativePullState()
    setBounceGate(false)
    // 中身のスクロールを止めるかは、開いた後に段が決まった時点で決め直す（上の render 中の setSnapScrollLock と同じ値）
    snapScrollLockRef.current = false
    momentumRef.current = false
    clearTimeout(lockSettleTimerRef.current)
    setTranslateY(configRef.current.panelH)
    // 視差効果を減らす設定なら、入場フェードの始まり（透明）にしておく
    fade.stopAnimation()
    fade.setValue(reduceMotionRef.current ? 0 : 1)
    if (open) {
      // Modal は非表示時に children を unmount するため、再 open 時の
      // ScrollView は先頭に戻る。スクロール位置の記憶も一緒に捨てる。
      scrollTopRef.current = 0
      debugOffsetAppliedRef.current = false
      revealLifecycle.onOpen(() => revealAtInitialSnapRef.current(), transition.settleOpen)
    }
  }, [open, revealLifecycle, translateY, setTranslateY, fade, reduceMotionRef, cancelPendingGrab, setBounceGate, transition])

  useEffect(() => () => revealLifecycle.cancel(), [revealLifecycle])
  useEffect(() => () => clearTimeout(rejectedCloseTimerRef.current), [])
  // 段の組み（snapPoints）が後から変わった: 中身のスクロールを止めるかを決め直す（一番上の段が変わると、止めたまま
  // スクロールのイベントも来なくなる）。上の open の layout effect の後に置く（開閉で消した後に決め直す順番にする）。
  // 閉じている間は決めない（開いて段が決まった時点で決める）
  useLayoutEffect(() => {
    if (openRef.current) refreshScrollLock()
  }, [maxSnap, refreshScrollLock])

  const handleModalShow = () => {
    revealLifecycle.onModalShow(
      (complete) => {
        animTokenRef.current += 1
        translateY.stopAnimation()
        if (reduceMotionRef.current) {
          // 視差効果を減らす: 初期 snap に置き、Crossfade（150ms）で不透明度だけを上げる
          phaseRef.current = "idle"
          activeRef.current = initialActive
          refreshScrollLock()
          setTranslateY(initialTranslateY)
          fade.setValue(0)
          Animated.timing(fade, {
            toValue: 1,
            duration: scales.motion.duration.crossfade,
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished && openRef.current) setEntryFaded(true)
            complete(finished)
          })
          return
        }
        // 開いた後に設定が変わっても透明のまま残らないよう、フェードは使い終わった状態にする
        fade.stopAnimation()
        fade.setValue(1)
        setEntryFaded(true)
        setTranslateY(configRef.current.panelH)
        moveTo(initialActive, 0, complete)
      },
      () => revealAtInitialSnapRef.current(),
    )
  }
  const moveToRef = useLatestRef(moveTo)

  /** 指を離した後の処理（タップなら続き、ドラッグなら着地の予測で段か閉じる） */
  const settleRelease = (drag: SheetDrag, velocity: number) => {
    const config = configRef.current
    if (!drag.moved || drag.start === null) {
      // 動かさずに離した（タップ）: 掴む前の動きを続ける。止まっていたなら今の段に置いたまま。
      if (drag.wasMoving || translateYRef.current !== snapToTranslateY(drag.startActive, config)) {
        moveTo(drag.startActive)
      }
      return
    }
    // 行き先は離した位置ではなく「勢いのまま止まる位置」で決める（軽く弾くだけで次の段へ行ける）
    const releasedTY = translateYRef.current
    const decision = decideRelease(releasedTY, velocity, config)
    const action = decision.action
    if (drag.measure) {
      reportSheetRelease({
        velocity,
        ...drag.measure,
        releasedTY,
        projectedTY: decision.projectedTY,
        projectedSnap: config.maxSnap - decision.projectedTY / config.H,
        flick: decision.flick,
        fromSnap: drag.startActive,
        action,
      })
    }
    if (action.kind === "close") {
      const startActive = drag.startActive
      const notifyClose = () => {
        // finished を条件にすると、アニメーション中断時（バックグラウンド化等）に
        // 閉じ通知が失われ、不可視 panel + 透明 Modal が残って操作不能になる。
        // 二重通知だけを防ぎたいので「まだ open のときだけ通知」で判定する。
        if (!openRef.current) return
        config.onClose()
        // 親が閉じ要求を拒否した（open が true のまま）場合、パネルが画面外に
        // 残ると同じ「不可視 panel + 透明 Modal」になる。親の state 更新と
        // commit（layout effect で openRef を更新）を待ってから判定し、
        // まだ open ならドラッグ開始時の snap へ戻す（#797）。
        clearTimeout(rejectedCloseTimerRef.current)
        rejectedCloseTimerRef.current = setTimeout(() => {
          const snap = resolveRejectedClose(openRef.current, startActive)
          if (snap !== null) moveTo(snap)
        }, 0)
      }
      // 視差効果を減らす設定では、出ていく動きを見せずにその場で閉じる（ほかの閉じ方と同じ）
      if (reduceMotionRef.current) {
        notifyClose()
        return
      }
      // 離した速度のまま下へ出ていく。閉じた位置の 1 割先を目標にし、閉じた位置に届いた所で終える。
      // キーボード・開閉でこのコンポーネント自身が止めた（superseded）ときは通知しない（シートは段へ戻っている）
      animateTo(config.panelH * (1 + CLOSE_OVERSHOOT_RATIO), {
        velocity,
        spring: velocity !== 0 ? springsRef.current.momentum : springsRef.current.standard,
        closing: true,
        onComplete: (_finished, superseded) => {
          if (!superseded) notifyClose()
        },
      })
      return
    }
    // 段が変わったときだけ触覚（決まった瞬間に出す。動きの終わりは待たない）
    if (action.snap !== drag.startActive) hapticRef.current("selection")
    moveTo(action.snap, velocity)
  }
  const settleReleaseRef = useLatestRef(settleRelease)

  // PanResponder invokes these closures only from gesture events. The hooks
  // rule cannot see that boundary and otherwise treats passing the callbacks
  // to React Native as a render-time ref read.
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    // 低い段で中身のスクロールを止めているか（環境・キーボード・段と中身の位置。描くときの contentScrollLocked と同じ）
    const isContentScrollLocked = () =>
      allowContentScrollLockRef.current && !keyboardReducedViewportRef.current && snapScrollLockRef.current
    // grant が来ないときの保険（本文に届いた指の位置で動かす）の状態。tracking: この指は保険の対象（触れた時点で中身の
    // スクロールを止めていて、本文・つまみが持っていなかった）。pulling: 保険で動かしている。granted: この指で本文・つまみが
    // responder の grant を受けた（断られたら false に戻す。responder の経路の指は保険で動かさない）
    // id: 追っている指の identifier（2 本目の指の位置で跳ばないよう、この指の位置だけを見る）
    // focusedAtStart: 触れた時点でフォーカスがあった入力欄（保険の経路で動かした指を離したとき、この指で入ったフォーカスを外す）
    const touchPull = {
      tracking: false,
      pulling: false,
      granted: false,
      id: undefined as number | undefined,
      startX: 0,
      startY: 0,
      lastDx: 0,
      lastDy: 0,
      focusedAtStart: null as unknown,
    }
    // 本文で掴もうとしてよいか: 指を持っている（本文・ハンドル）間、この指で断られた後、キーボードで作業領域が
    // 縮んでいる間は掴まない
    const canTryBodyGrab = () =>
      heldByRef.current === null &&
      !bodyRejectedRef.current &&
      !scrolledThisTouchRef.current &&
      !keyboardReducedViewportRef.current
    // 本文が move で掴まない理由（掴むなら "ok"）。決まりは canTryBodyGrab と shouldCaptureDrag と同じ（-debugSheet に理由を出す）
    const bodyAskReason = (dy: number, dx: number): SheetBodyAskReason =>
      heldByRef.current !== null
        ? "held"
        : bodyRejectedRef.current
          ? "rejected"
          : scrolledThisTouchRef.current
            ? "scrolled"
            : keyboardReducedViewportRef.current
              ? "keyboard"
              : (captureDragRefusal(dy, bodyCaptureState(dx)) ?? "ok")
    // 本文が move で掴むかの判断に使う指の量。保険の経路（onTouch*）と同じく「触れた所からの指の位置」で測る
    // （touchHistory の触れた所と今の位置。読めなければ保険の経路が覚えた触れた所）。RN の PanResponder の gestureState.dy は
    // capture のたびに足し込む量なので、move を取りこぼすと実際の指よりずれ、保険の経路は掴むのに本文は掴まない（grant が
    // 来ない）ことが起きる。同じ量で判断すれば、本文が問い合わせを受けている限り、保険の経路と同じ move で本文が掴む
    // （その時点で RN が中身のボタンに手放すかを聞き、押下は取り消される）。
    // 指が 2 本以上（nativeEvent.touches）のときは、今までどおり gestureState（指の重心）で決める
    const fingerDelta = (e: GestureResponderEvent, g: PanResponderGestureState) =>
      singleTouchDelta(e as unknown as ResponderEventShape) ?? trackedTouchDelta(e) ?? { dx: g.dx, dy: g.dy }
    // 本文で掴むかの判定の材料。スクロール位置は指を置いた時点の値
    const bodyCaptureState = (dx: number) => ({
      active: activeRef.current,
      maxSnap: configRef.current.maxSnap,
      scrollTop: touchStartScrollTopRef.current,
      phase: phaseRef.current,
      dx,
      contentFits: contentFitsViewport(scrollContentHRef.current, scrollViewportHRef.current),
    })
    const handlers: PanResponderCallbacks = {
      onStartShouldSetPanResponder: () => false,
      // 新しい指: 前の指で断られた記録を消し、指を置いた時点の中身のスクロール位置を覚える。
      // 本文（ハンドルの祖先）の capture は、どこを触っても通る
      onStartShouldSetPanResponderCapture: (e) => {
        if ((e.nativeEvent?.touches?.length ?? 1) <= 1) {
          bodyRejectedRef.current = false
          scrolledThisTouchRef.current = false
          touchStartScrollTopRef.current = scrollTopRef.current
          touchStartLockedRef.current = isContentScrollLocked()
        }
        return false
      },
      // 指を持っている間（ハンドルが responder）は本文で掴み直さない。ハンドルは本文の中にあるので、ハンドルを
      // 動かすたびに本文へもこれが聞かれる。true を返すと、RN はハンドルに手放すかを聞く「前に」本文の
      // grant を実行する（ResponderEventPlugin）。共有の grant が drag を作り直し、起点が今の位置に進むため、
      // シートが「各点での掴んだ所からの指の移動量」の合計だけ動いていた（指の数倍。速度の記録も消えた）
      // （本文は下の owned("body") で、指の量を fingerDelta に置き換え、-debugSheet に答えと理由を出す）
      onMoveShouldSetPanResponder: (_, g) =>
        canTryBodyGrab() && shouldCaptureDrag(g.dy, bodyCaptureState(g.dx)),
      onPanResponderGrant: (e, g) => {
        if (keyboardReducedViewportRef.current) return
        tracer.grant(e, dragRef.current !== null, {
          owner: heldByRef.current === "scroll" || heldByRef.current === "touch" ? "body" : heldByRef.current,
          via:
            heldByRef.current === "scroll"
              ? "bounce"
              : heldByRef.current === "touch"
                ? "touch"
                : e.nativeEvent && "contentOffset" in e.nativeEvent
                ? "scroll"
                : heldByRef.current === "handle"
                  ? "start"
                  : "move",
          scrollTopAtStart: touchStartScrollTopRef.current,
          contentScrollLocked: touchStartLockedRef.current,
        })
        // 前の掴みの位置がまだ届いていない（native driver）なら、translateYRef は見えている位置ではない。
        // 動いている途中と同じく stopAnimation で位置を受け取り直す
        const awaitingValue = pendingGrabRef.current !== null
        cancelPendingGrab()
        const drag: SheetDrag = {
          start: null,
          grantDy: g.dy,
          startActive: activeRef.current,
          wasMoving: phaseRef.current === "moving" || awaitingValue,
          // 本文は遊び幅を越えてから掴む（その時点でドラッグ）。ハンドルは触れた時点で掴む（まだタップ）
          moved: Math.abs(g.dy) >= DRAG_THRESHOLD,
          lastDy: g.dy,
          releasedVelocity: null,
          grantEventTime: grantTime(e),
          grantReceivedTime: receivedTime(),
          grantStamp: (e as unknown as ResponderEventShape | undefined)?.touchHistory?.mostRecentTimeStamp,
          measure: null,
          cancelled: false,
        }
        dragRef.current = drag
        tracker.reset()
        tracker.add(g.dy, drag.grantEventTime)
        receivedTracker.reset()
        receivedTracker.add(g.dy, drag.grantReceivedTime)
        if (!drag.wasMoving) {
          drag.start = translateYRef.current
          tracer.start(drag.start)
          return
        }
        // 動いている途中（入場・段の移動）を掴んだ: その場で止め、見えている位置から指に付いてくる。
        // native driver の値は非同期でしか読めないので、届くまでは動かさない（止めた位置のまま）。
        // 届いたら、それまでの指の移動に追いつかせる。届く前に離していたら、届いてから離した処理を続ける。
        grabbedTokenRef.current = animTokenRef.current
        pendingGrabRef.current = drag
        clearTimeout(grabFallbackTimerRef.current)
        grabFallbackTimerRef.current = setTimeout(() => {
          if (drag.cancelled || drag.start !== null) return
          drag.cancelled = true
          if (pendingGrabRef.current === drag) pendingGrabRef.current = null
          if (dragRef.current === drag) dragRef.current = null
          moveToRef.current(drag.startActive)
        }, GRAB_VALUE_FALLBACK_DELAY)
        translateY.stopAnimation((value) => {
          if (drag.cancelled) return
          clearTimeout(grabFallbackTimerRef.current)
          if (pendingGrabRef.current === drag) pendingGrabRef.current = null
          translateYRef.current = value
          drag.start = resolveGrabStartTranslateY(value, configRef.current)
          tracer.start(drag.start)
          if (drag.lastDy !== drag.grantDy) {
            setTranslateY(resolveDragTranslateY(drag.start, drag.lastDy - drag.grantDy, configRef.current))
          }
          if (drag.releasedVelocity !== null) settleReleaseRef.current(drag, drag.releasedVelocity)
        })
      },
      onPanResponderMove: (e, g) => {
        if (keyboardReducedViewportRef.current) return
        const drag = dragRef.current
        if (!drag) return
        // grant と同じタッチの move（RN は grant の直後に、同じタッチの responderMove を本文へ回す）。ふつうは本文の capture が
        // そのタッチを数え終えていて PanResponder が呼ばない。capture が move を取りこぼしていた（判断を指の位置で決めた
        // ので、gestureState が数えていないまま掴んだ）ときだけ届き、g.dy に grant の前の 1 歩（前の move から掴んだ move
        // までの指の量）が入っている。そこを起点に置き直す（掴んだ瞬間にその分だけ跳ばない。#984 の決まり）
        if (drag.grantStamp !== undefined && (e as unknown as ResponderEventShape).touchHistory?.mostRecentTimeStamp === drag.grantStamp) {
          drag.grantStamp = undefined
          drag.grantDy = g.dy
          drag.lastDy = g.dy
          tracker.reset()
          tracker.add(g.dy, eventTime(e))
          receivedTracker.reset()
          receivedTracker.add(g.dy, receivedTime())
          return
        }
        drag.grantStamp = undefined
        tracer.move(e)
        tracker.add(g.dy, eventTime(e))
        receivedTracker.add(g.dy, receivedTime())
        drag.lastDy = g.dy
        if (Math.abs(g.dy - drag.grantDy) >= DRAG_THRESHOLD) drag.moved = true
        // この指でシートを動かした（離したとき、この指で入ったフォーカスを外す。fingerMovedRef）
        if (drag.moved) fingerMovedRef.current.sheet = true
        if (drag.start === null) return
        setTranslateY(resolveDragTranslateY(drag.start, g.dy - drag.grantDy, configRef.current))
      },
      onPanResponderRelease: (e, g) => {
        if (keyboardReducedViewportRef.current) return
        const drag = dragRef.current
        dragRef.current = null
        if (!drag) return
        const releasedAt = eventTime(e)
        const receivedAt = receivedTime()
        const event = { velocity: tracker.velocity(releasedAt), span: releasedAt - drag.grantEventTime }
        const received = { velocity: receivedTracker.velocity(receivedAt), span: receivedAt - drag.grantReceivedTime }
        const { velocity, clock } = chooseReleaseVelocity(event, received)
        drag.measure = {
          clock,
          eventVelocity: event.velocity,
          eventSpan: event.span,
          receivedVelocity: received.velocity,
          receivedSpan: received.span,
          gesture: tracer.release(e, g.dy, drag.start),
        }
        tracker.reset()
        receivedTracker.reset()
        if (drag.start === null && drag.moved) {
          // 掴んだ位置がまだ届いていない（native driver）: 届いてから離した処理を続ける
          drag.releasedVelocity = velocity
          return
        }
        if (drag.start === null) {
          drag.cancelled = true
          if (pendingGrabRef.current === drag) pendingGrabRef.current = null
          clearTimeout(grabFallbackTimerRef.current)
        }
        settleReleaseRef.current(drag, velocity)
      },
      // grant の直後に、今の responder（スクロールして responder を取った ScrollView 等）に断られた。
      // RN は手放すかを聞く前に grant を実行するので、この grant で作った掴みを取り消す（残すと次の掴みを塞ぐ）。
      // 動いている途中を掴んで止めていたなら、その動きを続ける。
      onPanResponderReject: () => {
        const drag = dragRef.current
        dragRef.current = null
        tracer.reject()
        const abandoned = tracer.abandon()
        if (abandoned) reportSheetGestureAbandoned({ reason: "rejected", gesture: abandoned })
        tracker.reset()
        receivedTracker.reset()
        if (!drag || drag.cancelled) return
        drag.cancelled = true
        if (pendingGrabRef.current === drag) {
          pendingGrabRef.current = null
          clearTimeout(grabFallbackTimerRef.current)
        }
        if (drag.wasMoving) moveToRef.current(drag.startActive)
      },
      // 別の responder に奪われた: 掴んだ時点の段へ戻す（途中の位置に残さない）
      onPanResponderTerminate: () => {
        const drag = dragRef.current
        dragRef.current = null
        const abandoned = tracer.abandon()
        if (abandoned) reportSheetGestureAbandoned({ reason: "terminated", gesture: abandoned })
        tracker.reset()
        receivedTracker.reset()
        if (!drag || keyboardReducedViewportRef.current) return
        drag.cancelled = true
        moveTo(drag.startActive)
      },
    }
    // 本文とハンドルで同じ処理を使い、どちらが指を持っているかだけ別に記録する
    const owned = (owner: "body" | "handle"): PanResponderCallbacks => {
      const isBody = owner === "body"
      const release = () => {
        if (heldByRef.current === owner) heldByRef.current = null
        if (isBody) setBodyDragging(false)
      }
      return {
        ...handlers,
        ...(isBody
          ? {
              // ── 触れた時点で、指を RN の Modal へ泡立たせない（iOS） ──
              // RN の Modal（RCTModalHostView）は、触れた時点の responder の問い合わせに必ず true を返す（Modal.js の
              // _shouldSetResponder）。中身の誰も指を取らない所（onPress の無い文字・余白）から触れると、本文（false）の外側の
              // Modal が responder になり、その後の move の問い合わせは Modal と触れた所の共通の祖先（Modal 自身）から外側に
              // しか聞かない（ReactFabric-prod.js の ResponderEventPlugin）。本文には問い合わせが届かず、本来の経路（grant）で
              // 掴めなかった（#991 の受付の実測: 本文への問い合わせ move 0）。押せる部品・入力欄の上からの指は、その部品が
              // 触れた時点で responder になるので、本文は問い合わせを受けて掴める。
              // そこで本文の触れた時点の問い合わせ（bubble。中身の部品・中身の ScrollView の後に聞かれるので、それらが取った
              // 指ではここは呼ばれない）で、問い合わせの泡立ちを止める（stopPropagation。ResponderEventPlugin は
              // isPropagationStopped を見て次の部品に聞かない）。誰も responder にならないので、move の問い合わせは触れた所から
              // 聞き直され、本文に届く（押せる部品の上からと同じく 6pt で掴む）。部品を JS の responder にしないので、中身の
              // ScrollView（入れ子の横スクロールも）のネイティブのスクロールにも関わらない（iOS の ScrollView は祖先が JS の
              // responder の間スクロールを始めない。RCTScrollViewComponentView の _shouldDisableScrollInteraction）。
              // Android は今までどおり（止めない）
              onStartShouldSetPanResponder: (e) => {
                const stop = Platform.OS === "ios" && !isSheetModalTakesTouch()
                if (stop) e?.stopPropagation?.()
                bodyTracer.startAsked(stop)
                return false
              },
              // 本文だけ: responder の仕組みからの問い合わせを -debugSheet に記録する（grant が来ない理由の手がかり）
              onStartShouldSetPanResponderCapture: (e, g) => {
                bodyTracer.askStartCapture()
                return handlers.onStartShouldSetPanResponderCapture?.(e, g) ?? false
              },
              onMoveShouldSetPanResponderCapture: () => {
                bodyTracer.askMoveCapture()
                return false
              },
              onMoveShouldSetPanResponder: (e, g) => {
                const finger = fingerDelta(e, g)
                const reason = bodyAskReason(finger.dy, finger.dx)
                const touches = (e as unknown as ResponderEventShape).touchHistory?.numberActiveTouches
                bodyTracer.askMove(reason === "ok", reason, finger.dy, g.dy, typeof touches === "number" ? touches : NaN)
                return reason === "ok"
              },
              // 本文が持ち主のときに、別の部品が指を取りにきた（今までどおり手放す。PanResponder の既定と同じ）
              onPanResponderTerminationRequest: () => {
                bodyTracer.responder("terminationRequests")
                return true
              },
            }
          : null),
        onPanResponderGrant: (e, g) => {
          heldByRef.current = owner
          touchPull.granted = true
          if (isBody) {
            bodyTracer.responder("grants")
            setBodyDragging(true)
          }
          handlers.onPanResponderGrant?.(e, g)
        },
        onPanResponderRelease: (e, g) => {
          release()
          handlers.onPanResponderRelease?.(e, g)
        },
        onPanResponderTerminate: (e, g) => {
          if (isBody) bodyTracer.responder("terminates")
          release()
          handlers.onPanResponderTerminate?.(e, g)
        },
        onPanResponderReject: (e, g) => {
          release()
          touchPull.granted = false
          if (isBody) {
            bodyTracer.responder("rejects")
            bodyRejectedRef.current = true
          }
          handlers.onPanResponderReject?.(e, g)
        },
      }
    }
    const body = PanResponder.create(owned("body"))
    // ネイティブの ScrollView は、遊び幅（6pt）より先にスクロール（一番上ならバウンス）を始めることがある。その
    // onScroll で ScrollView が指を取ると、スクロールを見た ScrollView は手放さない（RN の ScrollView の
    // _handleResponderTerminationRequest）ので、後から本文で掴もうとしても断られ、中身だけが動く。
    // そこで中身のスクロールが届いた時点で、ScrollView より先（capture）に本文で掴むかを決める。決まりは move と同じ
    // （shouldCaptureDrag）で、縦の移動は向きが分かる最小の量（SCROLL_CAPTURE_MIN_DY）から判定する。
    // 本文が responder の間は、RN は本文の祖先にしか聞かないので、ScrollView に取り返されることもない。
    ;(body.panHandlers as typeof body.panHandlers & {
      onScrollShouldSetResponderCapture?: (e: GestureResponderEvent) => boolean
    }).onScrollShouldSetResponderCapture = (e) => {
      if (!canTryBodyGrab()) return false
      const delta = singleTouchDelta(e as unknown as ResponderEventShape)
      return delta !== null && shouldCaptureDrag(delta.dy, bodyCaptureState(delta.dx), SCROLL_CAPTURE_MIN_DY)
    }

    // ── 中身のネイティブのドラッグでシートを動かす（iOS） ──
    // iOS では、中身のネイティブのスクロール（一番上ならバウンス）が始まると、JS に指が届かなくなる（受付の実測
    // 2026-12-17: 本文に grant も reject も一度も来なかった。touchCancel で切れるのは仮説。docs/motion-feel.md）。
    // 届かなくなった後は responder の仕組みでは指を追えないので、ScrollView 自身のネイティブのイベント（onScrollBeginDrag・
    // onScroll・onScrollEndDrag）で動かす。一番上から始まったドラッグで中身が下へ引かれた（contentOffset.y が負＝
    // バウンス）ら、その量から指の量を推定してシートを動かし、中身のバウンスは打ち消す（contentCounterY）。
    // 離したときの段の決め方は、つまみと同じ（共有の grant / move / release を合成のイベントで呼ぶ）。
    const synthEvent = (time: number) => ({ nativeEvent: { timestamp: time } }) as unknown as GestureResponderEvent
    const synthGesture = (dy: number, dx = 0) =>
      ({ dx, dy, vx: 0, vy: 0, moveX: 0, moveY: 0, x0: 0, y0: 0, numberActiveTouches: 1, stateID: 0 }) as PanResponderGestureState
    const pullFinger = (offsetY: number) => {
      const p = nativePullRef.current
      const bounce = Math.max(0, -offsetY)
      const touch = bodyTouchRef.current
      if (p.usesTouch && touch.alive) return { finger: touch.lastPageY - p.touchBaseY, bounce, source: "touch" as const }
      if (p.usesTouch) {
        // 途中で指が切れた: 最後の指の量から、バウンスの推定で続ける（跳ばない）
        p.usesTouch = false
        p.estimateOffset = p.lastFinger - estimateFingerFromBounce(bounce, scrollViewportHRef.current)
        p.lastEstimate = p.lastFinger
      }
      return {
        finger: p.estimateOffset + estimateFingerFromBounce(bounce, scrollViewportHRef.current),
        bounce,
        source: "bounce" as const,
      }
    }
    // 推定の量は、前にシートへ渡した量とならしてから渡す（smoothBouncePull）。ScrollView がシートと一緒に動く自分の
    // 位置から指の量を測っている場合、シートを動かすとバウンスが減るので、そのまま渡すと毎フレーム行ったり来たりする
    const updatePull = (offsetY: number) => {
      const p = nativePullRef.current
      const { finger, bounce, source } = pullFinger(offsetY)
      p.lastEstimate = finger
      p.lastFinger = source === "touch" ? finger : smoothBouncePull(p.lastFinger, finger)
      bodyTracer.pull(source, bounce, finger)
      bodyTracer.sheet(p.lastFinger)
      handlers.onPanResponderMove?.(synthEvent(receivedTime()), synthGesture(p.lastFinger))
    }
    const handOffState = () => ({
      phase: phaseRef.current,
      keyboardReducedViewport: keyboardReducedViewportRef.current,
      held: heldByRef.current !== null,
    })
    // 中身が一番上でない間（armed）: 中身はスクロールの範囲の中では指に 1:1 で付くので、一番上に着く指の位置を今の指の
    // 位置と中身の位置から求めておく（JS に指が届いているとき。届いていなければバウンスの推定で動かす）
    const noteTopFingerY = (offsetY: number) => {
      const p = nativePullRef.current
      const touch = bodyTouchRef.current
      if (!touch.alive) return
      p.touchBaseY = fingerYAtScrollTop(touch.lastPageY, offsetY, scrollViewportHRef.current)
      p.topBaseKnown = true
    }
    const bounce = {
      beginDrag(offsetY: number) {
        bodyTracer.beginDrag(offsetY)
        const p = nativePullRef.current
        p.dragging = true
        p.pulling = false
        p.topBaseKnown = false
        p.touchBaseY = bodyTouchRef.current.lastPageY
        p.eligible = canStartBouncePull({ offsetY, ...handOffState() })
        // 中身が一番上でない所から始まったドラッグ: 途中で一番上に着いたら、そこから先のバウンスでシートを動かす
        p.armed = !p.eligible && canHandOffBouncePull(handOffState())
        if (p.eligible) bodyTracer.handoff("start", offsetY)
        else if (p.armed && offsetY > SCROLL_TOP_EPSILON) noteTopFingerY(offsetY)
        setBounceGate(p.eligible)
      },
      scroll(offsetY: number) {
        bodyTracer.scroll(offsetY)
        const p = nativePullRef.current
        if (!p.dragging) {
          // 離した後: バウンスが戻りきるまで打ち消しを続ける（中身がシートに付いたまま戻る）
          if (!p.pulling && offsetY >= -SCROLL_TOP_EPSILON) setBounceGate(false)
          return
        }
        if (!p.eligible) {
          if (!p.armed) return
          if (offsetY > SCROLL_TOP_EPSILON) {
            noteTopFingerY(offsetY)
            return
          }
          // ドラッグの途中で中身が一番上に着いた（1 回の onScroll で一番上を越えて負へ跳んだときも含む）
          p.armed = false
          if (!canHandOffBouncePull(handOffState())) return
          p.eligible = true
          // 一番上に着く前の位置から起点が求めてあれば、それを使う（バウンスからの推定より確か）
          if (offsetY >= 0 || !p.topBaseKnown) noteTopFingerY(offsetY)
          bodyTracer.handoff("reachedTop", offsetY)
          setBounceGate(true)
        }
        if (!p.pulling) {
          // 本文が JS の指で掴んだ（指が切れていなかった）: このドラッグは動かさない。中身が上へスクロールした:
          // 動かさずに中身に任せ、また一番上に着いたら動かす（armed。iOS 標準のシートと同じく同じ指のまま）
          if (heldByRef.current !== null || offsetY > SCROLL_TOP_EPSILON) {
            p.eligible = false
            p.armed = heldByRef.current === null
            p.topBaseKnown = false
            if (p.armed) noteTopFingerY(offsetY)
            setBounceGate(false)
            return
          }
          if (offsetY >= -SCROLL_TOP_EPSILON) return
          p.pulling = true
          fingerMovedRef.current.bounce = true
          p.usesTouch = bodyTouchRef.current.alive
          p.estimateOffset = 0
          p.lastEstimate = 0
          p.lastFinger = 0
          heldByRef.current = "scroll"
          handlers.onPanResponderGrant?.(synthEvent(receivedTime()), synthGesture(0))
        }
        if (heldByRef.current !== "scroll") return
        updatePull(offsetY)
      },
      touchMove() {
        const p = nativePullRef.current
        if (p.pulling && p.usesTouch && heldByRef.current === "scroll") updatePull(scrollTopRef.current)
      },
      endDrag(offsetY: number, velocityY: number) {
        const p = nativePullRef.current
        // 離す時点でシートへ渡す量（下のならしの遅れの取り戻しの後の量）を、記録を届ける前に入れる
        if (p.pulling && heldByRef.current === "scroll") bodyTracer.sheet(p.lastEstimate)
        bodyTracer.endDrag(velocityY)
        p.dragging = false
        p.armed = false
        if (!p.pulling) {
          setBounceGate(false)
          return
        }
        p.pulling = false
        if (heldByRef.current !== "scroll") return
        heldByRef.current = null
        // 指を始めの所より上へ戻して中身がスクロールしてから離した: 弾きにしない（元の段へ戻る）
        if (offsetY > SCROLL_TOP_EPSILON) {
          tracker.reset()
          receivedTracker.reset()
        }
        // ならしの遅れを離す時点で取り戻す（止めてから離したとき、最後の推定は ScrollView の測り方によらず
        // 落ち着き先と同じ。動かしたまま離したときは数 pt の差）。位置だけを直し、速さの記録には入れない
        // （move として足すと、止めてから離したのに新しい点ができて弾きと判定される）
        if (p.lastFinger !== p.lastEstimate) {
          p.lastFinger = p.lastEstimate
          const drag = dragRef.current
          if (drag) {
            drag.lastDy = p.lastFinger
            if (Math.abs(p.lastFinger - drag.grantDy) >= DRAG_THRESHOLD) drag.moved = true
            if (drag.start !== null) {
              setTranslateY(resolveDragTranslateY(drag.start, p.lastFinger - drag.grantDy, configRef.current))
            }
          }
        }
        handlers.onPanResponderRelease?.(synthEvent(receivedTime()), synthGesture(p.lastFinger))
        if (offsetY >= -SCROLL_TOP_EPSILON) setBounceGate(false)
      },
    }

    // 本文に届いた指（responder の有無に関係なく届く）。バウンスで動かすとき、指が JS に届いていればその位置を使う。
    // -debugSheet の診断（どこで指が切れたか）にも使う
    const pageYOfTouch = (e: GestureResponderEvent) => {
      const y = e.nativeEvent?.pageY
      return typeof y === "number" ? y : NaN
    }
    const pageXOfTouch = (e: GestureResponderEvent) => {
      const x = e.nativeEvent?.pageX
      return typeof x === "number" ? x : NaN
    }

    // ── 低い段で中身のスクロールを止めている間の保険（grant が来ないとき） ──
    // 中身のスクロールを止めた指は、ふつうは本文の responder が遊び幅（6pt）を越えた所で掴む（onMoveShouldSetPanResponder）。
    // ただ #988 の受付の実測では、iOS で中身から引いた指に本文の grant が一度も来なかった（onTouchMove は届き続けた）。
    // 原因はネイティブのスクロールが先に始まったことだと考えている（仮説）が、止めた後も grant が来ない場合に何もしないと、
    // 低い段で中身から引いても何も動かなくなる。そこで、grant が来ないまま本文に届いた指（onTouch*）が、本文の決まり
    // （shouldCaptureDrag）を満たした所で、その指の位置でシートを動かす。入力欄など、指を手放さない部品に本文が断られた
    // 指も同じ（#988 の「JS に指が届き続けるとき」と同じ扱い）。RN は responder の問い合わせ・grant を onTouch* より先に
    // 回す（ReactFabric-prod.js の eventPluginOrder）ので、同じタッチで本文が掴んだらここは動かない（二重に動かない）。
    // 離したときの段の決め方・速さの扱いは共有の処理（つまみと同じ）。時刻はタッチの時刻（nativeEvent.timestamp）
    type TouchPoint = { identifier?: number | string; pageX?: number; pageY?: number }
    // 追っている指の今の位置（e.nativeEvent.touches から identifier で探す）。identifier が無い入力では nativeEvent の位置
    const trackedTouch = (e: GestureResponderEvent, list: "touches" | "changedTouches"): TouchPoint | undefined => {
      const touches = (e.nativeEvent as unknown as Record<string, TouchPoint[] | undefined>)?.[list]
      if (touchPull.id === undefined || !Array.isArray(touches)) return list === "touches" ? (e.nativeEvent as TouchPoint) : undefined
      return touches.find((t) => Number(t.identifier) === touchPull.id)
    }
    // 保険の経路が覚えた触れた所からの、追っている指の量（fingerDelta の 2 番目の材料）。指が 1 本（nativeEvent.touches）で、
    // この指の onTouchStart が届いているときだけ
    function trackedTouchDelta(e: GestureResponderEvent): { dx: number; dy: number } | null {
      const touches = (e.nativeEvent as unknown as { touches?: unknown[] } | undefined)?.touches
      if (!bodyTouchRef.current.alive || touchPull.id === undefined || !Array.isArray(touches) || touches.length !== 1) return null
      const touch = trackedTouch(e, "touches")
      if (typeof touch?.pageY !== "number" || !Number.isFinite(touchPull.startY)) return null
      const dx = typeof touch.pageX === "number" && Number.isFinite(touchPull.startX) ? touch.pageX - touchPull.startX : 0
      return { dx, dy: touch.pageY - touchPull.startY }
    }
    // 今フォーカスがある入力欄と、そのフォーカスを外す（RN の TextInput.State。無い環境では何もしない）
    const focusedInput = (): unknown => {
      const state = TextInput.State as unknown as { currentlyFocusedInput?: () => unknown }
      return state?.currentlyFocusedInput?.() ?? null
    }
    const blurInput = (input: unknown) => {
      const state = TextInput.State as unknown as { blurTextInput?: (input: unknown) => void }
      if (typeof state?.blurTextInput === "function") state.blurTextInput(input)
      else (input as { blur?: () => void } | null)?.blur?.()
    }
    const focusInput = (input: unknown) => {
      const state = TextInput.State as unknown as { focusTextInput?: (input: unknown) => void }
      if (typeof state?.focusTextInput === "function") state.focusTextInput(input)
      else (input as { focus?: () => void } | null)?.focus?.()
    }
    const touchEvent = (e: GestureResponderEvent, pageY: number) =>
      ({ nativeEvent: { timestamp: eventTime(e), pageY } }) as unknown as GestureResponderEvent
    const pullByTouch = {
      start(e: GestureResponderEvent) {
        const held = heldByRef.current !== null
        const id = Number((e.nativeEvent as TouchPoint)?.identifier)
        Object.assign(touchPull, {
          tracking: touchStartLockedRef.current && !held,
          pulling: false,
          granted: held,
          id: Number.isFinite(id) ? id : undefined,
          startX: pageXOfTouch(e),
          startY: pageYOfTouch(e),
          lastDx: 0,
          lastDy: 0,
          focusedAtStart: focusedInput(),
        })
      },
      /** 2 本目の指が触れた: まだ動かしていなければこの指は追わない（responder の経路と同じく、2 本指ではシートを掴まない） */
      extraTouch() {
        if (!touchPull.pulling) touchPull.tracking = false
      },
      move(e: GestureResponderEvent) {
        if (!touchPull.tracking) return
        const touch = trackedTouch(e, "touches")
        const y = typeof touch?.pageY === "number" ? touch.pageY : NaN
        if (!Number.isFinite(y)) return
        const x = typeof touch?.pageX === "number" ? touch.pageX : NaN
        const dx = Number.isFinite(x) && Number.isFinite(touchPull.startX) ? x - touchPull.startX : 0
        const dy = y - touchPull.startY
        touchPull.lastDx = dx
        touchPull.lastDy = dy
        if (touchPull.pulling) {
          if (heldByRef.current !== "touch") {
            touchPull.tracking = false
            touchPull.pulling = false
            return
          }
          handlers.onPanResponderMove?.(touchEvent(e, y), synthGesture(dy, dx))
          return
        }
        // 本文・つまみ・バウンスの経路が持っている（または responder で持っていた）指は、そちらのもの
        if (heldByRef.current !== null || touchPull.granted) return
        if (scrolledThisTouchRef.current || keyboardReducedViewportRef.current) return
        if (!shouldCaptureDrag(dy, bodyCaptureState(dx))) return
        touchPull.pulling = true
        fingerMovedRef.current.touch = true
        heldByRef.current = "touch"
        setBodyDragging(true)
        handlers.onPanResponderGrant?.(touchEvent(e, y), synthGesture(dy, dx))
      },
      /** 指が離れた・取り消された。追っている指が残っていれば（離れたのは別の指）続ける */
      end(e: GestureResponderEvent, cancelled: boolean) {
        if (!cancelled && touchPull.id !== undefined && trackedTouch(e, "touches") !== undefined) return
        const pulling = touchPull.pulling
        touchPull.tracking = false
        touchPull.pulling = false
        if (!pulling || heldByRef.current !== "touch") return
        heldByRef.current = null
        setBodyDragging(false)
        const ended = trackedTouch(e, "changedTouches") ?? (touchPull.id === undefined ? (e.nativeEvent as TouchPoint) : undefined)
        const y = typeof ended?.pageY === "number" ? ended.pageY : NaN
        const dy = Number.isFinite(y) ? y - touchPull.startY : touchPull.lastDy
        const ev = touchEvent(e, Number.isFinite(y) ? y : touchPull.startY + dy)
        if (cancelled) {
          handlers.onPanResponderTerminate?.(ev, synthGesture(dy, touchPull.lastDx))
          return
        }
        handlers.onPanResponderRelease?.(ev, synthGesture(dy, touchPull.lastDx))
      },
    }

    // ── 引いた・スクロールした指で入ったフォーカスを外す ──
    // 指を手放さない部品（iOS の TextInput。rejectResponderTermination の既定 true）から引いた指は、シートを動かしても
    // （保険の経路・中身のバウンス）、中身をスクロールしても、responder はその部品のまま。離した指は RN からその部品にも
    // 届き、押した所の近く（Pressability の押下の範囲。下へ 30pt・上と横へ 20pt）で離すと押下になって、TextInput は
    // 自分にフォーカスを入れる（TextInput.js の onPress）。iOS 標準のシートでは、引いた・スクロールした指で入力欄に
    // フォーカスは入らないので、遊び幅（6pt）を越えて何かを動かした指で入ったフォーカスは外す。RN は responder の release を
    // onTouchEnd より先に回す（eventPluginOrder）ので、onTouchEnd ではもうフォーカスが入っている。触れた時点で別の入力欄に
    // フォーカスがあったなら、そちらへ戻す（同じ入力欄ならそのまま）。押下は TextInput の中で決まり、外から取り消す公開の
    // 口が無いので、入ったフォーカスを外すだけ（focus と blur の命令が同じ処理の中で続けて出る）
    const fingerMovedReason = (): SheetFingerMovedReason | null => {
      const m = fingerMovedRef.current
      if (m.travel < DRAG_THRESHOLD) return null
      return m.touch ? "touch" : m.bounce ? "bounce" : m.sheet ? "sheet" : m.scroll ? "scroll" : null
    }
    const settleFingerFocus = () => {
      const reason = fingerMovedReason()
      if (reason === null) return
      const before = touchPull.focusedAtStart
      const focused = focusedInput()
      if (focused != null && focused !== before) {
        if (before != null) focusInput(before)
        else blurInput(focused)
        bodyTracer.blurredInput(reason)
      }
      // 診断: 離した後に遅れてフォーカスが入るか（JS の押下より後＝ネイティブのフォーカスの可能性）。外さない。
      // 次の指が触れたら見張りをやめる（onTouchStart）
      if (!bodyTracer.active()) return
      const settled = focusedInput()
      clearTimeout(lateFocusTimerRef.current)
      lateFocusTimerRef.current = setTimeout(() => {
        const now = focusedInput()
        if (now != null && now !== settled) bodyTracer.lateFocus()
      }, LATE_FOCUS_WATCH_MS)
    }
    // 指の移動の量（触れた所から縦横の大きいほう）。保険の経路と同じく追っている指（identifier）の位置で測る
    const noteFingerTravel = (e: GestureResponderEvent) => {
      const touch = trackedTouch(e, "touches")
      if (typeof touch?.pageY !== "number" || !Number.isFinite(touchPull.startY)) return
      const dy = Math.abs(touch.pageY - touchPull.startY)
      const dx = typeof touch.pageX === "number" && Number.isFinite(touchPull.startX) ? Math.abs(touch.pageX - touchPull.startX) : 0
      const m = fingerMovedRef.current
      m.travel = Math.max(m.travel, dx, dy)
    }

    Object.assign(body.panHandlers, {
      onTouchStart: (e: GestureResponderEvent) => {
        const y = pageYOfTouch(e)
        const single = (e.nativeEvent?.touches?.length ?? 1) <= 1
        if (single) {
          bodyTouchRef.current = { alive: true, startPageY: y, lastPageY: y }
          // 中身に触れると、中身の慣性のスクロールは止まる（指で止めただけだと onMomentumScrollEnd が来ないことがある）。
          // つまみに触れた指（responder の grant が先に来て heldBy が handle）では中身の慣性は止まらないので消さない。
          // 決め直しは次のスクロール・ドラッグの終わりで行う（触れた指の途中で中身のスクロールを止めない）
          if (heldByRef.current !== "handle") momentumRef.current = false
          // capture（onStartShouldSetPanResponderCapture）が届かない場合にも、触れた時点の状態を持つ。前の指の印
          // （断られた・スクロールした）も消す（capture が届かないと残り、本文の判断が古い印で止まる）。capture が届いて
          // いれば同じタッチの中で同じ値を入れ直すだけ（RN は capture を onTouchStart より先に回す）
          touchStartLockedRef.current = isContentScrollLocked()
          bodyRejectedRef.current = false
          scrolledThisTouchRef.current = false
          touchStartScrollTopRef.current = scrollTopRef.current
          pullByTouch.start(e)
          fingerMovedRef.current = createFingerMoved()
          clearTimeout(lateFocusTimerRef.current)
        } else {
          pullByTouch.extraTouch()
        }
        bodyTracer.touchStart(y, touchStartLockedRef.current, describeTouchTarget(e))
      },
      onTouchMove: (e: GestureResponderEvent) => {
        const y = pageYOfTouch(e)
        if (Number.isFinite(y)) bodyTouchRef.current.lastPageY = y
        bodyTracer.touchMove(y)
        noteFingerTravel(e)
        bounce.touchMove()
        pullByTouch.move(e)
      },
      onTouchEnd: (e: GestureResponderEvent) => {
        const allUp = (e.nativeEvent?.touches?.length ?? 0) === 0
        if (allUp) bodyTouchRef.current.alive = false
        pullByTouch.end(e, false)
        if (allUp) settleFingerFocus()
        bodyTracer.touchEnd(false)
      },
      onTouchCancel: (e: GestureResponderEvent) => {
        bodyTouchRef.current.alive = false
        pullByTouch.end(e, true)
        bodyTracer.touchEnd(true)
      },
    })
    return {
      bounce,
      body,
      handle: PanResponder.create({
        ...owned("handle"),
        // The handle owns its touch from the start, independently of the
        // ScrollView responder and its scroll offset. Body scrolling keeps
        // the existing move threshold and full-snap rules.
        onStartShouldSetPanResponder: () => shouldStartHandleDrag(
          phaseRef.current, keyboardReducedViewportRef.current,
        ),
        onPanResponderTerminationRequest: () => false,
      }),
    }
  })

  // 中身のスクロール。contentOffset.y は native driver でバウンスの打ち消し（contentCounterY）へ直接渡し、
  // JS では位置の記録と、バウンスでシートを動かす処理（pan.bounce）に使う
  const handleContentScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y
    scrollTopRef.current = y
    // 指を置いた位置より先へ上にスクロールした（一番上のバウンス＝負の値は数えない）。
    // 指を離した後の慣性のスクロールでも立つが、次の指を置いたときに消える
    if (y > Math.max(touchStartScrollTopRef.current, 0) + SCROLL_TOP_EPSILON) scrolledThisTouchRef.current = true
    // 触れている指で中身が動いた（スクロール・バウンス）。離したとき、この指で入ったフォーカスを外す（fingerMovedRef）。
    // 指で中身を引いている間（onScrollBeginDrag〜onScrollEndDrag）だけ数える（キーボードの出入り・プログラムからのスクロールは数えない）
    if (bodyTouchRef.current.alive && nativePullRef.current.dragging && Math.abs(y - touchStartScrollTopRef.current) > SCROLL_TOP_EPSILON) {
      fingerMovedRef.current.scroll = true
    }
    pan.bounce.scroll(y)
    // 中身が一番上に戻って止まった・一番上から離れた（ドラッグと慣性の途中は決め直さない）
    refreshScrollLock()
  }
  const handleContentScrollRef = useLatestRef(handleContentScroll)
  // The listener reads the ref only from scroll events (same boundary as the
  // PanResponder callbacks above), never during render.
  // eslint-disable-next-line react-hooks/refs
  const [onContentScroll] = useState(() =>
    Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
      useNativeDriver: true,
      listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => handleContentScrollRef.current(e),
    }),
  )

  // overlay opacity：translateY に追従（フル=濃く、閉=透明）
  const overlayOpacity = useMemo(
    () =>
      translateY.interpolate({
        inputRange: [0, panelH],
        outputRange: [0.4, 0],
        extrapolate: "clamp",
      }),
    [translateY, panelH],
  )
  // 視差効果を減らす設定の入場フェード中は、背景の暗さもパネルと一緒にフェードさせる
  const fadedOverlayOpacity = useMemo(() => Animated.multiply(overlayOpacity, fade), [overlayOpacity, fade])
  const fadeEntry = reduceMotion && !entryFaded
  // footer の縦のずれ：段の間（一番下の段〜一番上の段、その上の端の抵抗）では 0（作業領域の下端に固定）。
  // パネルが一番下の段より下にあるとき（入場・閉じる・閉じられないシートの端の抵抗）だけ、パネルと 1:1 で下がる。
  // 以前は閉じる途中もパネルだけが下がり、footer が不透明のまま画面の下に残っていた（#1001）。
  // パネルと同じ translateY から写すので、native driver のまま同じフレームで動く
  const minSnapTranslateY = snapToTranslateY(minSnap, { maxSnap, H })
  const footerTranslateY = useMemo(
    () =>
      translateY.interpolate({
        inputRange: [minSnapTranslateY, minSnapTranslateY + 1],
        outputRange: [0, 1],
        extrapolateLeft: "clamp",
        extrapolateRight: "extend",
      }),
    [translateY, minSnapTranslateY],
  )

  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      onShow={handleModalShow}
      onDismiss={transition.handleDismiss}
      onRequestClose={onClose}
    >
      {/*
        読み上げ中に閉じる操作は VoiceOver の「戻る」ジェスチャ（onAccessibilityEscape）で受ける（#999。通常版と同じ）。
        UIKit は「戻る」をフォーカスのある要素から祖先へ順に送るので、scrim とパネル・footer の共通の祖先に置く
        （scrim は兄弟なので、scrim に付けてもパネル内のボタンからは届かない）。
        Android の戻る（Modal の onRequestClose）と同じく常に onClose を呼ぶ（dismissible は scrim タップだけに効く）。
        collapsable={false}: 色も枠も無いレイアウトだけの View はネイティブ側で平らにされ（View が作られず）、
        受け手がいなくなるおそれがあるので、確実に残す。
        pointerEvents="box-none": 自分は指を受けない（包む前と同じく、指は scrim・パネル・footer だけが受ける）。
      */}
      <View collapsable={false} pointerEvents="box-none" onAccessibilityEscape={onClose} style={{ flex: 1 }}>
        {/* scrim */}
        <Animated.View
          pointerEvents={open ? "auto" : "none"}
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            backgroundColor: theme.overlay.dark,
            opacity: fadeEntry ? fadedOverlayOpacity : overlayOpacity,
          }}
        >
          {/*
            accessible={false}: RN の Pressable は省略時 accessible=true で、iOS では名前も役割も無い要素になり、
            VoiceOver のスワイプ移動が中身の無い場所で止まる（#999）。目で見て使うときの「背景を押すと閉じる」は変わらない
          */}
          <Pressable onPress={dismissible ? onClose : () => {}} accessible={false} style={{ flex: 1 }} />
        </Animated.View>

        {/* iOS overlays the keyboard; Android Modal already uses adjustResize.
            This is the sole keyboard inset owner: footer must not add it again. */}
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "height" : undefined}
          enabled={Platform.OS === "ios"}
          pointerEvents="box-none"
          style={{ flex: 1 }}
        >
          <View
            pointerEvents="box-none"
            style={{ flex: 1 }}
            onLayout={(event) => {
              const height = event.nativeEvent.layout.height
              if (height <= 0) return
              setViewportHeight(height)
              if (!keyboardOpen) setFullViewportHeight((previous) => Math.max(previous ?? 0, height))
            }}
          >
            {/* panel：bottom anchor + 高さ固定 + transform で snap 位置。
                footer は外側にレイヤしてパネル translation の影響を受けない */}
            <Animated.View
              {...pan.body.panHandlers}
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                bottom: 0,
                height: visiblePanelHeight,
                backgroundColor: surfaceColor ?? theme.surface.primary,
                borderTopLeftRadius: scales.borderRadius["2xl"],
                borderTopRightRadius: scales.borderRadius["2xl"],
                opacity: fadeEntry ? fade : 1,
                transform: [{ translateY: keyboardReducedViewport ? 0 : translateY }],
              }}
            >
              {/* 裾: 一番上の段より上へ引いた（端の抵抗）・投げて少し行き過ぎたときに、パネルの下に
                  画面の下端との隙間を見せない。パネルと同じ地で、パネルの下へ伸ばす（Web の Sheet と同じ） */}
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: "100%",
                  height: Math.round(H / 2),
                  backgroundColor: surfaceColor ?? theme.surface.primary,
                }}
              />
              <View
                {...pan.handle.panHandlers}
                style={{
                  minHeight: scales.touchTargets.iconButton.min,
                  paddingHorizontal: scales.spacing.scale[4],
                  // 最大 snap が画面いっぱいに近いとき、パネル上端が safe-area に
                  // 食い込む分だけハンドル／タイトルを下げる（届かないときは 0）。
                  paddingTop: scales.spacing.scale[3] + safeAreaTopInset,
                }}
              >
                <View
                  style={{
                    width: 40,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: theme.border["medium-emphasis"],
                    alignSelf: "center",
                    marginBottom: scales.spacing.scale[2],
                  }}
                />
                {title && (
                  <RNText
                    style={[
                      resolveTypo("heading.md"),
                      { color: theme.text["high-emphasis"], marginBottom: scales.spacing.scale[2] },
                    ]}
                  >
                    {title}
                  </RNText>
                )}
              </View>
              <Animated.ScrollView
                ref={scrollRef}
                onFocus={revealFocusedInput}
                scrollEnabled={!bodyDragging && !contentScrollLocked}
                onLayout={(e) => {
                  scrollViewportHRef.current = e.nativeEvent.layout.height
                }}
                onContentSizeChange={(_w, h) => {
                  scrollContentHRef.current = h
                  // 確認用（setSheetReleaseDebug の contentOffsetOnOpen）: 中身が一番上でない状態で開く。登録が無ければ 0 で何もしない
                  const debugOffset = sheetDebugContentOffsetOnOpen()
                  if (debugOffset > 0 && !debugOffsetAppliedRef.current && h > 0) {
                    debugOffsetAppliedRef.current = true
                    scrollRef.current?.scrollTo({ y: debugOffset, animated: false })
                  }
                }}
                style={{ flex: 1 }}
                contentContainerStyle={{
                  paddingHorizontal: scales.spacing.scale[4],
                  // footer 実測高 + 60px の余白を空け、コンテンツ末尾が footer に
                  // 重ならない・ぶつからないようにする。
                  paddingBottom: footer ? footerH + FOOTER_GAP : scales.spacing.scale[4],
                }}
                onScroll={onContentScroll}
                onScrollBeginDrag={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                  // 新しいドラッグが始まった: 前の慣性は止まっている（onMomentumScrollEnd が来ないことがある）
                  momentumRef.current = false
                  pan.bounce.beginDrag(e.nativeEvent.contentOffset.y)
                }}
                onScrollEndDrag={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                  const velocityY = e.nativeEvent.velocity?.y ?? NaN
                  pan.bounce.endDrag(e.nativeEvent.contentOffset.y, velocityY)
                  // ゆっくり離した（慣性が続かない）ならその場で、速く離したら慣性が終わってから中身のスクロールを止めるか決め直す。
                  // 慣性が始まらなかったときの保険で、少し後にも決め直す
                  if (!(Math.abs(velocityY) >= LOCK_SETTLE_VELOCITY)) refreshScrollLock()
                  else {
                    clearTimeout(lockSettleTimerRef.current)
                    lockSettleTimerRef.current = setTimeout(() => {
                      if (!momentumRef.current) refreshScrollLock()
                    }, LOCK_SETTLE_FALLBACK_DELAY)
                  }
                }}
                onMomentumScrollBegin={() => {
                  momentumRef.current = true
                  clearTimeout(lockSettleTimerRef.current)
                }}
                onMomentumScrollEnd={() => {
                  momentumRef.current = false
                  refreshScrollLock()
                }}
                scrollEventThrottle={16}
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets={false}
              >
                {/* バウンスでシートを動かしている間だけ、中身のバウンスを打ち消す（contentCounterY） */}
                <Animated.View style={{ transform: [{ translateY: contentCounterY }] }}>{children}</Animated.View>
              </Animated.ScrollView>
            </Animated.View>

            {/* footer：段の間の移動ではパネルの translation 影響を受けない独立レイヤ。
                keyboard 回避済みの作業領域下端に固定。高さを onLayout で測って ScrollView に伝える。
                一番下の段より下（入場・閉じる）ではパネルと一緒に下がり、入場フェードもパネルと同じ（#1001） */}
            {footer && (
              <Animated.View
                pointerEvents="box-none"
                onLayout={(e) => setFooterH(e.nativeEvent.layout.height)}
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  paddingHorizontal: scales.spacing.scale[4],
                  paddingTop: scales.spacing.scale[3],
                  paddingBottom: scales.spacing.scale[4],
                  borderTopWidth: 1,
                  borderTopColor: theme.border["low-emphasis"],
                  backgroundColor: surfaceColor ?? theme.surface.primary,
                  opacity: fadeEntry ? fade : 1,
                  transform: [{ translateY: keyboardReducedViewport ? 0 : footerTranslateY }],
                }}
              >
                {footer}
              </Animated.View>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
      {/* 開いている間の通知をこの Modal の最前面に描く（issue #820） */}
      <ToastOutlet active={open} />
      {/* 実機確認アプリの -debugSheet（離したときの判断の表示）。登録が無ければ何も描かない */}
      {renderSheetReleaseDebugOverlay()}
    </Modal>
  )
}
