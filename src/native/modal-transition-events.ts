import { useEffect, useLayoutEffect, useState } from "react"
import { Platform } from "react-native"
import { useLatestRef } from "../lib/use-latest-ref"

/**
 * native の重ねる画面（RN の Modal を使う Sheet・Dialog と、その上に作った部品）が
 * 「開き終わった」「閉じ終わった」を知らせる口（issue #1094）。
 *
 * ### なぜ要るか
 * iOS（UIKit）は、ほかの窓を出している途中・閉じている途中に次の窓を出そうとすると断る
 * （`Attempt to present ... while a presentation is in progress`）。RN の Modal は断られても
 * 「出した」扱いのままにするので、使う側は決め打ちの待ち時間（500ms など）で次を出していた。
 * 閉じ終わりを知らせれば、待ち時間に頼らず「前が閉じ終わってから次を開く」と書ける。
 *
 * ### 何を「終わった」とするか（RN 0.86・react-native-web 0.21 のソースで確かめた決まり）
 * - iOS: RN の Modal の `onShow` は UIKit の present の完了、`onDismiss` は dismiss の完了で届く
 *   （React/Fabric/Mounting/ComponentViews/Modal/RCTModalHostViewComponentView.mm の
 *   ensurePresentedOnlyIfNeeded）。断られたときはどちらも届かない。
 * - Web（react-native-web）: `onShow` は出る動きの終わり、`onDismiss` は消える動きの終わりで届く
 *   （exports/Modal/ModalAnimation.js。animationType="none" はその場で）。
 * - Android: `onShow` は Dialog の OnShowListener で届く（フェードの始まり）。`onDismiss` は無い
 *   （Modal.js の onDismiss は iOS だけ）。閉じると窓はすぐ外され、フェード（animationType="fade"）は
 *   OS の窓の動き `config_shortAnimTime`（200ms。ReactAndroid の catalyst_fade_in / fade_out）で消える。
 *   そこで Android は、フェードなら 200ms 後、"none" と視差効果を減らす設定ではすぐ（次の tick）を
 *   「終わった」とする。Android は出している途中の窓に次の窓を重ねられる（断らない）ので、
 *   目安の時間で足りる。
 * - 知らせが来ないとき（iOS が出すのを断った・閉じる相手が出ていなかった 等）は、上限の時間で
 *   「終わった」として必ず知らせる（待ち続けて次の窓が永遠に出ない、を作らない）。
 *
 * ### 数の決まり
 * - `onCloseComplete` は、開いていた（開く途中を含む）画面を閉じるたびに **必ず 1 回** 呼ぶ。
 *   - 閉じている途中で開き直したら、前の閉じるはその時点で終わったとして 1 回呼んでから開く。
 *     あとから届く前の回の onDismiss は無視する。このときは OS の閉じる動きはまだ終わっておらず、
 *     開き直した窓がこれから出る所なので、ここから別の窓を開いてはいけない（使う側は、開き直すときに
 *     「閉じ終わったら開く」予約を取り消す）。
 *   - 仮説（実機で未確認）: iOS で「閉じる → すぐ開き直す → すぐ閉じる」と続けたとき、最初の閉じるの
 *     onDismiss が 2 回目の閉じる途中に遅れて届くと、それを 2 回目の閉じ終わりとして受け取り、OS の
 *     2 回目の閉じる動きより早く知らせうる（数は合う）。UIKit が 2 回目の出す・閉じるを断るか後回しにするかで
 *     変わる。確かめ方は contracts/native-device-verification.json の modal-transition-events (4)。
 *   - 部品ごと外した（親ごと消えた）ときも、開いていた（開く途中・閉じる途中を含む）なら 1 回呼ぶ。
 *     iOS は外した後も OS の閉じる動きが続き、その終わりの知らせはもう届かないので、上限の時間の後に呼ぶ。
 * - `onOpenComplete` は、開き終わった所で **1 回だけ** 呼ぶ。開き終わる前に閉じた・外したときは呼ばない
 *   （開き終わっていないので。閉じる側の `onCloseComplete` は呼ぶ）。
 * - 呼ぶ順は必ず「開き終わった → 閉じ終わった → 開き終わった → …」（開き終わりを飛ばすことはある）。
 * - 開いている間に親が描き直しても、コールバックが毎回別の関数でも、呼ぶ数は変わらない（最新の関数を呼ぶ）。
 */

