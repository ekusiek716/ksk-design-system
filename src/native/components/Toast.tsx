import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { AccessibilityInfo, Animated, Easing, PanResponder, View, Text as RNText, Pressable } from "react-native"
import { scales as tokenScales } from "../../tokens/native"
import { createVelocityTracker, decelerationRates, projectPosition, rubberBand } from "../../lib/motion"
import { rubberBandInverse } from "../../lib/motion/rubber-band"
import { useLatestRef } from "../../lib/use-latest-ref"
import { usePresenceList } from "../../lib/use-presence-list"
import { useHaptic } from "./Haptics"
import { useReduceMotionState } from "./use-reduce-motion"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { createToastOutletId, useToastOutletRegistration, useTopToastOutlet } from "../toast-outlet-stack"
import { flattenSurface } from "../flatten-surface"

/**
 * Toast (native) — 正本: src/components/ui/toast.tsx（Web 版）。
 *
 * Web 版との対応:
 *  - Web の `variant`（default/success/caution/warning/info）に native の `tone` を対応させる。
 *    既存 native tone は info/success/warning/caution の4種だったため、本追加で `default` を足し
 *    Web と同じ5種に揃えた。
 *  - Web の fire-and-forget `toast()` / `toast.success()` 等の module-level API に対応する native
 *    版として `toast` を追加。Provider（`ToastProvider`）は引き続き必須の設計を維持しつつ、
 *    Provider がマウントされていない状態で `toast()` 系が呼ばれても throw させず、
 *    no-op + console.warn に倒す（アプリ側の実装漏れでクラッシュしないようにするため）。
 *  - Web の `action`（label + onClick）に対応する `action`（label + onPress）を ToastItem/
 *    ToastOptions に追加。
 *
 * 後方互換: 既存の `useToast()` / `ToastProvider` / `ToastItem` の props はそのまま動作する
 * （tone に "default" を渡せるようになった以外、破壊的変更なし）。
 */
export type ToastTone = "default" | "info" | "success" | "warning" | "caution"

export interface ToastAction {
  /** ボタンに表示するラベル */
  label: string
  /** 押下時のコールバック。toast は自動で dismiss されない（必要なら自前で dismiss(id) を呼ぶ）。 */
  onPress: () => void
}

export interface ToastItem {
  id: string
  title?: string
  description?: string
  tone?: ToastTone
  duration?: number
  /** オプショナルなアクションボタン。「元に戻す」「再試行」等の即時アクション用途。 */
  action?: ToastAction
}

