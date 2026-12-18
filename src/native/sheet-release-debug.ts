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
  /** 最初に掴んだのは本文（中身から引いた）か、ハンドル（つまみ）か */
  owner: "body" | "handle" | null
  /**
   * 何で掴んだか。start: 触れた時点（ハンドル）、move: 遊び幅（6pt）を越えた move（本文）、
   * scroll: 遊び幅より先に中身のスクロール（一番上ならバウンス）が始まった時点（本文。指が JS に届いているとき）、
   * bounce: 中身のネイティブのバウンス（onScroll の負の contentOffset.y）から指の量を推定して動かした（本文。
   * iOS でネイティブのスクロールが始まり、JS に指が届かなくなったとき）、
   * touch: 本文の responder の grant が来ないまま（または入力欄などに断られたまま）、本文に届いた指の位置（onTouch*）で
   * 動かした（本文。低い段で中身のスクロールを止めているときの保険）
   */
  via: "start" | "move" | "scroll" | "bounce" | "touch"
  /** 指を置いた時点の中身のスクロール位置（pt。本文で掴むかはこの値で決める。1pt 以内なら一番上） */
  scrollTopAtStart: number
  /**
   * 指を置いた時点で、中身のスクロールを止めていたか（低い段で中身が一番上のとき。shouldLockContentScroll）。
   * true で本文から上へ引いて上の段へ行ったら「上へ引いて広げた」
   */
  contentScrollLocked: boolean
}

/** 掴みの情報（Sheet が grant のときに渡す） */
export interface SheetGestureGrantMeta {
  owner: "body" | "handle" | null
  via: "start" | "move" | "scroll" | "bounce" | "touch"
  scrollTopAtStart: number
  contentScrollLocked: boolean
}

/**
 * Sheet が掴んだのに、シートを動かさないまま指を手放した（-debugSheet の診断）。
 * rejected: 掴んだ直後に、今の持ち主（スクロール中の ScrollView・入力欄など）に断られた。
 * terminated: 動かしている途中で、別の部品に奪われた（掴んだ段へ戻した）。
 */