/** `onOpenComplete` に渡す情報 */
export interface ModalOpenCompleteEvent {
  /**
   * OS から出し終わりの知らせ（RN の Modal の `onShow`）が届いたか。
   * `false` は、知らせが来ないまま上限の時間が切れ、開いた扱いにしたとき。iOS が出すのを断った
   * （前の窓が閉じ切っていない 等）ときはこうなる。知らせが遅れただけのこともある（断られたとは限らない）。
   */
  shown: boolean
}

/** 重ねる画面の「開き終わった」「閉じ終わった」の口。Sheet・Dialog と、その上に作った部品が持つ */
export interface ModalTransitionProps {
  /**
   * 開き終わったときに 1 回呼ぶ（issue #1094）。Sheet は入場の動きが止まった所、Dialog は OS が出し終わった所
   * （Android はそのあとのフェード 200ms の後。視差効果を減らす設定ではすぐ）。
   * 開き終わる前に閉じたときは呼ばない。`event.shown` が `false` のときは、OS から出し終わりの知らせが来ないまま
   * 上限（Sheet 0.8 秒・Dialog 1 秒）で開いた扱いにした（iOS が出すのを断ったときなど）。
   */
  onOpenComplete?: (event: ModalOpenCompleteEvent) => void
  /**
   * 閉じ終わったときに 1 回呼ぶ（issue #1094）。普通に閉じたときは、次の重ねる画面（Sheet・Dialog・共有の窓など）を
   * ここから開くと iOS に断られない（決め打ちの待ち時間は要らない。閉じている途中で開き直したときは下の但し書き）。
   * iOS・Web は RN の Modal の `onDismiss`、Android は閉じる動きの終わり（フェードは 200ms・"none" と
   * 視差効果を減らす設定ではすぐ）。知らせが来ないときも上限（1 秒）で必ず呼ぶ。
   * 部品ごと外したときは（開いていれば）外した後に 1 回呼ぶ。
   * 閉じている途中で `open` を true に戻したときは、開く前（OS の閉じる動きが終わる前）に 1 回呼ぶ。
   * 開き直した窓がこれから出る所なので、このときは別の窓を開かない（開き直すときに予約を取り消す）。
   */
  onCloseComplete?: () => void
}

/**
 * Android のフェード（RN の Modal の animationType="fade"）の長さ。
 * ReactAndroid の catalyst_fade_in / catalyst_fade_out が `@android:integer/config_shortAnimTime`（200ms）を使う。
 */
export const ANDROID_MODAL_FADE_DURATION = 200

/**
 * iOS・Web で onDismiss を待つ上限。知らせが来ない（出すのを断られた窓を閉じた・閉じている途中の
 * 閉じるが UIKit に捨てられた 等）ときに、これで閉じ終わったとする。UIKit のフェードの閉じる動き
 * （約 0.35 秒）より十分長く取る。部品ごと外したとき（iOS）もこの時間の後に知らせる。
 */
export const MODAL_DISMISS_FALLBACK_DELAY = 1000

/**
 * Dialog（入場の動きを持たない）で onShow を待つ上限。Sheet は入場の保険（createRevealLifecycle の
 * showFallbackDelay・800ms）に合わせる。UIKit のフェードの出る動き（約 0.35 秒）より十分長く取る。
 */
export const MODAL_SHOW_FALLBACK_DELAY = 1000

