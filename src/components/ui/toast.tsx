import * as React from "react"
import { usePortalContainer, type PortalContainer } from "./portal-container"
import { createPortal } from "react-dom"
import { DismissableLayer } from "radix-ui/internal"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { useKskLabels } from "./ksk-labels"
import { useHaptic } from "@/lib/haptics"
import { createVelocityTracker, decelerationRates, projectPosition, rubberBand, springPresets } from "@/lib/motion"
import { rubberBandInverse } from "@/lib/motion/rubber-band"
import { prefersReducedMotion, useSpringDriver } from "@/lib/use-spring-driver"
import { useLatestRef } from "@/lib/use-latest-ref"
import { usePresenceList } from "@/lib/use-presence-list"

const toastVariants = cva(
  "relative flex w-full items-center gap-3 overflow-hidden rounded-lg border border-[var(--Border-Low-Emphasis)] p-4 shadow-[var(--shadow-lg)] touch-pan-x animate-fade-in-up motion-reduce:animate-[fade-in_var(--Motion-Duration-Crossfade)_var(--Motion-Easing-Standard)]",
  {
    variants: {
      // 状態色の地（ダークは半透明）は Surface-Primary の上に重ねて敷く。Toast はページの上に
      // 浮くので、地だけだと下の内容が透けて文字が読めなくなる（ライトは地が不透明で見た目は同じ）。
      variant: {
        default: "border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)] text-[var(--Text-High-Emphasis)]",
        success: "border-[var(--Border-Success)] bg-[var(--Surface-Primary)] bg-[image:linear-gradient(var(--Surface-Success),var(--Surface-Success))] text-[var(--Text-Success)]",
        caution: "border-[var(--Border-Caution)] bg-[var(--Surface-Primary)] bg-[image:linear-gradient(var(--Surface-Caution),var(--Surface-Caution))] text-[var(--Text-Caution)]",
        warning: "border-[var(--Border-Medium-Emphasis)] bg-[var(--Surface-Primary)] bg-[image:linear-gradient(var(--Surface-Warning),var(--Surface-Warning))] text-[var(--Text-Warning)]",
        info: "border-[var(--Border-Info)] bg-[var(--Surface-Primary)] bg-[image:linear-gradient(var(--Surface-Info),var(--Surface-Info))] text-[var(--Text-Info)]",
      },
    },
    defaultVariants: { variant: "default" },
  }
)

type ToastVariant = VariantProps<typeof toastVariants>["variant"]

interface ToastAction {
  /** ボタンに表示するラベル */
  label: string
  /**
   * クリック時のコールバック。toast は自動で dismiss されない（必要なら自前で toast.dismiss(id) を呼ぶ）。
   *
   * Dialog / Sheet / AlertDialog を開いている間もポインタ（マウス・タップ）では押せ、押しても
   * 下のモーダルは閉じない（issue #1005）。ただしキーボードではモーダルのフォーカスの閉じ込めのため
   * Tab で届かない。モーダルの上で出す通知では、action にしかない操作を作らない（同じ操作を
   * モーダルの中にも置く）。
   */
  onClick: () => void
}

interface Toast {
  id: string
  title: string
  description?: string
  variant?: ToastVariant
  duration?: number
  action?: ToastAction
}

interface ToastOptions {
  description?: string
  variant?: ToastVariant
  /**
   * 自動で消えるまでの時間（ms）。既定 5000。0 は自動で消えない。
   * ポインタ（マウス・ペン）がトースト上にある間・トースト内にキーボードフォーカス
   * （:focus-visible）がある間は止まり、両方が外れると残り時間から再開する
   * （issue #798。WCAG 2.2.1）。タップ・クリックで action を押しただけでは止まらない。
   */
  duration?: number
  /**
   * オプショナルなアクションボタン。指定時は toast 右側に表示。
   * 「元に戻す」「再試行」「詳細」などの即時アクション用途。
   */
  action?: ToastAction
}

// =============================================================
// Singleton toast store
// -------------------------------------------------------------
// Both `<Toaster />` (Provider モード) と モジュールレベルの `toast()`
// (fire-and-forget API) は同じこの store を共有する。
//
// - SSR セーフ: ストアそのものは pure な JS object なので、
//   サーバー側で import されても何も起きない。実際の DOM 操作は
//   `toast()` を呼んだ瞬間（クライアント側）に発生する。
// - `<Toaster />` が既にマウントされている場合は、auto-mounted viewport
//   は自分で何も描画しない（mountedToasterCount が 0 より大きいかで切り替え）。
// =============================================================

/** 自動消去を止めている理由（issue #798）。すべて外れるまで再開しない。drag は指で払っている間 */
type ToastHoldReason = "hover" | "focus" | "drag"

/** 自動消去タイマーの状態（issue #798）。duration: 0 のトーストは登録しない */
interface ToastTimer {
  timeoutId: number | undefined
  /** 残り時間（ms）。一時停止のたびに経過分を差し引く */
  remaining: number
  /** 現在のタイマーを張った時刻 */
  startedAt: number
  holds: Set<ToastHoldReason>
}

interface ToastStore {
  toasts: Toast[]
  listeners: Set<() => void>
  timers: Map<string, ToastTimer>
  add: (props: Omit<Toast, "id">) => string
  dismiss: (id: string) => void
  /** 自動消去を一時停止する（ポインタが乗った・フォーカスが入った）。issue #798 */
  hold: (id: string, reason: ToastHoldReason) => void
  /** 一時停止を解く。理由がすべて外れたら残り時間から再開する。issue #798 */
  release: (id: string, reason: ToastHoldReason) => void
  subscribe: (listener: () => void) => () => void
}

let toastIdCounter = 0
function nextToastId(): string {
  toastIdCounter += 1
  return `t${Date.now().toString(36)}-${toastIdCounter.toString(36)}`
}

