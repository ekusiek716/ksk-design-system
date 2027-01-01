import {
  captureOpener,
  restoreOpenerFocus,
  takeOpener,
  useOpenerSnapshot,
  type OpenerSnapshot,
} from "@/lib/focus-restore"
import { guardEscapeDuringIme } from "@/lib/ime"
import * as React from "react"
import { Dialog as DialogPrimitive } from "radix-ui"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { usePortalContainer } from "./portal-container"
import { DescribedByLinker, useDescribedByLink } from "@/lib/described-by"
import { useComposedRef } from "@/lib/compose-ref"
import { SheetKeyboardLiftedContext } from "@/lib/sheet-keyboard-lifted"
import {
  createVelocityTracker,
  decelerationRates,
  pickSnapPoint,
  projectPosition,
  rubberBandClamp,
  springPresets,
} from "@/lib/motion"
import { SNAP_FLICK_VELOCITY } from "@/lib/motion/projection"
import { rubberBandClampInverse } from "@/lib/motion/rubber-band"
import { useHaptic } from "@/lib/haptics"
import { useSheetMotion } from "@/lib/sheet-motion"
import { useLatestRef } from "@/lib/use-latest-ref"
import { computeVisualViewportKeyboardState } from "@/lib/use-visual-viewport-keyboard-inset"
import {
  ModalStackRegistrar,
  ModalityProvider,
  modalContentZ,
  modalOverlayZ,
  useModality,
} from "@/lib/modal-stack"
import {
  OverlayTitleSlotProvider,
  useRegisterOverlayTitle,
  TitleSurfaceScaleProvider,
  useTitleTypoClass,
  type TitleLevel,
} from "../../lib/title-level"

type LayerAutoFocusTarget = "first-input" | "title" | React.RefObject<HTMLElement | null> | false

function getFocusableTarget(container: HTMLElement, target: LayerAutoFocusTarget, titleSlot: string) {
  if (target === false) return null
  if (target === "title") {
    return container.querySelector<HTMLElement>(`[data-slot="${titleSlot}"]`)
  }
  if (target === "first-input") {
    return container.querySelector<HTMLElement>(
      [
        "input:not([disabled])",
        "textarea:not([disabled])",
        "select:not([disabled])",
        "button:not([disabled])",
        "[href]",
        "[tabindex]:not([tabindex='-1'])",
      ].join(", ")
    )
  }
  return target.current
}

function focusLayerTarget(container: HTMLElement | null, target: LayerAutoFocusTarget | undefined, titleSlot: string) {
  if (!container || target == null) return
  const el = getFocusableTarget(container, target, titleSlot)
  if (!el) return
  if (el.tabIndex < 0 && target === "title") {
    el.tabIndex = -1
  }
  el.focus()
}

// ============================================================================
// Snap points context
// ----------------------------------------------------------------------------
// When `snapPoints` is provided to <Sheet>, descendant <SheetContent
// side="bottom"> renders in "snap mode": the sheet height is fixed to the
// largest snap, and translateY is computed from the active snap. Drag on the
// indicator moves the sheet, release snaps to the point nearest to where the
// momentum would carry it (a quick flick reaches the next snap). Dragging /
// flicking below half the smallest snap (with dismissible) closes the sheet.
//
// Snap points are accepted as numbers (viewport ratio 0..1) for now; string
// values like "450px" are accepted but treated as their parsed ratio against
// window.innerHeight.
// ============================================================================

type SnapPoint = number | string

interface SheetSnapContextValue {
  snapPoints: SnapPoint[]
  /** normalized snap ratios (0..1) parallel to `snapPoints` */
  snapRatios: number[]
  activeSnapPoint: SnapPoint | null
  setActiveSnapPoint: (s: SnapPoint | null) => void
  /**
   * ドラッグ中の途中の比率を、consumer の setActiveSnapPoint にだけ知らせる（従来どおり）。
   * Sheet 自身の state は離したときの段でだけ更新する（指が動くたびに描き直さない）。
   */
  notifySnapDrag: (ratio: number) => void
  dismissible: boolean
  fadeFromIndex: number
  /** When false, render no backdrop overlay (push-up / inline mode). */
  overlay: boolean
  close: () => void
}

const SheetSnapContext = React.createContext<SheetSnapContextValue | null>(null)

// Always-on context provided by <Sheet> so descendant content can request a
// close without rendering a hidden <DialogPrimitive.Close>. Used by snap-mode
// drag-dismiss and by non-snap `swipeToClose`.
interface SheetRootContextValue {
  close: () => void
  /**
   * #789: Sheet が今開いているか（effect で同期する ref。再レンダーを起こさないため state にしない）。
   * Content の変種の付け替えで発火した onCloseAutoFocus と、実際に閉じたときのものを見分ける。
   */
  openRef: React.RefObject<boolean>
  /**
   * #789（レビュー指摘）: いまマウントされている SheetContent の数。変種の付け替えでは
   * 外側の SheetContent は残り内側の分岐だけが入れ替わるため、1 以上のまま変わらない。
   * 0 なら SheetContent ごと外された（Sheet ごとの破棄を含む）ので、閉じたときと同じく opener へ戻す。
   */
  contentCountRef: React.RefObject<number>
  /**
   * 開く直前にフォーカスがあった要素（opener）の記録。SheetContent ごとに持つと、開いたまま
   * consumer が SheetContent の key を変えて作り直したとき、新しい側に記録が無く閉じても戻せない。
   * 開閉の単位である Sheet 側に置いて、作り直しをまたいで引き継ぐ。
   */
  restoreFocusRef: React.RefObject<HTMLElement | null>
  /**
   * #1029: open が偽から真になった描画の時点のフォーカス。中の入力欄の autoFocus で
   * restoreFocusRef への記録が走らなかったときの戻り先に使う。
   */
  openerAtOpen: OpenerSnapshot
  /** いま開いているか。下シート・snap・swipeToClose は閉じる動きの間だけ Content を残すのに使う */
  open: boolean
  /** 開いた時刻（performance.now）。開いたまま Content が作り直されたときに入場を再生しないため */
  openedAtRef: React.RefObject<number | null>
}
const SheetRootContext = React.createContext<SheetRootContextValue | null>(null)

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

/** #789: SheetContent がマウントされている間、Sheet 側の数に 1 を足す。 */
function useSheetContentPresence(contentCountRef: React.RefObject<number> | undefined) {
  useIsomorphicLayoutEffect(() => {
    if (!contentCountRef) return
    contentCountRef.current += 1
    return () => {
      contentCountRef.current -= 1
    }
  }, [contentCountRef])
}

/**
 * #789（レビュー指摘）: Sheet 4 変種（通常 / snap / swipe 下 / swipe 横）共通の onCloseAutoFocus。
 *
 * SheetContent は snapPoints・swipeToClose・side の組み合わせで別コンポーネントへ分岐する。
 * 開いたまま分岐が変わると古い側の FocusScope が破棄されて onCloseAutoFocus が発火するが、
 * Sheet は閉じていない。そのときは opener の記録を消さず、フォーカスも動かさない
 * （新しい側の FocusScope が既に中へフォーカスを入れており、Radix 既定のまま opener へ
 * 戻すと開いているシートの外へフォーカスを持ち出してしまう）。記録を使い切るのは
 * Sheet が実際に閉じたとき（open が false）だけ。
 * Sheet の外（context なし）で使われた場合は従来どおり毎回使い切る。
 * Sheet ごと、または Content だけが open のまま外された場合も、付け替えではないので使い切る。
 *
 * consumer の onCloseAutoFocus は付け替えのときも呼ばれる（Radix の FocusScope が発火するため）。
 */
function handleSheetCloseAutoFocus(
  event: Event,
  {
    restoreFocusRef,
    sheetRoot,
    restoreFocusOnClose,
    onCloseAutoFocus,
  }: {
    restoreFocusRef: React.RefObject<HTMLElement | null> | undefined
    sheetRoot: SheetRootContextValue | null
    restoreFocusOnClose: boolean
    onCloseAutoFocus: ((event: Event) => void) | undefined
  }
) {
  if (sheetRoot?.openRef.current && sheetRoot.contentCountRef.current > 0) {
    onCloseAutoFocus?.(event)
    if (!event.defaultPrevented) event.preventDefault()
    return
  }
  // #1029: 中の入力欄の autoFocus で記録が無いときは、Sheet が開いた瞬間に控えた要素へ戻す。
  const opener = takeOpener(restoreFocusRef, sheetRoot?.openerAtOpen)
  onCloseAutoFocus?.(event)
  if (event.defaultPrevented) return
  if (!restoreFocusOnClose) {
    event.preventDefault()
    return
  }
  restoreOpenerFocus(event, opener)
}

// ============================================================================
// Virtual keyboard handling (visualViewport)
// ----------------------------------------------------------------------------
// Bottom-anchored fixed sheets are positioned against the *layout* viewport,
// which on mobile does NOT shrink when the on-screen keyboard opens (the
// dvh/svh/lvh units don't account for the keyboard either). The keyboard then
// overlaps the sheet from the bottom and, for a sheet taller than the visible
// area, pushes its top edge (title / drag handle / top bar) out of view.
//
// We observe window.visualViewport — the region actually visible above the
// keyboard — and report:
//   - keyboardInset: px to lift the sheet's bottom edge above the keyboard
//                    (offset of the keyboard top from the layout bottom)
//   - visibleHeight: height of the visible region, to cap the sheet height so
//                    its top edge stays on-screen
// Both are inert (0 / null) when no keyboard is shown — on desktop, when the
// API is unavailable, or before any input is focused — so callers fall back to
// their default CSS (max-h-[90dvh], bottom-0). SSR-safe: the effect is a no-op
// on the server, where window is undefined.
//
// Pinch-zoom also shrinks visualViewport.height (Chromium keeps innerHeight), so
// the raw "innerHeight - height - offsetTop" misread a zoom as a keyboard
// (#1006: the sheet jumped up and shrank, behavior="hide" footers vanished).
// The math is shared with useVisualViewportKeyboardInset via
// computeVisualViewportKeyboardState (lib/use-visual-viewport-keyboard-inset.ts):
// while zoomed (visualViewport.scale > 1) a keyboard counts only when the
// zoom-cancelled height "innerHeight - height * scale" is left, which does not
// change while the zoomed view is panned. The lift / cap themselves keep the
// formula below, so a keyboard opened while zoomed still lifts the sheet to the
// bottom of the visible area.
// ============================================================================
interface VisualViewportInset {
  keyboardInset: number
  visibleHeight: number | null
}

function computeVisualViewportInset(
  layoutHeight: number,
  visualHeight: number,
  visualOffsetTop: number,
  scale = 1
): VisualViewportInset {
  // A sub-pixel inset counts as "no keyboard" (rounding / address-bar jitter).
  // While zoomed (`scale` > 1) a zoom alone is not a keyboard (#1006). At scale
  // 1 (or omitted) this is exactly the previous result.
  const { keyboardInset, visibleHeight } = computeVisualViewportKeyboardState(
    layoutHeight,
    visualHeight,
    visualOffsetTop,
    scale
  )
  return { keyboardInset, visibleHeight }
}

/**
 * Inline style that lifts a bottom-anchored sheet above the on-screen keyboard
 * and caps its height to the visible region (see {@link computeVisualViewportInset}).
 *
 * Mirrors the CSS fallback shipped in styles/sheet-keyboard.css (#150):
 *   - "bottom" (the lift) applies to every bottom sheet, snap mode included —
 *     lifting a snap sheet above the keyboard is always safe.
 *   - "maxHeight" (the cap) is skipped in snap mode (snapActive), because a
 *     snap sheet manages its own height via the active snap ratio; capping it
 *     here would fight that. This is the JS twin of the CSS
 *     :not([data-snap-active]) branch.
 *
 * Returns undefined when no keyboard is present (keyboardInset <= 0) so the
 * caller falls back to the variant default CSS (bottom-0 / max-h-[90dvh]).
 *
 * Exported for unit testing only — not part of the public package API.
 */
function resolveBottomSheetKeyboardStyle(
  keyboardInset: number,
  visibleHeight: number | null,
  snapActive: boolean,
  safeArea = false
): { bottom: number; maxHeight?: number | string } | undefined {
  if (keyboardInset <= 0) return undefined
  if (snapActive) return { bottom: keyboardInset }
  // #706: safeArea（SheetContent の既定 true）のときは上端の safe-area を引く。
  // 可視領域（visualViewport.height）はステータスバー / ダイナミックアイランドの
  // 裏まで含むので、そのまま上限にすると背の高いシートの見出しが時計の裏に潜る。
  // float 系（resolveFloatSheetKeyboardStyle）と同じく 0 で下限を切る。
  if (safeArea && visibleHeight != null) {
    return {
      bottom: keyboardInset,
      maxHeight: `max(0px, calc(${visibleHeight}px - var(--Safe-Area-Inset-Top, env(safe-area-inset-top, 0px))))`,
    }
  }
  return { bottom: keyboardInset, maxHeight: visibleHeight ?? undefined }
}

/**
 * float 系シート（`float` / `float-glass`）の外周マージン。
 * バリアントの `inset-x-3` / `bottom-3`（0.75rem = 12px）と同値。
 */
const FLOAT_SHEET_GAP_PX = 12

/**
 * float 系シートのキーボード追従スタイル（#337）。
 *
 * bottom 系と違い float は画面端に貼り付かず 12px の余白を持つため、
 *   - lift は「キーボード高さ + 下マージン」
 *   - 高さキャップは「可視領域 − 上下マージン − 上部セーフエリア」
 * になる。iOS ではキーボード表示時にページ全体が視覚シフトするため、
 * 背の高い float シートはこの補正が無いと上端が画面外へ抜ける。
 * belle-todo が globals.css で入れていた回避策と等価。
 *
 * キーボード非表示時は undefined を返し、バリアント既定の CSS
 * （bottom-3 / 高さ無制限）にフォールバックする。
 *
 * Exported for unit testing only — not part of the public package API.
 */
function resolveFloatSheetKeyboardStyle(
  keyboardInset: number,
  visibleHeight: number | null
): { bottom: number; maxHeight?: string } | undefined {
  if (keyboardInset <= 0) return undefined
  const bottom = keyboardInset + FLOAT_SHEET_GAP_PX
  if (visibleHeight == null) return { bottom }
  // 極端に背の高いキーボードでキャップが負にならないよう 0 で下限を切る
  // （負値だと「上端が抜ける」不具合を「中身が高さ 0 で消える」不具合に
  // すり替えるだけになる）。
  const cap = Math.max(0, visibleHeight - FLOAT_SHEET_GAP_PX * 2)
  return {
    bottom,
    maxHeight: `max(0px, calc(${cap}px - var(--Safe-Area-Inset-Top, env(safe-area-inset-top, 0px))))`,
  }
}

function useVisualViewportInset(): VisualViewportInset {
  const [inset, setInset] = React.useState<VisualViewportInset>({
    keyboardInset: 0,
    visibleHeight: null,
  })
  React.useEffect(() => {
    if (typeof window === "undefined") return
    const vv = window.visualViewport
    if (!vv) return
    const update = () =>
      setInset(
        computeVisualViewportInset(window.innerHeight, vv.height, vv.offsetTop, vv.scale ?? 1)
      )
    update()
    vv.addEventListener("resize", update)
    vv.addEventListener("scroll", update)
    return () => {
      vv.removeEventListener("resize", update)
      vv.removeEventListener("scroll", update)
    }
  }, [])
  return inset
}

/**
 * Pure decision for the full-surface swipe-to-close gesture, shared by the
 * touch and pointer paths in {@link SwipeToCloseBottomSheet}.
 *
 * Given the cumulative offset from the gesture's start (`dy`/`dx`) and whether
 * the touched scroll region is at its top (`atTop`), classify the gesture:
 *   - `null`   — below the 6px slop; intent is still ambiguous, keep waiting.
 *   - `"drag"` — a downward, vertical-dominant gesture starting at the top;
 *                drives the close-drag.
 *   - `"scroll"` — anything else (upward, horizontal, or not at the top); the
 *                content keeps its own scroll gesture.
 *
 * Exported for unit testing only — not part of the public package API.
 */
function decideSwipeGesture(dy: number, dx: number, atTop: boolean): "drag" | "scroll" | null {
  if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return null
  if (dy > 0 && dy > Math.abs(dx) && atTop) return "drag"
  return "scroll"
}

/**
 * snap のシートで、中身（本文）から始めた指をシートが受け取るか。iOS 標準のシート
 * （UISheetPresentationController・prefersScrollingExpandsWhenScrolledToEdge）と native の Sheet
 * （#988 / #989）と同じ決まり:
 *
 * - 6px の遊び幅の中は未確定（`null`）。
 * - 横向きが勝つ（|dx| >= |dy|）指は中身のもの（横スクロール・カルーセル）。
 * - 中身が一番上（`atTop`）なら、下向きはシート（どの段でも）。
 * - 中身が一番上で、一番上の段でない（`!atMaxSnap`）なら、上向きもシート（先に広がる）。
 *   中身が収まっていてスクロールしない（`!scrollable`）ときは、一番上の段でも上向きはシート（端の抵抗）。
 * - それ以外（一番上の段での上向き・中身がスクロールの途中）は中身のスクロール。
 *
 * Exported for unit testing only — not part of the public package API.
 */
function decideSnapBodyGesture(
  dy: number,
  dx: number,
  { atTop, atMaxSnap, scrollable }: { atTop: boolean; atMaxSnap: boolean; scrollable: boolean }
): "drag" | "scroll" | null {
  if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return null
  if (Math.abs(dx) >= Math.abs(dy)) return "scroll"
  if (!atTop) return "scroll"
  if (dy > 0) return "drag"
  return !atMaxSnap || !scrollable ? "drag" : "scroll"
}

/**
 * A single drag sample: vertical position (`y`, px) at a moment in time
 * (`t`, ms — any monotonic clock; `event.timeStamp` in practice).
 */
interface DragSample {
  y: number
  t: number
}

/** Trailing window (ms) used to measure the release "flick" velocity. */
const FLICK_VELOCITY_WINDOW_MS = 100
/**
 * Downward velocity (px/ms) at release that dismisses regardless of distance.
 * 0.5px/ms ≈ a brisk iOS flick; tuned to fire on intentional flicks while
 * ignoring slow drags that stop short of the distance threshold.
 */
const FLICK_VELOCITY_THRESHOLD = 0.5

/**
 * Velocity of the drag (px/ms, positive = downward) over the trailing
 * {@link FLICK_VELOCITY_WINDOW_MS} ending at `releaseT`.
 *
 * 現在のジェスチャはこの関数ではなく `createVelocityTracker`（src/lib/motion。直近 100ms の
 * 当てはめ・止めてから離したら 0）で速度を測る。単体テストの互換のために残している。
 *
 * Only samples within the window *before release* count, so a flick followed
 * by a pause-then-release reads ~0 (the finger was still at release) and does
 * not register as a flick. Returns 0 when there are fewer than two qualifying
 * samples or the time delta is non-positive.
 *
 * Exported for unit testing only — not part of the public package API.
 */