export type ModalAnimationType = "none" | "fade"

export interface ModalTransitionTiming {
  /** Platform.OS。"ios" と "web" は onDismiss を待ち、それ以外は閉じる動きの目安の時間で終わりとする */
  platform: string
  /** RN の Modal に渡している animationType。Android の目安の時間を決める */
  animationType: ModalAnimationType
  /** 視差効果を減らす設定。Android の目安の時間を 0 にする（窓の動きも止まるため） */
  reduceMotion: boolean
  /**
   * onShow が来なかったときに開き終わったとする上限（ms）。null なら持たない
   * （Sheet は入場の保険 createRevealLifecycle が知らせる）
   */
  openFallbackDelay: number | null
}

type Phase = "closed" | "opening" | "open" | "closing"

export interface ModalTransitionTracker {
  /** open の切り替え（layout effect から。同じ値で何度呼んでもよい） */
  setOpen: (open: boolean) => void
  /**
   * 開き終わった。Dialog は RN の Modal の onShow で `true`、Sheet は入場の動きが止まった所で、
   * onShow が届いていたかを渡す。開く途中でなければ何もしない
   */
  settleOpen: (shown: boolean) => void
  /** RN の Modal の onShow（Dialog 用。settleOpen(true) と同じ） */
  handleShow: () => void
  /** RN の Modal の onDismiss（iOS・Web）。閉じる途中でなければ何もしない（前の回の遅れた知らせ） */
  handleDismiss: () => void
  /** 描いた（effect の setup）。StrictMode の仮の外しから戻ったときに、外した扱いを取り消す */
  attach: () => void
  /** 外した（effect の cleanup）。開いていたら、閉じ終わりを 1 回だけ知らせる */
  detach: () => void
}

/**
 * 開閉の流れから「開き終わった」「閉じ終わった」を 1 回ずつ知らせる状態機械（React に依存しない）。
 * コールバックと時間の決まりは関数で最新を読む（親が描き直しても張り直さない）。
 */
export function createModalTransitionTracker(
  getCallbacks: () => ModalTransitionProps,
  getTiming: () => ModalTransitionTiming,
): ModalTransitionTracker {
  let phase: Phase = "closed"
  let timer: ReturnType<typeof setTimeout> | null = null
  // 外した（detach）後、まだ描き直されていない（StrictMode の仮の外しなら attach がすぐ来る）
  let detached = false
  let detachTimer: ReturnType<typeof setTimeout> | null = null

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  const arm = (delay: number, run: () => void) => {
    clearTimer()
    timer = setTimeout(() => {
      timer = null
      // 外した後に切れた時間は知らせない（外したときの知らせは detach が 1 回だけ出す）
      if (detached) return
      run()
    }, delay)
  }

  const hasDismissEvent = () => {
    const { platform } = getTiming()
    return platform === "ios" || platform === "web"
  }

  /** Android などで、窓が消える（出る）動きの目安の時間 */
  const motionDuration = () => {
    const { animationType, reduceMotion } = getTiming()
    return animationType === "fade" && !reduceMotion ? ANDROID_MODAL_FADE_DURATION : 0
  }

  const finishOpen = (shown: boolean) => {
    clearTimer()
    phase = "open"
    getCallbacks().onOpenComplete?.({ shown })
  }

  const finishClose = () => {
    clearTimer()
    phase = "closed"
    getCallbacks().onCloseComplete?.()
  }

  const setOpen = (open: boolean) => {
    if (open) {
      if (phase === "opening" || phase === "open") return
      // 閉じている途中で開き直した: 前の閉じるはここで終わり（あとから届く前の回の onDismiss は捨てる）
      if (phase === "closing") finishClose()
      phase = "opening"
      const { openFallbackDelay } = getTiming()
      if (openFallbackDelay !== null) arm(openFallbackDelay, () => finishOpen(false))
      return
    }
    if (phase === "closed" || phase === "closing") return
    // 開き終わる前に閉じたときは、開き終わりは知らせない（待っていた時間も捨てる）
    clearTimer()
    phase = "closing"
    arm(hasDismissEvent() ? MODAL_DISMISS_FALLBACK_DELAY : motionDuration(), finishClose)
  }

  const settleOpen = (shown: boolean) => {
    // 外した後に届いた知らせは捨てる（外したときの知らせは detach が 1 回だけ出す）
    if (detached || phase !== "opening") return
    // Android の onShow はフェードの始まりで届く。出る動きが終わってから知らせる
    const extra = shown && !hasDismissEvent() ? motionDuration() : 0
    if (extra > 0) arm(extra, () => finishOpen(true))
    else finishOpen(shown)
  }

  const handleDismiss = () => {
    if (detached || phase !== "closing") return
    finishClose()
  }

  const attach = () => {
    detached = false
    if (detachTimer) {
      clearTimeout(detachTimer)
      detachTimer = null
    }
  }

  const detach = () => {
    detached = true
    if (phase === "closed") return
    // 外した後も OS の閉じる動きは続く。iOS はその終わりの知らせがもう届かないので上限の時間の後、
    // Android は目安の時間の後、Web は Modal ごとすぐ消えるので次の tick に知らせる
    const { platform } = getTiming()
    const delay =
      platform === "ios" ? MODAL_DISMISS_FALLBACK_DELAY : platform === "web" ? 0 : motionDuration()
    detachTimer = setTimeout(() => {
      detachTimer = null
      if (!detached) return
      clearTimer()
      finishClose()
    }, delay)
  }

  return {
    setOpen,
    settleOpen,
    handleShow: () => settleOpen(true),
    handleDismiss,
    attach,
    detach,
  }
}