/**
 * フォーカスがキーボード由来か（issue #798）。`:focus-visible` はマウス・タップで
 * ボタンを押したときは偽、Tab 移動やキーボード操作後の focus() では真になる。
 * セレクタ未対応の環境では、止める側（従来の挙動）に倒す。
 */
function isKeyboardFocus(target: EventTarget): boolean {
  if (!(target instanceof Element)) return true
  try {
    return target.matches(":focus-visible")
  } catch {
    return true
  }
}

function startToastTimer(id: string, timer: ToastTimer) {
  timer.startedAt = Date.now()
  timer.timeoutId = window.setTimeout(() => toastStore.dismiss(id), timer.remaining)
}

/**
 * store の増減を知らせる。auto-root の有無を先に合わせてから購読者（viewport）へ知らせる。
 * auto-root はモジュールの読み込み時に購読を登録せず、ここから直接呼ぶ（読み込み時の副作用があると、
 * Toast を使わないアプリの tree-shaking でも通知の表示一式が残るため）。
 */
function notifyToastStore() {
  syncAutoRoot()
  toastStore.listeners.forEach((l) => l())
}

const toastStore: ToastStore = {
  toasts: [],
  listeners: new Set(),
  timers: new Map(),
  add(props) {
    const id = nextToastId()
    const next: Toast = { id, ...props }
    toastStore.toasts = [...toastStore.toasts, next]
    notifyToastStore()
    const duration = props.duration ?? 5000
    if (duration > 0 && typeof window !== "undefined") {
      const timer: ToastTimer = { timeoutId: undefined, remaining: duration, startedAt: 0, holds: new Set() }
      toastStore.timers.set(id, timer)
      startToastTimer(id, timer)
    }
    return id
  },
  hold(id, reason) {
    const timer = toastStore.timers.get(id)
    if (!timer) return
    const wasRunning = timer.holds.size === 0
    timer.holds.add(reason)
    if (!wasRunning) return
    window.clearTimeout(timer.timeoutId)
    timer.timeoutId = undefined
    timer.remaining = Math.max(0, timer.remaining - (Date.now() - timer.startedAt))
  },
  release(id, reason) {
    const timer = toastStore.timers.get(id)
    if (!timer || !timer.holds.delete(reason) || timer.holds.size > 0) return
    startToastTimer(id, timer)
  },
  dismiss(id) {
    const timer = toastStore.timers.get(id)
    if (timer) {
      window.clearTimeout(timer.timeoutId)
      toastStore.timers.delete(id)
    }
    const before = toastStore.toasts.length
    toastStore.toasts = toastStore.toasts.filter((t) => t.id !== id)
    if (toastStore.toasts.length !== before) {
      // 退場の動きの間は auto-root を残す（listeners より先に登録する。syncAutoRoot が同期で読む）
      beginToastExit(id)
      notifyToastStore()
    }
  },
  subscribe(listener) {
    toastStore.listeners.add(listener)
    return () => {
      toastStore.listeners.delete(listener)
    }
  },
}

/**
 * 退場の動き（下へ帰りながら消える）の途中のトースト。auto-root（fire-and-forget の表示）は
 * store が 0 件になっても、ここが空になるまで外さない（外すと最後の 1 件の退場が途中で切れる）。
 * 表示側が退場を終えたら finishToastExit で外す。表示されていない（Toaster も auto-root も無い・
 * 描かれる前に消えた）トーストでも残り続けないよう、時間でも外す。
 */
const exitingToastIds = new Map<string, number>()
/** いずれかの表示（Toaster・auto-root）にカードが描かれているトースト。描かれていなければ退場を待たない */
const renderedToastIds = new Map<string, number>()
/** 退場の動きの上限。ばね（standard）が 1 枚ぶん動いて止まるのは約 0.4 秒 */
const TOAST_EXIT_TIMEOUT_MS = 1000

function beginToastExit(id: string) {
  if (typeof window === "undefined" || !renderedToastIds.has(id)) return
  window.clearTimeout(exitingToastIds.get(id))
  exitingToastIds.set(id, window.setTimeout(() => finishToastExit(id), TOAST_EXIT_TIMEOUT_MS))
}

function finishToastExit(id: string) {
  const timer = exitingToastIds.get(id)
  if (timer === undefined) return
  window.clearTimeout(timer)
  exitingToastIds.delete(id)
  syncAutoRoot()
}

/**
 * `toast.connectionRestored()` などプリセット通知の文言。React の外（module 関数）で出すので
 * KskLabelsProvider は届かない。英語化は `configureToast({ messages })` で渡す（未指定は日本語）。
 */
interface ToastPresetMessages {
  connectionRestored?: string
  saveComplete?: string
  retryStarted?: string
  retryFailed?: string
}

/**
 * fire-and-forget（auto-mount）経路の viewport 読み上げラベル。
 * `configureToast()` で上書きできるモジュールスコープの既定値（後勝ち・
 * リクエスト間で共有されるため SSR では呼ばないこと）。
 * `<Toaster>` 経由の描画は props（regionLabel / closeLabel）が直接
 * viewport に渡るため、region / close / position はこの値に依存しない。
 * `messages`（プリセット通知の文言）だけは `<Toaster>` を使っていてもここ（configureToast）でしか差し替えられない。
 * region / close は `configureToast()` で指定したときだけ値を持ち、未指定なら KskLabelsProvider の
 * `toastRegion` / `close`（Provider 無しは現行の日本語 "通知" / "閉じる"。後方互換）を使う。
 */
const toastLabels: {
  region: string | undefined
  close: string | undefined
  position: ToastViewportPosition
  messages: ToastPresetMessages
} = {
  region: undefined,
  close: undefined,
  position: "bottom-end",
  messages: {},
}