function computeFlickVelocity(
  samples: DragSample[],
  releaseT: number,
  windowMs: number = FLICK_VELOCITY_WINDOW_MS
): number {
  const recent = samples.filter((s) => releaseT - s.t <= windowMs)
  if (recent.length < 2) return 0
  const first = recent[0]
  const last = recent[recent.length - 1]
  const dt = last.t - first.t
  if (dt <= 0) return 0
  return (last.y - first.y) / dt
}

/**
 * Pure release decision for the swipe-to-close gesture: dismiss the sheet when
 * either the drag passed the distance threshold (>30% of the sheet height,
 * falling back to 200px when the height is unknown) OR the release was a fast
 * downward flick ({@link FLICK_VELOCITY_THRESHOLD}) — mirroring iOS sheets,
 * which close on a short fast flick even below the distance threshold.
 *
 * `velocity` is downward-positive px/ms (see {@link computeFlickVelocity}); the
 * flick branch also requires a net downward drag so an upward flick never
 * dismisses.
 *
 * 開く向き（上）へ速く弾いて離したときは、距離が 30% を超えていても閉じない。開く途中で掴んだ
 * シートは最初から 30% より下にいることがあり、そこから押し上げて離した指の意図は「開く」なので。
 *
 * Exported for unit testing only — not part of the public package API.
 */
function decideSwipeDismiss(
  dragY: number,
  sheetHeight: number,
  velocity: number
): boolean {
  const distanceThreshold = sheetHeight > 0 ? sheetHeight * 0.3 : 200
  if (velocity < -FLICK_VELOCITY_THRESHOLD) return false
  if (dragY > distanceThreshold) return true
  if (dragY > 0 && velocity > FLICK_VELOCITY_THRESHOLD) return true
  return false
}

/**
 * Project a raw pointer delta onto a side drawer's "close axis" so the shared
 * swipe helpers ({@link decideSwipeGesture}, {@link computeFlickVelocity},
 * {@link decideSwipeDismiss}) can drive a horizontal drawer the same way they
 * drive the bottom sheet.
 *
 * `primary` is the distance along the close direction (positive = toward the
 * anchored edge = closing): rightward for a `side="right"` drawer, leftward for
 * `side="left"`. `cross` is the perpendicular (vertical) delta — a large cross
 * means the user is scrolling the body, not closing the drawer.
 *
 * Exported for unit testing only — not part of the public package API.
 */
function projectCloseAxisDelta(
  dx: number,
  dy: number,
  side: "left" | "right"
): { primary: number; cross: number } {
  // right: closing moves right (+dx). left: closing moves left (−dx).
  return { primary: side === "right" ? dx : -dx, cross: dy }
}

/**
 * Signed CSS translateX (px) that moves a side drawer toward its anchored edge
 * by `primary` px of close-axis drag. Right drawers slide right (+), left
 * drawers slide left (−).
 *
 * Exported for unit testing only — not part of the public package API.
 */
function closeAxisTranslate(primary: number, side: "left" | "right"): number {
  return side === "right" ? primary : -primary
}

function snapToRatio(snap: SnapPoint): number {
  if (typeof snap === "number") return Math.min(1, Math.max(0, snap))
  // "450px" → 450 / window.innerHeight
  const px = parseFloat(snap)
  if (Number.isNaN(px)) return 0.9
  if (typeof window === "undefined") return 0.9
  return Math.min(1, Math.max(0, px / window.innerHeight))
}

interface SheetProps
  extends React.ComponentProps<typeof DialogPrimitive.Root> {
  snapPoints?: SnapPoint[]
  activeSnapPoint?: SnapPoint | null
  /**
   * 段が変わったときに呼ばれる。ハンドルのドラッグ中は途中の比率（snapPoints に無い値）も
   * 届く（動画を縮める push-up 等の追従用。6px 以上動かしてから）。離したときは snapPoints の
   * どれか（勢いのまま止まる位置に一番近い段）。非制御版で Sheet 自身の段が変わるのは離したとき。
   */
  setActiveSnapPoint?: (s: SnapPoint | null) => void
  /** index in `snapPoints` from which the backdrop overlay starts to fade in */
  fadeFromIndex?: number
  dismissible?: boolean
  /**
   * When false, the backdrop overlay is not rendered. Use for "push-up"
   * layouts where the sheet shares the viewport with other UI (e.g. a
   * video that resizes as the sheet expands).
   * Default: true.
   */
  overlay?: boolean
  children?: React.ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  modal?: boolean
}

function Sheet({
  snapPoints,
  activeSnapPoint: activeSnapPointProp,
  setActiveSnapPoint: setActiveSnapPointProp,
  fadeFromIndex,
  dismissible = true,
  overlay = true,
  onOpenChange,
  open,
  defaultOpen,
  modal = true,
  ...props
}: SheetProps) {
  const snapRatios = React.useMemo(
    () => (snapPoints ?? []).map(snapToRatio),
    [snapPoints]
  )

  // open は controlled / uncontrolled 両対応。未指定時は内部 state を持つことで、
  // 自前の close()（スワイプ dismiss / snap 下スワイプ）が Trigger 開きでも機能する。
  // defaultOpen は Radix に渡さず内部 state の初期値として引き継ぐ
  // （Root には常に open を渡す＝制御モードになるため）。
  const isControlledOpen = open !== undefined
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen ?? false)
  const actualOpen = isControlledOpen ? open : internalOpen

  const isControlledSnap = activeSnapPointProp !== undefined
  // Uncontrolled default = the *lowest* snap (peek). Callers who want
  // a different initial state pass `activeSnapPoint` (controlled).
  const defaultSnap: SnapPoint | null = snapPoints?.[0] ?? null
  const [internalSnap, setInternalSnap] = React.useState<SnapPoint | null>(defaultSnap)
  const activeSnapPoint = isControlledSnap ? activeSnapPointProp! : internalSnap
  const setActiveSnapPoint = React.useCallback(
    (s: SnapPoint | null) => {
      if (!isControlledSnap) setInternalSnap(s)
      setActiveSnapPointProp?.(s)
    },
    [isControlledSnap, setActiveSnapPointProp]
  )

  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      // 閉じる動きの間（Content はまだ残っている）の Esc・背景のクリックで、閉じたシートを
      // もう一度「閉じる」と知らせない（開閉を反転する onOpenChange だと開き直してしまう）。
      // その描画の時点の開閉で判断する（effect で同期する ref だと、開いた直後の子の effect からの
      // close を取りこぼしうる）。
      if (!next && !actualOpen) return
      // Same logic on close: only reset our internal state if we own it.
      if (!next && !isControlledSnap && snapPoints && snapPoints.length > 0) {
        setInternalSnap(snapPoints[0])
      }
      if (!isControlledOpen) setInternalOpen(next)
      onOpenChange?.(next)
    },
    [onOpenChange, snapPoints, isControlledSnap, isControlledOpen, actualOpen]
  )

  const ctx = React.useMemo<SheetSnapContextValue | null>(() => {
    if (!snapPoints || snapPoints.length === 0) return null
    return {
      snapPoints,
      snapRatios,
      activeSnapPoint,
      setActiveSnapPoint,
      notifySnapDrag: (ratio: number) => setActiveSnapPointProp?.(ratio),
      dismissible,
      fadeFromIndex: fadeFromIndex ?? 0,
      overlay,
      close: () => handleOpenChange(false),
    }
  }, [
    snapPoints,
    snapRatios,
    activeSnapPoint,
    setActiveSnapPoint,
    setActiveSnapPointProp,
    dismissible,
    fadeFromIndex,
    overlay,
    handleOpenChange,
  ])

  // #789: Content 側が「付け替え」と「実際に閉じた」を見分けるための開閉状態。
  // Radix の FocusScope は破棄後に setTimeout で onCloseAutoFocus を発火するため、
  // commit 後の effect で同期すれば発火時点には最新の値になっている。
  // Sheet ごと外されたときは配下の SheetContent も外れて contentCountRef が 0 になるため、
  // openRef を戻さなくても閉じた扱いになる。
  const openRef = React.useRef(actualOpen)
  const contentCountRef = React.useRef(0)
  const restoreFocusRef = React.useRef<HTMLElement | null>(null)
  const openerAtOpen = useOpenerSnapshot(actualOpen)
  const openedAtRef = React.useRef<number | null>(null)
  React.useEffect(() => {
    openRef.current = actualOpen
  }, [actualOpen])
  // 子の layout effect より後に走るので、Sheet ごと開いた状態でマウントしたときは子から null に見える
  // （＝入場を再生する）。開いてからしばらくたって Content だけが作り直されたときは時刻が残っている。
  useIsomorphicLayoutEffect(() => {
    openedAtRef.current = actualOpen ? performance.now() : null
  }, [actualOpen])

  const rootCtx = React.useMemo<SheetRootContextValue>(
    () => ({
      close: () => handleOpenChange(false),
      openRef,
      contentCountRef,
      restoreFocusRef,
      openerAtOpen,
      open: actualOpen,
      openedAtRef,
    }),
    [handleOpenChange, actualOpen, openerAtOpen]
  )

  return (
    <SheetRootContext.Provider value={rootCtx}>
      <SheetSnapContext.Provider value={ctx}>
        {/*
          #505: modal かどうかを子孫（Content）へ伝える。Radix は内部 context に
          持っているが公開していないため、DS 側で同じ値をもう 1 本流す。
        */}
        <ModalityProvider value={modal}>
          <DialogPrimitive.Root
            data-slot="sheet"
            open={actualOpen}
            onOpenChange={handleOpenChange}
            modal={modal}
            {...props}
          />
        </ModalityProvider>
      </SheetSnapContext.Provider>
    </SheetRootContext.Provider>
  )
}

function SheetTrigger({ ...props }: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({ container, ...props }: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  // 明示 container（SheetContent.container）> PortalContainerProvider >
  // document.body（#360）。既存の container prop の挙動は不変。
  const resolvedContainer = usePortalContainer(container)
  return <DialogPrimitive.Portal data-slot="sheet-portal" container={resolvedContainer} {...props} />
}

// ============================================================================
// Nested-modal z-index stacking (#158 / #166 / #340)
// ----------------------------------------------------------------------------
// 実体は `@/lib/modal-stack` に移動した（#340）。Sheet だけがスタックに参加して
// いると、多段 Sheet（content = 60 + 段数*20）の上に Dialog(60) を開いたときに
// 後から開いた Dialog が確実に隠れてしまうため、Sheet / Dialog / AlertDialog が
// 同じ 1 本のスタックを共有する形にした。ここでの Sheet 側の使い方（Registrar を
// DialogPrimitive.Content の子として置き、z をインライン style で当てる）は
// 変わっていない。詳しい経緯は modal-stack.ts のコメントを参照。
// ============================================================================

interface SheetOverlayProps extends React.ComponentProps<typeof DialogPrimitive.Overlay> {
  /**
   * true: Liquid Glass オーバーレイ
   * （真っ暗なスクリムの代わりに軽いすりガラス風）
   */
  glass?: boolean
  /** 0..1 — controlled opacity for snap-mode overlays */
  opacity?: number
  /**
   * ネスト段数(0=最初に開いたシート)。指定時は z-index を
   * `--Z-Overlay + stackLevel*20` で上書きする（#158: 多段 Sheet の overlay 暗転対策）。
   * 未指定時は --Z-Overlay 固定。
   */
  stackLevel?: number
  /**
   * escape hatch: z-index を明示指定したい consumer 向け。指定時は
   * stackLevel による自動算出より優先する。
   */
  zIndex?: number
  /**
   * 不透明度をシートの位置に合わせて JS から直接書く（下シート・snap・swipeToClose）。
   * transition を付けない（付けると指に遅れる）。
   */
  motionDriven?: boolean
}

function SheetOverlay({
  className,
  glass = false,
  opacity,
  style,
  stackLevel,
  zIndex,
  motionDriven = false,
  ...props
}: SheetOverlayProps) {
  const controlled = opacity != null || motionDriven
  const resolvedZ =
    zIndex ?? (stackLevel != null ? modalOverlayZ(stackLevel) : undefined)
  return (
    <DialogPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        // Overlay sits *under* SheetContent (--Z-Modal). Using --Z-Overlay prevents
        // the glass scrim from covering the sheet content. When resolvedZ is
        // set (stackLevel/zIndex prop) the inline style below overrides this
        // base value per-instance (#158 nested sheets).
        "fixed inset-0 z-[var(--Z-Overlay)]",
        // For "glass" sheets, the sheet itself provides the frosted-glass
        // visual via its own backdrop-filter. Doubling that with a blurred
        // overlay washes out the sheet completely. Use a subtle dark scrim
        // (no backdrop blur) instead — the glass sheet on top reads clearly.
        glass ? "bg-black/30" : "bg-black/40",
        // When opacity is not controlled, fall back to a simple opacity
        // transition (no fade-in-0 keyframes which can leave the layer
        // permanently at opacity 0 in some Tailwind / animate plugin combos).
        !controlled && "transition-opacity duration-[var(--Motion-Duration-Base)]",
        className
      )}
      style={{
        ...style,
        ...(controlled ? { opacity } : null),
        ...(resolvedZ != null ? { zIndex: resolvedZ } : null),
      }}
      {...props}
    />
  )
}

// ============================================================================
// 動き（src/lib/sheet-motion.ts）と画面をつなぐ小さな関数
// ============================================================================

/**
 * 下端に付いた面（bottom / float 系）を画面の下へ出しきる offset（px）。
 * applied は今かけている translateY（測った位置から引いて、動かす前の位置に戻す）。
 * レイアウトが無い（jsdom・display:none の中）なら null ＝動かさない。
 */
function measureBottomClosed(el: HTMLElement | null, applied: number): number | null {
  if (!el || el.offsetHeight === 0) return null
  const top = el.getBoundingClientRect().top - applied
  return Math.max(el.offsetHeight, window.innerHeight - top)
}

/** 横のドロワーを画面の外へ出しきる offset（px）。applied は今かけている閉じる向きのずれ。 */
function measureSideClosed(el: HTMLElement | null, applied: number, side: "left" | "right"): number | null {
  if (!el || el.offsetWidth === 0) return null
  const rect = el.getBoundingClientRect()
  const edge = side === "right" ? window.innerWidth - (rect.left - applied) : rect.right + applied
  return Math.max(el.offsetWidth, edge)
}

/** 背景の暗さ: 開いた位置で 1、閉じた位置で 0（指の位置に連動する） */
function overlayOpacityFor(offset: number, closed: number): number {
  return closed > 0 ? Math.min(1, Math.max(0, 1 - offset / closed)) : 1
}

/**
 * 次にマウスのボタンを離したとき（どこで離しても）に一度だけ呼ぶ。window の捕獲段階で受けるので、
 * 要素の外・Portal の外で離しても届く。要素の中で離したときは要素側の処理も走るが、
 * ジェスチャの後始末は 2 回目が何もしない作りにしてある。
 */
function onNextPointerRelease(done: (timeStamp: number) => void): () => void {
  const dispose = () => {
    window.removeEventListener("pointerup", release, true)
    window.removeEventListener("pointercancel", release, true)
  }
  const release = (event: PointerEvent) => {
    dispose()
    done(event.timeStamp)
  }
  window.addEventListener("pointerup", release, true)
  window.addEventListener("pointercancel", release, true)
  return dispose
}

/**
 * onNextPointerRelease を 1 つだけ待たせ、シートが外れたとき（present が false になる・外れる）に
 * 待っているものを外す。離される前に外れたシートの window のリスナが残らないようにする。
 */
function useNextPointerRelease(present: boolean) {
  const disposeRef = React.useRef<(() => void) | null>(null)
  React.useEffect(() => {
    if (present) return
    disposeRef.current?.()
    disposeRef.current = null
  }, [present])
  React.useEffect(
    () => () => {
      disposeRef.current?.()
      disposeRef.current = null
    },
    []
  )
  return React.useCallback((done: (timeStamp: number) => void) => {
    disposeRef.current?.()
    disposeRef.current = onNextPointerRelease(done)
  }, [])
}

function writeOverlayOpacity(el: HTMLElement | null, value: number) {
  if (el) el.style.opacity = value >= 1 ? "" : String(value)
}

/**
 * swipeToClose の下シート（side="bottom"）と横ドロワー（"left" / "right"）の動き。
 * 出入り・ドラッグ後の着地をばねで動かし、transform と背景の暗さを直接書く（React は描き直さない）。
 * offset は閉じる向きへのずれ（px）。開いた位置より開く向きへは行かない（画面の端に貼り付いた面
 * なので、ずれると隙間が見える）。
 */
function useEdgeSheetMotion(
  rootCtx: SheetRootContextValue | null,
  sheetRef: React.RefObject<HTMLDivElement | null>,
  edge: "bottom" | "left" | "right"
) {
  const overlayRef = React.useRef<HTMLDivElement>(null)
  // この回のジェスチャで動き（開く途中・戻る途中）を掴んだか。掴んで動かさなかったら続きを動かす
  const grabbedRef = React.useRef(false)
  const closedRef = React.useRef(0)
  const appliedRef = React.useRef(0)
  /** 閉じた位置（画面の外）を測り直す。背景の暗さの割合にも使う */
  const measure = React.useCallback(() => {
    const el = sheetRef.current
    const closed =
      edge === "bottom" ? measureBottomClosed(el, appliedRef.current) : measureSideClosed(el, appliedRef.current, edge)
    if (closed != null) closedRef.current = closed
    return closed
  }, [sheetRef, edge])
  const sheet = useSheetMotion({
    open: rootCtx ? rootCtx.open : null,
    rest: 0,
    minOffset: 0,
    openedAtRef: rootCtx?.openedAtRef,
    measureClosed: measure,
    write: (offset, fade) => {
      const el = sheetRef.current
      if (!el) return
      appliedRef.current = offset
      el.style.transform =
        edge === "bottom"
          ? `translate3d(0, ${offset}px, 0)`
          : `translate3d(${closeAxisTranslate(offset, edge)}px, 0, 0)`
      el.style.opacity = fade == null ? "" : String(fade)
      writeOverlayOpacity(overlayRef.current, overlayOpacityFor(offset, closedRef.current) * (fade ?? 1))
    },
  })
  const { motion, attach: attachMotion } = sheet
  // 要素が外れたら、かけている transform の記録も 0 に戻す（次に開いたときの新しい要素には
  // transform が無い。残すと閉じた位置を測り違え、2 倍遠くから入ってくる）。
  const attach = React.useCallback(
    (node: HTMLElement | null) => {
      if (!node) appliedRef.current = 0
      attachMotion(node)
    },
    [attachMotion]
  )
  // 押した瞬間に、動いている途中（開く途中・戻る途中）ならその場で止めて指に渡す（掴む）。
  // 止まっているときは、ドラッグと決まるまで掴まない（ボタンを押すだけの操作で状態を変えない）。
  // 閉じる途中は取り消せない（開閉は親が決めたもの）ので false。
  const grabOnPress = React.useCallback(() => {
    grabbedRef.current = false
    if (motion.phase === "exiting") return false
    if (motion.phase !== "idle") grabbedRef.current = motion.grab()
    return true
  }, [motion])
  return { ...sheet, attach, overlayRef, grabbedRef, grabOnPress, measure }
}

