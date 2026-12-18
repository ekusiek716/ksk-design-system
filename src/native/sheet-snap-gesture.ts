/**
 * snap mode bottom sheet のドラッグ判定（純ロジック）。
 *
 * Sheet.tsx の PanResponder は生成時のクロージャを保持し続けるため、
 * 可変値（props / 実測値）は毎回この関数の引数として渡す。
 * ここに閾値を集約してテスト可能にしておく。
 *
 * 動き（docs/motion-feel.md。Web の Sheet と同じ決まり）:
 * - 掴んでいる間は指に 1:1。端を越えた分は rubberBandClamp で粘る（壁にしない）。
 * - 離したら、離した瞬間の速度から「勢いのまま止まる位置」を予測し（decelerationRates.fast）、
 *   一番近い段を選ぶ。予測が一番下の段の半分を下回ったら閉じる（dismissible のときだけ）。
 * - 速く弾いた（SNAP_FLICK_VELOCITY 以上）なら、予測が届かなくても速度の向きの次の段へ進む。
 *   一番下の段より下で下へ弾いたら閉じる（dismissible のときだけ）。
 * - 指を止めてから離したら速度 0（一番近い段へ戻る）。
 * - 動いている途中（入場・段の移動）でも掴める。閉じる途中だけは掴めない。
 *
 * 位置はすべて translateY（px）。0 = 一番上の段（maxSnap）、panelH = 完全に閉じた位置。
 */
import { decelerationRates, pickSnapPoint, projectPosition, rubberBandClamp } from "../lib/motion"
import { SNAP_FLICK_VELOCITY } from "../lib/motion/projection"
import { rubberBandClampInverse } from "../lib/motion/rubber-band"

/** この量未満の縦移動では responder を奪わない（横スクロール等を邪魔しない）。タップとドラッグの境目でもある */
export const DRAG_THRESHOLD = 6
/**
 * 端の抵抗の大きさ（rubberBand の d）。越えた分はどれだけ引いてもこの px を超えない。
 * Web の Sheet（SNAP_RUBBER_BAND_PX）と同じ値。
 */
export const RUBBER_BAND_PX = 120
/** 予測位置が「一番下の段 × この比率」を下回ったら閉じる（Web の Sheet と同じ） */
export const CLOSE_PROJECTION_RATIO = 0.5
/**
 * 閉じるばねの目標を、閉じた位置（panelH）よりこの比率だけ先に置く。
 * 閉じた位置に届いた所で終える（ばねの漸近する尾を待たない。Web の Sheet と同じ考え方）。
 */
export const CLOSE_OVERSHOOT_RATIO = 0.1
/**
 * 下へ弾いて閉じるのは、一番下の段よりこの px 以上下で離したときだけ。
 * 上の段から速く降ろして一番下の段をわずかに越えた所で離しただけで閉じないようにする。
 */
export const FLICK_CLOSE_MARGIN = 16

export interface SnapGestureConfig {
  /** 昇順の snap 比率 */
  points: number[]
  minSnap: number
  maxSnap: number
  /** パネル高 = H × maxSnap。完全に閉じた位置の translateY でもある */
  panelH: number
  /** 画面高 */
  H: number
  dismissible: boolean
}

/** 今の動き。closing（閉じる途中）だけは掴めない */
export type SheetMotionPhase = "idle" | "moving" | "closing"

/**
 * 中身の ScrollView が「一番上」とみなすスクロール位置の誤差（pt）。
 * iOS の contentOffset.y は画素に丸めた端数（3 倍の画面で 1/3pt など）が残ることがあるので、0 ちょうどでは比べない。
 * バウンス中の負の値も一番上として扱う。Web の swipeToClose（scrollTop <= 0）より 1pt だけ緩い。
 */
export const SCROLL_TOP_EPSILON = 1

/**
 * 中身のスクロールが始まった時点（onScroll）で本文が掴むときの最小の縦移動（pt）。
 * ネイティブの ScrollView は遊び幅（DRAG_THRESHOLD）より先にスクロール（一番上ならバウンス）を始めることがあり、
 * そのスクロールで ScrollView が指を取ると、本文が後から掴もうとしても断られる。スクロールが始まった時点で
 * 指はもう動いているので、向きが分かる最小の量で判定する。
 */
export const SCROLL_CAPTURE_MIN_DY = 1