/**
 * viewport の水平位置（issue #691）。
 * - "bottom-end"（既定・従来どおり）: スマホは左右 `--Toast-Viewport-Offset-X` の全幅、sm 以上は右下に最大幅で寄せる
 * - "bottom-center": どの幅でも左右 `--Toast-Viewport-Offset-X` の内側で中央寄せ、最大幅 `--Toast-Viewport-Max-Width`
 */
type ToastViewportPosition = "bottom-end" | "bottom-center"

/**
 * fire-and-forget API（auto-mount viewport）用のラベル設定。
 * regionLabel / closeLabel / position は、`<Toaster>` を使う場合は props で渡せばよく、呼ぶ必要はない。
 * ただし `messages`（プリセット通知の文言）は `<Toaster>` を使っていても `configureToast` でしか差し替えられない。
 */
function configureToast(options: { regionLabel?: string; closeLabel?: string; position?: ToastViewportPosition; messages?: ToastPresetMessages }): void {
  if (options.regionLabel !== undefined) toastLabels.region = options.regionLabel
  if (options.closeLabel !== undefined) toastLabels.close = options.closeLabel
  if (options.position !== undefined) toastLabels.position = options.position
  if (options.messages !== undefined) toastLabels.messages = { ...toastLabels.messages, ...options.messages }
}

/**
 * `<Toaster />` がマウントされているかどうかを追跡するフラグ。
 * fire-and-forget な `toast()` が自動マウントする viewport は、
 * このフラグが立っている時は描画をスキップする
 * （= 既存の `<Toaster />` がレンダリングを担当する）。
 */
let mountedToasterCount = 0
const mountedToasterListeners = new Set<() => void>()
function setToasterMounted(delta: 1 | -1) {
  mountedToasterCount += delta
  mountedToasterListeners.forEach((l) => l())
  // StrictMode の effect 二重実行（+1 → -1 → +1）は同期で終わるので、microtask に回して
  // 最終的な数だけで判断する（一瞬 0 になっても auto-root を作らない）。
  queueMicrotask(syncAutoRoot)
}
function subscribeToasterMounted(listener: () => void) {
  mountedToasterListeners.add(listener)
  return () => {
    mountedToasterListeners.delete(listener)
  }
}

// =============================================================
// React hooks
// =============================================================

/**
 * server snapshot は「毎回同じ参照」でなければならない。`() => []` は呼ばれる
 * たびに別インスタンスを返すため、React が
 * 「The result of getServerSnapshot should be cached to avoid an infinite loop」
 * を警告する（issue #489）。モジュール定数で参照を固定する。
 * freeze は「この配列は共有物なので書き換えない」ことを型の外側でも示すため。
 */
const EMPTY_TOASTS: readonly Toast[] = Object.freeze([]) as readonly Toast[]