interface ToastContextValue {
  show: (toast: Omit<ToastItem, "id">) => string
  dismiss: (id: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error("useToast は ToastProvider の内側で使ってください")
  return ctx
}

/**
 * 通知の本文（タイトル + 説明）を 1 回だけ読ませる。
 *
 * 通知の View は accessibilityRole="alert" だが、RN の iOS は alert を UIAccessibilityTraitNone、
 * Android は roleDescription にしか写さず、新しく出た View を自動では読まない。Web 版の
 * aria-live="polite" 領域と同じく、出した時点でここから読ませる（描き先が変わって View が
 * 付け直されても読み直さないよう、ToastView ではなく Provider の show から呼ぶ）。
 * queue: true で、読み上げ中の音声（直前の通知・Sheet を閉じたときのフォーカス移動）を遮らずに
 * 順番待ちさせる（iOS。Android は通常の読み上げと同じ）。react-native-web には
 * announceForAccessibilityWithOptions が無いので、その場合は通常版に倒す（web では何もしない）。
 */
function announceToast(item: Omit<ToastItem, "id">) {
  const announcement = [item.title, item.description].filter(Boolean).join(" ")
  if (!announcement) return
  if (typeof AccessibilityInfo.announceForAccessibilityWithOptions === "function") {
    AccessibilityInfo.announceForAccessibilityWithOptions(announcement, { queue: true })
  } else {
    AccessibilityInfo.announceForAccessibility(announcement)
  }
}

let counter = 0
function nextId() {
  counter += 1
  return `toast-${counter}`
}

// =============================================================
// Provider 不在でも安全に呼べる fire-and-forget API 用の singleton store
// -------------------------------------------------------------
// Web 版は DOM に自前で portal をマウントできるが、native には相当する
// グローバルマウントポイントが無い。そのため `<ToastProvider>` は
// 引き続き必須（実際の描画は Provider が担う）。
// `toast()` は Provider が自己登録した show/dismiss 関数へ委譲し、
// Provider がまだマウントされていなければ throw せず
// no-op + console.warn（開発者のミス早期発見用）に倒す。
// =============================================================
interface RegisteredProvider {
  show: (toast: Omit<ToastItem, "id">) => string
  dismiss: (id: string) => void
}

let registeredProvider: RegisteredProvider | null = null

function registerProvider(p: RegisteredProvider | null) {
  registeredProvider = p
}

function showViaSingleton(title: string, options: ToastOptions = {}, tone?: ToastTone): string {
  if (!registeredProvider) {
    console.warn(
      "[ksk-ds native toast()] ToastProvider がマウントされていないため通知は表示されません。" +
        "アプリのルートに <ToastProvider> を配置してください。",
    )
    return ""
  }
  return registeredProvider.show({
    title,
    description: options.description,
    tone: tone ?? options.tone,
    duration: options.duration,
    action: options.action,
  })
}

export interface ToastOptions {
  description?: string
  tone?: ToastTone
  duration?: number
  action?: ToastAction
}

export interface ToastFn {
  (title: string, options?: ToastOptions): string
  success: (title: string, options?: ToastOptions) => string
  error: (title: string, options?: ToastOptions) => string
  info: (title: string, options?: ToastOptions) => string
  warning: (title: string, options?: ToastOptions) => string
  caution: (title: string, options?: ToastOptions) => string
  dismiss: (id: string) => void
}

/**
 * fire-and-forget API（native 版）。`<ToastProvider>` がマウント済みなら即座に表示する。
 * 未マウント時は throw せず no-op + console.warn（Web 版 toast() との対応）。
 *
 * @example
 * toast("保存しました")
 * toast.success("保存しました")
 * toast.caution("エラーが発生しました", { action: { label: "再試行", onPress: retry } })
 */
const toast = ((title: string, options?: ToastOptions) =>
  showViaSingleton(title, options)) as ToastFn
toast.success = (title, options) => showViaSingleton(title, options, "success")
toast.error = (title, options) => showViaSingleton(title, options, "caution")
toast.info = (title, options) => showViaSingleton(title, options, "info")
toast.warning = (title, options) => showViaSingleton(title, options, "warning")
toast.caution = (title, options) => showViaSingleton(title, options, "caution")
toast.dismiss = (id: string) => registeredProvider?.dismiss(id)

export { toast }

/**
 * 通知の描き方。
 * - `"auto"`（既定）: 開いている `ToastOutlet`（通知の出口）があれば、一番最後に開いた出口にだけ描く。
 *   出口が無ければ children の兄弟の absolute View（Provider 直下）に描く。
 * - `"inline"`: 出口を無視して、常に Provider 直下に描く（#820 以前の描き方）。RN の `<Modal>` を開いている間は
 *   その下に隠れる。Sheet の上に通知を重ねたくない画面向けの逃げ道。
 */
export type ToastPresentation = "auto" | "inline"

export interface ToastProviderProps {
  children: React.ReactNode
  /** 通知の描き方。既定は `"auto"`。詳細は {@link ToastProvider} を参照。 */
  presentation?: ToastPresentation
}

/** 出口と Provider 直下の描画に渡す、表示中の通知と閉じる関数（内部用）。 */
interface ToastRenderContextValue {
  items: ToastItem[]
  dismiss: (id: string) => void
  presentation: ToastPresentation
}

const ToastRenderContext = createContext<ToastRenderContextValue | null>(null)

/**
 * 通知の Provider。アプリのルートに 1 つ置く。
 *
 * ## Modal との前後関係（issue #820）
 * native の Sheet / Dialog / Popover は RN の `<Modal>`（iOS は別の view controller、Android は別のウィンドウ）で、
 * アプリ本体の View に `zIndex` を付けても前に出られない。また iOS の RN は、すでに Sheet を present している
 * 画面の上に、ルート直下の兄弟の `<Modal>` をもう 1 枚 present できない（UIKit が拒否して何も出ない）。
 *
 * そこで通知用の Modal は作らず、DS の Modal 系部品（Sheet / Dialog / AlertDialog / ConfirmDialog / Popover /
 * BottomSheetForm / ResponsiveDialog / CoachMarkOverlay / CelebrationDialog / Celebration の overlay /
 * ImageGallery のビューア）が、自分の `<Modal>` の中身の最前面に {@link ToastOutlet} を置いている。
 * 既定（`presentation="auto"`）では、開いている出口があれば一番最後に開いた出口にだけ通知を描き、
 * Provider 直下には描かない。出口が無ければ Provider 直下に描く。
 *
 * - 出口は `pointerEvents="box-none"` なので、通知以外の場所のタッチは下の Sheet / Dialog にそのまま届く。
 * - Android の戻るボタンは、これまでどおり一番上の Sheet / Dialog の `onRequestClose` に届く。
 * - 通知の表示中に Sheet が閉じたら、通知は消えずに Provider 直下（または 1 つ下の出口）へ移る。
 *   表示時間のタイマーと `action` は Provider が持つので、描き先が変わっても途切れない
 *   （描き先が変わると入場アニメはもう一度流れる）。
 * - 通知の `action`（「再試行」など）と閉じるボタンは出口の中にあるので、Sheet を開いたままでも押せる。
 *
 * consumer が自前で RN の `<Modal>` を描く場合は、その中身の最後に `<ToastOutlet />` を置くと、
 * 開いている間の通知がその Modal の前面に出る。
 */
export function ToastProvider({ children, presentation = "auto" }: ToastProviderProps) {
  const [items, setItems] = useState<ToastItem[]>([])
  const topOutlet = useTopToastOutlet()

  const dismiss = useCallback((id: string) => {
    setItems((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const show = useCallback(
    (toastItem: Omit<ToastItem, "id">) => {
      const id = nextId()
      setItems((prev) => [...prev, { ...toastItem, id }])
      announceToast(toastItem)
      const duration = toastItem.duration ?? 3000
      if (duration > 0) setTimeout(() => dismiss(id), duration)
      return id
    },
    [dismiss],
  )

  // fire-and-forget API (`toast()`) が委譲できるよう、マウント中のみ自己登録する。
  useEffect(() => {
    registerProvider({ show, dismiss })
    return () => registerProvider(null)
  }, [show, dismiss])

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss])
  const renderValue = useMemo(() => ({ items, dismiss, presentation }), [items, dismiss, presentation])
  const renderInline = presentation === "inline" || topOutlet === null

  return (
    <ToastContext.Provider value={api}>
      <ToastRenderContext.Provider value={renderValue}>
        {children}
        {renderInline ? <ToastStack items={items} dismiss={dismiss} /> : null}
      </ToastRenderContext.Provider>
    </ToastContext.Provider>
  )
}

export interface ToastOutletProps {
  /**
   * この出口を使うか。置き場所の Modal の `visible` と同じ値を渡す（既定 true）。
   * RN の Modal は閉じるアニメの間など `visible=false` でも中身を描き続けることがあり、
   * その間に通知を閉じかけの Modal へ描かないようにするため。
   */
  active?: boolean
}

/**
 * 通知の出口。RN の `<Modal>` の中身の**最後**（最前面）に置くと、その Modal を開いている間の通知が
 * Modal の前面に描かれる（issue #820）。DS の Sheet / Dialog / Popover などは内部で置いているので、
 * consumer が置く必要があるのは自前で描く RN `<Modal>` の中だけ。
 *
 * - 画面全体を覆う absolute の View だが `pointerEvents="box-none"` で、通知以外の場所のタッチは下へ届く。
 * - 出口が複数マウントされていれば、一番最後に開いた出口にだけ描く（入れ子の Modal の一番上）。
 * - 表示中の通知が無いとき・`ToastProvider` の外に置いたとき・Provider が `presentation="inline"` のときは何も描かない。
 *
 * @example
 * <Modal visible={open} transparent onRequestClose={close}>
 *   <MyPanel />
 *   <ToastOutlet active={open} />
 * </Modal>
 */
export function ToastOutlet({ active = true }: ToastOutletProps = {}) {
  const ctx = useContext(ToastRenderContext)
  const [id] = useState(createToastOutletId)
  const enabled = active && ctx !== null && ctx.presentation === "auto"
  useToastOutletRegistration(id, enabled)
  const topOutlet = useTopToastOutlet()
  if (!ctx || !enabled || topOutlet !== id) return null
  // 0 件でも ToastStack は残す（最後の 1 件の退場の動きを途中で切らないため。0 件なら何も描かない）
  return <ToastStack items={ctx.items} dismiss={ctx.dismiss} fill />
}

function ToastStack({
  items,
  dismiss,
  fill = false,
}: {
  items: ToastItem[]
  dismiss: (id: string) => void
  /** 出口（Modal の中）用: 画面全体を覆う box-none の View で包む */
  fill?: boolean
}) {
  const { scales } = useTheme()
  // 消えた通知は、上へ帰る動きが終わるまで描き続ける
  const [entries, removeEntry] = usePresenceList(items)
  if (entries.length === 0) return null
  const stack = (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute",
        top: scales.spacing.scale[10],
        left: 0,
        right: 0,
        alignItems: "center",
        gap: scales.spacing.scale[2],
        zIndex: 9999,
      }}
    >
      {entries.map(({ item, leaving }) => (
        <ToastView
          key={item.id}
          toast={item}
          leaving={leaving}
          onDismiss={() => dismiss(item.id)}
          onExited={() => removeEntry(item.id)}
        />
      ))}
    </View>
  )
  if (!fill) return stack
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}>
      {stack}
    </View>
  )
}