export interface DragCaptureState {
  /** 現在の active snap 比率（動いている途中なら行き先） */
  active: number
  maxSnap: number
  /** ScrollView の contentOffset.y（Sheet は指を置いた時点の値を渡す） */
  scrollTop: number
  phase: SheetMotionPhase
  /** 横の移動量。縦より大きい（同じも含む）動きは中身に任せる。省略時は 0 */
  dx?: number
  /**
   * 中身が本文の高さに収まっていてスクロールしない。省略時は false。
   * 収まっているときは、一番上の段でも縦の動きを上下ともシートが受け取る（上へは端の抵抗で少し伸びる）。
   */
  contentFits?: boolean
}

/** 中身のスクロール位置が一番上（SCROLL_TOP_EPSILON 以内。バウンス中の負の値も含む）か */
export function isScrollAtTop(scrollTop: number): boolean {
  return scrollTop <= SCROLL_TOP_EPSILON
}

/** snap 比率 → translateY */
export function snapToTranslateY(snap: number, config: Pick<SnapGestureConfig, "maxSnap" | "H">): number {
  return (config.maxSnap - snap) * config.H
}

/** 指で動かせる範囲の下端（translateY）。閉じられるなら閉じた位置、閉じられないなら一番下の段 */
export function dragMaxTranslateY(config: SnapGestureConfig): number {
  return config.dismissible ? config.panelH : snapToTranslateY(config.minSnap, config)
}

/**
 * 本文（ハンドル以外）のドラッグを sheet 側で受け取るか。iOS 標準のシート（UISheetPresentationController）に合わせる。
 * - 動いている途中（入場・段の移動）も受け取る（掴み直し）。閉じる途中だけは受け取らない
 *   （閉じ通知の後で開き直す経路を作らない）。
 * - 縦の移動が minDistance 未満は受け取らない（タップと横スクロールを邪魔しない）。
 * - 横向き（|dx| >= |dy|）は中身に任せる（Web の swipeToClose と同じ）。
 * - 一番上の段: 中身が一番上（isScrollAtTop）のときの下向きだけ受け取る。上向きと、スクロールの途中は中身に任せる。
 *   中身が収まっていてスクロールしない（contentFits）ときは上下とも受け取る。
 * - それより下の段: 縦の動きは上下とも受け取る（先にシートを広げる。iOS 標準と同じ）。
 */
export function shouldCaptureDrag(
  dy: number,
  state: DragCaptureState,
  minDistance: number = DRAG_THRESHOLD,
): boolean {
  return captureDragRefusal(dy, state, minDistance) === null
}

/**
 * shouldCaptureDrag が受け取らない理由（受け取るなら null）。-debugSheet で本文が掴まなかった理由を出すのに使う。
 * closing: 閉じる途中、threshold: 縦の移動が minDistance 未満、horizontal: 横向き（|dx| >= |dy|）、
 * direction: 一番上の段で、上向き・中身がスクロールの途中（中身のもの）
 */
export type CaptureDragRefusal = "closing" | "threshold" | "horizontal" | "direction"

export function captureDragRefusal(
  dy: number,
  state: DragCaptureState,
  minDistance: number = DRAG_THRESHOLD,
): CaptureDragRefusal | null {
  if (state.phase === "closing") return "closing"
  // NaN（指の位置が読めない）も受け取らない
  if (dy === 0 || !(Math.abs(dy) >= minDistance)) return "threshold"
  if (Math.abs(state.dx ?? 0) >= Math.abs(dy)) return "horizontal"
  if (state.active === state.maxSnap && !state.contentFits) {
    return dy > 0 && isScrollAtTop(state.scrollTop) ? null : "direction"
  }
  return null
}

/** 中身が本文の高さに収まっていてスクロールしないか。どちらかの高さがまだ測れていない（0 以下）ときは false */
export function contentFitsViewport(contentHeight: number, viewportHeight: number): boolean {
  if (!(contentHeight > 0) || !(viewportHeight > 0)) return false
  return contentHeight <= viewportHeight + SCROLL_TOP_EPSILON
}

/**
 * iOS の UIScrollView が端を越えて引かれたときの抵抗の係数（一般に知られている式 `(1 - 1 / (x * c / d + 1)) * d` の c）。
 * 確認済みではない（仮説）: iOS のソースは読めないので、実機の -debugSheet で「推定した指の量」と実際の指の量を比べて確かめる。
 */
export const IOS_SCROLL_RUBBER_BAND_COEFFICIENT = 0.55