function useToastStoreSnapshot(): readonly Toast[] {
  const subscribe = React.useCallback((cb: () => void) => toastStore.subscribe(cb), [])
  const getSnapshot = React.useCallback(() => toastStore.toasts, [])
  const getServerSnapshot = React.useCallback(() => EMPTY_TOASTS, [])
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

/**
 * hydration が済んだ後にだけ true を返す。SSR/SSG された HTML への hydration では
 * 「サーバー出力とクライアント初回 render が一致すること」が React の契約なので、
 * portal のような client-only な出力は初回 render では出さず、hydration 後に出す。
 * `typeof document === "undefined"` を render 中に分岐すると初回 render から
 * portal が出てしまい、必ず hydration mismatch になる（issue #489）。
 *
 * useSyncExternalStore の getServerSnapshot は **hydration 中のクライアント初回
 * render でも使われる**ので、hydration では false → 完了後 true になる。
 * 一方 hydration を伴わない純 CSR（`toast()` の auto-mount は createRoot 経由）では
 * getSnapshot が使われるため初回から true で、遅延は発生しない。
 * useState + useEffect でも同じ結果になるが、effect 内 setState は
 * react-hooks/set-state-in-effect に触れるうえ CSR 経路にも 1 render 余計に要る。
 */
const subscribeToNothing = () => () => {}
const getHydratedSnapshot = () => true
const getHydratingSnapshot = () => false

function useIsHydrated(): boolean {
  return React.useSyncExternalStore(
    subscribeToNothing,
    getHydratedSnapshot,
    getHydratingSnapshot
  )
}

function useIsToasterMounted() {
  const subscribe = React.useCallback((cb: () => void) => subscribeToasterMounted(cb), [])
  const getSnapshot = React.useCallback(() => mountedToasterCount > 0, [])
  const getServerSnapshot = React.useCallback(() => false, [])
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}

interface ToastContextValue {
  toast: (props: Omit<Toast, "id">) => void
}

// 後方互換のため Context は残すが、null でも動くようにする。
// 旧コード: `<Toaster>...<useToast()>...</Toaster>` はそのまま動く。
// 新コード: Provider 不在でも `useToast()` は singleton 経由で動く。
const ToastContext = React.createContext<ToastContextValue | null>(null)

function useToast(): ToastContextValue {
  const ctx = React.useContext(ToastContext)
  return ctx ?? { toast: (props) => toastStore.add(props) }
}

// =============================================================
// Viewport (shared between Toaster と auto-mounted root)
// =============================================================

/**
 * トーストの表示が外れたとき（Toaster の unmount・container の切り替え・auto-mount viewport から
 * 明示 Toaster への引き継ぎ）に、その表示が掛けていた一時停止を解く。表示ごと消えると
 * pointerleave / blur が届かず、store に停止が残って二度と消えなくなるため（issue #798）。
 */
function ReleaseToastHoldsOnUnmount({ id }: { id: string }) {
  React.useEffect(
    () => () => {
      toastStore.release(id, "hover")
      toastStore.release(id, "focus")
      toastStore.release(id, "drag")
    },
    [id]
  )
  return null
}

/** 割り込みで読ませる（assertive）通知か。caution（エラー）だけ */
function isAssertiveToast(t: Toast): boolean {
  return t.variant === "caution"
}

/**
 * 読み上げ専用の live region（見た目には出さない）。polite と assertive の 2 つを、通知が
 * 出る前から空で置いておき、通知の文言（title・description・action の文言）をそこへ足す。
 *
 * - 後から差し込まれた live region や、入れ物ごと差し込まれた role="alert" は読み上げない
 *   スクリーンリーダーがあるため、領域は常設し、変わるのは中身だけにする。
 * - 見た目のカード（[data-slot="toast"]）には読み上げのロールを付けない。カードと領域の
 *   両方が live だと二重に読まれる。
 * - role="status" / role="alert" は aria-atomic="true" を含意し、2 件目が来ると 1 件目から
 *   読み直すので使わず、aria-live だけを付ける（足した分だけ読む）。
 * - 読み上げの順は表示の順と一致しないことがある: caution は assertive で割り込むので、
 *   先に出ていた polite の通知より先に（または読み途中に割り込んで）読まれる。
 * - 文言は通知が消えるまで領域に残し、消えたら外す（外したことは読まない）。
 */
function ToastAnnouncer({ toasts }: { toasts: readonly Toast[] }) {
  // action の文言も読む（押せる操作があることを伝える。押すのはカードのボタンを Tab でたどる）
  const renderItem = (t: Toast) => (
    <div key={t.id}>
      <p>{t.title}</p>
      {t.description && <p>{t.description}</p>}
      {t.action && <p>{t.action.label}</p>}
    </div>
  )
  return (
    <div data-slot="toast-announcer" className="sr-only">
      <div data-slot="toast-live-polite" aria-live="polite" aria-atomic="false">
        {toasts.filter((t) => !isAssertiveToast(t)).map(renderItem)}
      </div>
      <div data-slot="toast-live-assertive" aria-live="assertive" aria-atomic="false">
        {toasts.filter(isAssertiveToast).map(renderItem)}
      </div>
    </div>
  )
}

/** 払って消すと判定する、予測した着地の位置（カードの高さに対する比率） */
const TOAST_DISMISS_RATIO = 0.5
/** この距離（px）を超えて動いたら初めて払う操作とみなす */
const TOAST_DRAG_THRESHOLD = 8

/**
 * 1 枚のトースト。
 *
 * 動き（docs/motion-feel.md）:
 * - 入ってきた向き（下）へ払って消せる。掴んでいる間は指に 1:1、上へは端の抵抗で粘る。
 *   離した瞬間の速度から勢いのまま止まる位置を予測し、カードの高さの半分を越えるなら消す
 *   （短く速く払っても消える）。越えなければ、その速度を初速にしたばねで元の位置へ戻る。
 * - 消える動き（払った・閉じるボタン・時間切れ・toast.dismiss）は、入ってきた向き（下）へ
 *   帰りながら薄くなる。不透明度は位置に連動する（途中で止めても位置と濃さがずれない）。
 * - 戻る途中で掴むと、見えている位置から指に付いてくる。
 * - 払っている間は自動消去を止める（hold "drag"）。払って消したときに触覚（"light"）を出す。
 * - 動きを減らす設定のときは、退場・戻りを位置の動きにせず、`--Motion-Duration-Crossfade` の
 *   フェードで消す・その場へ置く。
 *
 * 読み上げは ToastAnnouncer が store の中身から行うので、退場中のカードは読み上げに関わらない
 * （inert で操作・読み上げの対象から外す）。退場中のカードの所を押した指は、動かない外側の包み
 * （toast-hit-area）が受け止め、下の画面には届かない（#1012）。
 */
function ToastCard({
  toast: t,
  leaving,
  onExited,
  closeLabel,
}: {
  toast: Toast
  leaving: boolean
  onExited: (id: string) => void
  closeLabel: string
}) {
  const haptic = useHaptic()
  const driver = useSpringDriver()
  const [tracker] = React.useState(() => createVelocityTracker())
  const cardRef = React.useRef<HTMLDivElement>(null)
  const positionRef = React.useRef(0)
  const pendingPointerId = React.useRef<number | null>(null)
  const draggingRef = React.useRef(false)
  const startY = React.useRef(0)
  const startX = React.useRef(0)
  const startOffset = React.useRef(0)
  /** 払って消した（退場の動きはもう始めている） */
  const swipedOut = React.useRef(false)
  const exitedRef = React.useRef(false)
  const suppressClick = React.useRef(false)
  const id = t.id

  const exitDistance = () => cardRef.current?.offsetHeight || 64

  /** 位置（下が正）を書く。下へずれた分だけ薄くする（消える位置で 0） */
  const write = (y: number) => {
    positionRef.current = y
    const el = cardRef.current
    if (!el) return
    el.style.transform = y === 0 ? "" : `translateY(${y}px)`
    el.style.opacity = y > 0 ? String(Math.max(0, 1 - y / exitDistance())) : ""
  }

  /** 退場の保険のタイマー。requestAnimationFrame は裏のタブで止まるので、時間でも退場を終える */
  const exitTimer = React.useRef<number | undefined>(undefined)
  const finishExit = React.useCallback(() => {
    if (exitedRef.current) return
    exitedRef.current = true
    window.clearTimeout(exitTimer.current)
    finishToastExit(id)
    onExited(id)
  }, [id, onExited])

  /** 入場のアニメーション（CSS の keyframe）が残っていれば終点へ進める。残ると直接書いた transform が効かない */
  const finishEnterAnimation = () => {
    const el = cardRef.current
    el?.getAnimations?.().forEach((a) => {
      // CSS の keyframe（入場）だけ。transition は触らない
      if ("animationName" in a) a.finish()
    })
  }

  /** 動きを減らす設定のとき: 位置は動かさず、Crossfade のフェードで消す */
  const fadeOut = () => {
    const el = cardRef.current
    if (!el) {
      finishExit()
      return
    }
    el.style.transition = "opacity var(--Motion-Duration-Crossfade) var(--Motion-Easing-Standard)"
    el.style.opacity = "0"
    const done = () => {
      el.removeEventListener("transitionend", done)
      finishExit()
    }
    el.addEventListener("transitionend", done)
    // transitionend が来ない環境（transition 無効・非表示）でも外す
    window.setTimeout(done, 400)
  }

  const exit = (velocity: number) => {
    finishEnterAnimation()
    // 箱を持たない（display:none の中・レイアウトの無い jsdom 等）なら、見せる動きが無いのですぐ外す
    if (!cardRef.current || cardRef.current.offsetHeight === 0) {
      driver.stop()
      finishExit()
      return
    }
    window.clearTimeout(exitTimer.current)
    exitTimer.current = window.setTimeout(finishExit, TOAST_EXIT_TIMEOUT_MS)
    if (prefersReducedMotion()) {
      driver.stop()
      fadeOut()
      return
    }
    driver.start({
      from: positionRef.current,
      to: exitDistance(),
      velocity,
      config: springPresets.standard,
      onFrame: write,
      onRest: finishExit,
    })
  }

  // store から消えた（閉じるボタン・時間切れ・toast.dismiss）: 入ってきた向きへ帰す。
  // 払って消したときは、払った勢いの動きがもう続いているので何もしない
  const exitRef = useLatestRef(exit)
  React.useEffect(() => {
    if (!leaving) return
    // 退場の動きが store から消える前に終わっていたなら、ここで外す
    if (exitedRef.current) {
      onExited(id)
      return
    }
    if (swipedOut.current) return
    // 払っている最中に消えた（toast.dismiss 等）: 払う操作を打ち切り、その位置から帰す
    // （離したときの戻りのばねで退場を上書きしない）
    if (pendingPointerId.current !== null) {
      pendingPointerId.current = null
      draggingRef.current = false
    }
    exitRef.current(0)
  }, [leaving, exitRef, id, onExited])

  React.useEffect(() => () => window.clearTimeout(exitTimer.current), [])

  // 描かれている間だけ「退場を待つ対象」にする。外れた（退場が終わった・Toaster ごと unmount 等）ら
  // auto-root の待ちを解く
  React.useEffect(() => {
    renderedToastIds.set(id, (renderedToastIds.get(id) ?? 0) + 1)
    return () => {
      const count = (renderedToastIds.get(id) ?? 1) - 1
      if (count > 0) renderedToastIds.set(id, count)
      else renderedToastIds.delete(id)
      finishToastExit(id)
    }
  }, [id])

  const endDrag = () => {
    pendingPointerId.current = null
    if (draggingRef.current) toastStore.release(id, "drag")
    draggingRef.current = false
  }

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (leaving || (e.pointerType === "mouse" && e.button !== 0) || e.isPrimary === false || draggingRef.current) return
    // 戻る途中なら、その場で止めて見えている位置から掴む
    driver.stop()
    pendingPointerId.current = e.pointerId
    startX.current = e.clientX
    startY.current = e.clientY
    // 上へ粘っている位置で掴んだら、抵抗を掛ける前の位置を起点にする（もう一度抵抗が掛かって跳ばないように）
    startOffset.current =
      positionRef.current < 0 ? rubberBandInverse(positionRef.current, exitDistance()) : positionRef.current
    tracker.reset()
    tracker.add(e.clientY, e.timeStamp)
  }

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pendingPointerId.current !== e.pointerId) return
    if (!draggingRef.current) {
      if (e.pointerType === "mouse" && (e.buttons & 1) === 0) {
        settleBack(0)
        pendingPointerId.current = null
        return
      }
      tracker.add(e.clientY, e.timeStamp)
      const dx = e.clientX - startX.current
      const dy = e.clientY - startY.current
      if (Math.abs(dx) <= TOAST_DRAG_THRESHOLD && Math.abs(dy) <= TOAST_DRAG_THRESHOLD) return
      if (Math.abs(dy) <= Math.abs(dx)) {
        // 横方向が優勢: 払う操作ではない
        settleBack(0)
        pendingPointerId.current = null
        return
      }
      draggingRef.current = true
      toastStore.hold(id, "drag")
      // 入場の動き（CSS の keyframe）が残っていると直接書いた位置が効かないので、払い始めたら終点へ進める
      finishEnterAnimation()
      // マウスで払うとき、押した所から始まった文字の選択を残さない
      window.getSelection?.()?.removeAllRanges()
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // 未対応環境・解放済みのポインタは無視
      }
    } else {
      tracker.add(e.clientY, e.timeStamp)
    }
    const raw = startOffset.current + (e.clientY - startY.current)
    // 下（入ってきた向き）は指に 1:1、上は端の抵抗で粘る
    write(raw >= 0 ? raw : rubberBand(raw, exitDistance()))
  }

  /** 元の位置へ戻す（動きを減らす設定ならその場へ置く） */
  const settleBack = (velocity: number) => {
    if (positionRef.current === 0) return
    if (prefersReducedMotion()) {
      write(0)
      return
    }
    driver.start({ from: positionRef.current, to: 0, velocity, config: springPresets.standard, onFrame: write })
  }

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pendingPointerId.current !== e.pointerId) return
    const wasDragging = draggingRef.current
    endDrag()
    if (!wasDragging) {
      settleBack(0)
      return
    }
    const cancelled = e.type !== "pointerup"
    if (!cancelled) {
      suppressClick.current = true
      window.setTimeout(() => {
        suppressClick.current = false
      }, 0)
    }
    const velocity = cancelled ? 0 : tracker.velocity(e.timeStamp)
    const projected = projectPosition(positionRef.current, velocity, decelerationRates.fast)
    if (!cancelled && projected > exitDistance() * TOAST_DISMISS_RATIO) {
      swipedOut.current = true
      haptic("light")
      exit(Math.max(0, velocity))
      toastStore.dismiss(id)
      return
    }
    settleBack(velocity)
  }

  return (
    // #1012: 押した指を受け止める包み。inert にせず、位置も動かさない（退場・払う動きはカードだけ）。
    // 退場中のカードは inert で当たり判定から外れ、入れ物は none なので、包みが無いと
    // × の二度タップの 2 回目が通知を素通りして下の画面（一覧の行・モーダルの購入ボタン・背景）に届く。
    // 包みは入れ物（DismissableLayer.Branch）の中なので、ここで止まった押下は下の層の「外側を押した」
    // 扱いにもならない。退場が終わると包みごと外れるので、閉じ終わった後は下の画面を塞がない。
    // 寸法はカードと同じ（入れ物の flex-col items-stretch で横に伸び、高さはカードの高さ）。
    // pointer-events はクラスでなく inline style（ToastViewport のコメント参照）
    <div data-slot="toast-hit-area" style={{ pointerEvents: "auto" }}>
      <div
        ref={cardRef}
        data-slot="toast"
        data-variant={t.variant ?? "default"}
        data-state={leaving ? "closed" : "open"}
        // 退場中は押せない・読めない（読み上げは ToastAnnouncer が store から外している）。
        // 押した指は外側の包み（toast-hit-area）が受け止める（#1012）
        inert={leaving || undefined}
        // #1005: 入れ物（none）の中でカードだけを押せるようにする。modal な Dialog / Sheet が body を
        // none にしている間も押せる。クラスでなく inline style（ToastViewport のコメント参照）
        style={{ pointerEvents: "auto" }}
        className={cn(toastVariants({ variant: t.variant }))}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        // 払った直後に届く click で、押し始めた所のボタン（action・閉じる）を押させない
        onClickCapture={(e) => {
          if (!suppressClick.current) return
          suppressClick.current = false
          e.preventDefault()
          e.stopPropagation()
        }}
        // ポインタが乗っている間・中にキーボードフォーカスがある間は自動消去を止め、
        // 離れたら残り時間から再開する（issue #798。WCAG 2.2.1）。
        // タッチは対象外: タップでも pointerenter は届くが、pointerleave は別の場所を
        // 触るまで来ないため、止めると押した後に消えなくなる。
        onPointerEnter={(e) => {
          if (e.pointerType !== "touch") toastStore.hold(t.id, "hover")
        }}
        onPointerLeave={(e) => {
          toastStore.release(t.id, "hover")
          // 払う操作が決まる前（ポインタを握る前）に外へ出たら、外で離した pointerup は届かない。
          // 掴んで止めた戻りの動きが途中で止まったままにならないよう、記録を捨てて戻す
          if (pendingPointerId.current === e.pointerId && !draggingRef.current) {
            pendingPointerId.current = null
            settleBack(0)
          }
        }}
        // フォーカスはキーボード由来（:focus-visible）のときだけ止める。マウス・タップで
        // action を押すとブラウザがボタンへフォーカスを移すが、押した後はポインタが離れれば
        // 消えてほしい（フォーカスで止めると、別の場所を押すまで残り続ける）。
        onFocus={(e) => {
          if (isKeyboardFocus(e.target)) toastStore.hold(t.id, "focus")
          else toastStore.release(t.id, "focus")
        }}
        onBlur={(e) => {
          // トースト内の移動（action → 閉じるボタン等）では再開しない
          if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
          toastStore.release(t.id, "focus")
        }}
      >
        <ReleaseToastHoldsOnUnmount id={t.id} />
        <div className="flex-1 min-w-0">
          <p className="typo-label-md">{t.title}</p>
          {t.description && (
            <p className="typo-body-sm mt-0.5 opacity-80">{t.description}</p>
          )}
        </div>
        {t.action && (
          <button
            type="button"
            data-slot="toast-action"
            onClick={() => t.action!.onClick()}
            className="shrink-0 typo-label-sm underline underline-offset-2 hover:no-underline cursor-pointer"
          >
            {t.action.label}
          </button>
        )}
        <button
          type="button"
          data-slot="button"
          onClick={() => toastStore.dismiss(t.id)}
          className="shrink-0 text-[var(--Object-Medium-Emphasis)] hover:text-[var(--Object-High-Emphasis)] cursor-pointer"
          aria-label={closeLabel}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M4 4L12 12M12 4L4 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  )
}