/** 払って消すと判定する、予測した着地の位置（通知の高さに対する比率） */
const TOAST_DISMISS_RATIO = 0.5
/** 払う操作とみなす縦の移動量（px） */
const TOAST_DRAG_THRESHOLD = 8
/** 入場の動きの始まりの位置（上から下りてくる） */
const TOAST_ENTER_OFFSET = -20
/** Animated.spring の止まる判定（px・px/秒）。土台の createSpringAnimator の既定と同じ */
const SPRING_REST = { restDisplacementThreshold: 0.5, restSpeedThreshold: 5 }
const standardSpring = tokenScales.motion.spring.standard
/** 標準のイージング。読み込み時には作らず、最初に使うときに 1 回だけ作る（Easing を持たない react-native のモックでも読み込めるように） */
let cachedEasingStandard: ((t: number) => number) | null = null
function easingStandard(): (t: number) => number {
  cachedEasingStandard ??= Easing.bezier(...(tokenScales.motion.easing.standard as [number, number, number, number]))
  return cachedEasingStandard
}

/**
 * 1 件の通知。
 *
 * 動き（docs/motion-feel.md）:
 * - 上から下りてくる（位置はばね standard、濃さは `scales.motion.duration.base`）。
 * - 入ってきた向き（上）へ払って消せる。掴んでいる間は指に 1:1、下へは端の抵抗で粘る。
 *   離した瞬間の速度から勢いのまま止まる位置を予測し、通知の高さの半分を越えるなら消す
 *   （短く速く払っても消える）。越えなければ、その速度を初速にしたばねで戻る。
 * - 消える動き（払った・× ・時間切れ・dismiss）は、入ってきた向き（上）へ帰りながら薄くなる
 *   （濃さは位置に連動）。払って消したときに触覚（"light"）を出す。
 * - 視差効果を減らす設定のときは、位置は動かさず `scales.motion.duration.crossfade` のフェードで出し入れする。
 */