/**
 * 中身のバウンスの量（contentOffset.y の負の値の大きさ、pt）から、指を動かした量（pt）を推定する。
 * UIScrollView の抵抗の式 b = (1 - 1 / (x * c / d + 1)) * d（d は ScrollView の見えている高さ）を x について解いた
 * x = b * d / (c * (d - b))。小さいうちは x ≒ b / c（バウンスの約 1.8 倍）。
 *
 * 使う場面: iOS では中身のネイティブのスクロールが始まると、JS に指の位置が届かなくなる（受付の実測 2026-12-17。
 * 原因の確かめは docs/motion-feel.md）。そのとき指の量を知る手がかりは ScrollView のバウンスの量しか無い。
 * 式がずれていても、シートが指より速く動く（暴れる）ことはない形にしてある（ScrollView が自分の位置からの指の量で
 * バウンスを決めている場合は、指の約半分の量になる）。d が測れていない・b が範囲外のときは 0 か上限で丸める。
 */
export function estimateFingerFromBounce(bounce: number, dimension: number): number {
  if (!(bounce > 0)) return 0
  if (!(dimension > 0)) return bounce / IOS_SCROLL_RUBBER_BAND_COEFFICIENT
  // b は d に届かない（式の漸近線）。端数で d を越えた値が来ても無限大にしない
  const b = Math.min(bounce, dimension * 0.95)
  return (b * dimension) / (IOS_SCROLL_RUBBER_BAND_COEFFICIENT * (dimension - b))
}

/** バウンスから推定した指の量を、前にシートへ渡した量とならす割合（smoothBouncePull） */
export const BOUNCE_PULL_SMOOTHING = 0.5

/**
 * バウンスから推定した指の量を、前にシートへ渡した量 previous とならす（previous + 割合 × (estimate − previous)）。
 * ScrollView がバウンスを何に対する指の量で決めているかは確かめていない（仮説）ので、どちらでも暴れない形にする:
 * - 画面に対する指の量で決めている場合: 推定 = 指の量なので、数フレームで指に追いつく（1:1）。
 * - シートと一緒に動く自分の位置からの指の量で決めている場合: 推定 = 指 − シートの量。ならさずに渡すと
 *   毎フレーム「指」と「0」を行き来する。割合 0.5 なら、指の半分の位置ですぐ落ち着く（揺れない）。
 */
export function smoothBouncePull(previous: number, estimate: number): number {
  return previous + BOUNCE_PULL_SMOOTHING * (estimate - previous)
}

/**
 * 中身のネイティブのドラッグ（onScrollBeginDrag）が始まった時点で、そのドラッグのバウンスでシートを動かしてよいか。
 * 中身が一番上（isScrollAtTop）から始まったドラッグだけ。閉じる途中・キーボードで作業領域が縮んでいる間・
 * ほかの指の持ち主（ハンドル・本文）がいる間は動かさない。段は問わない（どの段でも、一番上から下へ引けばシートが動く）。
 */
export function canStartBouncePull(state: {
  offsetY: number
  phase: SheetMotionPhase
  keyboardReducedViewport: boolean
  held: boolean
}): boolean {
  return canHandOffBouncePull(state) && isScrollAtTop(state.offsetY)
}

/**
 * 中身のネイティブのドラッグの途中で、中身が一番上（isScrollAtTop）に着いた時点で、そこから先のバウンスでシートを
 * 動かしてよいか。iOS 標準のシート（UISheetPresentationController）は、中身がスクロールした状態から下へ引くと、
 * 中身が一番上まで戻った後、同じ指のままシートが下がる。位置以外の決まりは canStartBouncePull と同じ
 * （閉じる途中・キーボードで作業領域が縮んでいる間・ほかの指の持ち主がいる間は動かさない）。
 */
export function canHandOffBouncePull(state: {
  phase: SheetMotionPhase
  keyboardReducedViewport: boolean
  held: boolean
}): boolean {
  return state.phase !== "closing" && !state.keyboardReducedViewport && !state.held
}

/**
 * 中身が一番上に着いた時点の指の位置（pageY）を、今の指の位置と中身の位置から求める（JS に指が届いているときの、
 * シートへ渡す指の量の起点）。中身はスクロールの範囲の中では指に 1:1 で付くので、まだ offsetY（> 0）残っていれば
 * 一番上に着くのは offsetY だけ先。一番上を越えて負（バウンス）なら、越えた分の指の量を estimateFingerFromBounce で戻す。
 */