/** ドラッグインジケーター（Apple HIG: 36×5pt, gray, centered） */
function SheetDragIndicator() {
  return (
    <div className="flex justify-center pt-4 pb-1 flex-shrink-0">
      <div className="w-9 h-[5px] rounded-full bg-[var(--Object-Disable)] opacity-50" />
    </div>
  )
}

const sheetVariants = cva(
  // ksk-squircle: 角丸のあるシート（bottom / float 等）の角を連続曲率にする。
  // radius 0 の side（top / left / right の平辺）では no-op。
  "fixed z-[var(--Z-Modal)] ksk-squircle text-[var(--Text-High-Emphasis)] shadow-[var(--shadow-dialog)] transition ease-[var(--Motion-Easing-Standard)]",
  {
    variants: {
      side: {
        top: [
          "inset-x-0 top-0 border-b border-[var(--Border-Low-Emphasis)]",
          "bg-[var(--Surface-Primary)]",
        ].join(" "),
        bottom: [
          "inset-x-0 bottom-0 rounded-t-[var(--Radius-Sheet)]",
          "bg-[var(--Surface-Primary)]",
          // 高さ制約: viewport より高いシートで top が画面外にはみ出るのを防ぐ。
          // snap mode は activeSnapPoint で独自に高さ制御するため、このバリアント
          // (snap モード以外の bottom シート) にのみ適用される。
          "max-h-[90dvh] overflow-y-auto",
        ].join(" "),
        left: [
          "inset-y-0 left-0 h-full w-3/4 border-r border-[var(--Border-Low-Emphasis)]",
          "bg-[var(--Surface-Primary)]",
        ].join(" "),
        right: [
          "inset-y-0 right-0 h-full w-3/4 border-l border-[var(--Border-Low-Emphasis)]",
          "bg-[var(--Surface-Primary)]",
        ].join(" "),
        /**
         * フローティングボトムシート
         * 左右・下に余白を持つカード型。モバイルの入力シートに最適。
         */
        float: [
          "inset-x-3 bottom-3 rounded-[var(--Radius-Sheet)] max-w-lg mx-auto",
          "bg-[var(--Surface-Primary)]",
          // #337: キーボード表示時に maxHeight でキャップされるため、
          // 溢れた分をシート内でスクロールできるようにしておく。
          "overflow-y-auto",
        ].join(" "),
        /**
         * Liquid Glass フローティングシート
         * 背景が透けるガラス素材。写真・グラデーション上での
         * アクション確認シートに最適。
         */
        "float-glass": [
          "inset-x-3 bottom-3 rounded-[var(--Radius-Sheet)] max-w-lg mx-auto",
          "glass glass-specular",
          // #337: スクロール可能化は Tailwind の overflow-y-auto では効かない。
          // glass.css は非レイヤー CSS として読まれ、`.glass-specular` の
          // `overflow: hidden` が @layer utilities のユーティリティを常に
          // 踏み潰すため（glass.css のインシデント記録参照）。代わりに
          // styles/sheet-keyboard.css の非レイヤー規則で上書きしている。
        ].join(" "),
        /**
         * Liquid Glass ボトムシート
         * 下から全幅で出るガラス素材シート。
         */
        "bottom-glass": [
          "inset-x-0 bottom-0 rounded-t-[var(--Radius-Sheet)]",
          "glass-strong",
        ].join(" "),
      },
      /**
       * 幅の段（`side="left"` / `"right"` のときだけ効く。top / bottom / float 系は
       * 全幅・自前幅なので無視する）。既定 `sm` = 従来の `max-w-sm`。詳細パネルや
       * 表を載せる場合は `md` / `lg`。実クラスは下の compoundVariants で side と
       * 組み合わせて当てる。DialogContent の `size` と段の名前を揃えている。
       */
      size: {
        sm: "",
        md: "",
        lg: "",
      },
    },
    compoundVariants: [
      { side: ["left", "right"], size: "sm", className: "max-w-sm" },
      { side: ["left", "right"], size: "md", className: "max-w-xl" },
      { side: ["left", "right"], size: "lg", className: "max-w-3xl" },
    ],
    defaultVariants: {
      side: "right",
      size: "sm",
    },
  }
)

/**
 * #1075: 左右から出るシート（side="left" / "right"。swipeToClose の版も）の余白。
 *
 * safeArea（既定 true）のとき、上に上の安全域（`--Safe-Area-Inset-Top`）、下にホームバー
 * （`env(safe-area-inset-bottom)`）、出てくる側に横の安全域（横向きのノッチ。`env(safe-area-inset-left/right)`）を足す。
 * padding あり = Dialog fullscreen の padded と同じ `calc(1.5rem + …)` / `max(1.5rem, …)`、なし = 安全域だけ。
 * 安全域 0（Web・PC）では従来の p-6 / 余白なしと同じ寸法になる。
 *
 * 下の安全域は、自分でホームバーの分を空けるフッター（KeyboardAwareSheetFooter・StickyActionBar）を
 * 中に置いたときは足さない（`--ksk-sheet-bottom-inset` を 0 にする）。足すとフッターの下に二重に空く。
 *
 * 方向ごとの padding だけで組む（ショートハンドの p-6 と混ぜると twMerge が両方残し、CSS の生成順で
 * 結果が変わるため。side="top" と同じ理由）。使う側の className の p-* / pt-* などは twMerge で後勝ちになり、
 * これまでどおり使う側の余白が優先される（同じ値を足していても二重にならない）。
 */
const SIDE_SHEET_FOOTER_OWNS_BOTTOM_INSET =
  "has-[[data-slot=keyboard-aware-sheet-footer]]:[--ksk-sheet-bottom-inset:0px] has-[[data-slot=sticky-action-bar]]:[--ksk-sheet-bottom-inset:0px]"

function sideSheetPaddingClass(side: "left" | "right", padding: boolean, safeArea: boolean): string | undefined {
  if (!safeArea) return padding ? "p-6" : undefined
  if (padding) {
    return cn(
      side === "left" ? "pl-[max(1.5rem,env(safe-area-inset-left,0px))] pr-6" : "pl-6 pr-[max(1.5rem,env(safe-area-inset-right,0px))]",
      "pt-[calc(1.5rem_+_var(--Safe-Area-Inset-Top,env(safe-area-inset-top,0px)))] pb-[calc(1.5rem_+_var(--ksk-sheet-bottom-inset,env(safe-area-inset-bottom,0px)))]",
      SIDE_SHEET_FOOTER_OWNS_BOTTOM_INSET
    )
  }
  return cn(
    side === "left" ? "pl-[env(safe-area-inset-left,0px)]" : "pr-[env(safe-area-inset-right,0px)]",
    "pt-[var(--Safe-Area-Inset-Top,env(safe-area-inset-top,0px))] pb-[var(--ksk-sheet-bottom-inset,env(safe-area-inset-bottom,0px))]",
    SIDE_SHEET_FOOTER_OWNS_BOTTOM_INSET
  )
}

/**
 * CSS の keyframe で出入りする side（指で動かさない上・横のシート）。
 * 下シート（bottom / float 系）・snap・swipeToClose のドロワーは JS のばねで動かすので付けない
 * （keyframe は inline の transform より強く、指やばねの位置を上書きしてしまう）。
 */
const sheetKeyframeClasses: Partial<Record<string, string>> = {
  top: "data-[state=open]:animate-in data-[state=open]:slide-in-from-top data-[state=open]:duration-[var(--Motion-Duration-Base)] data-[state=closed]:animate-out data-[state=closed]:slide-out-to-top data-[state=closed]:duration-[var(--Motion-Duration-Fast)]",
  left: "data-[state=open]:animate-slide-in-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left",
  right: "data-[state=open]:animate-slide-in-right data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right",
}

const glassSides = new Set(["float-glass", "bottom-glass"])

interface SheetContentProps
  extends Omit<React.ComponentProps<typeof DialogPrimitive.Content>, "autoFocus">,
    VariantProps<typeof sheetVariants> {
  /** オーバーレイをガラス調にする（glass系 side では自動で true） */
  glassOverlay?: boolean
  /**
   * 幅の段。`side="left"` / `"right"` のときだけ効く（他の side では無視）。
   * - "sm"（既定）: `max-w-sm`（従来の幅）
   * - "md": `max-w-xl`
   * - "lg": `max-w-3xl`
   * 実幅は `w-3/4` と各 max-w の小さい方（狭い画面では従来どおり 3/4）。
   * 消費側の `className`（`max-w-*`）は常にこの size より優先される。
   */
  size?: "sm" | "md" | "lg"
  /**
   * Portal target element. When provided, the sheet portals into this element
   * instead of document.body. Useful for inheriting CSS transforms (e.g. forced
   * landscape rotation in mobile apps). Defaults to document.body if omitted.
   */
  container?: HTMLElement | null
  /**
   * シートのデフォルト内側余白（p-6）を制御。
   * - true（既定）: p-6 を付与（従来通り）
   * - false       : p-0。スクロール領域＋固定フッタなど自前で内側レイアウトを
   *                 組むときに使用。これまで padding を強制上書きしていた
   *                 ケースを正規化する。
   */
  padding?: boolean
  /**
   * Swipe-to-close gesture. Supported for bottom-anchored sheets
   * (`side="bottom"` / `"bottom-glass"`) and side drawers (`side="left"` /
   * `"right"`); ignored for other sides.
   *
   * Bottom sheets: <SheetDragIndicator /> is auto-rendered at the top and a
   * downward swipe dragging past ~30% of the sheet height calls
   * onOpenChange(false). The swipe works across the whole sheet surface, not
   * just the indicator: a downward drag dismisses when it starts on the handle,
   * or while the touched scroll region is at its top. Mid-scroll and horizontal
   * gestures stay with the content, so it never hijacks scrolling.
   *
   * Side drawers: the close direction follows `side` — a `right` drawer closes
   * on a rightward drag, a `left` drawer on a leftward drag (dragging past ~30%
   * of the drawer width, or a fast flick). Vertical-dominant gestures stay with
   * the content's scroll. No drag indicator is rendered.
   *
   * Gestures that belong to a child are never taken over (#787): a drag that
   * starts inside `input` / `textarea` / `select` / `[contenteditable]` /
   * `[role="slider"]` / `[data-no-swipe]`; a mouse drag that starts on
   * selectable text (an element with its own text and no `user-select: none`
   * ancestor; buttons and links are not text targets) or that starts selecting
   * text inside the sheet; and — for side drawers — a drag inside a horizontal
   * scroller that can still scroll in the close direction. Mouse gestures that
   * come from parts opened inside the sheet but rendered outside its DOM
   * (Portal: a Select list, a menu, a Dialog, a nested Sheet) never move the
   * sheet — neither a press that starts there nor a not-yet-decided drag that
   * moves over them, so press-drag-release selection in a Select / menu works
   * (#1013). Add `data-no-swipe`
   * to opt out any other region (e.g. a custom gesture area), or
   * `select-none` to let the mouse grab a text area. The drag handle
   * (`[data-sheet-drag-handle]`) always remains a valid grab target.
   *
   * Behaviour change (#787): the form-field exclusion also applies to touch,
   * so a touch swipe that starts on an input / textarea / select no longer
   * closes the sheet (on phones that drag moves the caret or scrolls the
   * field's own text). Swipes on the drag handle or the rest of the body still
   * close it. Text outside form fields is checked for mouse only — touch text
   * selection starts with a long press and does not compete with the swipe.
   *
   * Ignored when the parent <Sheet> uses `snapPoints` (snap mode handles its
   * own drag).
   *
   * 動き（docs/motion-feel.md）: 開く途中・ドラッグを離して戻る途中に押すと、その場で止まり
   * 見えている位置から指に付いてくる。弾いて閉じると、その速度のままばねで消える。背景の暗さは
   * シートの位置に連動する。閉じる動きの間（0.2〜0.4 秒）は掴めない。
   */
  swipeToClose?: boolean
  /**
   * Optional screen-reader description.
   * - string / ReactNode: sr-only な <SheetDescription> を自動レンダリングし
   *   `aria-describedby` に紐付ける
   * - undefined（既定）: `aria-describedby={undefined}` を明示して
   *   Radix の "Missing Description" 警告を抑制。description が概念上
   *   不要なシート（クイック追加 FAB、設定 sheet 等）用。
   * 可視の description を出したい場合は、この prop を使わず子要素として
   * `<SheetDescription>` を直接置く（#485 以降、子に置いた Description は
   * 自動で `aria-describedby` に紐付く。id の手当ては不要）。
   */
  description?: React.ReactNode
  /**
   * open 時の初期フォーカス。未指定時は Radix の既定挙動。
   * - "first-input": 最初の入力/操作可能要素
   * - "title": SheetTitle
   * - ref: 任意要素
   * - false: 自動フォーカスを抑制
   */
  autoFocus?: LayerAutoFocusTarget
  /**
   * close 後に、その回に開く直前の要素へ focus を戻す。既定 true。
   * 開くたびに記録し直すため、一覧の行ごとのボタンから同じ Sheet を開いても
   * 毎回その行へ戻る（issue #789。snap / swipe の各版も同じ）。戻り先が DOM から
   * 消えている・disabled・inert のときは強制復帰せず Radix の既定に任せる。
   */
  restoreFocusOnClose?: boolean
  /** Esc キーで閉じる。既定 true。 */
  closeOnEsc?: boolean
  /**
   * Sheet 表示中に body scroll を抑止する。既定 true。
   * 実際の抑止は modal Sheet（Radix Dialog）標準の scroll lock が「開いている間
   * だけ」行うため、この prop は後方互換のために受けるのみ（DOM へは流さない）。
   * 背景スクロールを許可したい場合は非 modal な Sheet を使う。
   */
  bodyScrollLock?: boolean
  /**
   * #158: 多段 Sheet の z-index escape hatch。
   * 未指定時は開いている Sheet の順序（グローバルスタック）から自動算出
   * （overlay = 40 + depth*20 / content = 50 + depth*20）されるため通常は不要。
   * 自動算出が想定と異なる場合（他ライブラリの overlay と揃えたい等）にのみ
   * 明示指定する。
   */
  zIndex?: number
  /** overlay 要素にのみ追加の className を当てたい場合の escape hatch。 */
  overlayClassName?: string
  /**
   * safe-area（ノッチ・ステータスバー・ホームインジケータ）の回避を
   * 有効にするか。既定 true。
   * - `side="top"`: 上端に `env(safe-area-inset-top)` 分の内側余白を確保
   * - `side="float"` / `"float-glass"`: キーボード非表示時にも上端が画面外へ
   *   抜けないよう既定の max-height を確保（可視領域 − 上下マージン1.5rem −
   *   上部safe-area。キーボード表示時の追従 (#337) とは独立で、そちらが
   *   優先される）
   * - `side="bottom"` / `"bottom-glass"`（swipeToClose を含む・snap は除く）:
   *   キーボード表示中の高さ上限（可視領域）から上部 safe-area を引き、
   *   見出しがステータスバーの裏に潜らないようにする（#706）
   * - `side="left"` / `"right"`（swipeToClose を含む）: 上に上部 safe-area、
   *   下にホームバー、出てくる側に横の safe-area（横向きのノッチ）を余白に足す。
   *   `padding` ありは `calc(1.5rem + …)`、なしは safe-area だけ（#1075）。
   *   className の p-* / pt-* などを渡すと、これまでどおりそちらが優先される
   * false にすると回避を無効化する（consumer が自前で safe-area を管理する
   * 場合のオプトアウト。安全側の既定を壊さないよう既定は true）。他の side
   * では効果を持たない（`data-safe-area` 属性自体は side に関わらず出る）。
   */
  safeArea?: boolean
}

const swipeSides = new Set(["bottom", "bottom-glass"])
const sideDrawerSwipeSides = new Set(["left", "right"])