function ToastViewport({ regionLabel, closeLabel, container, position, holdContent }: { regionLabel?: string; closeLabel?: string; container?: PortalContainer; position?: ToastViewportPosition; holdContent?: boolean } = {}) {
  const defaultLabels = useKskLabels()
  const resolvedPosition = position ?? toastLabels.position
  const portalContainer = usePortalContainer(container)
  const toasts = useToastStoreSnapshot()
  const hydrated = useIsHydrated()
  const shown = holdContent ? EMPTY_TOASTS : toasts
  // 消えたトーストは退場の動きが終わるまで描き続ける（holdContent の間は動かさずに外す）
  const [present, removePresent] = usePresenceList(shown, !!holdContent)
  // 初回 render はサーバー出力（= 何も出さない）と一致させる。
  if (!hydrated || typeof document === "undefined") return null
  return createPortal(
    <>
      {/*
        #1005: Sheet / Dialog / AlertDialog（Radix の modal な Dialog）は開いている間 body の
        pointer-events を none にし、自分の層にだけ auto を付ける。Toast はその外（body 直下）に
        Portal されるので、
        (1) カードが none を受け継ぎ、押した指が通知を素通りして下のシートのボタンや背景に届いていた
            （購入の二度押し・入力中のダイアログが閉じる）
        (2) カードを押せるようにしても、下の層から見て「外側を押した」扱いになり閉じてしまう
        そこで、カードの pointer-events を auto に戻し（ToastCard の style）、入れ物を Radix の
        DismissableLayer の branch にして、通知の押下・フォーカス移動を下の層の
        onPointerDownOutside / onFocusOutside の対象外にする（coach-mark-overlay の #829 と同じ仕組み）。
        入れ物自身は none にし、カードの間の隙間（gap-2）で下の画面を塞がない（モーダルの有無で
        隙間の扱いが変わらないようにもなる）。カードの箱は、退場中も動かない包み（toast-hit-area、
        auto）が受け止める。退場中のカードは inert で当たり判定から外れるため、包みが無いと
        × の二度タップの 2 回目が下の画面に届く（#1012）。
        どちらも Tailwind のクラスではなく inline style で書く。クラスだと使う側の @source の
        走査で拾い漏れたとき CSS が生成されず、押せなくなる（#138。__tests__/pointer-events-mine.test.ts）。
      */}
      <DismissableLayer.Branch
        data-slot="toast-viewport"
        role="region"
        aria-label={regionLabel ?? toastLabels.region ?? defaultLabels.toastRegion}
        // 見た目の入れ物。読み上げはここではなく下の ToastAnnouncer が担う（カードに読み上げの
        // ロールを付けない・入れ物も live region にしない。入れ子だと二重に読まれるため）。
        // 下端 offset は product theme の公開変数（issue #503）。既定 1rem は
        // 従来の bottom-4 と同値で、上書きしない限り 1px も変わらない。下部タブバーや
        // FAB を fixed で置くプロダクトは :root で持ち上げる（fire-and-forget の
        // auto-mount viewport にも同じく効く）。
        // 左右の余白・最大幅も product theme の公開変数（issue #691）。既定 1rem / 24rem は従来の
        // left-4 right-4 / sm:max-w-sm と同値。
        data-position={resolvedPosition}
        style={{ pointerEvents: "none" }}
        className={cn(
          "fixed bottom-[var(--Toast-Viewport-Offset-Bottom)] right-[var(--Toast-Viewport-Offset-X)] left-[var(--Toast-Viewport-Offset-X)] z-[var(--Z-Toast)] flex flex-col items-stretch gap-2",
          resolvedPosition === "bottom-center"
            ? "mx-auto max-w-[var(--Toast-Viewport-Max-Width)]"
            : "sm:left-auto sm:w-full sm:max-w-[var(--Toast-Viewport-Max-Width)]"
        )}
      >
        {present.map((p) => (
          <ToastCard
            key={p.item.id}
            toast={p.item}
            leaving={p.leaving}
            onExited={removePresent}
            closeLabel={closeLabel ?? toastLabels.close ?? defaultLabels.close}
          />
        ))}
      </DismissableLayer.Branch>
      <ToastAnnouncer toasts={shown} />
    </>,
    portalContainer ?? document.body
  )
}

