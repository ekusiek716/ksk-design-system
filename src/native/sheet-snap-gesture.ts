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

export interface DragCaptureState {
  /** 現在の active snap 比率（動いている途中なら行き先） */
  active: number
  maxSnap: number
  /** ScrollView の contentOffset.y */
  scrollTop: number
  phase: SheetMotionPhase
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
 * 本文のドラッグを sheet 側で受け取るか。
 * 動いている途中（入場・段の移動）も受け取る（掴み直し）。閉じる途中だけは受け取らない
 * （閉じ通知の後で開き直す経路を作らない）。
 * FULL では ScrollView が先頭にある時の下方向ドラッグだけ受け取る。
 */
export function shouldCaptureDrag(dy: number, state: DragCaptureState): boolean {
  if (state.phase === "closing") return false
  if (Math.abs(dy) < DRAG_THRESHOLD) return false
  if (state.active === state.maxSnap) {
    return dy > 0 && state.scrollTop <= 0
  }
  return true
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