function SheetContent({
  className,
  children,
  side = "right",
  size,
  glassOverlay,
  container,
  padding = true,
  swipeToClose,
  description,
  autoFocus,
  restoreFocusOnClose = true,
  closeOnEsc = true,
  bodyScrollLock: _bodyScrollLock = true,
  zIndex,
  overlayClassName,
  safeArea = true,
  ref,
  ...props
}: SheetContentProps) {
  const isModal = useModality()
  const contentRef = React.useRef<HTMLDivElement>(null)
  const localRestoreFocusRef = React.useRef<HTMLElement | null>(null)
  const sheetRoot = React.useContext(SheetRootContext)
  // Sheet の外で使われたときだけ、自前の記録を使う。
  const restoreFocusRef = sheetRoot?.restoreFocusRef ?? localRestoreFocusRef
  useSheetContentPresence(sheetRoot?.contentCountRef)
  // body scroll lock は Radix (modal Dialog) の react-remove-scroll が
  // 「開いている間だけ」担うため、ここでは何もしない。bodyScrollLock prop は
  // API 互換のため残し、DOM へ流さないよう分割代入で受けるだけにしている。
  // 以前ここにあった手動ロックは、直後のコメントにある通り SheetContent が
  // 開閉に関係なく毎回レンダリングされる（=フックが常時走る）ため、Sheet が
  // 閉じていても body に overflow:hidden を出しっぱなしにし、その Sheet を含む
  // ページ／Storybook 全体のスクロールを殺していた。
  // #158/#166: claim this sheet's depth in the global open-sheet stack so
  // nested sheets escalate z-index instead of colliding at the fixed 40/50
  // pair. Unlike the pre-#166 version, `SheetContent` itself does NOT call
  // useSheetStackLevel (it renders unconditionally regardless of open state).
  // Instead each branch below mounts a <ModalStackRegistrar> *inside* its
  // `DialogPrimitive.Content`, which Radix's Presence only mounts while the
  // sheet is actually open — so the stack reflects open order, not tree
  // order, and claim/release live entirely in effects (see useSheetStackLevel
  // doc comment). `stackLevel` here starts at 0 and is updated one effect
  // tick after mount by the registrar; the resulting z-index lag is a single
  // frame, resolved before the open animation is visible.
  const [stackLevel, setStackLevel] = React.useState(0)
  const resolvedContentZ = zIndex ?? modalContentZ(stackLevel)
  const hasInternalDesc = description != null && description !== false
  // #485: swipeToClose / snap への委譲（早期 return）より前に呼ぶ必要があるため、
  // aria-describedby は分割代入前の props から直接読む。
  const { setContentNode, applyDescribedBy } = useDescribedByLink(
    contentRef,
    "sheet-description",
    !hasInternalDesc && props["aria-describedby"] == null
  )
  // #822: consumer の ref を内部の callback ref（setContentNode）と合成する。
  // 素の spread に任せると consumer の ref が後勝ちで内部 ref を上書きし、
  // autoFocus・子の SheetDescription の紐付け・スワイプが静かに死ぬ。
  // 下の各分岐（snap / swipeToClose）へは ref を明示的に渡し、それぞれの
  // コンポーネントで自分の内部 ref と合成する。hook 順を保つため早期 return
  // より前で呼ぶ。
  // #341: 素の Sheet は「全画面のページ」ではないので、配下の SheetTitle の
  // 既定を従来サイズに保つ文脈を明示的に流す（外側の全画面サーフェスの文脈を
  // 引き継いでネストしたシートのタイトルが大きくなるのを防ぐ）。全画面級の
  // preset を持つ BottomSheetFrame は、children をさらに内側で "page" 文脈に
  // 包み直すことでこれを上書きする。
  const scopedChildren = (
    <TitleSurfaceScaleProvider scale="dialog">
      {/* #727: 配下の DetailSheetHeader が文字列の title を SheetTitle として描けるようにする */}
      <OverlayTitleSlotProvider slot="sheet">{children}</OverlayTitleSlotProvider>
    </TitleSurfaceScaleProvider>
  )
  const snapCtx = React.useContext(SheetSnapContext)
  // The drag indicator is an iOS HIG "this can be dragged" affordance.
  // Auto-rendered in two cases:
  //   1. Snap mode (parent <Sheet> has `snapPoints`).
  //   2. `swipeToClose` is set and `side` is a bottom-anchored variant.
  // In any other case the indicator is hidden — rendering it without
  // backing drag behavior is a misleading hint. Consumers can still
  // render <SheetDragIndicator /> manually if they wire their own drag.
  const useGlassOverlay = glassOverlay ?? glassSides.has(side as string)
  // Lift bottom-anchored sheets above the on-screen keyboard (see
  // useVisualViewportInset). The hook is inert for non-keyboard / non-bottom
  // cases, and is called unconditionally here to keep hook order stable across
  // the early-return branches below.
  const { keyboardInset, visibleHeight } = useVisualViewportInset()
  // 下シート（bottom / bottom-glass / float 系。snap・swipeToClose は下の分岐が自分で持つ）は、
  // 下から出て下へ帰る。閉じる動きの間は Content を残す（Radix は keyframe の終わりしか待たないため、
  // forceMount にして自前で外す）。早期 return より前で呼ぶ（hook の順を保つ）。
  const plainMotionOn =
    sheetRoot != null &&
    (side === "bottom" || side === "bottom-glass" || side === "float" || side === "float-glass") &&
    !(snapCtx && side === "bottom") &&
    !(swipeToClose && swipeSides.has(side as string))
  const plainOverlayRef = React.useRef<HTMLDivElement>(null)
  const plainClosedRef = React.useRef(0)
  const plainAppliedRef = React.useRef(0)
  const plainMotion = useSheetMotion({
    open: plainMotionOn ? sheetRoot.open : null,
    rest: 0,
    minOffset: 0,
    openedAtRef: sheetRoot?.openedAtRef,
    measureClosed: () => {
      const closed = measureBottomClosed(contentRef.current, plainAppliedRef.current)
      if (closed != null) plainClosedRef.current = closed
      return closed
    },
    write: (offset, fade, moving) => {
      const el = contentRef.current
      if (!el || !plainMotionOn) return
      plainAppliedRef.current = offset
      // 止まったら transform を外す（常に付けると、中の position:fixed の基準がシートに変わるため）
      const atRest = !moving && offset === 0
      el.style.transform = atRest ? "" : `translate3d(0, ${offset}px, 0)`
      el.style.transition = atRest ? "" : "none"
      el.style.willChange = atRest ? "" : "transform"
      el.style.opacity = fade == null ? "" : String(fade)
      writeOverlayOpacity(plainOverlayRef.current, overlayOpacityFor(offset, plainClosedRef.current) * (fade ?? 1))
    },
  })
  const attachPlainMotion = plainMotion.attach
  const setPlainContentNode = React.useCallback(
    (node: HTMLDivElement | null) => {
      setContentNode(node)
      // 外れたら transform の記録を 0 に戻す（次に開く新しい要素には transform が無い）
      if (!node) plainAppliedRef.current = 0
      attachPlainMotion(node)
    },
    [setContentNode, attachPlainMotion]
  )
  const composedContentRef = useComposedRef<HTMLDivElement>(setPlainContentNode, ref)
  const handleOpenAutoFocus = (event: Event) => {
    captureOpener(restoreFocusRef)
    props.onOpenAutoFocus?.(event)
    if (event.defaultPrevented || autoFocus == null) return
    event.preventDefault()
    if (autoFocus === false) return
    window.requestAnimationFrame(() => {
      focusLayerTarget(contentRef.current, autoFocus, "sheet-title")
    })
  }
  const handleCloseAutoFocus = (event: Event) => {
    // #789: 記録は開閉ごとに使い切る（SheetContent は常時マウントのため ref が次回へ残る）。
    // 変種の付け替え（開いたまま）では使い切らない。詳細は handleSheetCloseAutoFocus。
    handleSheetCloseAutoFocus(event, {
      restoreFocusRef,
      sheetRoot,
      restoreFocusOnClose,
      onCloseAutoFocus: props.onCloseAutoFocus,
    })
  }
  const handleEscapeKeyDown = (event: KeyboardEvent) => {
    props.onEscapeKeyDown?.(event)
    // #809: IME 変換中の Esc は変換の取り消しに使われるので閉じない。
    guardEscapeDuringIme(event)
    if (!closeOnEsc) event.preventDefault()
  }

  // Snap mode kicks in only for `side="bottom"` when the parent Sheet was
  // given `snapPoints`. Other sides ignore snap entirely (per spec).
  if (snapCtx && side === "bottom") {
    return (
      <SnapBottomSheetContent
        snapCtx={snapCtx}
        className={className}
        glassOverlay={useGlassOverlay}
        overlayClassName={overlayClassName}
        stackLevel={stackLevel}
        onStackLevelChange={setStackLevel}
        contentZIndex={resolvedContentZ}
        container={container}
        description={description}
        autoFocus={autoFocus}
        restoreFocusOnClose={restoreFocusOnClose}
        closeOnEsc={closeOnEsc}
        restoreFocusRef={restoreFocusRef}
        // #811: snap シートもキーボードの上へ持ち上げる（高さは snap が持つ
        // ので bottom だけ。visibleHeight は使わない）。
        keyboardInset={keyboardInset}
        {...props}
        ref={ref}
      >
        {scopedChildren}
      </SnapBottomSheetContent>
    )
  }

  if (swipeToClose && swipeSides.has(side as string)) {
    return (
      <SwipeToCloseBottomSheet
        side={side as "bottom" | "bottom-glass"}
        className={className}
        glassOverlay={useGlassOverlay}
        overlayClassName={overlayClassName}
        stackLevel={stackLevel}
        onStackLevelChange={setStackLevel}
        contentZIndex={resolvedContentZ}
        container={container}
        padding={padding}
        safeArea={safeArea}
        description={description}
        autoFocus={autoFocus}
        restoreFocusOnClose={restoreFocusOnClose}
        closeOnEsc={closeOnEsc}
        restoreFocusRef={restoreFocusRef}
        {...props}
        ref={ref}
      >
        {scopedChildren}
      </SwipeToCloseBottomSheet>
    )
  }

  // Side drawers (`left` / `right`) dismiss by dragging toward the anchored
  // edge — rightward for `side="right"`, leftward for `side="left"` — matching
  // the direction the sheet slides out. Vertical-dominant gestures stay with
  // the content's own scroll.
  if (swipeToClose && sideDrawerSwipeSides.has(side as string)) {
    return (
      <SwipeToCloseSideDrawer
        side={side as "left" | "right"}
        size={size}
        className={className}
        glassOverlay={useGlassOverlay}
        overlayClassName={overlayClassName}
        stackLevel={stackLevel}
        onStackLevelChange={setStackLevel}
        contentZIndex={resolvedContentZ}
        container={container}
        padding={padding}
        safeArea={safeArea}
        description={description}
        autoFocus={autoFocus}
        restoreFocusOnClose={restoreFocusOnClose}
        closeOnEsc={closeOnEsc}
        restoreFocusRef={restoreFocusRef}
        {...props}
        ref={ref}
      >
        {scopedChildren}
      </SwipeToCloseSideDrawer>
    )
  }

  // Bottom-anchored sheets (`bottom` / `bottom-glass`) share the same
  // keyboard-overlap problem as the swipeToClose path: while the keyboard is
  // open, lift the sheet above it and cap its height to the visible region,
  // overriding the variant's `bottom-0` / `max-h-[90dvh]`.
  //
  // float 系（`float` / `float-glass`）も同じ問題を持つが、画面端に 12px の
  // 余白を残す配置なので専用の補正を使う（#337）。
  const isBottomAnchored = side === "bottom" || side === "bottom-glass"
  const isFloating = side === "float" || side === "float-glass"
  const isTopSheet = side === "top"
  const keyboardStyle = isBottomAnchored
    ? resolveBottomSheetKeyboardStyle(keyboardInset, visibleHeight, false, safeArea)
    : isFloating
      ? resolveFloatSheetKeyboardStyle(keyboardInset, visibleHeight)
      : undefined
  const {
    "aria-describedby": ariaDescribedBy,
    ...contentProps
  } = props

  // side="top" の safe-area 回避。padding true/false それぞれで完結した
  // クラス集合を選ぶ（ショートハンドの padding と方向指定の padding を同時に
  // 混ぜると twMerge がどちらも残してしまい CSS 生成順に結果が左右されるため
  // 避ける。dialog.tsx の fullscreen 分岐と同じ理由）。
  // side="left" / "right" は #1075 で同じ考え方の sideSheetPaddingClass を使う。
  const safeAreaPaddingClass = isTopSheet
    ? padding
      ? safeArea
        ? "px-6 pb-6 pt-[calc(1.5rem_+_var(--Safe-Area-Inset-Top,env(safe-area-inset-top,0px)))]"
        : "p-6"
      : safeArea
        ? "pt-[var(--Safe-Area-Inset-Top,env(safe-area-inset-top,0px))]"
        : undefined
    : side === "left" || side === "right"
      ? sideSheetPaddingClass(side, padding, safeArea)
      : padding
        ? "p-6"
        : undefined
  // side="float"/"float-glass" のキーボード非表示時デフォルト高さキャップ。
  // #337 のキーボード追従 (resolveFloatSheetKeyboardStyle) と同じ余白配分
  // （上下マージン1.5rem・上部safe-area控除）で、キーボード非表示時にも
  // 背の高いコンテンツの上端が画面外へ抜けるのを防ぐ。JS のキーボード検知が
  // 発火した場合は inline style（keyboardStyle）が優先して上書きする。
  const floatSafeAreaMaxHeightClass =
    isFloating && safeArea
      ? "max-h-[max(0px,calc(100dvh_-_1.5rem_-_var(--Safe-Area-Inset-Top,env(safe-area-inset-top,0px))))]"
      : undefined

  if (plainMotionOn && !plainMotion.present) return null

  return (
    <SheetPortal container={container} forceMount={plainMotionOn ? true : undefined}>
      <SheetOverlay
        glass={useGlassOverlay}
        className={overlayClassName}
        stackLevel={stackLevel}
        motionDriven={plainMotionOn}
        ref={plainMotionOn ? plainOverlayRef : undefined}
      />
      <DialogPrimitive.Content
        data-side={side}
        data-safe-area={safeArea}
        className={cn(
          sheetVariants({ side, size }),
          sheetKeyframeClasses[side as string],
          safeAreaPaddingClass,
          floatSafeAreaMaxHeightClass,
          className
        )}
        // #505: modal な層だけ aria-modal="true" を出す。
        aria-modal={isModal ? true : undefined}
        {...contentProps}
        // #822: consumer の ref は composedContentRef に合成済み。spread より
        // 後ろに置き、内部の callback ref が上書きされないようにする。
        ref={composedContentRef}
        // data-slot は spread より後ろに置く（#339）。前に置くと consumer が
        // data-slot を渡したときに上書きでき、styles/sheet-keyboard.css の
        // `[data-slot="sheet-content"]` 系のルールが丸ごと外れる。
        data-slot="sheet-content"
        // #788: キーボードの上へ持ち上げている間だけ出す（配下のフッターが
        // 補正を重ねないための目印。context と同じ条件）。
        data-keyboard-lifted={keyboardStyle ? "" : undefined}
        style={{
          ...props.style,
          ...keyboardStyle,
          zIndex: resolvedContentZ,
          // 閉じる動きの間は押せない（消えていくシートのボタンを押させない）
          ...(plainMotion.exiting ? { pointerEvents: "none" as const } : null),
        }}
        {...(!hasInternalDesc && { "aria-describedby": ariaDescribedBy })}
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
        onEscapeKeyDown={handleEscapeKeyDown}
      >
        <ModalStackRegistrar onLevelChange={setStackLevel} modal={isModal} />
        <DescribedByLinker contentRef={contentRef} applyDescribedBy={applyDescribedBy} />
        {hasInternalDesc && (
          <DialogPrimitive.Description className="sr-only">
            {description}
          </DialogPrimitive.Description>
        )}
        <SheetKeyboardLiftedContext.Provider value={keyboardStyle != null}>
          {scopedChildren}
        </SheetKeyboardLiftedContext.Provider>
      </DialogPrimitive.Content>
    </SheetPortal>
  )
}

// ============================================================================
// swipeToClose bottom sheet (non-snap)
// ----------------------------------------------------------------------------
// Content-sized sheet (height auto). 全面のどこからでも下へドラッグでき、指に 1:1 で付いてくる。
// 離したら「高さの 30% 超」か「速い下方向の弾き」で閉じ、その速度のままばねで下へ消える。
// 閉じなければ、同じ速度からばねで開いた位置へ戻る。開く途中・戻る途中に押すとその場で止まり、
// 見えている位置から指に付いてくる（useSheetMotion）。開いた位置より上へは引けない（下端に
// 貼り付いた面なので、上へずれると下に隙間が見える）。動きを減らす設定では出入りがフェード。
// ============================================================================

// Nearest vertically-scrollable ancestor (inclusive of `start`), bounded by
// `root`. Used by the full-surface swipe-to-close gesture to decide whether a
// downward swipe belongs to the content (scroll) or should dismiss the sheet:
// we only start a close-drag when the touched scroll region is already at its
// top (scrollTop 0) — or there is nothing scrollable under the finger.
function findScrollableAncestor(
  start: EventTarget | null,
  root: HTMLElement | null
): HTMLElement | null {
  // 押した場所が SVG（リストのアイコン・ボタンの中の絵）でも祖先をたどれるよう
  // Element から始め、スクロールを読むのは HTMLElement だけにする。HTMLElement
  // からしか始めないと、SVG の上から始めた操作はスクロール領域が見つからず
  // 「先頭」と扱われ、スクロール途中の本文を戻そうとした下方向の操作でシートが閉じた。
  let node: Element | null = start instanceof Element ? start : null
  while (node) {
    if (node instanceof HTMLElement) {
      const overflowY = getComputedStyle(node).overflowY
      if (
        (overflowY === "auto" || overflowY === "scroll") &&
        node.scrollHeight > node.clientHeight + 1
      ) {
        return node
      }
    }
    if (node === root) break
    node = node.parentElement
  }
  return null
}

/**
 * snap の中身から始めた指: 押した要素から `root`（中のスクロール領域）までの、縦にスクロールできる
 * 祖先（`root` を含む）。中身が「一番上」かは、このすべてが一番上かで決める（入れ子のリストが
 * 一番上でも、外側がスクロールの途中なら下へ引いた指は外側のスクロールに渡す）。
 */
function verticalScrollChain(start: EventTarget | null, root: HTMLElement | null): HTMLElement[] {
  const chain: HTMLElement[] = []
  let node: Element | null = start instanceof Element ? start : null
  while (node) {
    if (node instanceof HTMLElement) {
      const overflowY = getComputedStyle(node).overflowY
      if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight + 1) {
        chain.push(node)
      }
    }
    if (node === root) break
    node = node.parentElement
  }
  return chain
}

/**
 * マウスで押した所がスクロールバーの上か（押した要素の中身の領域より右・下）。デスクトップで
 * スクロールバーのつまみを下へ引く操作を、シートを下げる指と取り違えないために見る。
 * 重ねて出るスクロールバー（モバイル・macOS の既定）は幅 0 なので常に false。
 */
function isOnScrollbar(target: EventTarget | null, clientX: number, clientY: number): boolean {
  if (!(target instanceof HTMLElement)) return false
  const style = getComputedStyle(target)
  const borderX = (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.borderRightWidth) || 0)
  const borderY = (parseFloat(style.borderTopWidth) || 0) + (parseFloat(style.borderBottomWidth) || 0)
  // 枠線（border）だけの幅は数えない。スクロールバーの幅が無ければ常に false
  const barX = target.offsetWidth - target.clientWidth - borderX
  const barY = target.offsetHeight - target.clientHeight - borderY
  if (barX < 1 && barY < 1) return false
  const rect = target.getBoundingClientRect()
  return (
    (barX >= 1 && clientX >= rect.left + target.clientLeft + target.clientWidth) ||
    (barY >= 1 && clientY >= rect.top + target.clientTop + target.clientHeight)
  )
}

/**
 * マウス・ペンで中身から引いてシートを動かした直後の click を 1 回だけ捨てる（押せる部品の上から
 * 引いたときに、離した所で押下が成立しないように。ポインタを握った要素や押した要素に click を出す
 * ブラウザがある）。捨てるのは `boundary`（シート）の中の click だけ。次に押した（pointerdown）・
 * 少し経った（SUPPRESS_CLICK_AFTER_DRAG_MS）ら外し、続くタップは食わない。
 * タッチは動かした指に click が出ない（タップと認識されない）ので使わない。
 */
const SUPPRESS_CLICK_AFTER_DRAG_MS = 300

function suppressNextClick(boundary: HTMLElement | null): void {
  if (typeof window === "undefined" || boundary == null) return
  const onClick = (e: MouseEvent) => {
    remove()
    if (!(e.target instanceof Node) || !boundary.contains(e.target)) return
    e.preventDefault()
    e.stopPropagation()
  }
  const timer = window.setTimeout(() => remove(), SUPPRESS_CLICK_AFTER_DRAG_MS)
  function remove() {
    window.clearTimeout(timer)
    window.removeEventListener("click", onClick, true)
    window.removeEventListener("pointerdown", remove, true)
  }
  window.addEventListener("click", onClick, true)
  window.addEventListener("pointerdown", remove, true)
}

// #787: 子要素が自分でドラッグ操作を持つ場所。ここから始めたジェスチャは、
// シート / ドロワーの閉じドラッグにせず子要素へ渡す（入力欄の文字選択・
// Slider のつまみ・consumer 独自のジェスチャ）。`data-no-swipe` は consumer
// 向けの opt-out。DS の Slider はつまみ（role="slider"）だけでなくトラックを
// 押してもドラッグが始まるため、Root の data-slot="slider" も含める。
const SWIPE_EXCLUDED_SELECTOR =
  'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="slider"],[data-slot="slider"],[data-no-swipe]'

/**
 * #787: 押した要素が「子要素が操作を持つ場所」（SWIPE_EXCLUDED_SELECTOR）の中か。
 * 判定は `boundary`（シート本体）の内側の祖先だけを見る。ドラッグハンドル
 * （`[data-sheet-drag-handle]`）の中は常に false＝従来どおり掴める。
 */
