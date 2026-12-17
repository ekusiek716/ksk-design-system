/**
 * native Sheet（snapPoints あり）の「離したときの判断」を外から見る口。実機確認アプリ
 * （examples/native-device-review の -debugSheet）専用で、公開 API（src/native/index.ts）には出さない。
 *
 * 何も登録していなければ Sheet は何もしない（表示も計算も増えない）。
 * 表示する部品は Sheet の Modal の中（一番手前）に描かれる。Modal の外に置くとシートの下に隠れるため。
 */
import * as React from "react"
import type { ReleaseAction, ReleaseClock } from "./sheet-snap-gesture"

export interface SheetReleaseDebugInfo {
  /** 判断に使った速度（px/秒、下向きが正）。止めてから離したら 0 */
  velocity: number
  /** どちらの時計の速度を使ったか */
  clock: ReleaseClock
  /** タッチの時刻（nativeEvent.timestamp）で測った速度と、掴んでから離すまでの長さ（ms） */
  eventVelocity: number
  eventSpan: number
  /** JS が受け取った時刻で測った速度と長さ（ms） */
  receivedVelocity: number
  receivedSpan: number
  /** 離した位置と、勢いのまま止まる位置（translateY。0 = 一番上の段、下向きが正） */
  releasedTY: number
  projectedTY: number
  /** 予測位置を段の比率に直したもの（画面の下からの高さ ÷ 画面の高さ。段の値と同じ目盛り） */
  projectedSnap: number
  /** 速く弾いたとみなしたか */
  flick: boolean
  /** 掴んだ時点の段 */
  fromSnap: number
  /** 選んだ段か、閉じる */
  action: ReleaseAction
}

let listener: ((info: SheetReleaseDebugInfo) => void) | null = null
let overlay: React.ComponentType | null = null

/**
 * 判断を受け取る関数と、Sheet の Modal の中に描く部品を登録する。null で外す。
 * アプリの起動時に 1 回だけ呼ぶ（開いている Sheet には次の描画から反映される）。
 */
export function setSheetReleaseDebug(
  options: { onRelease?: (info: SheetReleaseDebugInfo) => void; overlay?: React.ComponentType } | null,
): void {
  listener = options?.onRelease ?? null
  overlay = options?.overlay ?? null
}

/** Sheet が離したときに呼ぶ。登録が無ければ何もしない */
export function reportSheetRelease(info: SheetReleaseDebugInfo): void {
  listener?.(info)
}

/** 登録した部品を描く要素。登録が無ければ null（Sheet は何も描かない） */
export function renderSheetReleaseDebugOverlay(): React.ReactElement | null {
  return overlay ? React.createElement(overlay) : null
}