export function fingerYAtScrollTop(pageY: number, offsetY: number, dimension: number): number {
  return offsetY >= 0 ? pageY + offsetY : pageY - estimateFingerFromBounce(-offsetY, dimension)
}

/**
 * 中身のネイティブのドラッグを離したときの速さ（onScrollEndDrag の velocity.y、pt/ms）がこれ未満なら、慣性のスクロールは
 * 続かないとみなす（shouldLockContentScroll をその場で決め直す）。これ以上なら慣性が終わる（onMomentumScrollEnd）まで待つ。
 * 50pt/秒。iOS の慣性はこれより遅いと数 pt で止まる。
 */
export const LOCK_SETTLE_VELOCITY = 0.05

/**
 * 低い段（一番上の段でない）で、中身の ScrollView のスクロールを止めるか。止めると、中身から引いた指は
 * ネイティブのスクロールにならず本文（シート）が受け取るので、上へ引くと先にシートが広がる。
 * iOS 標準のシート（UISheetPresentationController の prefersScrollingExpandsWhenScrolledToEdge。既定 true）と同じ決まり。
 * - allowed: 止めてよい環境か（iOS で、画面の読み上げが無いと確かめられたとき。Sheet が決める）
 * - 一番上の段・キーボードで作業領域が縮んでいる間は止めない（中身をスクロールして読む・入力欄を出す）
 * - 中身がスクロールの途中（一番上から 1pt より先・バウンスの負の値も含む）なら止めない（そのスクロールは中身のもの）
 * - 中身のネイティブのドラッグ・慣性のスクロールの途中では決め直さない（scrolling: true の間は止めない。途中で
 *   scrollEnabled を切って動きを断ち切らない）
 */
export function shouldLockContentScroll(state: {
  allowed: boolean
  active: number
  maxSnap: number
  scrollTop: number
  scrolling: boolean
  keyboardReducedViewport: boolean
}): boolean {
  return (
    state.allowed &&
    !state.keyboardReducedViewport &&
    !state.scrolling &&
    state.active < state.maxSnap &&
    Math.abs(state.scrollTop) <= SCROLL_TOP_EPSILON
  )
}

/**
 * ハンドルは触れた時点で掴む（本文のスクロール位置に関係なく）。動いている途中も掴める。
 * 閉じる途中・キーボードで作業領域が縮んでいる間は掴まない。
 */
export function shouldStartHandleDrag(phase: SheetMotionPhase, keyboardReducedViewport: boolean): boolean {
  return phase !== "closing" && !keyboardReducedViewport
}

/** ドラッグ中の translateY。範囲 [0, dragMax] の外は端の抵抗で粘る */
export function resolveDragTranslateY(
  startTY: number,
  dy: number,
  config: SnapGestureConfig,
): number {
  return rubberBandClamp(startTY + dy, 0, dragMaxTranslateY(config), RUBBER_BAND_PX)
}

/**
 * 動いている途中で掴んだときの指の起点。画面に出ている位置が端を越えていたら、
 * 抵抗を掛ける前の位置へ戻す（戻さないと、もう一度抵抗が掛かって指と逆向きに跳ぶ）。
 */
export function resolveGrabStartTranslateY(displayed: number, config: SnapGestureConfig): number {
  return rubberBandClampInverse(displayed, 0, dragMaxTranslateY(config), RUBBER_BAND_PX)
}

export type ReleaseAction = { kind: "close" } | { kind: "snap"; snap: number }

/** 離した時の判断の中身（行き先と、その根拠）。実機確認アプリの -debugSheet 表示にも使う */
export interface ReleaseDecision {
  action: ReleaseAction
  /** 勢いのまま止まる位置（translateY） */
  projectedTY: number
  /** 速く弾いた（SNAP_FLICK_VELOCITY 以上）とみなしたか */
  flick: boolean
}

/**
 * 指を離した時の行き先と、その根拠。
 * @param releasedTY 離したときの translateY（画面に出ている位置）
 * @param velocity 離した瞬間の速度（px/秒、下向きが正）。指を止めてから離したら 0
 */