function isSwipeExcludedTarget(
  target: EventTarget | null,
  boundary: HTMLElement | null
): boolean {
  if (!(target instanceof Element)) return false
  if (target.closest("[data-sheet-drag-handle]") != null) return false
  const hit = target.closest(SWIPE_EXCLUDED_SELECTOR)
  if (hit == null) return false
  // boundary の外（シートを包む祖先）に当たっただけなら対象外。
  return boundary == null || boundary.contains(hit)
}

/**
 * #1013: イベントの対象が、DOM 上 `boundary`（シート本体・段付きシートの中のスクロール領域）の外か。
 * React の合成イベントは Portal の中（シートの中から開いた Select の一覧・メニュー・Dialog・
 * シートの中に書いたシート）からも React の木をたどって届く。DOM 上シートの外から届いた
 * マウスの操作はその部品のもの（文字をなぞる・押したまま項目まで動かして選ぶ）で、シートを
 * 掴む操作ではない。タッチは DOM の要素に付けたリスナで受けるので、ここを通らない。
 */
function isOutsideBoundary(target: EventTarget | null, boundary: HTMLElement | null): boolean {
  if (boundary == null) return false
  return !(target instanceof Node && boundary.contains(target))
}

/**
 * #787: 閉じる方向へドラッグしたとき、まだスクロールできる横スクロール祖先。
 * 指を右へ動かすと中身は右へ動き、scrollLeft は減る。よって right ドロワー
 * （右へ閉じる）は scrollLeft > 0、left ドロワー（左へ閉じる）は末尾まで
 * 達していない（scrollLeft < 最大）ときに、そのドラッグを横スクロールへ渡す。
 */
function findHorizontalScrollableAncestor(
  start: EventTarget | null,
  root: HTMLElement | null,
  side: "left" | "right"
): HTMLElement | null {
  // 押した場所が SVG（チップ内のアイコン等）でも祖先をたどれるよう Element から
  // 始め、scrollLeft を読むのは HTMLElement だけにする。
  let node: Element | null = start instanceof Element ? start : null
  while (node) {
    if (node instanceof HTMLElement) {
      const overflowX = getComputedStyle(node).overflowX
      const maxScroll = node.scrollWidth - node.clientWidth
      if ((overflowX === "auto" || overflowX === "scroll") && maxScroll > 1) {
        const canScroll =
          side === "right" ? node.scrollLeft > 0 : node.scrollLeft < maxScroll - 1
        if (canScroll) return node
      }
    }
    if (node === root) break
    node = node.parentElement
  }
  return null
}

// ボタン・リンクの上ではマウスを押しても文字選択は始まらない（リンクは
// ブラウザのリンクドラッグになる）ので、文字選択の判定から外す。
const NON_SELECTING_TARGET_SELECTOR = 'button,[role="button"],a[href]'

/**
 * #787: マウスで押した場所が「選択できる文字」か。押した要素が空白以外の
 * テキストを直接持ち、シート内の祖先に `user-select: none` が無ければ true。
 * マウスの選択はドラッグ量 6px のスロップを超えた時点ではまだ空のことが
 * 多いため、`getSelection()` を見るだけでは本文の文字選択を守れない。押した
 * 時点で判定して、その回のジェスチャを最初から文字選択に渡す。
 * ドラッグハンドル（`[data-sheet-drag-handle]`）の中は常に false。
 */
function isSelectableTextTarget(
  target: EventTarget | null,
  boundary: HTMLElement | null
): boolean {
  if (!(target instanceof Element)) return false
  if (boundary != null && !boundary.contains(target)) return false
  if (target.closest("[data-sheet-drag-handle]") != null) return false
  const nonSelecting = target.closest(NON_SELECTING_TARGET_SELECTOR)
  if (nonSelecting != null && (boundary == null || boundary.contains(nonSelecting))) {
    return false
  }
  const hasText = Array.from(target.childNodes).some(
    (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim() !== ""
  )
  if (!hasText) return false
  let node: Element | null = target
  while (node) {
    const style = getComputedStyle(node)
    if (
      style.userSelect === "none" ||
      style.getPropertyValue("-webkit-user-select") === "none"
    ) {
      return false
    }
    if (node === boundary) break
    node = node.parentElement
  }
  return true
}

/** #787: ジェスチャ開始時点の選択範囲（開始前から残っている選択と区別する）。 */
interface SelectionSnapshot {
  anchorNode: Node | null
  anchorOffset: number
  focusNode: Node | null
  focusOffset: number
}

function readSelection(): Selection | null {
  if (typeof window === "undefined" || typeof window.getSelection !== "function") return null
  return window.getSelection()
}

function snapshotSelection(): SelectionSnapshot | null {
  const sel = readSelection()
  if (!sel) return null
  return {
    anchorNode: sel.anchorNode,
    anchorOffset: sel.anchorOffset,
    focusNode: sel.focusNode,
    focusOffset: sel.focusOffset,
  }
}

/**
 * #787: このジェスチャでマウスがシート内の文字を選び始めたか。
 * ページ全体の選択ではなく `boundary`（シート本体）内の選択だけを見て、
 * ジェスチャ開始時から変わっていない選択（前の操作の残り）は数えない。
 * 押した場所の判定（isSelectableTextTarget）を補う保険で、文字の無い余白から
 * 押して文字の上へなぞった場合を拾う。
 */
function hasNewTextSelectionWithin(
  boundary: HTMLElement | null,
  before: SelectionSnapshot | null
): boolean {
  const sel = readSelection()
  if (!sel || sel.isCollapsed || sel.toString().length === 0) return false
  if (
    boundary != null &&
    !(sel.anchorNode != null && boundary.contains(sel.anchorNode)) &&
    !(sel.focusNode != null && boundary.contains(sel.focusNode))
  ) {
    return false
  }
  if (
    before != null &&
    before.anchorNode === sel.anchorNode &&
    before.anchorOffset === sel.anchorOffset &&
    before.focusNode === sel.focusNode &&
    before.focusOffset === sel.focusOffset
  ) {
    return false
  }
  return true
}

interface SwipeToCloseBottomSheetProps
  extends Omit<React.ComponentProps<typeof DialogPrimitive.Content>, "autoFocus"> {
  side: "bottom" | "bottom-glass"
  className?: string
  glassOverlay?: boolean
  /** #158: overlay 要素への追加 className（escape hatch）。 */
  overlayClassName?: string
  /** #158: グローバル open-sheet スタックでの深度（0=最初に開いたシート）。 */
  stackLevel?: number
  /** #166: stackLevel の変更を親（SheetContent）へ伝える。Registrar 用。 */
  onStackLevelChange?: (level: number) => void
  /** #158: このシートの content z-index（自動算出 or zIndex prop で上書き済みの値）。 */
  contentZIndex?: number
  container?: HTMLElement | null
  padding?: boolean
  /** #706: キーボード表示中の高さ上限から上端の safe-area を引く（SheetContent の safeArea） */
  safeArea?: boolean
  description?: React.ReactNode
  autoFocus?: LayerAutoFocusTarget
  restoreFocusOnClose?: boolean
  closeOnEsc?: boolean
  restoreFocusRef?: React.RefObject<HTMLElement | null>
  children?: React.ReactNode
}

function SwipeToCloseBottomSheet({
  side,
  className,
  glassOverlay,
  overlayClassName,
  stackLevel,
  onStackLevelChange,
  contentZIndex,
  container,
  padding = true,
  safeArea = true,
  description,
  autoFocus,
  restoreFocusOnClose = true,
  closeOnEsc = true,
  restoreFocusRef,
  children,
  style,
  ref,
  ...props
}: SwipeToCloseBottomSheetProps) {
  const isModal = useModality()
  const hasInternalDesc = description != null && description !== false
  const {
    "aria-describedby": ariaDescribedBy,
    ...contentProps
  } = props
  const rootCtx = React.useContext(SheetRootContext)
  const startYRef = React.useRef(0)
  const startXRef = React.useRef(0)
  // Per-gesture decision: null = undecided, "drag" = closing the sheet,
  // "scroll" = let the content scroll (we stay out of the way).
  const decisionRef = React.useRef<null | "drag" | "scroll">(null)
  // ドラッグ中か（touchmove のリスナから同期で読む。state にすると指が動くたびに描き直す）
  const draggingRef = React.useRef(false)
  // 掴んだ瞬間の位置（offset）。指の移動量をここに足す（目標の位置から再開して跳ばない）
  const startOffsetRef = React.useRef(0)
  // 指の速度（離した瞬間の速度をばねの初速と閉じる判定に使う）
  const [tracker] = React.useState(createVelocityTracker)
  const scrollerRef = React.useRef<HTMLElement | null>(null)
  const onHandleRef = React.useRef(false)
  // #787: この回のジェスチャがマウス由来か（文字選択の判定はマウスだけで行う）。
  const fromMouseRef = React.useRef(false)
  // #787: マウスで押した時点の選択範囲（前の操作の残りを文字選択と誤認しない）。
  const selectionAtStartRef = React.useRef<SelectionSnapshot | null>(null)
  const sheetRef = React.useRef<HTMLDivElement>(null)
  const { applyDescribedBy } = useDescribedByLink(
    sheetRef,
    "sheet-description",
    !hasInternalDesc && ariaDescribedBy == null
  )
  // `close()` lives on a context value whose identity can change; mirror it in
  // a ref so the once-bound touch listeners always call the current one. Synced
  // in an effect (not during render) to respect React's no-ref-writes-in-render
  // rule — the listeners only read it at gesture-end, long after commit.
  const rootCtxRef = React.useRef(rootCtx)
  React.useEffect(() => {
    rootCtxRef.current = rootCtx
  }, [rootCtx])
  // Keep the sheet inside the region above the on-screen keyboard so its top
  // edge (title / drag handle) never scrolls off the top of the viewport.
  const { keyboardInset, visibleHeight } = useVisualViewportInset()
  // While the keyboard is open, lift the sheet above it (bottom) and cap its
  // height to the visible region (maxHeight). undefined when no keyboard.
  const keyboardStyle = resolveBottomSheetKeyboardStyle(keyboardInset, visibleHeight, false, safeArea)
  const handleOpenAutoFocus = (event: Event) => {
    captureOpener(restoreFocusRef)
    props.onOpenAutoFocus?.(event)
    if (event.defaultPrevented || autoFocus == null) return
    event.preventDefault()
    if (autoFocus === false) return
    window.requestAnimationFrame(() => {
      focusLayerTarget(sheetRef.current, autoFocus, "sheet-title")
    })
  }
  const handleCloseAutoFocus = (event: Event) => {
    // #789: 記録は開閉ごとに使い切る（ref は常時マウントの SheetContent が持つ）。
    // 変種の付け替え（開いたまま）では使い切らない。詳細は handleSheetCloseAutoFocus。
    handleSheetCloseAutoFocus(event, {
      restoreFocusRef,
      sheetRoot: rootCtx,
      restoreFocusOnClose,
      onCloseAutoFocus: props.onCloseAutoFocus,
    })
  }
  const handleEscapeKeyDown = (event: KeyboardEvent) => {
    props.onEscapeKeyDown?.(event)
    // #809: IME 変換中の Esc は変換の取り消しに使われるので閉じない。
    guardEscapeDuringIme(event)
    if (!closeOnEsc) event.preventDefault()
  }

  const { motion, present, exiting, settle, attach, overlayRef, grabbedRef, grabOnPress, measure } =
    useEdgeSheetMotion(rootCtx, sheetRef, "bottom")

  // ── Unified pointer/touch gesture ──────────────────────────────────────────
  // The close-drag must work anywhere on the sheet, not just the handle. On
  // touch devices the scrollable body has an effective `touch-action: pan-y`,
  // so the browser claims a vertical drag as a scroll/overscroll and fires
  // `pointercancel` before our pointer-based drag commits — the sheet only
  // "twitches" and springs back. The robust fix is to drive the gesture from a
  // non-passive `touchmove` listener and `preventDefault()` once we decide it's
  // a close-drag: that both blocks native scrolling and keeps touch events
  // flowing. Pointer handlers stay for mouse only (no cancellation problem).
  const beginGesture = React.useCallback(
    (
      clientX: number,
      clientY: number,
      target: EventTarget | null,
      t: number,
      fromMouse = false
    ) => {
      startYRef.current = clientY
      startXRef.current = clientX
      decisionRef.current = null
      draggingRef.current = false
      grabbedRef.current = false
      tracker.reset()
      tracker.add(clientY, t)
      fromMouseRef.current = fromMouse
      selectionAtStartRef.current = fromMouse ? snapshotSelection() : null
      // The drag indicator is always a valid grab target regardless of scroll
      // position; elsewhere the gesture must start at the top of the content.
      onHandleRef.current =
        target instanceof Element &&
        target.closest("[data-sheet-drag-handle]") != null
      scrollerRef.current = findScrollableAncestor(target, sheetRef.current)
      // #787: 入力欄・Slider・data-no-swipe から始めた操作と、マウスで選択
      // できる文字の上から始めた操作（文字選択）は子要素のもの。この回は
      // 最初から "scroll" にして、以後の判定も走らせない。タッチの文字選択は
      // 長押しで始まりドラッグと競合しないため、文字の判定はマウスだけ。
      // #1013: DOM 上シートの外（シートの中から開いた Dialog など Portal の中）から始めた操作も
      // その部品のもの（Dialog の入力欄で文字をなぞる等）。
      if (
        isOutsideBoundary(target, sheetRef.current) ||
        isSwipeExcludedTarget(target, sheetRef.current) ||
        (fromMouse && isSelectableTextTarget(target, sheetRef.current))
      ) {
        decisionRef.current = "scroll"
        return
      }
      // 閉じる途中は取り消せない（開閉は親が決めたもの）ので掴まない。
      if (!grabOnPress()) {
        decisionRef.current = "scroll"
        return
      }
      startOffsetRef.current = motion.offset
      measure()
    },
    [motion, tracker, grabOnPress, measure, grabbedRef]
  )

  // Returns true once the gesture is claimed as a close-drag (caller should
  // `preventDefault()` for touch so the browser stops scrolling).
  // `outside`: DOM 上シートの外（Portal の中）から届いた動き（#1013。マウスだけ）
  const moveGesture = React.useCallback(
    (clientX: number, clientY: number, t: number, outside = false): boolean => {
      if (decisionRef.current === "scroll") return false
      const dy = clientY - startYRef.current
      const dx = clientX - startXRef.current
      if (decisionRef.current === null) {
        // A close-drag may begin on the drag handle regardless of scroll
        // position; elsewhere it must start while the touched scroll region is
        // at its top (otherwise the gesture belongs to the content's scroll).
        const atTop =
          onHandleRef.current ||
          !scrollerRef.current ||
          scrollerRef.current.scrollTop <= 0
        // #1013: まだ決まっていない間に DOM 上シートの外（シートの中から開いた Select の一覧・
        // メニューの上）から届いた動きは、その部品のもの（押したまま項目まで動かして離す選び方）。
        // 遊び幅に関係なく、この回はシートを動かさない。ドラッグと決まった後はシートがポインタを
        // 握るので、外へ出ても今までどおり付いてくる。
        let decision = outside ? "scroll" : decideSwipeGesture(dy, dx, atTop)
        if (decision === null) return false // below slop — keep waiting
        // 動いている途中を掴んだ回は、開く向き（上）へ押しても見えている位置から指に付いてくる。
        // ハンドルか、指の下にスクロールする領域が無いときだけ（本文のスクロールは奪わない）。
        if (
          !outside &&
          decision === "scroll" &&
          grabbedRef.current &&
          Math.abs(dy) > Math.abs(dx) &&
          (onHandleRef.current || !scrollerRef.current)
        ) {
          decision = "drag"
        }
        // #787: 文字の無い余白から押して文字をなぞり始めた場合の保険。
        // このジェスチャで始まったシート内の選択があれば文字選択として扱う。
        // ハンドルからは従来どおり常に掴める。
        if (
          decision === "drag" &&
          fromMouseRef.current &&
          !onHandleRef.current &&
          hasNewTextSelectionWithin(sheetRef.current, selectionAtStartRef.current)
        ) {
          decision = "scroll"
        }
        decisionRef.current = decision
        if (decision === "drag") {
          // 止まっていたシートは、ドラッグと決まった時点で掴む（その間に閉じ始めていたら掴まない）
          if (!grabbedRef.current) {
            if (!motion.grab()) {
              decisionRef.current = "scroll"
              return false
            }
            grabbedRef.current = true
          }
          draggingRef.current = true
        } else {
          // 本文のスクロール等に渡した: 掴んで止めた動きを続ける
          if (grabbedRef.current) motion.resume()
          grabbedRef.current = false
          return false
        }
      }
      if (draggingRef.current) {
        tracker.add(clientY, t)
        // 掴んだ位置から指に 1:1。下方向だけ（開いた位置より上へは引けない）。
        motion.drag(Math.max(0, startOffsetRef.current + dy))
        return true
      }
      return false
    },
    [motion, tracker, grabbedRef]
  )

  const endGesture = React.useCallback((t: number) => {
    const wasDragging = draggingRef.current
    const grabbed = grabbedRef.current
    draggingRef.current = false
    grabbedRef.current = false
    decisionRef.current = null
    if (!wasDragging) {
      // 掴んだが動かさなかった（タップ）: 掴む前の動き（開く途中など）を続ける
      if (grabbed) motion.resume()
      return
    }
    const h = sheetRef.current?.offsetHeight ?? 0
    // 速度（px/秒）。離す前に指を止めていたら 0（止まる前の勢いで閉じない）。
    const velocity = tracker.velocity(t)
    tracker.reset()
    // 距離（高さの 30% 超）か、速い下方向の弾き（0.5px/ms 超）で閉じる
    const dismiss = decideSwipeDismiss(motion.offset, h, velocity / 1000)
    // 先にばねで戻し始めてから閉じる。親が閉じたら（open が false になったら）、同じ位置と
    // 速度のまま下へ出ていく。親が閉じなかったら（制御版で開いたまま）そのまま元の位置へ戻る。
    settle(0, velocity)
    if (dismiss) rootCtxRef.current?.close()
  }, [motion, tracker, settle, grabbedRef])

  // Touch path: non-passive so `preventDefault()` actually suppresses native
  // scroll. Bound imperatively because React's synthetic touch listeners are
  // passive and cannot preventDefault.
  //
  // Attached from a CALLBACK REF, not a mount effect. This component mounts
  // while the dialog is still closed — DialogPrimitive.Content renders null
  // until open — so a mount-time effect saw `sheetRef.current === null`,
  // returned early, and (its deps being stable callbacks) never ran again:
  // the listeners never attached and swipe-to-close silently no-oped on
  // every touch device. The mouse pointer path (React props, bound whenever
  // the node exists) kept working, which masked the bug on desktop. The
  // callback ref fires exactly when the node appears/disappears, so the
  // listeners' lifecycle tracks the DOM node instead of this component.
  const detachTouchRef = React.useRef<(() => void) | null>(null)
  const attachTouchListeners = React.useCallback(
    (el: HTMLDivElement | null) => {
      sheetRef.current = el
      // #485: ノードが DOM に現れたその瞬間に aria-describedby を確定させる
      // （初期フォーカス前に紐付けたいので effect まで待たない）。
      applyDescribedBy()
      // 要素が現れたら入場を始める（Portal は開いた次の commit で中身を挿入する）
      attach(el)
      detachTouchRef.current?.()
      detachTouchRef.current = null
      if (!el) return
      const onTouchStart = (e: TouchEvent) => {
        if (e.touches.length !== 1) return
        const t = e.touches[0]
        beginGesture(t.clientX, t.clientY, e.target, e.timeStamp)
      }
      const onTouchMove = (e: TouchEvent) => {
        if (e.touches.length !== 1) return
        const t = e.touches[0]
        if (moveGesture(t.clientX, t.clientY, e.timeStamp)) e.preventDefault()
      }
      const onTouchEnd = (e: TouchEvent) => endGesture(e.timeStamp)
      el.addEventListener("touchstart", onTouchStart, { passive: true })
      el.addEventListener("touchmove", onTouchMove, { passive: false })
      el.addEventListener("touchend", onTouchEnd, { passive: true })
      el.addEventListener("touchcancel", onTouchEnd, { passive: true })
      detachTouchRef.current = () => {
        el.removeEventListener("touchstart", onTouchStart)
        el.removeEventListener("touchmove", onTouchMove)
        el.removeEventListener("touchend", onTouchEnd)
        el.removeEventListener("touchcancel", onTouchEnd)
      }
    },
    [beginGesture, moveGesture, endGesture, applyDescribedBy, attach]
  )
  // #822: consumer の ref と合成する（上書きされるとタッチリスナが付かない）。
  const composedSheetRef = useComposedRef<HTMLDivElement>(attachTouchListeners, ref)

  const armPointerRelease = useNextPointerRelease(present)

  // Pointer path: mouse only. Touch is handled by the non-passive listeners
  // above; double-handling here would re-introduce the cancellation race.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return
    if (e.button != null && e.button !== 0) return
    beginGesture(e.clientX, e.clientY, e.target, e.timeStamp, true)
    // 動いている途中を掴んだら、シートの外で離しても必ず終える（ポインタを握るのはドラッグと
    // 決まってから。それまでに外へ出て離すと pointerup が Content に届かず、止めたまま残る）。
    if (grabbedRef.current) armPointerRelease(endGesture)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return
    // マウスはボタン非押下 (hover) のとき drag しない。ハンドラはコンテンツ全面に
    // 付いており、pointerdown を伴わない素の mousemove でも発火するため、
    // buttons===0 を弾かないと startYRef(初期0) 基準の dy でシートがカーソルに
    // 追従してしまう（デスクトップでシートを開くと高さがマウスに付いてくるバグ）。
    if (e.buttons === 0) return
    if (moveGesture(e.clientX, e.clientY, e.timeStamp, isOutsideBoundary(e.target, e.currentTarget))) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // setPointerCapture は未対応環境で例外を投げるため無視
      }
    }
  }

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return
    endGesture(e.timeStamp)
  }

  if (!present) return null

  return (
    <SheetPortal container={container} forceMount={rootCtx ? true : undefined}>
      <SheetOverlay
        glass={glassOverlay}
        className={overlayClassName}
        stackLevel={stackLevel}
        motionDriven
        ref={overlayRef}
      />
      <DialogPrimitive.Content
        data-side={side}
        // #706: CSS フォールバック（sheet-keyboard.css）が safe-area の控除を opt-out できるよう出す
        data-safe-area={safeArea}
        className={cn(
          sheetVariants({ side }),
          // swipeToClose mode: 高さに制約がないと viewport より高いシートの
          // top (タイトル / ドラッグハンドル) が画面外にはみ出すため
          // 自動で max-h-[90dvh] + overflow-y-auto を付与。
          // snap mode は activeSnapPoint で高さ制御するので別途。
          // overscroll-y-none: 先頭での引き下げ時に iOS のラバーバンドが
          // ジェスチャを先取りすると preventDefault が効かず close-drag が
          // 始められないため、contain ではなく none（ローカルバウンスも禁止）。
          // #164: 非swipe版（下の非snap SheetContent 分岐）と同じ flex 化。
          // 子が min-h-full flex flex-col（DetailSheetScaffold 等）を書いても
          // max-height を超えて伸びないよう、この Content 自体を flex コンテナ
          // にする（子の flex-1 min-h-0 が親の高さキャップ内で効くようになる）。
          "flex flex-col max-h-[90dvh] overflow-y-auto overscroll-y-none",
          padding && "p-6",
          className,
        )}
        style={{
          ...style,
          // While the keyboard is open, lift the sheet above it (bottom) and
          // cap its height to the visible region (maxHeight). These inline
          // values override the variant's `bottom-0` / `max-h-[90dvh]`. When no
          // keyboard is present both are inert and the CSS defaults apply.
          ...keyboardStyle,
          // transform・不透明度は useSheetMotion が直接書く（ここに書くと描き直しのたびに戻される）。
          // transition は付けない（指やばねの位置に遅れて付いてくるため）。
          transition: "none",
          willChange: "transform",
          zIndex: contentZIndex,
          ...(exiting ? { pointerEvents: "none" as const } : null),
        }}
        // #505: modal な層だけ aria-modal="true" を出す。
        aria-modal={isModal ? true : undefined}
        {...contentProps}
        // #822: 合成済みの ref を spread より後ろに置く。
        ref={composedSheetRef}
        // data-slot は spread より後ろに置く（#339）。前に置くと consumer が
        // data-slot を渡したときに上書きでき、styles/sheet-keyboard.css の
        // `[data-slot="sheet-content"]` 系のルールが丸ごと外れる。
        data-slot="sheet-content"
        // #788: キーボードの上へ持ち上げている間だけ出す。
        data-keyboard-lifted={keyboardStyle ? "" : undefined}
        // Full-surface swipe-to-close: handlers live on the content root so a
        // downward swipe anywhere can dismiss. onPointerMove gates on scroll
        // position so it never steals the content's own scroll gesture.
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        {...(!hasInternalDesc && { "aria-describedby": ariaDescribedBy })}
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
        onEscapeKeyDown={handleEscapeKeyDown}
      >
        {onStackLevelChange && (
          <ModalStackRegistrar onLevelChange={onStackLevelChange} modal={isModal} />
        )}
        <DescribedByLinker contentRef={sheetRef} applyDescribedBy={applyDescribedBy} />
        {hasInternalDesc && (
          <DialogPrimitive.Description className="sr-only">
            {description}
          </DialogPrimitive.Description>
        )}
        <div
          data-sheet-drag-handle
          className={cn(
            "shrink-0 cursor-grab active:cursor-grabbing select-none",
            // Pull the indicator row out of the sheet's own padding so it
            // sits flush against the top edge, matching the snap-mode layout.
            padding && "-mx-6 -mt-6"
          )}
          // touch-action:none keeps the handle an always-valid grab target —
          // touches here never scroll, and onHandleRef makes it draggable
          // regardless of the content's scroll position.
          style={{ touchAction: "none" }}
        >
          <SheetDragIndicator />
        </div>
        <SheetKeyboardLiftedContext.Provider value={keyboardStyle != null}>
          {children}
        </SheetKeyboardLiftedContext.Provider>
      </DialogPrimitive.Content>
    </SheetPortal>
  )
}