function ToastView({
  toast: item,
  leaving,
  onDismiss,
  onExited,
}: {
  toast: ToastItem
  leaving: boolean
  onDismiss: () => void
  onExited: () => void
}) {
  const { theme, scales } = useTheme()
  const haptic = useHaptic()
  const { reduceMotion } = useReduceMotionState()
  const [opacity] = useState(() => new Animated.Value(0))
  const [translate] = useState(() => new Animated.Value(TOAST_ENTER_OFFSET))
  const [tracker] = useState(() => createVelocityTracker())
  // 高さ（onLayout）。払う距離・消える位置・位置に連動した濃さに使う
  const [height, setHeight] = useState<number | null>(null)
  const heightRef = useLatestRef(height)
  const reduceMotionRef = useLatestRef(reduceMotion)
  const hapticRef = useLatestRef(haptic)
  const onDismissRef = useLatestRef(onDismiss)
  const onExitedRef = useLatestRef(onExited)
  const leavingRef = useLatestRef(leaving)
  const positionRef = useRef(TOAST_ENTER_OFFSET)
  const swipedOutRef = useRef(false)
  const exitedRef = useRef(false)
  const dragRef = useRef<{ active: boolean; start: number | null; grantDy: number }>({ active: false, start: null, grantDy: 0 })

  const finishExit = () => {
    if (exitedRef.current) return
    exitedRef.current = true
    onExitedRef.current()
  }
  const finishExitRef = useLatestRef(finishExit)

  /** 上（入ってきた向き）へ帰りながら薄くなる。速度は px/秒（上が負） */
  const exit = (velocity: number) => {
    const h = heightRef.current
    // 高さが分からない（まだ描かれていない）なら、見せる動きが無いのですぐ外す
    if (h === null) {
      translate.stopAnimation()
      finishExitRef.current()
      return
    }
    if (reduceMotionRef.current) {
      Animated.timing(opacity, {
        toValue: 0,
        duration: tokenScales.motion.duration.crossfade,
        easing: easingStandard(),
        useNativeDriver: true,
      }).start(() => finishExitRef.current())
      return
    }
    positionRef.current = -h
    Animated.spring(translate, {
      toValue: -h,
      velocity: Math.min(0, velocity),
      stiffness: standardSpring.stiffness,
      damping: standardSpring.damping,
      mass: standardSpring.mass,
      ...SPRING_REST,
      useNativeDriver: true,
    }).start(() => finishExitRef.current())
  }
  const exitRef = useLatestRef(exit)

  /** 元の位置へ戻す（視差効果を減らす設定ならその場へ置く） */
  const settleBack = (velocity: number) => {
    positionRef.current = 0
    if (reduceMotionRef.current) {
      translate.stopAnimation()
      translate.setValue(0)
      return
    }
    Animated.spring(translate, {
      toValue: 0,
      velocity,
      stiffness: standardSpring.stiffness,
      damping: standardSpring.damping,
      mass: standardSpring.mass,
      ...SPRING_REST,
      useNativeDriver: true,
    }).start()
  }
  const settleBackRef = useLatestRef(settleBack)

  // 入場: 濃さは base の時間、位置はばね。視差効果を減らす設定が分かったら位置の動きは止めてその場へ置く
  useEffect(() => {
    Animated.timing(opacity, {
      toValue: 1,
      duration: tokenScales.motion.duration.base,
      easing: easingStandard(),
      useNativeDriver: true,
    }).start()
    positionRef.current = 0
    Animated.spring(translate, {
      toValue: 0,
      stiffness: standardSpring.stiffness,
      damping: standardSpring.damping,
      mass: standardSpring.mass,
      ...SPRING_REST,
      useNativeDriver: true,
    }).start()
  }, [opacity, translate])
  useEffect(() => {
    if (!reduceMotion || leavingRef.current || dragRef.current.active) return
    translate.stopAnimation()
    translate.setValue(0)
    positionRef.current = 0
  }, [reduceMotion, translate, leavingRef])

  // 一覧から消えた（× ・時間切れ・dismiss）: 入ってきた向きへ帰す。払って消したときは動きが続いているので何もしない。
  // 払っている最中なら、離したときに消す
  useEffect(() => {
    if (!leaving) return
    // 消える動きが一覧から外れる前に終わっていた（払ってすぐ止まった等）なら、ここで外す
    if (exitedRef.current) {
      onExitedRef.current()
      return
    }
    if (swipedOutRef.current || dragRef.current.active) return
    exitRef.current(0)
  }, [leaving, exitRef, onExitedRef])

  // ref を読むのはドラッグのイベントの中だけ（描画中には読まない）。SwipeRow.tsx と同じ理由で止める。
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        !swipedOutRef.current && Math.abs(g.dy) > TOAST_DRAG_THRESHOLD && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderGrant: (e, g) => {
        const drag = { active: true, start: null as number | null, grantDy: g.dy }
        dragRef.current = drag
        tracker.reset()
        tracker.add(g.dy, e?.nativeEvent?.timestamp ?? Date.now())
        // 戻る途中・入場の途中でも、見えている位置から付いてくる（native driver の値は非同期で届く）
        translate.stopAnimation((value) => {
          if (dragRef.current !== drag) return
          // 下へ粘っている位置で掴んだら、抵抗を掛ける前の位置を起点にする（もう一度抵抗が掛かって跳ばないように）
          drag.start = value > 0 ? rubberBandInverse(value, heightRef.current ?? 64) : value
        })
      },
      onPanResponderMove: (e, g) => {
        tracker.add(g.dy, e?.nativeEvent?.timestamp ?? Date.now())
        const drag = dragRef.current
        if (drag.start === null) return
        const raw = drag.start + g.dy - drag.grantDy
        const h = heightRef.current ?? 64
        // 上（入ってきた向き）は指に 1:1、下は端の抵抗で粘る
        const next = raw <= 0 ? raw : rubberBand(raw, h)
        positionRef.current = next
        translate.setValue(next)
      },
      onPanResponderRelease: (e) => {
        dragRef.current = { active: false, start: null, grantDy: 0 }
        const h = heightRef.current ?? 64
        const velocity = tracker.velocity(e?.nativeEvent?.timestamp ?? Date.now())
        const projected = projectPosition(positionRef.current, velocity, decelerationRates.fast)
        if (projected < -h * TOAST_DISMISS_RATIO) {
          swipedOutRef.current = true
          hapticRef.current("light")
          exitRef.current(velocity)
          if (!leavingRef.current) onDismissRef.current()
          return
        }
        // 払っている間に時間切れ等で消えていたら、ここで帰す
        if (leavingRef.current) {
          exitRef.current(velocity)
          return
        }
        settleBackRef.current(velocity)
      },
      onPanResponderTerminate: () => {
        dragRef.current = { active: false, start: null, grantDy: 0 }
        if (leavingRef.current) exitRef.current(0)
        else settleBackRef.current(0)
      },
    }),
  )

  // 位置に連動した濃さ: 上へ高さ 1 枚ぶん動いたら 0
  const linkedOpacity = useMemo(
    () =>
      height === null
        ? opacity
        : Animated.multiply(
            opacity,
            translate.interpolate({ inputRange: [-height, 0], outputRange: [0, 1], extrapolate: "clamp" }),
          ),
    [height, opacity, translate],
  )

  const onPrimary = (c: string) => flattenSurface(c, theme.surface.primary)
  const palette = {
    default: { bg: theme.surface.primary, fg: theme.text["high-emphasis"] },
    info: { bg: onPrimary(theme.surface.info), fg: theme.text.info },
    success: { bg: onPrimary(theme.surface.success), fg: theme.text.success },
    warning: { bg: onPrimary(theme.surface.warning), fg: theme.text.warning },
    caution: { bg: onPrimary(theme.surface.caution), fg: theme.text.caution },
  }[item.tone ?? "default"]

  return (
    <Animated.View
      accessibilityRole="alert"
      // 消えていく間は押せない・読ませない
      pointerEvents={leaving ? "none" : "auto"}
      accessibilityElementsHidden={leaving || undefined}
      importantForAccessibility={leaving ? "no-hide-descendants" : undefined}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      {...responder.panHandlers}
      style={{
        opacity: linkedOpacity,
        transform: [{ translateY: translate }],
        backgroundColor: palette.bg,
        borderRadius: scales.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.border["low-emphasis"],
        paddingHorizontal: scales.spacing.scale[4],
        paddingVertical: scales.spacing.scale[3],
        marginHorizontal: scales.spacing.scale[4],
        shadowColor: theme.overlay.dark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.18,
        shadowRadius: 12,
        elevation: 6,
        flexDirection: "row",
        alignItems: "center",
        gap: scales.spacing.scale[3],
        maxWidth: 480,
      }}
    >
      <View style={{ flex: 1 }}>
        {item.title && (
          <RNText style={[resolveTypo("label.md"), { color: palette.fg }]}>{item.title}</RNText>
        )}
        {item.description && (
          <RNText style={[resolveTypo("body.sm"), { color: palette.fg }]}>
            {item.description}
          </RNText>
        )}
      </View>
      {item.action && (
        <Pressable onPress={item.action.onPress} hitSlop={8} accessibilityRole="button">
          <RNText style={[resolveTypo("label.sm"), { color: palette.fg, textDecorationLine: "underline" }]}>
            {item.action.label}
          </RNText>
        </Pressable>
      )}
      <Pressable onPress={onDismiss} hitSlop={8} accessibilityLabel="閉じる" accessibilityRole="button">
        <RNText style={[resolveTypo("label.sm"), { color: palette.fg }]}>×</RNText>
      </Pressable>
    </Animated.View>
  )
}