export function decideRelease(
  releasedTY: number,
  velocity: number,
  config: SnapGestureConfig,
): ReleaseDecision {
  const { points, minSnap, maxSnap, H, dismissible } = config
  const projectedTY = projectPosition(releasedTY, velocity, decelerationRates.fast)
  const flick = Math.abs(velocity) >= SNAP_FLICK_VELOCITY
  // 閉じる: 予測が一番下の段の半分より下か、一番下の段より（FLICK_CLOSE_MARGIN 以上）下で下へ弾いたとき
  const belowLowest = releasedTY >= snapToTranslateY(minSnap, config) + FLICK_CLOSE_MARGIN
  if (
    dismissible &&
    (maxSnap - projectedTY / H < minSnap * CLOSE_PROJECTION_RATIO || (flick && velocity > 0 && belowLowest))
  ) {
    return { action: { kind: "close" }, projectedTY, flick }
  }
  const { index } = pickSnapPoint(
    releasedTY,
    velocity,
    points.map((p) => snapToTranslateY(p, config)),
    decelerationRates.fast,
    { flickVelocity: SNAP_FLICK_VELOCITY },
  )
  return { action: { kind: "snap", snap: points[index] }, projectedTY, flick }
}

/** 指を離した時の行き先（decideRelease の行き先だけ） */
export function resolveRelease(
  releasedTY: number,
  velocity: number,
  config: SnapGestureConfig,
): ReleaseAction {
  return decideRelease(releasedTY, velocity, config).action
}

/**
 * 速度を測る時計。
 * - event: タッチの `nativeEvent.timestamp`（OS がタッチに付けた時刻。JS の遅れの影響を受けない）
 * - received: JS がイベントを受け取った時刻（performance.now()）
 */
export type ReleaseClock = "event" | "received"

/** 1 回のドラッグの、時計ごとの測定値 */
export interface ClockReading {
  /** 離した瞬間の速度（px/秒） */
  velocity: number
  /** 掴んでから離すまでの長さ（ms） */
  span: number
}

/** これより短いドラッグ（受け取った時計で ms）は、時計の食い違いを判断しない */
export const CLOCK_CHECK_MIN_SPAN_MS = 30
/**
 * 2 つの時計の長さがこの倍率以上ずれたら event の時計を信用しない。
 * JS が数十〜数百 ms 詰まると受け取った時計の長さは数倍まで揺れる（そのときは event の時計のほうが正しい）ので、
 * 揺れでは届かない 10 倍にする。受付のシミュレーターでのずれは約 41 倍。
 */
export const CLOCK_MISMATCH_RATIO = 10

/**
 * event の時計を信用してよいか。
 * 本物の iOS（Fabric）の timestamp は UITouch.timestamp（秒）× 1000 の ms で、受け取った時計と同じ速さで進む。
 * ところが、時刻の付け方が違う入力（シミュレーターへ外から送ったタッチなど）では、event の時計の進みが
 * 実際の何分の一にもなることがある。そうなると、同じ指の動きが何十倍の速さに見え、止めてから離しても
 * 「止まっていた」と分からない（指を止めていた 300ms が数 ms に縮む）。
 * JS の遅れで受け取った時計は揺れるので、ずれが CLOCK_MISMATCH_RATIO 倍未満なら event の時計を使う。
 */
export function isEventClockTrusted(eventSpan: number, receivedSpan: number): boolean {
  if (!(receivedSpan >= CLOCK_CHECK_MIN_SPAN_MS)) return true
  if (!Number.isFinite(eventSpan)) return false
  const ratio = eventSpan / receivedSpan
  return ratio > 1 / CLOCK_MISMATCH_RATIO && ratio < CLOCK_MISMATCH_RATIO
}

/** 離した瞬間の速度をどちらの時計で測ったものにするか。ふだんは event、event の時計が食い違っていたら received */
export function chooseReleaseVelocity(
  event: ClockReading,
  received: ClockReading,
): { velocity: number; clock: ReleaseClock } {
  return isEventClockTrusted(event.span, received.span)
    ? { velocity: event.velocity, clock: "event" }
    : { velocity: received.velocity, clock: "received" }
}

/**
 * close を onClose で親へ通知した後、親が open を false にしなかった
 * （未保存の確認・送信中など閉じ要求を拒否した）ときの復帰先 snap（#797）。
 * open がまだ true なら、ドラッグ開始時の snap を返す。false なら null（通常の退場）。
 * 戻さないと、パネルが画面外に残ったまま透明な Modal が全面のタッチを吸い続ける。
 */
export function resolveRejectedClose(openStillTrue: boolean, startActive: number): number | null {
  return openStillTrue ? startActive : null
}