// ============================================================================
// swipeToClose side drawer (left / right)
// ----------------------------------------------------------------------------
// Full-height drawer that dismisses by dragging toward its anchored edge:
// rightward for side="right", leftward for side="left". We reuse the same pure
// decision helpers as the bottom sheet by projecting the pointer delta onto the
// drawer's "close axis" (projectCloseAxisDelta): a horizontal-dominant drag in
// the close direction drives the dismiss, while a vertical-dominant gesture is
// left to the content's own scroll. Simpler than the bottom path — no keyboard
// inset, no drag-handle affordance, and no vertical scroll-position gate (a
// horizontal drag never conflicts with the body's vertical scroll). Children
// that own a horizontal drag (Slider, inputs, horizontal scrollers that can
// still scroll in the close direction, `data-no-swipe`) keep it (#787).
// ============================================================================

interface SwipeToCloseSideDrawerProps
  extends Omit<React.ComponentProps<typeof DialogPrimitive.Content>, "autoFocus"> {
  side: "left" | "right"
  /** 幅の段（SheetContent の `size` をそのまま受ける）。 */
  size?: "sm" | "md" | "lg"
  className?: string
  glassOverlay?: boolean
  /** #158: overlay 要素への追加 className（escape hatch）。 */
  overlayClassName?: string
  /** #158: グローバル open-sheet スタックでの深度（0=最初に開いたシート）。 */
  stackLevel?: number
  /** #166: stackLevel の変更を親（SheetContent）へ伝える。Registrar 用。 */
  onStackLevelChange?: (level: number) => void
  /** #158: このシートの content z-index（自動算出 or zIndex prop で上書き済みの値）。 */
  contentZIndex?: number
  container?: HTMLElement | null
  padding?: boolean
  /** #1075: 上・下・出てくる側の安全域を余白に足す（SheetContent の safeArea。既定 true） */
  safeArea?: boolean
  description?: React.ReactNode
  autoFocus?: LayerAutoFocusTarget
  restoreFocusOnClose?: boolean
  closeOnEsc?: boolean
  restoreFocusRef?: React.RefObject<HTMLElement | null>
  children?: React.ReactNode
}

function SwipeToCloseSideDrawer({
  side,
  size,
  className,
  glassOverlay,
  overlayClassName,
  stackLevel,
  onStackLevelChange,
  contentZIndex,
  container,
  padding = true,
  safeArea = true,
  description,
  autoFocus,
  restoreFocusOnClose = true,
  closeOnEsc = true,
  restoreFocusRef,
  children,
  style,
  ref,
  ...props
}: SwipeToCloseSideDrawerProps) {
  const isModal = useModality()
  const hasInternalDesc = description != null && description !== false
  const {
    "aria-describedby": ariaDescribedBy,
    ...contentProps
  } = props
  const rootCtx = React.useContext(SheetRootContext)
  const startXRef = React.useRef(0)
  const startYRef = React.useRef(0)
  const decisionRef = React.useRef<null | "drag" | "scroll">(null)
  const draggingRef = React.useRef(false)
  // 下シートと同じ: 掴んだ瞬間の位置・閉じる向きの指の速度
  const startOffsetRef = React.useRef(0)
  const [tracker] = React.useState(createVelocityTracker)
  // #787: この回のジェスチャがマウス由来か（文字選択の判定はマウスだけで行う）。
  const fromMouseRef = React.useRef(false)
  // #787: マウスで押した時点の選択範囲（前の操作の残りを文字選択と誤認しない）。
  const selectionAtStartRef = React.useRef<SelectionSnapshot | null>(null)
  const sheetRef = React.useRef<HTMLDivElement>(null)
  const { applyDescribedBy } = useDescribedByLink(
    sheetRef,
    "sheet-description",
    !hasInternalDesc && ariaDescribedBy == null
  )
  const rootCtxRef = React.useRef(rootCtx)
  React.useEffect(() => {
    rootCtxRef.current = rootCtx
  }, [rootCtx])

  const handleOpenAutoFocus = (event: Event) => {
    captureOpener(restoreFocusRef)
    props.onOpenAutoFocus?.(event)
    if (event.defaultPrevented || autoFocus == null) return
    event.preventDefault()
    if (autoFocus === false) return
    window.requestAnimationFrame(() => {
      focusLayerTarget(sheetRef.current, autoFocus, "sheet-title")
    })
  }
  const handleCloseAutoFocus = (event: Event) => {
    // #789: 記録は開閉ごとに使い切る（ref は常時マウントの SheetContent が持つ）。
    // 変種の付け替え（開いたまま）では使い切らない。詳細は handleSheetCloseAutoFocus。
    handleSheetCloseAutoFocus(event, {
      restoreFocusRef,
      sheetRoot: rootCtx,
      restoreFocusOnClose,
      onCloseAutoFocus: props.onCloseAutoFocus,
    })
  }
  const handleEscapeKeyDown = (event: KeyboardEvent) => {
    props.onEscapeKeyDown?.(event)
    // #809: IME 変換中の Esc は変換の取り消しに使われるので閉じない。
    guardEscapeDuringIme(event)
    if (!closeOnEsc) event.preventDefault()
  }

  // 出入り（横から出て横へ帰る）・ドラッグ後の着地をばねで動かす（下シートと共通）
  const { motion, present, exiting, settle, attach, overlayRef, grabbedRef, grabOnPress, measure } =
    useEdgeSheetMotion(rootCtx, sheetRef, side)

  const beginGesture = React.useCallback(
    (
      clientX: number,
      clientY: number,
      target: EventTarget | null,
      t: number,
      fromMouse = false
    ) => {
      startXRef.current = clientX
      startYRef.current = clientY
      decisionRef.current = null
      draggingRef.current = false
      grabbedRef.current = false
      tracker.reset()
      tracker.add(0, t)
      fromMouseRef.current = fromMouse
      selectionAtStartRef.current = fromMouse ? snapshotSelection() : null
      // #787: 入力欄・Slider・data-no-swipe から始めた操作、マウスで選択できる
      // 文字の上から始めた操作（文字選択）、閉じる方向へまだスクロールできる
      // 横スクロール領域の中から始めた操作は子要素のもの。
      // #1013: DOM 上ドロワーの外（Portal の中）から始めた操作も同じ（下シートと同じ）。
      if (
        isOutsideBoundary(target, sheetRef.current) ||
        isSwipeExcludedTarget(target, sheetRef.current) ||
        (fromMouse && isSelectableTextTarget(target, sheetRef.current)) ||
        findHorizontalScrollableAncestor(target, sheetRef.current, side) != null
      ) {
        decisionRef.current = "scroll"
        return
      }
      // 閉じる途中は取り消せないので掴まない
      if (!grabOnPress()) {
        decisionRef.current = "scroll"
        return
      }
      startOffsetRef.current = motion.offset
      measure()
    },
    [side, motion, tracker, grabOnPress, measure, grabbedRef]
  )

  // Returns true once the gesture is claimed as a close-drag (caller should
  // preventDefault() for touch so the browser stops any horizontal panning).
  // `outside`: DOM 上ドロワーの外（Portal の中）から届いた動き（#1013。マウスだけ）
  const moveGesture = React.useCallback(
    (clientX: number, clientY: number, t: number, outside = false): boolean => {
      if (decisionRef.current === "scroll") return false
      const dx = clientX - startXRef.current
      const dy = clientY - startYRef.current
      const { primary, cross } = projectCloseAxisDelta(dx, dy, side)
      if (decisionRef.current === null) {
        // atStart=true: a horizontal close-drag never competes with the body's
        // vertical scroll, so there is no scroll-position gate to apply.
        // #1013: まだ決まっていない間に DOM 上ドロワーの外（Select の一覧・メニューの上）から届いた
        // 動きは、その部品のもの。遊び幅に関係なく、この回はドロワーを動かさない（下シートと同じ）
        let decision = outside ? "scroll" : decideSwipeGesture(primary, cross, true)
        if (decision === null) return false // below slop — keep waiting
        // 動いている途中を掴んだ回は、開く向きへ押しても見えている位置から指に付いてくる
        if (!outside && decision === "scroll" && grabbedRef.current && Math.abs(primary) > Math.abs(cross)) {
          decision = "drag"
        }
        // #787: 文字の無い余白から押して文字をなぞり始めた場合の保険。
        // このジェスチャで始まったドロワー内の選択があればドロワーを動かさない。
        if (
          decision === "drag" &&
          fromMouseRef.current &&
          hasNewTextSelectionWithin(sheetRef.current, selectionAtStartRef.current)
        ) {
          decision = "scroll"
        }
        decisionRef.current = decision
        if (decision === "drag") {
          // 止まっていたシートは、ドラッグと決まった時点で掴む（その間に閉じ始めていたら掴まない）
          if (!grabbedRef.current) {
            if (!motion.grab()) {
              decisionRef.current = "scroll"
              return false
            }
            grabbedRef.current = true
          }
          draggingRef.current = true
        } else {
          if (grabbedRef.current) motion.resume()
          grabbedRef.current = false
          return false
        }
      }
      if (draggingRef.current) {
        tracker.add(primary, t)
        // 掴んだ位置から指に 1:1。閉じる向きだけ（さらに開く向きへは引けない）。
        motion.drag(Math.max(0, startOffsetRef.current + primary))
        return true
      }
      return false
    },
    [side, motion, tracker, grabbedRef]
  )

  const endGesture = React.useCallback((t: number) => {
    const wasDragging = draggingRef.current
    const grabbed = grabbedRef.current
    draggingRef.current = false
    grabbedRef.current = false
    decisionRef.current = null
    if (!wasDragging) {
      if (grabbed) motion.resume()
      return
    }
    // 距離の 30% は閉じる向きの大きさ（幅）で決める
    const w = sheetRef.current?.offsetWidth ?? 0
    const velocity = tracker.velocity(t)
    tracker.reset()
    const dismiss = decideSwipeDismiss(motion.offset, w, velocity / 1000)
    // 下シートと同じく、戻し始めてから閉じる（親が閉じたら同じ速度のまま横へ出ていく）
    settle(0, velocity)
    if (dismiss) rootCtxRef.current?.close()
  }, [motion, tracker, settle, grabbedRef])

  const detachTouchRef = React.useRef<(() => void) | null>(null)
  const attachTouchListeners = React.useCallback(
    (el: HTMLDivElement | null) => {
      sheetRef.current = el
      // #485: ノードが DOM に現れたその瞬間に aria-describedby を確定させる
      // （初期フォーカス前に紐付けたいので effect まで待たない）。
      applyDescribedBy()
      // 要素が現れたら入場を始める（Portal は開いた次の commit で中身を挿入する）
      attach(el)
      detachTouchRef.current?.()
      detachTouchRef.current = null
      if (!el) return
      const onTouchStart = (e: TouchEvent) => {
        if (e.touches.length !== 1) return
        const t = e.touches[0]
        beginGesture(t.clientX, t.clientY, e.target, e.timeStamp)
      }
      const onTouchMove = (e: TouchEvent) => {
        if (e.touches.length !== 1) return
        const t = e.touches[0]
        if (moveGesture(t.clientX, t.clientY, e.timeStamp)) e.preventDefault()
      }
      const onTouchEnd = (e: TouchEvent) => endGesture(e.timeStamp)
      el.addEventListener("touchstart", onTouchStart, { passive: true })
      el.addEventListener("touchmove", onTouchMove, { passive: false })
      el.addEventListener("touchend", onTouchEnd, { passive: true })
      el.addEventListener("touchcancel", onTouchEnd, { passive: true })
      detachTouchRef.current = () => {
        el.removeEventListener("touchstart", onTouchStart)
        el.removeEventListener("touchmove", onTouchMove)
        el.removeEventListener("touchend", onTouchEnd)
        el.removeEventListener("touchcancel", onTouchEnd)
      }
    },
    [beginGesture, moveGesture, endGesture, applyDescribedBy, attach]
  )
  // #822: consumer の ref と合成する（上書きされるとタッチリスナが付かない）。
  const composedSheetRef = useComposedRef<HTMLDivElement>(attachTouchListeners, ref)

  const armPointerRelease = useNextPointerRelease(present)

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return
    if (e.button != null && e.button !== 0) return
    beginGesture(e.clientX, e.clientY, e.target, e.timeStamp, true)
    // 動いている途中を掴んだら、シートの外で離しても必ず終える（ポインタを握るのはドラッグと
    // 決まってから。それまでに外へ出て離すと pointerup が Content に届かず、止めたまま残る）。
    if (grabbedRef.current) armPointerRelease(endGesture)
  }
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return
    if (e.buttons === 0) return
    if (moveGesture(e.clientX, e.clientY, e.timeStamp, isOutsideBoundary(e.target, e.currentTarget))) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // setPointerCapture は未対応環境で例外を投げるため無視
      }
    }
  }
  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return
    endGesture(e.timeStamp)
  }

  if (!present) return null

  return (
    <SheetPortal container={container} forceMount={rootCtx ? true : undefined}>
      <SheetOverlay
        glass={glassOverlay}
        className={overlayClassName}
        stackLevel={stackLevel}
        motionDriven
        ref={overlayRef}
      />
      <DialogPrimitive.Content
        data-side={side}
        data-safe-area={safeArea}
        className={cn(
          sheetVariants({ side, size }),
          // Block horizontal overscroll (e.g. browser back-swipe) so the
          // close-drag owns the horizontal axis; the body still scrolls
          // vertically.
          "overscroll-x-none",
          sideSheetPaddingClass(side, padding, safeArea),
          className,
        )}
        style={{
          ...style,
          // transform・不透明度は useSheetMotion が直接書く。出入りの keyframe も付けない
          // （sheetKeyframeClasses は通常版だけ）。
          transition: "none",
          willChange: "transform",
          zIndex: contentZIndex,
          ...(exiting ? { pointerEvents: "none" as const } : null),
        }}
        // #505: modal な層だけ aria-modal="true" を出す。
        aria-modal={isModal ? true : undefined}
        {...contentProps}
        // #822: 合成済みの ref を spread より後ろに置く。
        ref={composedSheetRef}
        // data-slot は spread より後ろに置く（#339）。前に置くと consumer が
        // data-slot を渡したときに上書きでき、styles/sheet-keyboard.css の
        // `[data-slot="sheet-content"]` 系のルールが丸ごと外れる。
        data-slot="sheet-content"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        {...(!hasInternalDesc && { "aria-describedby": ariaDescribedBy })}
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
        onEscapeKeyDown={handleEscapeKeyDown}
      >
        {onStackLevelChange && (
          <ModalStackRegistrar onLevelChange={onStackLevelChange} modal={isModal} />
        )}
        <DescribedByLinker contentRef={sheetRef} applyDescribedBy={applyDescribedBy} />
        {hasInternalDesc && (
          <DialogPrimitive.Description className="sr-only">
            {description}
          </DialogPrimitive.Description>
        )}
        {/*
          #788: ドロワーは持ち上げない。context は Portal を越えて伝わるため、
          持ち上がったシートの中から開いたドロワーにも true が漏れないよう
          明示的に false で切る。
        */}
        <SheetKeyboardLiftedContext.Provider value={false}>
          {children}
        </SheetKeyboardLiftedContext.Provider>
      </DialogPrimitive.Content>
    </SheetPortal>
  )
}