// =============================================================
// <Toaster /> — Provider モード（既存 API、後方互換）
// =============================================================

interface ToasterProps {
  /** 描画先。未指定は Provider、null は document.body。Shadow DOM では Toaster を明示配置する。 */
  container?: PortalContainer
  children?: React.ReactNode
  /** viewport (role="region") の aria-label。省略時は `configureToast` の値 > KskLabelsProvider の `toastRegion`（Provider 無しは "通知"。locale="en" で "Notifications"） */
  regionLabel?: string
  /** 各トーストの閉じるボタンの aria-label。省略時は `configureToast` の値 > KskLabelsProvider の `close`（Provider 無しは "閉じる"。locale="en" で "Close"） */
  closeLabel?: string
  /**
   * viewport の水平位置（issue #691）。"bottom-end"（既定・従来どおり右下）/ "bottom-center"（中央）。
   * 左右の余白と最大幅は product theme 変数 `--Toast-Viewport-Offset-X` / `--Toast-Viewport-Max-Width`。
   * `<Toaster>` を置かない fire-and-forget 経路は `configureToast({ position })` で指定する。
   */
  position?: ToastViewportPosition
}

function Toaster({ children, regionLabel, closeLabel, container, position }: ToasterProps) {
  // 自動マウントされた viewport との二重描画を避けるため、
  // マウント中フラグを立てる。
  React.useEffect(() => {
    setToasterMounted(1)
    return () => setToasterMounted(-1)
  }, [])

  const toast = React.useCallback<ToastContextValue["toast"]>((props) => {
    toastStore.add(props)
  }, [])

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <ToastViewport regionLabel={regionLabel} closeLabel={closeLabel} container={container} position={position} />
    </ToastContext.Provider>
  )
}