export interface SheetGestureAbandonedInfo {
  reason: "rejected" | "terminated"
  gesture: SheetGestureTrace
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

/** 掴んだ指の位置。中身のスクロールで掴んだとき（nativeEvent に pageY が無い）は touchHistory の今の位置 */
function grantPageYOf(e: unknown): number {
  const y = pageYOf(e)
  if (Number.isFinite(y)) return y
  const current = activeTouch(e)?.currentPageY
  return typeof current === "number" ? current : NaN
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
  let trace: (Omit<SheetGestureTrace, "releaseDy" | "pageDy"> & { grantPageY: number; touchStart: number | undefined; lastPageY: number }) | null = null
  return {
    grant(e: unknown, dragging: boolean, meta: SheetGestureGrantMeta = { owner: null, via: "move", scrollTopAtStart: NaN, contentScrollLocked: false }) {
      if (!listener && !abandonListener) return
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
          owner: meta.owner,
          via: meta.via,
          scrollTopAtStart: meta.scrollTopAtStart,
          contentScrollLocked: meta.contentScrollLocked,
          grantPageY: grantPageYOf(e),
          lastPageY: grantPageYOf(e),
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
      const y = pageYOf(e)
      if (Number.isFinite(y)) trace.lastPageY = y
    },
    /** 離した: 記録を返して閉じる（登録が無ければ undefined） */
    release(e: unknown, releaseDy: number, startAtRelease: number | null): SheetGestureTrace | undefined {
      const t = trace
      trace = null
      if (!listener || !t) return undefined
      const { grantPageY, touchStart: _touchStart, lastPageY: _lastPageY, ...rest } = t
      return { ...rest, releaseDy, pageDy: pageYOf(e) - grantPageY, startAtRelease }
    },
    /**
     * 掴んだが、シートを動かさないまま手放した（断られた・奪われた）: 記録を返して閉じる（登録が無ければ undefined）。
     * g.dy は届かないので NaN、pageY の差は最後に届いた指の位置まで
     */
    abandon(): SheetGestureTrace | undefined {
      const t = trace
      trace = null
      if (!abandonListener || !t) return undefined
      const { grantPageY, touchStart: _touchStart, lastPageY, ...rest } = t
      return { ...rest, releaseDy: NaN, pageDy: lastPageY - grantPageY, startAtRelease: null }
    },
    end() {
      trace = null
    },
  }
}

/**
 * 本文（中身）に触れた 1 回の指について、JS に届いたタッチと、中身の ScrollView のネイティブのドラッグ（-debugSheet の診断）。
 * どこで指が切れたかを見分けるためのもの。例: touchStarts 1・touchCancels 1・touchMoves 0 で、beginDrags 1・minOffsetY が負
 * なら、ネイティブのスクロール（バウンス）が始まった時点で JS のタッチが取り消された。
 */
export interface SheetBodyTouchTrace {
  /** 本文に届いた touchStart / touchMove / touchEnd / touchCancel の回数（onTouch*。responder の有無に関係なく届く分） */
  touchStarts: number
  touchMoves: number
  touchEnds: number
  touchCancels: number
  /** 届いた touchMove の中で一番大きかった、触れた所からの縦の移動（pt、下向きが正）。move が届かなければ NaN */
  touchMaxDy: number
  /** 中身の ScrollView の onScrollBeginDrag / onScrollEndDrag の回数（ネイティブのドラッグの始まりと終わり） */
  beginDrags: number
  endDrags: number
  /** ドラッグの始まりの contentOffset.y と、ドラッグ中（始まり〜終わり）の最小（負ならバウンス）。無ければ NaN */
  beginOffsetY: number
  minOffsetY: number
  /** onScrollEndDrag の velocity.y（ネイティブの値そのまま。pt/ms、中身が上へ進む向きが正）。無ければ NaN */
  endDragVelocityY: number
  /**
   * バウンスでシートを動かしたか。none: 動かしていない、touch: JS に届いている指の位置で動かした、
   * bounce: バウンスの量から指の量を推定して動かした
   */
  pull: "none" | "touch" | "bounce"
  /** 動かしたときの、最大のバウンスの量（pt）と、最後に使った指の量（pt。推定か実測）。動かしていなければ NaN */
  pullMaxBounce: number
  pullFinger: number
  /**
   * 中身のドラッグのバウンスでシートを動かせるようになった時点。none: ならなかった（中身が一番上に着かなかった・
   * ほかの持ち主がいた等）、start: ドラッグの始まりで中身が一番上だった、reachedTop: 中身が一番上でない所から始まった
   * ドラッグの途中で、中身が一番上に着いた（そこから先のバウンスでシートを動かす。iOS 標準のシートと同じく同じ指のまま）
   */
  handoff: "none" | "start" | "reachedTop"
  /** handoff の時点の中身の contentOffset.y（1pt 以内なら一番上。1 回の onScroll で負へ跳んだら負）。無ければ NaN */
  handoffOffsetY: number
  /** バウンスで動かしたとき、シートへ渡した移動量（pt、下向きが正。推定はならした後の量）。最後と最大。動かしていなければ NaN */
  pullSheetDy: number
  pullSheetMaxDy: number
  /**
   * 触れた時点で中身のスクロールを止めていたか（低い段で中身が一番上。shouldLockContentScroll）。true なら中身の
   * ネイティブのドラッグは起きない（beginDrags 0）はずで、指は本文（シート）が受け取る
   */
  scrollLocked: boolean
  /**
   * 本文の PanResponder に、RN の responder の仕組み（ResponderEventPlugin）から問い合わせが届いた回数（この指の間）。
   * startCapture: 触れた時点の capture（onStartShouldSetResponderCapture。この指の間に 2 本目の指が触れたらその分も数える）、moveCapture: move の capture、
   * move: move の本文の判断（onMoveShouldSetResponder）。onTouch* は届くのにここが 0 なら、responder の仕組みが本文まで
   * 問い合わせていない（grant が来ない理由の手がかり）
   */
  asks: { startCapture: number; moveCapture: number; move: number }
  /**
   * 最後の move の問い合わせへの本文の答え。answer: 掴むと答えたか（null は問い合わせが無い）。
   * reason: 掴まない理由（掴むなら "ok"）。fingerDy: 判断に使った、触れた所からの指の縦の量（pt）。
   * gestureDy: RN の PanResponder の gestureState.dy（ずれていれば、gestureState が move を取りこぼしている）。
   * touches: touchHistory の指の数（2 以上なら、離した指の記録が残っている）
   */
  lastAsk: {
    answer: boolean | null
    reason: SheetBodyAskReason | null
    fingerDy: number
    gestureDy: number
    touches: number
  }
  /**
   * 本文の PanResponder の responder としての出来事（この指の間。保険の経路の掴みは数えない）。
   * grants: grant、rejects: grant の後に今の持ち主に断られた、terminates: 別の部品に奪われた、
   * terminationRequests: 本文が持ち主のときに手放すかを聞かれた（本文は手放すと答える）
   */
  responder: { grants: number; rejects: number; terminates: number; terminationRequests: number }
  /**
   * シート・中身のバウンス・中身のスクロールを動かした指（遊び幅 6pt を越えた指）で入った入力欄のフォーカスを外したか
   * （指を離したときに入力欄が押下を受け取った。触れた時点で別の入力欄にフォーカスがあったら、そちらへ戻した）
   */
  blurredInput: boolean
  /**
   * 外した理由（何を動かした指か）。touch: 保険の経路でシートを動かした、sheet: 本文・つまみの responder でシートを動かした、
   * bounce: 中身のバウンスでシートを動かした、scroll: 中身をスクロールした。外していなければ null
   */
  blurReason: SheetFingerMovedReason | null
  /**
   * 動かした指を離した後（約 300ms 以内）に、入力欄へ新しくフォーカスが入った（JS の押下より後に入った＝ネイティブの
   * フォーカスの可能性）。外してはいない（診断だけ）
   */
  lateFocus: boolean
  /**
   * 触れた時点で指を持った部品。none: 誰も持たない（中身の部品が取らなかった指の泡立ちを、本文が Modal の手前で止めた。
   * iOS。move の問い合わせは触れた所から聞き直されて本文に届く）、modal: RN の Modal（本文は止めなかった: Android・
   * 確認用に Modal に取らせた）、inner: 本文まで問い合わせが来なかった（押せる部品・入力欄・つまみ・スクロール中の
   * ScrollView など、本文の内側の部品が先に取った）
   */
  startHolder: "none" | "modal" | "inner"
  /** 触れた所の部品の種類（RN の部品名。例: RCTParagraph＝文字、RCTView）。分からなければ「不明」 */
  target: string
}

/** 入力欄のフォーカスを外した理由（何を動かした指か）。-debugSheet */
export type SheetFingerMovedReason = "touch" | "sheet" | "bounce" | "scroll"

/**
 * 本文が move で掴まなかった理由（-debugSheet）。ok: 掴む、held: 指はもう本文・つまみ・バウンス・保険の経路が持っている、
 * rejected: この指で一度断られた、scrolled: この指で中身がスクロールした、keyboard: キーボードで作業領域が縮んでいる、
 * closing / threshold / horizontal / direction: 段と指の動きの決まり（captureDragRefusal）
 */
export type SheetBodyAskReason = "ok" | "held" | "rejected" | "scrolled" | "keyboard" | "closing" | "threshold" | "horizontal" | "direction"

function emptyBodyTouchTrace(): SheetBodyTouchTrace {
  return {
    touchStarts: 0,
    touchMoves: 0,
    touchEnds: 0,
    touchCancels: 0,
    touchMaxDy: NaN,
    beginDrags: 0,
    endDrags: 0,
    beginOffsetY: NaN,
    minOffsetY: NaN,
    endDragVelocityY: NaN,
    pull: "none",
    pullMaxBounce: NaN,
    pullFinger: NaN,
    handoff: "none",
    handoffOffsetY: NaN,
    pullSheetDy: NaN,
    pullSheetMaxDy: NaN,
    scrollLocked: false,
    asks: { startCapture: 0, moveCapture: 0, move: 0 },
    lastAsk: { answer: null, reason: null, fingerDy: NaN, gestureDy: NaN, touches: NaN },
    responder: { grants: 0, rejects: 0, terminates: 0, terminationRequests: 0 },
    blurredInput: false,
    blurReason: null,
    lateFocus: false,
    startHolder: "inner",
    target: "不明",
  }
}

/**
 * 本文の指と中身のネイティブのドラッグの記録係（SheetBodyTouchTrace）。登録（onBodyTouch）が無ければ何もしない。
 * 1 回の指: 指も中身のドラッグも終わった後の touchStart か、まだドラッグの無い記録が無いときの onScrollBeginDrag から始まる。
 * 指が終わったとき（touchEnd / touchCancel）・ドラッグの始まりと終わりで、その時点の記録を届ける。
 */
export function createSheetBodyTouchTracer() {
  let trace: SheetBodyTouchTrace | null = null
  let touching = false
  let dragging = false
  let startPageY = NaN
  // 触れた時点の capture は、RN が onTouchStart より先に回す（ReactFabric-prod.js の eventPluginOrder）。新しい指の
  // 記録は onTouchStart で作るので、それまでの回数をここに持っておき、記録を作ったときに移す
  let pendingStartCaptures = 0
  // 本文の触れた時点の問い合わせ（bubble）も onTouchStart より先に届く（同じく記録を作ったときに移す）
  let pendingStartHolder: "none" | "modal" | null = null
  // touchStart は新しい指なので、指も中身のドラッグも終わっていれば記録を作り直す。onScrollBeginDrag は、今の記録に
  // まだドラッグが無ければ同じ指のもの（指が先に切れて、その後にドラッグの始まりが届く順番でも記録を消さない）
  const beginTouch = () => {
    if (trace === null || (!touching && !dragging)) trace = emptyBodyTouchTrace()
    trace.asks.startCapture += pendingStartCaptures
    pendingStartCaptures = 0
    if (pendingStartHolder !== null) trace.startHolder = pendingStartHolder
    pendingStartHolder = null
    return trace
  }
  const beginDragTrace = () => {
    if (trace === null || dragging || trace.beginDrags > 0) trace = emptyBodyTouchTrace()
    return trace
  }
  const emit = () => {
    if (bodyTouchListener && trace) {
      bodyTouchListener({
        ...trace,
        asks: { ...trace.asks },
        lastAsk: { ...trace.lastAsk },
        responder: { ...trace.responder },
      })
    }
  }
  return {
    touchStart(pageY: number, scrollLocked = false, target = "不明") {
      if (!bodyTouchListener) return
      const t = beginTouch()
      touching = true
      startPageY = pageY
      t.touchStarts += 1
      t.scrollLocked = scrollLocked
      if (t.touchStarts === 1) t.target = target
    },
    touchMove(pageY: number) {
      if (!bodyTouchListener || !trace) return
      trace.touchMoves += 1
      const dy = pageY - startPageY
      if (Number.isFinite(dy) && !(dy <= trace.touchMaxDy)) trace.touchMaxDy = dy
    },
    touchEnd(cancelled: boolean) {
      if (!bodyTouchListener || !trace) return
      touching = false
      if (cancelled) trace.touchCancels += 1
      else trace.touchEnds += 1
      emit()
    },
    beginDrag(offsetY: number) {
      if (!bodyTouchListener) return
      const t = beginDragTrace()
      dragging = true
      t.beginDrags += 1
      t.beginOffsetY = offsetY
      t.minOffsetY = offsetY
      emit()
    },
    scroll(offsetY: number) {
      if (!bodyTouchListener || !trace || !dragging) return
      if (!(offsetY >= trace.minOffsetY)) trace.minOffsetY = offsetY
    },
    pull(source: "touch" | "bounce", bounce: number, finger: number) {
      if (!bodyTouchListener || !trace) return
      trace.pull = source
      if (!(bounce <= trace.pullMaxBounce)) trace.pullMaxBounce = bounce
      trace.pullFinger = finger
    },
    /** 中身のドラッグのバウンスでシートを動かせるようになった（ドラッグの始まりで一番上・途中で一番上に着いた） */
    handoff(kind: "start" | "reachedTop", offsetY: number) {
      if (!bodyTouchListener || !trace) return
      trace.handoff = kind
      trace.handoffOffsetY = offsetY
    },
    /** バウンスで動かしたとき、シートへ渡した移動量 */
    sheet(dy: number) {
      if (!bodyTouchListener || !trace) return
      trace.pullSheetDy = dy
      if (!(dy <= trace.pullSheetMaxDy)) trace.pullSheetMaxDy = dy
    },
    endDrag(velocityY: number) {
      if (!bodyTouchListener || !trace) return
      dragging = false
      trace.endDrags += 1
      trace.endDragVelocityY = velocityY
      emit()
    },
    /** 触れた時点の capture の問い合わせが本文に届いた（onTouchStart より先に届く。触れている間の 2 本目の指は今の記録に足す） */
    askStartCapture() {
      if (!bodyTouchListener) return
      if (trace !== null && (touching || dragging)) trace.asks.startCapture += 1
      else pendingStartCaptures += 1
    },
    /** move の capture の問い合わせが本文に届いた */
    askMoveCapture() {
      if (!bodyTouchListener || !trace || !touching) return
      trace.asks.moveCapture += 1
    },
    /** move の本文の判断（onMoveShouldSetResponder）と、その材料 */
    askMove(answer: boolean, reason: SheetBodyAskReason, fingerDy: number, gestureDy: number, touches: number) {
      if (!bodyTouchListener || !trace || !touching) return
      trace.asks.move += 1
      trace.lastAsk = { answer, reason, fingerDy, gestureDy, touches }
    },
    /** 本文の PanResponder の responder としての出来事 */
    responder(kind: "grants" | "rejects" | "terminates" | "terminationRequests") {
      if (!bodyTouchListener || !trace || !touching) return
      trace.responder[kind] += 1
    },
    /** 動かした指で入った入力欄のフォーカスを外した（離したとき。記録は touchEnd で届く） */
    blurredInput(reason: SheetFingerMovedReason) {
      if (!bodyTouchListener || !trace) return
      trace.blurredInput = true
      trace.blurReason = reason
    },
    /** 動かした指を離した後に、入力欄へ新しくフォーカスが入った（診断だけ。届け直す） */
    lateFocus() {
      if (!bodyTouchListener || !trace) return
      trace.lateFocus = true
      emit()
    },
    /**
     * 本文に触れた時点の問い合わせ（bubble）が届いた。stopped: Modal への泡立ちを止めた（誰も持たない）。
     * onTouchStart より先に届く（触れている間の 2 本目の指は今の記録を変えない）
     */
    startAsked(stopped: boolean) {
      if (!bodyTouchListener) return
      if (trace !== null && touching) return
      pendingStartHolder = stopped ? "none" : "modal"
    },
    /** 診断を受け取る登録があるか（無ければ診断だけの見張りをしない） */
    active() {
      return bodyTouchListener !== null
    },
  }
}

let listener: ((info: SheetReleaseDebugInfo) => void) | null = null
let abandonListener: ((info: SheetGestureAbandonedInfo) => void) | null = null
let bodyTouchListener: ((trace: SheetBodyTouchTrace) => void) | null = null
let modalTakesTouch = false
let contentOffsetOnOpen = 0
let overlay: React.ComponentType | null = null

/**
 * 判断を受け取る関数と、Sheet の Modal の中に描く部品を登録する。null で外す。
 * アプリの起動時に 1 回だけ呼ぶ（開いている Sheet には次の描画から反映される）。
 */
export function setSheetReleaseDebug(
  options: {
    onRelease?: (info: SheetReleaseDebugInfo) => void
    /** 掴んだのにシートを動かさないまま手放したとき（中身・入力欄に断られた等） */
    onAbandon?: (info: SheetGestureAbandonedInfo) => void
    /** 本文に触れた指と中身のネイティブのドラッグ（どこで指が切れたか）。指が終わったとき・ドラッグの始まりと終わりで届く */
    onBodyTouch?: (trace: SheetBodyTouchTrace) => void
    /**
     * 確認用: 触れた時点の指の泡立ちを本文で止めない（iOS）。文字・余白から触れた指は RN の Modal が持ち、本文に move の
     * 問い合わせが届かない（直す前の動き。受付が直しの効き目を同じアプリで比べるため）
     */
    modalTakesTouch?: boolean
    /**
     * 確認用: 開いたとき、中身を下へこの量（pt）だけスクロールした状態にする（中身が一番上でない所から引く動きを
     * シミュレーターで作りやすくするため。0・未指定なら何もしない）
     */
    contentOffsetOnOpen?: number
    overlay?: React.ComponentType
  } | null,
): void {
  modalTakesTouch = options?.modalTakesTouch === true
  const offset = options?.contentOffsetOnOpen
  contentOffsetOnOpen = typeof offset === "number" && Number.isFinite(offset) && offset > 0 ? offset : 0
  listener = options?.onRelease ?? null
  abandonListener = options?.onAbandon ?? null
  bodyTouchListener = options?.onBodyTouch ?? null
  overlay = options?.overlay ?? null
}

/** 確認用に、触れた時点の指を Modal に取らせているか（setSheetReleaseDebug の modalTakesTouch） */
export function isSheetModalTakesTouch(): boolean {
  return modalTakesTouch
}

/** 確認用に、開いたときに中身をスクロールしておく量（pt。setSheetReleaseDebug の contentOffsetOnOpen。無ければ 0） */
export function sheetDebugContentOffsetOnOpen(): number {
  return contentOffsetOnOpen
}

/** Sheet が離したときに呼ぶ。登録が無ければ何もしない */
export function reportSheetRelease(info: SheetReleaseDebugInfo): void {
  listener?.(info)
}

/** Sheet が、掴んだのにシートを動かさないまま手放したときに呼ぶ。登録が無ければ何もしない */
export function reportSheetGestureAbandoned(info: SheetGestureAbandonedInfo): void {
  abandonListener?.(info)
}

/** 登録した部品を描く要素。登録が無ければ null（Sheet は何も描かない） */
export function renderSheetReleaseDebugOverlay(): React.ReactElement | null {
  return overlay ? React.createElement(overlay) : null
}