// ============================================================================
// Snap-mode bottom sheet
// ----------------------------------------------------------------------------
// - Height is fixed to `maxSnap * 100svh`
// - translateY = offset / maxSnap * 100%（offset = maxSnap - 見えている比率。止まると
//   (maxSnap - activeRatio) / maxSnap * 100%）
// - Drag on the indicator row moves the sheet（指に 1:1。動いている途中でも掴める）
// - 離したら「勢いのまま止まる位置」に一番近い段へ、指の速度を初速にしてばねで着地する。
//   予測が一番下の段の半分より下で dismissible なら閉じる
// - 一番上の段より上（閉じられないときは一番下の段より下）は端の抵抗で重くなる
// ============================================================================

/**
 * snap 版の ↑/↓（段の切り替え）を受け取らない要素。既定の動きで ↑/↓ を使う
 * （文字入力のカーソル移動・radio / range の値の変更・select の選択）。
 * checkbox やボタン型の input はボタンと同じく段の切り替えを受け取る。
 */
/** snap のハンドルを押して、これ未満しか動かさずに離したらタップとみなす（px） */
const SNAP_TAP_SLOP_PX = 6
/**
 * 一番上の段より上へ引いたときの、端の抵抗の大きさ（px）。引くほど重くなり、これを超えては
 * 動かない（rubberBand の d）。大きいと上端が画面の外へ抜けるので、iOS のシートに近い小さめの値。
 */
const SNAP_RUBBER_BAND_PX = 120

const SNAP_ARROW_KEY_EXCLUDED_SELECTOR = [
  'input:not([type="checkbox"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="image"]):not([type="file"]):not([type="color"])',
  "textarea",
  "select",
  '[contenteditable]:not([contenteditable="false"])',
].join(",")

interface SnapBottomSheetContentProps
  extends Omit<React.ComponentProps<typeof DialogPrimitive.Content>, "autoFocus"> {
  snapCtx: SheetSnapContextValue
  className?: string
  glassOverlay?: boolean
  /** #158: overlay 要素への追加 className（escape hatch）。 */
  overlayClassName?: string
  /** #158: グローバル open-sheet スタックでの深度（0=最初に開いたシート）。 */
  stackLevel?: number
  /** #166: stackLevel の変更を親（SheetContent）へ伝える。Registrar 用。 */
  onStackLevelChange?: (level: number) => void
  /** #158: このシートの content z-index（自動算出 or zIndex prop で上書き済みの値）。 */
  contentZIndex?: number
  container?: HTMLElement | null
  description?: React.ReactNode
  autoFocus?: LayerAutoFocusTarget
  restoreFocusOnClose?: boolean
  closeOnEsc?: boolean
  restoreFocusRef?: React.RefObject<HTMLElement | null>
  /**
   * #811: キーボード高さ（px）。SheetContent の useVisualViewportInset の値。
   * 0 のときは何もしない。
   */
  keyboardInset?: number
  children?: React.ReactNode
}