// =============================================================
// AutoToastViewport — fire-and-forget API 用の自動マウント viewport
// -------------------------------------------------------------
// `<Toaster />` が無く、表示中のトーストがあるときだけ `document.body` 直下に
// `<div data-ksk-toast-auto-root>` を作り、その中で react-dom の
// createRoot で render する。0 件になる・Toaster がマウントされると外す（#771）。
// Toaster がある間は何も作らない（= 既存 viewport がそのまま表示する）。
// =============================================================

function AutoToastViewport() {
  const isToasterMounted = useIsToasterMounted()
  // live region（ToastAnnouncer）は中身より先に DOM にある必要がある（同時に入ると読み上げない
  // SR がある）。最初の commit は空の region だけ描き、次の tick でトーストを入れる。
  const [contentReady, setContentReady] = React.useState(false)
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      if (typeof window !== "undefined") setContentReady(true)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [])
  if (isToasterMounted) return null
  return <ToastViewport holdContent={!contentReady} />
}

interface AutoRoot {
  container: HTMLElement
  /** createRoot の完了前に破棄されたら true（完了後に root を作らず container だけ外す） */
  disposed: boolean
  root: { render: (node: React.ReactNode) => void; unmount: () => void } | null
}

let autoRoot: AutoRoot | null = null
let autoRootRetryScheduled = false

