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
  /** 指の動きの診断（1 回の指の中で起きたこと）。iOS の touchHistory が読めないときは一部が NaN */
  gesture?: SheetGestureTrace
}

/**
 * 1 回の指（触れてから離すまで）について、Sheet の PanResponder に何が届いたか（-debugSheet の診断）。
 * 正しく動いているときの値: grants 1・rejects 0・releaseDy ≒ pageDy ≒ 指の移動量・startAtGrant = startAtRelease。
 */
export interface SheetGestureTrace {
  /** onPanResponderGrant が呼ばれた回数（本文・ハンドルの合計）。2 以上は掴み直しが起きた */
  grants: number
  /** onPanResponderReject の回数（grant の後に今の responder に断られた） */
  rejects: number
  /** onPanResponderMove の回数 */
  moves: number
  /** 離したときの gestureState.dy（掴んだ所からの累計） */
  releaseDy: number
  /** 離したときの nativeEvent.pageY − 最初に掴んだときの pageY */
  pageDy: number
  /** 最後の move での touchHistory の指の previousPageY / currentPageY */
  lastPreviousPageY: number
  lastCurrentPageY: number
  /** 最初に掴んだときと、離したときの drag の起点（translateY）。null は位置が届く前 */
  startAtGrant: number | null
  startAtRelease: number | null
}

interface TouchRecordLike {
  previousPageY?: number
  currentPageY?: number
  startTimeStamp?: number
}
interface TouchHistoryLike {
  touchBank?: Array<TouchRecordLike | undefined>
  indexOfSingleActiveTouch?: number
}
interface ResponderEventLike {
  nativeEvent?: { pageY?: number }
  touchHistory?: TouchHistoryLike
}

function activeTouch(e: unknown): TouchRecordLike | undefined {
  const history = (e as ResponderEventLike | undefined)?.touchHistory
  const index = history?.indexOfSingleActiveTouch
  return typeof index === "number" && index >= 0 ? history?.touchBank?.[index] : undefined
}

function pageYOf(e: unknown): number {
  const y = (e as ResponderEventLike | undefined)?.nativeEvent?.pageY
  return typeof y === "number" ? y : NaN
}

/**
 * Sheet が PanResponder の各段階で呼ぶ記録係。登録（setSheetReleaseDebug）が無ければ何もしない。
 * 1 回の指は touchHistory の startTimeStamp で見分ける（読めないときは、掴んでいない状態からの grant を新しい指とみなす）。
 */
export function createSheetGestureTracer() {
  let trace: (Omit<SheetGestureTrace, "releaseDy" | "pageDy"> & { grantPageY: number; touchStart: number | undefined }) | null = null
  return {
    grant(e: unknown, dragging: boolean) {
      if (!listener) return
      const touchStart = activeTouch(e)?.startTimeStamp
      const sameTouch = trace !== null && (touchStart !== undefined ? trace.touchStart === touchStart : dragging)
      if (!sameTouch) {
        trace = {
          grants: 0,
          rejects: 0,
          moves: 0,
          lastPreviousPageY: NaN,
          lastCurrentPageY: NaN,
          startAtGrant: null,
          startAtRelease: null,
          grantPageY: pageYOf(e),
          touchStart,
        }
      }
      trace!.grants += 1
    },
    /** 掴んだ時点の起点が決まった（動いている途中を掴んだときは位置が届いた時点） */
    start(value: number) {
      if (trace && trace.startAtGrant === null) trace.startAtGrant = value
    },
    reject() {
      if (trace) trace.rejects += 1
    },
    move(e: unknown) {
      if (!trace) return
      trace.moves += 1
      const touch = activeTouch(e)
      trace.lastPreviousPageY = touch?.previousPageY ?? NaN
      trace.lastCurrentPageY = touch?.currentPageY ?? NaN
    },
    /** 離した: 記録を返して閉じる（登録が無ければ undefined） */
    release(e: unknown, releaseDy: number, startAtRelease: number | null): SheetGestureTrace | undefined {
      const t = trace
      trace = null
      if (!listener || !t) return undefined
      const { grantPageY, touchStart: _touchStart, ...rest } = t
      return { ...rest, releaseDy, pageDy: pageYOf(e) - grantPageY, startAtRelease }
    },
    end() {
      trace = null
    },
  }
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
