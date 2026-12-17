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
 * - 動いている途中（入場・段の移動）でも掴める。閉じる途中だけは掴めない。
 *
 * 位置はすべて translateY（px）。0 = 一番上の段（maxSnap）、panelH = 完全に閉じた位置。
 */
import { decelerationRates, pickSnapPoint, projectPosition, rubberBandClamp } from "../lib/motion"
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

/**
 * 指を離した時の行き先。
 * @param releasedTY 離したときの translateY（画面に出ている位置）
 * @param velocity 離した瞬間の速度（px/秒、下向きが正）。指を止めてから離したら 0
 */
export function resolveRelease(
  releasedTY: number,
  velocity: number,
  config: SnapGestureConfig,
): ReleaseAction {
  const { points, minSnap, maxSnap, H, dismissible } = config
  const projectedTY = projectPosition(releasedTY, velocity, decelerationRates.fast)
  if (dismissible && maxSnap - projectedTY / H < minSnap * CLOSE_PROJECTION_RATIO) {
    return { kind: "close" }
  }
  const { index } = pickSnapPoint(
    releasedTY,
    velocity,
    points.map((p) => snapToTranslateY(p, config)),
    decelerationRates.fast,
  )
  return { kind: "snap", snap: points[index] }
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