/**
 * auto-root が要る状態か。`<Toaster>` が 1 つも無く、かつ表示中か退場の動きの途中のトーストがあるときだけ。
 */
function isAutoRootWanted(): boolean {
  return mountedToasterCount === 0 && (toastStore.toasts.length > 0 || exitingToastIds.size > 0)
}

function mountAutoRoot(): void {
  // body が存在しない（<head> 内で実行された等）場合は次の tick で再試行
  if (!document.body) {
    if (autoRootRetryScheduled) return
    autoRootRetryScheduled = true
    window.setTimeout(() => {
      autoRootRetryScheduled = false
      syncAutoRoot()
    }, 0)
    return
  }
  // 別モジュールインスタンス（HMR 等）が作った auto-root が残っていれば何もしない
  if (document.querySelector("[data-ksk-toast-auto-root]")) return

  const container = document.createElement("div")
  container.setAttribute("data-ksk-toast-auto-root", "")
  document.body.appendChild(container)
  const handle: AutoRoot = { container, disposed: false, root: null }
  autoRoot = handle

  // react-dom/client は client-only。動的 import で SSR バンドル時の
  // 解決を遅延させる（ただし当パッケージ自体が "use client" バナー付き
  // なのでサーバー側でこのコードパスに来ることはないはず）。
  void import("react-dom/client").then(({ createRoot }) => {
    // 動的 import の解決を待つ間に破棄された・DOM 環境が片付いた（テストの teardown 等）・
    // container が外されたときは描画しない（片付いた後の React の予約が window 参照で落ちるため）
    if (
      handle.disposed ||
      typeof window === "undefined" ||
      typeof document === "undefined" ||
      !container.isConnected
    ) {
      handle.disposed = true
      if (autoRoot === handle) autoRoot = null
      if (typeof document !== "undefined") container.remove()
      return
    }
    handle.root = createRoot(container)
    handle.root.render(<AutoToastViewport />)
  })
}

function unmountAutoRoot(): void {
  const handle = autoRoot
  if (!handle) return
  autoRoot = null
  handle.disposed = true
  // 破棄待ちの container が mountAutoRoot の「既存 auto-root あり」ガードに当たらないよう、
  // 目印は同期で外す（DOM 削除と root.unmount だけ microtask へ回す）
  handle.container.removeAttribute("data-ksk-toast-auto-root")
  // 呼び出し元は React のイベントハンドラ / effect の中のことがあるので、unmount は次の microtask へ逃がす
  queueMicrotask(() => {
    handle.root?.unmount()
    handle.container.remove()
  })
}

/**
 * auto-root（`document.body` 直下の fallback viewport）の有無を「今要るか」に合わせる。
 * `<Toaster>` がある間と、トーストが 0 件のときは作らず、残さない。
 */
function syncAutoRoot(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return
  const wanted = isAutoRootWanted()
  if (wanted && !autoRoot) mountAutoRoot()
  else if (!wanted && autoRoot) unmountAutoRoot()
}


// =============================================================
// Fire-and-forget API
// =============================================================

interface ToastFn {
  (title: string, options?: ToastOptions): string
  success: (title: string, options?: ToastOptions) => string
  error: (title: string, options?: ToastOptions) => string
  info: (title: string, options?: ToastOptions) => string
  warning: (title: string, options?: ToastOptions) => string
  caution: (title: string, options?: ToastOptions) => string
  connectionRestored: (options?: ToastOptions) => string
  saveComplete: (options?: ToastOptions) => string
  retryStarted: (options?: ToastOptions) => string
  retryFailed: (options?: ToastOptions) => string
  dismiss: (id: string) => void
}

function showToast(title: string, options: ToastOptions = {}, variant?: ToastVariant): string {
  // SSR ガード: サーバー側で呼ばれた場合は no-op（dummy id を返す）。
  // Next.js App Router で Server Action 内から呼ばれても落ちないように。
  if (typeof window === "undefined") return ""
  return toastStore.add({
    title,
    description: options.description,
    variant: variant ?? options.variant,
    duration: options.duration,
    action: options.action,
  })
}

// 読み込み時に関数へプロパティを足す文（toast.success = ...）は消せない副作用として残り、Toast を使わない
// アプリの tree-shaking でも通知の表示一式を残していた。PURE を付けた Object.assign 1 回で作る。
const toast: ToastFn = /* @__PURE__ */ Object.assign(
  (title: string, options?: ToastOptions) => showToast(title, options),
  {
    success: (title: string, options?: ToastOptions) => showToast(title, options, "success"),
    error: (title: string, options?: ToastOptions) => showToast(title, options, "caution"),
    info: (title: string, options?: ToastOptions) => showToast(title, options, "info"),
    warning: (title: string, options?: ToastOptions) => showToast(title, options, "warning"),
    caution: (title: string, options?: ToastOptions) => showToast(title, options, "caution"),
    connectionRestored: (options?: ToastOptions) =>
      showToast(toastLabels.messages.connectionRestored ?? "接続が復旧しました", options, "success"),
    saveComplete: (options?: ToastOptions) =>
      showToast(toastLabels.messages.saveComplete ?? "保存しました", options, "success"),
    retryStarted: (options?: ToastOptions) =>
      showToast(toastLabels.messages.retryStarted ?? "再試行を開始しました", options, "info"),
    retryFailed: (options?: ToastOptions) =>
      showToast(toastLabels.messages.retryFailed ?? "再試行できませんでした", options, "caution"),
    dismiss: (id: string) => toastStore.dismiss(id),
  },
)

export { Toaster, useToast, toast, toastVariants, configureToast }
export type { ToastPresetMessages, Toast, ToastVariant, ToastOptions, ToastFn, ToastAction, ToastViewportPosition, ToasterProps }