export interface UseModalTransitionEventsOptions extends ModalTransitionProps {
  open: boolean
  animationType: ModalAnimationType
  reduceMotion: boolean
  /** onShow を待つ上限。Sheet は入場の保険が知らせるので null */
  openFallbackDelay: number | null
}

/**
 * Sheet・Dialog の中で使う。返す tracker の handleShow / handleDismiss を RN の Modal の
 * onShow / onDismiss に渡す（Sheet は入場の動きが止まった所で settleOpen を呼ぶ）。
 *
 * open の切り替えは layout effect で伝える。react-native-web の Modal は visible が true になった
 * commit の中で子の useEffect から onShow を呼ぶので（#753）、useEffect だと「開いた」より先に
 * onShow が届き、開き終わりを捨ててしまう。
 */
export function useModalTransitionEvents({
  open,
  onOpenComplete,
  onCloseComplete,
  animationType,
  reduceMotion,
  openFallbackDelay,
}: UseModalTransitionEventsOptions): ModalTransitionTracker {
  // useLatestRef は layout effect で更新する。下の open の layout effect より先に宣言して、同じ commit の最新を読む
  const callbacksRef = useLatestRef<ModalTransitionProps>({ onOpenComplete, onCloseComplete })
  const timingRef = useLatestRef<ModalTransitionTiming>({
    platform: Platform.OS,
    animationType,
    reduceMotion,
    openFallbackDelay,
  })
  // ref を読むのは tracker の関数の中（layout effect・タイマー・Modal の知らせ）だけで、描画中には読まない。
  // フックの決まりはその境目が見えないので止める（Sheet.tsx の PanResponder・Toast.tsx と同じ理由）
  // eslint-disable-next-line react-hooks/refs
  const [tracker] = useState(() =>
    createModalTransitionTracker(
      () => callbacksRef.current,
      () => timingRef.current,
    ),
  )
  useLayoutEffect(() => {
    tracker.setOpen(open)
  }, [open, tracker])
  useEffect(() => {
    tracker.attach()
    return () => tracker.detach()
  }, [tracker])
  return tracker
}