function SnapBottomSheetContent({
  snapCtx,
  className,
  glassOverlay,
  overlayClassName,
  stackLevel,
  onStackLevelChange,
  contentZIndex,
  container,
  description,
  autoFocus,
  restoreFocusOnClose = true,
  closeOnEsc = true,
  restoreFocusRef,
  keyboardInset = 0,
  children,
  style,
  ref,
  ...props
}: SnapBottomSheetContentProps) {
  const isModal = useModality()
  const sheetRoot = React.useContext(SheetRootContext)
  const hasInternalDesc = description != null && description !== false
  const {
    "aria-describedby": ariaDescribedBy,
    ...contentProps
  } = props
  const {
    snapRatios,
    activeSnapPoint,
    setActiveSnapPoint,
    notifySnapDrag,
    dismissible,
    close,
    snapPoints,
    fadeFromIndex,
    overlay,
  } = snapCtx

  const maxSnap = React.useMemo(
    () => (snapRatios.length > 0 ? Math.max(...snapRatios) : 0.9),
    [snapRatios]
  )
  const minSnap = React.useMemo(
    () => (snapRatios.length > 0 ? Math.min(...snapRatios) : 0.4),
    [snapRatios]
  )
  const activeRatio = React.useMemo(() => {
    if (activeSnapPoint == null) return maxSnap
    return snapToRatio(activeSnapPoint)
  }, [activeSnapPoint, maxSnap])

  // 位置は offset（maxSnap からの比率のずれ。0 = 一番上の段、maxSnap = 画面の外）で持つ。
  // ドラッグ中は transform・背景の暗さ・中のスクロール領域の高さを直接書き、Sheet は描き直さない。
  // 途中の比率は consumer の setActiveSnapPoint にだけ従来どおり知らせる（notifySnapDrag。
  // 動画を縮める push-up 等の追従用）。Sheet 自身の段は離したときだけ変える。
  const draggingRef = React.useRef(false)
  const movedRef = React.useRef(false)
  const dragStartYRef = React.useRef(0)
  const dragStartOffsetRef = React.useRef(0)
  const [tracker] = React.useState(createVelocityTracker)
  const sheetRef = React.useRef<HTMLDivElement>(null)
  const scrollerRef = React.useRef<HTMLDivElement | null>(null)
  const overlayRef = React.useRef<HTMLDivElement>(null)
  const { setContentNode, applyDescribedBy } = useDescribedByLink(
    sheetRef,
    "sheet-description",
    !hasInternalDesc && ariaDescribedBy == null
  )
  const handleOpenAutoFocus = (event: Event) => {
    captureOpener(restoreFocusRef)
    props.onOpenAutoFocus?.(event)
    if (event.defaultPrevented || autoFocus == null) return
    event.preventDefault()
    if (autoFocus === false) return
    window.requestAnimationFrame(() => {
      focusLayerTarget(sheetRef.current, autoFocus, "sheet-title")
    })
  }
  const handleCloseAutoFocus = (event: Event) => {
    // #789: 記録は開閉ごとに使い切る（ref は常時マウントの SheetContent が持つ）。
    // 変種の付け替え（開いたまま）では使い切らない。詳細は handleSheetCloseAutoFocus。
    handleSheetCloseAutoFocus(event, {
      restoreFocusRef,
      sheetRoot,
      restoreFocusOnClose,
      onCloseAutoFocus: props.onCloseAutoFocus,
    })
  }
  const handleEscapeKeyDown = (event: KeyboardEvent) => {
    props.onEscapeKeyDown?.(event)
    // #809: IME 変換中の Esc は変換の取り消しに使われるので閉じない。
    guardEscapeDuringIme(event)
    if (!closeOnEsc) event.preventDefault()
  }

  // 背景の暗さは見えている比率に連動する: fadeFromIndex の段以下で 0、一番上の段で 1。
  const overlayOpacityAt = (visible: number) => {
    if (snapRatios.length === 0) return 1
    const fadeStart = snapRatios[Math.min(fadeFromIndex, snapRatios.length - 1)]
    if (visible <= fadeStart) return 0
    if (maxSnap <= fadeStart) return 1
    return Math.min(1, (visible - fadeStart) / (maxSnap - fadeStart))
  }

  const { motion, present, exiting, settle, attach } = useSheetMotion({
    open: sheetRoot ? sheetRoot.open : null,
    rest: maxSnap - activeRatio,
    // 比率（0〜1）で動かすので、止まる判定も比率の大きさにする（画面 800px で約 0.4px・4px/秒）
    restDelta: 0.0005,
    restSpeed: 0.005,
    openedAtRef: sheetRoot?.openedAtRef,
    measureClosed: () => (sheetRef.current && sheetRef.current.offsetHeight > 0 ? maxSnap : null),
    write: (offset, fade) => {
      const el = sheetRef.current
      if (!el) return
      const visible = maxSnap - offset
      el.style.transform = `translate3d(0, ${(offset / maxSnap) * 100}%, 0)`
      el.style.opacity = fade == null ? "" : String(fade)
      // 中のスクロール領域は「見えている分」だけの高さにする（下の段でも中身の最後まで届くように）。
      // ドラッグ ハンドルの行（約 22px）を引く。一番下の段より小さくはしない（出入りの間に高さ 0 の
      // スクロール領域を作らない。見えない部分は画面の外にあるだけ）。
      if (scrollerRef.current) {
        const slice = Math.max(minSnap, visible)
        scrollerRef.current.style.maxHeight = `calc(${+(slice * 100).toFixed(3)}svh - 22px)`
      }
      writeOverlayOpacity(overlayRef.current, overlayOpacityAt(visible) * (fade ?? 1))
    },
  })

  // #822: consumer の ref と合成する。要素が現れたら入場を始める（Portal は次の commit で挿入する）。
  const setSnapContentNode = React.useCallback(
    (node: HTMLDivElement | null) => {
      setContentNode(node)
      attach(node)
    },
    [setContentNode, attach]
  )
  const composedSheetRef = useComposedRef<HTMLDivElement>(setSnapContentNode, ref)

  const viewportHeight = () => (typeof window === "undefined" ? 1 : window.innerHeight || 1)

  // 離したあと、親が段（制御版の activeSnapPoint）・閉じるを受け入れなかったら、親の値の段へ戻す。
  // 受け入れたかは次のフレームで見る（離したときの更新はそれまでに commit される）。
  //
  // 触覚（selection）もここで 1 回だけ鳴らす。掴んだときの段（fromIndex）と、受け入れられて落ち着く
  // 段が違うときだけ。同じ段へ戻ったとき・外から段を変えたとき・閉じたときは鳴らさない。親が段を
  // 受け入れなかったなら、元の段へ戻るので鳴らさない（嘘の触覚を出さない）。動きを減らす設定でも
  // 止めない（SwipeRow・Toast と同じ。docs/haptics.md）。
  const restRef = useLatestRef(maxSnap - activeRatio)
  const haptic = useHaptic()
  const grabbedSnapIndexRef = React.useRef(-1)
  const reconcileAfterRelease = (fromIndex: number) => {
    requestAnimationFrame(() => {
      const accepted = restRef.current
      if (motion.phase === "exiting" || motion.phase === "dragging") return
      const settledIndex = snapRatios.findIndex((r) => maxSnap - r === accepted)
      if (settledIndex !== -1 && fromIndex !== -1 && settledIndex !== fromIndex) haptic("selection")
      if (motion.target === accepted) return
      settle(accepted, motion.velocity)
    })
  }

  // ── つまみと中身で共通のドラッグ ──────────────────────────────────────────
  // 掴む（startDrag）・動かす（moveDrag）・離す（releaseDrag）は、つまみからでも中身からでも
  // 同じ処理を通す（指に 1:1・端の抵抗・途中の値の通知・離したときの段の決め方・速度・閉じる決まり・触覚）。
  // どちらが指を持っているかは dragOwnerRef で 1 つに決め、二重に動かさない。
  const dragOwnerRef = React.useRef<null | "handle" | "body">(null)

  const startDrag = (clientY: number, t: number): boolean => {
    // 動いている途中（開く途中・段を移る途中）でも、その場で止めて指に渡す。閉じる途中は掴まない。
    if (!motion.grab()) return false
    draggingRef.current = true
    movedRef.current = false
    dragStartYRef.current = clientY
    // 触覚の「前の段」: 掴んだときに親が受け入れている段（途中の比率なら段に当たらず -1 ＝鳴らさない）
    grabbedSnapIndexRef.current = snapRatios.findIndex((r) => maxSnap - r === restRef.current)
    // 端の外（一番上の段より上など）で掴んだら、抵抗をかける前の生の位置を起点にする（跳ばない）
    const vh = viewportHeight()
    dragStartOffsetRef.current = rubberBandClampInverse(
      motion.offset,
      0,
      dismissible ? maxSnap : maxSnap - minSnap,
      SNAP_RUBBER_BAND_PX / vh
    )
    tracker.reset()
    tracker.add(clientY, t)
    return true
  }

  const moveDrag = (clientY: number, t: number) => {
    if (!draggingRef.current) return
    const dy = clientY - dragStartYRef.current
    if (Math.abs(dy) >= SNAP_TAP_SLOP_PX) movedRef.current = true
    tracker.add(clientY, t)
    const vh = viewportHeight()
    // 一番上の段より上（offset < 0）と、閉じられないときの一番下の段より下は、端の抵抗で重くなる。
    const lowest = dismissible ? maxSnap : maxSnap - minSnap
    const next = rubberBandClamp(
      dragStartOffsetRef.current + dy / vh,
      0,
      lowest,
      SNAP_RUBBER_BAND_PX / vh
    )
    motion.drag(next)
    if (movedRef.current) notifySnapDrag(Math.min(maxSnap, Math.max(0, maxSnap - next)))
  }

  const releaseDrag = (t: number) => {
    if (!draggingRef.current) return
    draggingRef.current = false
    if (!movedRef.current) {
      // 動かさずに離した（タップ）: 掴む前の動きを続ける。止まっていたなら今の段へ戻す。
      motion.resume()
      if (motion.phase === "idle" && motion.offset !== maxSnap - activeRatio) settle(maxSnap - activeRatio)
      return
    }
    const vh = viewportHeight()
    const fromIndex = grabbedSnapIndexRef.current
    // offset の速度（比率 / 秒、下向きが正）と、見えている比率の速度（上向きが正）
    const offsetVelocity = tracker.velocity(t) / vh
    tracker.reset()
    const visible = maxSnap - motion.offset
    // 行き先は離した位置ではなく「勢いのまま止まる位置」で決める（軽く弾くだけで次の段へ行ける）。
    // シートは遠くへ飛ばしたくないので減速は fast（0.99）。
    // 速く弾いた（SNAP_FLICK_VELOCITY px/秒以上）なら、予測が届かなくても速度の向きの次の段へ進む。
    // 予測だけだと 30〜40px の素早い弾き（約 500px/秒 → 予測は約 50px 先）では段の間を越えず、元の段に戻っていた。
    // 一番下の段より 16px 以上下で下へ弾いたら閉じる（native の Sheet と同じ決まり。わずかに越えただけでは閉じない）。
    const flickDown = offsetVelocity * vh >= SNAP_FLICK_VELOCITY && visible <= minSnap - 16 / vh
    if (
      dismissible &&
      (projectPosition(visible, -offsetVelocity, decelerationRates.fast) < minSnap * 0.5 || flickDown)
    ) {
      settle(maxSnap - snapRatios[0], offsetVelocity, springPresets.momentum)
      // #821: ドラッグ中は途中の比率（例 0.15）を consumer の setActiveSnapPoint へ
      // 流しているため、そのまま閉じると制御版の親に snapPoints に無い値が残り、
      // 次に開いたときシートがほぼ画面外に出る（↑/↓ キーも効かない）。
      // 閉じる前に最下段（非制御版の既定と同じ）へ戻す。閉じるボタン・Esc の
      // 経路（handleOpenChange）は変えない＝親が最後の段を覚える使い方は保つ。
      setActiveSnapPoint(snapPoints[0])
      close()
      // 閉じる操作は鳴らさない。親が閉じを受け入れず最下段へ戻る場合も、開閉の応答の速さや
      // 描画環境（レイアウトの無い jsdom 等）で結果が変わらないよう、この分岐は常に鳴らさない。
      reconcileAfterRelease(-1)
      return
    }
    const { index } = pickSnapPoint(visible, -offsetVelocity, snapRatios, decelerationRates.fast, {
      flickVelocity: SNAP_FLICK_VELOCITY / vh,
    })
    // 指の速度を初速にして段へ着地する。投げたとき（速度あり）は momentum（少しだけ行き過ぎて戻る）、
    // 指を止めてから離したときは行き過ぎない standard（勢いの無い動きは弾ませない）。
    settle(
      maxSnap - snapRatios[index],
      offsetVelocity,
      offsetVelocity !== 0 ? springPresets.momentum : springPresets.standard
    )
    setActiveSnapPoint(snapPoints[index])
    reconcileAfterRelease(fromIndex)
  }

  // ── つまみ（ハンドル）: 押した瞬間に掴む（遊び幅なしで指に 1:1） ─────────────────
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only respond to primary pointer (touch / left mouse)
    if (e.button != null && e.button !== 0) return
    // 中身から引いている途中に別の指でつまみを押しても、二重に動かさない
    if (dragOwnerRef.current != null) return
    if (!startDrag(e.clientY, e.timeStamp)) return
    dragOwnerRef.current = "handle"
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // setPointerCapture は未対応環境で例外を投げるため無視
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragOwnerRef.current !== "handle") return
    moveDrag(e.clientY, e.timeStamp)
  }

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragOwnerRef.current !== "handle") return
    dragOwnerRef.current = null
    releaseDrag(e.timeStamp)
  }

  // ── 中身（本文）から引く ──────────────────────────────────────────────────
  // iOS 標準のシート・native の Sheet（#988 / #989）と同じ決まりで、中身から始めた指もシートを動かす
  // （判定は decideSnapBodyGesture）。つまみと違い、6px の遊び幅を越えて向きが決まってから掴む
  // （タップ・横スクロール・中身のスクロールを奪わない）。掴んだ所を起点にするので、遊び幅の分は跳ばない。
  //
  // タッチは非 passive の touchmove で受け、シートが受け取ると決めた指は preventDefault して
  // ブラウザのスクロールを止める（pointer だけだと、中身のスクロール領域は pan-y なので
  // ブラウザがスクロールとして指を取り、pointercancel で途切れる。swipeToClose と同じ作り）。
  // マウス・ペンは pointer で受ける。同じタッチの pointer イベントは無視する（二重に動かさない）。
  //
  // 一番上の段に着いた後も、同じ指のままでは中身はスクロールしない（端の抵抗で粘る）。
  // 中身のスクロールは指を離した後の次の指から（native と同じ。ブラウザも、止めた指のスクロールを
  // 途中から始め直せない）。
  const bodyGestureRef = React.useRef({
    active: false,
    decision: null as null | "drag" | "scroll",
    startX: 0,
    startY: 0,
    atTop: true,
    scrollable: false,
    fromMouse: false,
    selectionAtStart: null as SelectionSnapshot | null,
    touchId: null as number | null,
  })

  const beginBodyGesture = (
    clientX: number,
    clientY: number,
    target: EventTarget | null,
    fromMouse: boolean,
    touchId: number | null
  ) => {
    const g = bodyGestureRef.current
    g.active = true
    g.decision = null
    g.startX = clientX
    g.startY = clientY
    g.fromMouse = fromMouse
    g.touchId = touchId
    g.selectionAtStart = fromMouse ? snapshotSelection() : null
    // #787: 入力欄・Slider・data-no-swipe から始めた操作と、マウスで選択できる文字の上から
    // 始めた操作（文字選択）は中身の部品のもの。つまみで動かしている途中の指も受けない。
    if (
      dragOwnerRef.current != null ||
      isSwipeExcludedTarget(target, sheetRef.current) ||
      (fromMouse && isSelectableTextTarget(target, sheetRef.current)) ||
      (fromMouse && isOnScrollbar(target, clientX, clientY))
    ) {
      g.decision = "scroll"
      return
    }
    // 中身が一番上かは指を置いた時点で決める（native と同じ。慣性で動いている途中は一番上でない）
    const chain = verticalScrollChain(target, scrollerRef.current)
    g.scrollable = chain.length > 0
    g.atTop = chain.every((el) => el.scrollTop < 1)
  }

  // シートが指を持っていれば true（タッチは preventDefault してブラウザのスクロールを止める）
  // `outside`: DOM 上中のスクロール領域の外（Portal の中）から届いた動き（#1013。マウスだけ）
  const moveBodyGesture = (clientX: number, clientY: number, t: number, outside = false): boolean => {
    const g = bodyGestureRef.current
    if (!g.active || g.decision === "scroll") return false
    if (g.decision === null) {
      // #1013: 本文から押して、まだ決まっていない間に Portal の中（本文から開いた Select の一覧・
      // メニューの上）から届いた動きは、その部品のもの（押したまま項目まで動かして離す選び方）。
      // 押した所の判定（onBodyPointerDown）と同じく、この回はシートを動かさない
      let decision = outside
        ? "scroll"
        : decideSnapBodyGesture(clientY - g.startY, clientX - g.startX, {
            atTop: g.atTop,
            // 一番上の段に「止まっている」か。親の段が一番上でも、まだそこへ動いている途中なら
            // 上向きの指で掴める（つまみと同じく途中で掴める）。
            atMaxSnap: activeRatio >= maxSnap && motion.offset <= 0.5 / viewportHeight(),
            scrollable: g.scrollable,
          })
      if (decision === null) return false // 遊び幅の中: まだ決めない
      // #787: 文字の無い余白から押して文字をなぞり始めた場合の保険（マウスだけ）
      if (
        decision === "drag" &&
        g.fromMouse &&
        hasNewTextSelectionWithin(sheetRef.current, g.selectionAtStart)
      ) {
        decision = "scroll"
      }
      if (decision === "drag") {
        // 掴めない（閉じる途中・つまみが指を持っている）なら、この指は中身のもの
        if (dragOwnerRef.current != null || !startDrag(clientY, t)) {
          decision = "scroll"
        } else {
          dragOwnerRef.current = "body"
          // 遊び幅を越えて向きが決まった指なので、離したらタップではなくドラッグとして扱う
          movedRef.current = true
        }
      }
      g.decision = decision
      return decision === "drag"
    }
    if (dragOwnerRef.current !== "body") return false
    moveDrag(clientY, t)
    return true
  }

  const endBodyGesture = (t: number) => {
    const g = bodyGestureRef.current
    const owned = g.active && g.decision === "drag" && dragOwnerRef.current === "body"
    const fromMouse = g.fromMouse
    g.active = false
    g.decision = null
    g.touchId = null
    if (!owned) return
    dragOwnerRef.current = null
    releaseDrag(t)
    // 押せる部品の上から引いたとき、離した所で押下を成立させない（マウス・ペンだけ）
    if (fromMouse) suppressNextClick(sheetRef.current)
  }

  // 2 本目の指が触れた: まだ向きが決まっていなければ、この回は中身のもの（ピンチ等）
  const addBodyFinger = () => {
    const g = bodyGestureRef.current
    if (g.active && g.decision === null) g.decision = "scroll"
  }

  // タッチのリスナは要素に 1 回だけ付けるので、最新の処理（段・閉じられるか等）を ref 越しに呼ぶ
  const bodyGestureHandlersRef = useLatestRef({
    begin: beginBodyGesture,
    move: moveBodyGesture,
    end: endBodyGesture,
    addFinger: addBodyFinger,
  })

  // 中のスクロール領域の要素が現れた・外れたときにタッチのリスナを付け外す（Content は開くまで
  // 描かれないので、mount 時の effect ではなく callback ref。swipeToClose と同じ）
  const detachBodyTouchRef = React.useRef<(() => void) | null>(null)
  const setScrollerNode = React.useCallback(
    (el: HTMLDivElement | null) => {
      scrollerRef.current = el
      detachBodyTouchRef.current?.()
      detachBodyTouchRef.current = null
      if (!el) {
        // 指（ボタン）を持ったまま閉じて中身が外れると、離した知らせ（pointerup / touchend）は
        // もう届かない。持ち主の印を残すと、開き直したシートがつまみからも中身からも動かなくなる
        // ので、ここで片付ける。
        dragOwnerRef.current = null
        draggingRef.current = false
        movedRef.current = false
        const g = bodyGestureRef.current
        g.active = false
        g.decision = null
        g.touchId = null
        return
      }
      const tracked = (list: TouchList) => {
        const id = bodyGestureRef.current.touchId
        for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i]
        return null
      }
      const onTouchStart = (e: TouchEvent) => {
        const h = bodyGestureHandlersRef.current
        if (e.touches.length !== 1) {
          h.addFinger()
          return
        }
        const p = e.touches[0]
        h.begin(p.clientX, p.clientY, e.target, false, p.identifier)
      }
      const onTouchMove = (e: TouchEvent) => {
        const p = tracked(e.touches)
        if (!p) return
        if (bodyGestureHandlersRef.current.move(p.clientX, p.clientY, e.timeStamp) && e.cancelable) {
          e.preventDefault()
        }
      }
      const onTouchEnd = (e: TouchEvent) => {
        if (!tracked(e.changedTouches)) return
        bodyGestureHandlersRef.current.end(e.timeStamp)
      }
      el.addEventListener("touchstart", onTouchStart, { passive: true })
      el.addEventListener("touchmove", onTouchMove, { passive: false })
      el.addEventListener("touchend", onTouchEnd, { passive: true })
      el.addEventListener("touchcancel", onTouchEnd, { passive: true })
      detachBodyTouchRef.current = () => {
        el.removeEventListener("touchstart", onTouchStart)
        el.removeEventListener("touchmove", onTouchMove)
        el.removeEventListener("touchend", onTouchEnd)
        el.removeEventListener("touchcancel", onTouchEnd)
      }
    },
    [bodyGestureHandlersRef]
  )

  // マウス・ペン（タッチは上の touch のリスナだけが扱う）
  const onBodyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return
    if (e.button != null && e.button !== 0) return
    // React の合成イベントは Portal（中身から開いた Select の一覧など）の中からも届く。
    // DOM 上で中のスクロール領域の外から始めた操作は受けない。
    if (!(e.target instanceof Node) || !e.currentTarget.contains(e.target)) return
    beginBodyGesture(e.clientX, e.clientY, e.target, true, null)
  }

  const onBodyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return
    // ボタンを押していない素の移動（hover）では動かさない
    if (e.buttons === 0) return
    if (moveBodyGesture(e.clientX, e.clientY, e.timeStamp, isOutsideBoundary(e.target, e.currentTarget))) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // setPointerCapture は未対応環境で例外を投げるため無視
      }
    }
  }

  const onBodyPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") return
    endBodyGesture(e.timeStamp)
  }
  // #811: キーボード表示中の持ち上げ（bottom のみ）。undefined ならキーボード無し。
  const snapKeyboardStyle = resolveBottomSheetKeyboardStyle(keyboardInset, null, true)

  // Optional ↑/↓ keyboard navigation between snaps when the sheet has focus
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return
    // 中の部品が使う ↑/↓ を奪わない:
    // - 処理済み（NumberInput の増減・RadioGroup / Tabs / Slider の移動など）
    // - 入力欄・テキストエリア・select（カーソル移動や選択の既定の動き）
    // - DOM 上シートの外（Select 等の Portal の中。React のツリーではここへ伝わる）
    if (e.defaultPrevented) return
    const target = e.target as HTMLElement
    if (target !== e.currentTarget) {
      if (!e.currentTarget.contains(target)) return
      if (target.closest(SNAP_ARROW_KEY_EXCLUDED_SELECTOR)) return
    }
    const currentIdx = snapRatios.findIndex((r) => r === activeRatio)
    if (currentIdx === -1) return
    const next =
      e.key === "ArrowUp"
        ? Math.min(snapRatios.length - 1, currentIdx + 1)
        : Math.max(0, currentIdx - 1)
    if (next !== currentIdx) {
      e.preventDefault()
      setActiveSnapPoint(snapPoints[next])
    }
  }

  if (!present) return null

  return (
    <SheetPortal container={container} forceMount={sheetRoot ? true : undefined}>
      {overlay && (
        <SheetOverlay
          glass={glassOverlay}
          className={overlayClassName}
          stackLevel={stackLevel}
          motionDriven
          ref={overlayRef}
        />
      )}
      <DialogPrimitive.Content
        data-side="bottom"
        data-snap-active={activeSnapPoint ?? undefined}
        onKeyDown={onKeyDown}
        className={cn(
          "fixed inset-x-0 bottom-0 z-[var(--Z-Modal)] flex flex-col",
          "bg-[var(--Surface-Primary)] rounded-t-[var(--Radius-Sheet)] shadow-[var(--shadow-dialog)]",
          // Suppress Radix open/close fade — we manage transform ourselves
          "data-[state=open]:animate-none data-[state=closed]:animate-none",
          "focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
          className
        )}
        style={{
          ...style,
          // #811: キーボード表示中はシート下端をキーボードの上へ持ち上げる
          // （非 snap の bottom シートと同じく DS の値を consumer の style より
          // 優先する）。snap は高さを自分で持つので maxHeight は付けない
          // （resolveBottomSheetKeyboardStyle の snapActive 分岐）。bottom と
          // translateY は独立に効くので、スナップ位置・ドラッグ計算はずれない。
          // 最大段で上端が画面外へ出うるのは CSS フォールバック（#150）と同じ設計。
          ...snapKeyboardStyle,
          height: `${maxSnap * 100}svh`,
          // transform・不透明度は useSheetMotion が直接書く（段の移動もばね）
          transition: "none",
          willChange: "transform",
          touchAction: "none",
          zIndex: contentZIndex,
          ...(exiting ? { pointerEvents: "none" as const } : null),
        }}
        // #505: modal な層だけ aria-modal="true" を出す。
        aria-modal={isModal ? true : undefined}
        {...contentProps}
        // #822: 合成済みの ref を spread より後ろに置く。
        ref={composedSheetRef}
        // data-slot は spread より後ろに置く（#339）。前に置くと consumer が
        // data-slot を渡したときに上書きでき、styles/sheet-keyboard.css の
        // `[data-slot="sheet-content"]` 系のルールが丸ごと外れる。
        data-slot="sheet-content"
        // #788: キーボードの上へ持ち上げている間だけ出す。
        data-keyboard-lifted={snapKeyboardStyle ? "" : undefined}
        {...(!hasInternalDesc && { "aria-describedby": ariaDescribedBy })}
        onOpenAutoFocus={handleOpenAutoFocus}
        onCloseAutoFocus={handleCloseAutoFocus}
        onEscapeKeyDown={handleEscapeKeyDown}
      >
        {onStackLevelChange && (
          <ModalStackRegistrar onLevelChange={onStackLevelChange} modal={isModal} />
        )}
        <DescribedByLinker contentRef={sheetRef} applyDescribedBy={applyDescribedBy} />
        {hasInternalDesc && (
          <DialogPrimitive.Description className="sr-only">
            {description}
          </DialogPrimitive.Description>
        )}
        {/* Drag handle row — pointer events here drive the snap drag */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className="cursor-grab active:cursor-grabbing select-none"
        >
          <SheetDragIndicator />
        </div>
        {/*
          Inner content scrolls within the *visible* slice — not the full
          90svh shell. Otherwise at low snaps the scroll area extends below
          the viewport and the user can't scroll to the actual bottom of
          their content (rows ~18-20 in the snap story).
          We subtract a small allowance for the drag indicator row (~22px).
          中身から引いてもシートを動かせる（つまみと同じ処理。判定は decideSnapBodyGesture）。
          overscroll-y-none: 一番上で下へ引いたとき、iOS のバウンス（中身のスクロール）が遊び幅より先に
          指を取ると preventDefault が効かず、シートと中身が二重に動くため（swipeToClose と同じ理由）。
        */}
        <div
          ref={setScrollerNode}
          className="flex-1 min-h-0 overflow-y-auto overscroll-y-none"
          onPointerDown={onBodyPointerDown}
          onPointerMove={onBodyPointerMove}
          onPointerUp={onBodyPointerEnd}
          onPointerCancel={onBodyPointerEnd}
        >
          <SheetKeyboardLiftedContext.Provider value={snapKeyboardStyle != null}>
            {children}
          </SheetKeyboardLiftedContext.Provider>
        </div>
        {/*
          裾: 一番上の段より上へ引いた（端の抵抗）・勢いで少し行き過ぎたときに、シートの下に
          隙間（背景のページ）が見えないよう、同じ地の面を下へ伸ばしておく。普段は画面の外。
        */}
        <div aria-hidden className="absolute inset-x-0 top-full h-1/2 bg-inherit" />
      </DialogPrimitive.Content>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="sheet-header" className={cn("flex flex-col gap-2", className)} {...props} />
}

function SheetFooter({
  className,
  orientation = "split",
  ...props
}: React.ComponentProps<"div"> & {
  /**
   * アクションボタンの並べ方。
   * - "split"（既定）: 均等幅で横並び（各ボタン flex-1）。2 ボタンを 50/50 で
   *   並べる iOS のボトムシート風レイアウト。入りきらないときは 2 段に積む
   *   （stacked と同じく DOM の順で、先のボタンが上。issue #1062）。
   * - "stacked": 旧挙動。縦積み（全幅）。
   */
  orientation?: "split" | "stacked"
}) {
  return (
    <div
      data-slot="sheet-footer"
      data-orientation={orientation}
      className={cn(
        orientation === "stacked"
          ? "flex flex-col gap-2 mt-auto"
          : "flex flex-row flex-wrap gap-3 [&>*]:flex-1 [&>*]:basis-0 mt-auto",
        className
      )}
      {...props}
    />
  )
}

interface SheetTitleProps
  extends React.ComponentProps<typeof DialogPrimitive.Title> {
  /**
   * 見出しの役割（#341）。`contracts/composition.json` の `textHierarchy.tree`
   * と 1 対 1 で対応する:
   * - "page":    画面タイトル / H1 → `typo-heading-2xl`
   * - "section": セクション見出し / H2 → `typo-heading-xl`
   * - "card":    カード見出し / H3 → `typo-heading-md`
   *
   * 未指定時はサーフェスの文脈から決まる。全画面級の
   * `BottomSheetFrame preset="mobile-full" | "mobile-page"` の配下では "page"
   * 相当（`typo-heading-2xl`）、それ以外の部分表示シートでは従来どおり
   * `typo-heading-lg`。明示した level は常に文脈より優先される。
   */
  level?: TitleLevel
}

function SheetTitle({ className, level, ...props }: SheetTitleProps) {
  const typoClass = useTitleTypoClass(level)
  useRegisterOverlayTitle()
  return (
    <DialogPrimitive.Title
      data-slot="sheet-title"
      data-level={level}
      className={cn(
        typoClass,
        "text-[var(--Text-High-Emphasis)]",
        "focus:outline-hidden focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
        className
      )}
      {...props}
    />
  )
}

function SheetDescription({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description data-slot="sheet-description" className={cn("typo-body-md text-[var(--Text-Medium-Emphasis)]", className)} {...props} />
}

export {
  Sheet, SheetTrigger, SheetClose, SheetContent,
  SheetHeader, SheetFooter, SheetTitle, SheetDescription,
  SheetDragIndicator,
  // Exported for unit testing only — not part of the public package API
  // (src/index.ts re-exports a curated list only).
  computeVisualViewportInset,
  resolveBottomSheetKeyboardStyle,
  resolveFloatSheetKeyboardStyle,
  decideSwipeGesture,
  decideSnapBodyGesture,
  computeFlickVelocity,
  decideSwipeDismiss,
  projectCloseAxisDelta,
  closeAxisTranslate,
  isSwipeExcludedTarget,
  isSelectableTextTarget,
}
export type { SheetProps, SheetContentProps, SheetTitleProps, SnapPoint, VisualViewportInset }
