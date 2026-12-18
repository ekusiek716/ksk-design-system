import React, { useSyncExternalStore } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../../src/native/theme/ThemeProvider'
import { Text } from '../../src/native/components/Text'
import {
  setSheetReleaseDebug,
  type SheetBodyAskReason,
  type SheetBodyTouchTrace,
  type SheetFingerMovedReason,
  type SheetGestureAbandonedInfo,
  type SheetGestureTrace,
  type SheetReleaseDebugInfo,
} from '../../src/native/sheet-release-debug'

/**
 * 起動引数 -debugSheet 1 のときだけ、シートを離したときの判断を画面の右上に小さく出す（受付の確認用）。
 * 出すもの: 離したときの速さ（どちらの時計で測ったか）・予測した位置・選んだ段（または閉じる）と、
 * 指の動きの診断（掴みの回数・断られた回数・move の回数・g.dy と pageY の差・最後の move の
 * previousPageY / currentPageY・掴んだ時と離した時の起点・掴んだ所）。掴んだのにシートを動かさないまま
 * 手放したとき（中身・入力欄に断られた等）も出す。下の段には、本文（中身）に触れた最後の指について、JS に届いた
 * タッチ（start・move・end・cancel）と中身のネイティブのドラッグ（始まり・終わり・最小の位置・離したときの速さ）、
 * バウンスでシートを動かしたかを出す（どこで指が切れたか）。低い段で中身のスクロールを止めていたか（触れた時点）と、
 * 低い段の中身から上へ引いて広げたかも出す。responder の仕組みから本文に届いた問い合わせ（回数・最後の答えと理由・
 * 答えの材料）と、本文の grant・断られた・奪われた・手放すか聞かれた回数（指ごと。保険の経路の掴みで消えない）、
 * 触れた時点で指を持った部品（誰も持たない・RN の Modal・中身の部品）と触れた所の部品の種類、
 * 動かした指で入った入力欄のフォーカスを外した理由も出す。
 * シートの中身の押せる部品を押した数も出す。正しい値は README の -debugSheet の節。
 * 指を通すので（pointerEvents="none"）、表示があってもシートの操作は変わらない。
 */
type Last =
  | { kind: 'release'; info: SheetReleaseDebugInfo }
  | { kind: 'abandon'; info: SheetGestureAbandonedInfo }
let last: Last | null = null
let lastBody: SheetBodyTouchTrace | null = null
/** シートの中身の押せる部品（上のボタン・入力欄の間）を押した回数と、押し始め（onPressIn）の回数 */
type PressCounts = { top: { press: number; pressIn: number }; middle: { press: number; pressIn: number } }
let presses: PressCounts = { top: { press: 0, pressIn: 0 }, middle: { press: 0, pressIn: 0 } }
let snapshot: { last: Last | null; body: SheetBodyTouchTrace | null; presses: PressCounts } = { last: null, body: null, presses }
const subscribers = new Set<() => void>()
const subscribe = (fn: () => void) => {
  subscribers.add(fn)
  return () => { subscribers.delete(fn) }
}
const read = () => snapshot
const notify = () => {
  snapshot = { last, body: lastBody, presses }
  subscribers.forEach(fn => fn())
}

/**
 * シートの中身の押せる部品を押した・押し始めたことを記録する（-debugSheet の「押した数」の行。登録が無くても数える）。
 * 引いた指で押下が成立したら press が増える。押し始めだけ増えて press が増えなければ、押下は取り消された
 */
export function recordReviewPress(name: keyof PressCounts, kind: 'press' | 'pressIn') {
  presses = { ...presses, [name]: { ...presses[name], [kind]: presses[name][kind] + 1 } }
  notify()
}

/** 押した数（画面の部品のラベル用） */
export function useReviewPresses(): PressCounts {
  return useSyncExternalStore(subscribe, read).presses
}

const fmt = (n: number) => (Number.isFinite(n) ? Math.round(n).toString() : String(n))
const fmt1 = (n: number | null) => (n === null ? '未着' : Number.isFinite(n) ? n.toFixed(1) : '—')
const snapLabel = (snap: number) => snap.toFixed(2).replace(/0$/, '')
const viaLabel = {
  start: '触れた時点',
  move: '6pt の move',
  scroll: '中身のスクロールの始まり',
  bounce: '中身のバウンス',
  touch: 'JS の指の位置（grant なし）',
} as const
const fmt2 = (n: number) => (Number.isFinite(n) ? n.toFixed(2) : '—')
const pullLabel = { none: 'なし', touch: 'あり（指の位置）', bounce: 'あり（バウンスから推定）' } as const
const handoffLabel: Record<SheetBodyTouchTrace['handoff'], string> = {
  none: 'なし',
  start: '始めから一番上',
  reachedTop: '途中で一番上に着いた',
}
const askReasonLabel: Record<SheetBodyAskReason, string> = {
  ok: '掴む',
  held: '指は持ち主あり',
  rejected: 'この指で断られた後',
  scrolled: 'この指で中身がスクロールした',
  keyboard: 'キーボード',
  closing: '閉じる途中',
  threshold: '遊び幅（6pt）未満',
  horizontal: '横向き',
  direction: '一番上の段の向き',
}
const fmtCount = (n: number) => (Number.isFinite(n) ? String(n) : '—')
const startHolderLabel: Record<SheetBodyTouchTrace['startHolder'], string> = {
  none: 'なし（本文が Modal の手前で止めた）',
  modal: 'RN の Modal',
  inner: '中身の部品・つまみ',
}
const blurReasonLabel: Record<SheetFingerMovedReason, string> = {
  touch: 'JS の指の位置でシートを動かした',
  sheet: 'シートを動かした',
  bounce: 'バウンスでシートを動かした',
  scroll: '中身をスクロールした',
}

/** 本文（中身）に触れた最後の指の診断の行（どこで指が切れたか） */
function bodyLines(body: SheetBodyTouchTrace): string[] {
  return [
    `中身の指 start ${body.touchStarts}・move ${body.touchMoves}（最大 ${fmt1(body.touchMaxDy)}pt）・end ${body.touchEnds}・cancel ${body.touchCancels}`,
    `中身のドラッグ 始まり ${body.beginDrags}・終わり ${body.endDrags}・始めの位置 ${fmt1(body.beginOffsetY)}・最小 ${fmt1(body.minOffsetY)}`,
    `離した速さ（ネイティブ）${fmt2(body.endDragVelocityY)} pt/ms`,
    `バウンスで動かした ${pullLabel[body.pull]}・最大バウンス ${fmt1(body.pullMaxBounce)}・指の量 ${fmt1(body.pullFinger)}`,
    // 中身が一番上でない所から引いた指で、途中で一番上に着いた後にシートへ渡したか（iOS 標準のシートと同じ動き）
    `シートへ渡した時点 ${handoffLabel[body.handoff]}・その時の中身の位置 ${fmt1(body.handoffOffsetY)}`,
    `シートへ渡した移動量 離した時 ${fmt1(body.pullSheetDy)}・最大 ${fmt1(body.pullSheetMaxDy)}`,
    `触れた時の中身のスクロール ${body.scrollLocked ? '止めていた（低い段）' : '動く'}`,
    // responder の仕組みから本文に届いた問い合わせ（onTouch* は届くのにここが 0 なら、本文まで問い合わせが来ていない）
    `本文への問い合わせ 触れた時 ${body.asks.startCapture}・move ${body.asks.move}（capture ${body.asks.moveCapture}）`,
    `最後の答え ${body.lastAsk.answer === null ? '問い合わせ無し' : body.lastAsk.answer ? 'はい' : 'いいえ'}${body.lastAsk.reason ? `（${askReasonLabel[body.lastAsk.reason]}）` : ''}`,
    `答えの材料 指の量 ${fmt1(body.lastAsk.fingerDy)}・gestureState ${fmt1(body.lastAsk.gestureDy)}・指の数 ${fmtCount(body.lastAsk.touches)}`,
    `本文の grant ${body.responder.grants}・断られ ${body.responder.rejects}・奪われ ${body.responder.terminates}・手放すか聞かれ ${body.responder.terminationRequests}`,
    // 触れた時点で指を持った部品（文字・余白からなら なし。Modal なら本文に move の問い合わせが届かない）
    `触れた時の持ち主 ${startHolderLabel[body.startHolder]}・触れた所 ${body.target}`,
    ...(body.blurredInput && body.blurReason ? [`入力欄のフォーカス 外した（${blurReasonLabel[body.blurReason]}指で入った）`] : []),
    ...(body.lateFocus ? ['離した後に入力欄へフォーカスが入った（JS の押下より後）'] : []),
  ]
}

/** シートの中身の押せる部品を押した数（-debugSheet） */
function pressLine(counts: PressCounts): string {
  return `押した数 上のボタン ${counts.top.press}（押し始め ${counts.top.pressIn}）・入力欄の間 ${counts.middle.press}（押し始め ${counts.middle.pressIn}）`
}

/** 低い段の中身から引いた指の結果（触れた時点で中身のスクロールを止めていた指だけ） */
function lowSnapLine(info: SheetReleaseDebugInfo): string[] {
  const gesture = info.gesture
  if (!gesture?.contentScrollLocked || gesture.owner !== 'body') return []
  const result = info.action.kind === 'close'
    ? '下へ引いて閉じた'
    : info.action.snap > info.fromSnap
    ? '上へ引いて広げた'
    : info.action.snap < info.fromSnap
    ? '下へ引いて下げた'
    : '動かして元の段へ戻した'
  return [`低い段の中身から ${result}`]
}

/** 指の動きの診断の行（離したとき・手放したとき共通） */
function gestureLines(gesture: SheetGestureTrace): string[] {
  return [
    `掴んだ所 ${gesture.owner === 'body' ? '本文（中身）' : gesture.owner === 'handle' ? 'つまみ' : '—'}・${viaLabel[gesture.via]}・中身の位置 ${fmt1(gesture.scrollTopAtStart)}`,
    `中身のスクロール ${gesture.contentScrollLocked ? '止めていた（低い段）' : '動く'}`,
    `掴み ${gesture.grants}回・断られ ${gesture.rejects}回・move ${gesture.moves}回`,
    `g.dy ${fmt1(gesture.releaseDy)}・pageY差 ${fmt1(gesture.pageDy)}`,
    `最後の move prev ${fmt1(gesture.lastPreviousPageY)} → cur ${fmt1(gesture.lastCurrentPageY)}`,
    `起点 掴んだ時 ${fmt1(gesture.startAtGrant)}・離した時 ${fmt1(gesture.startAtRelease)}`,
  ]
}

function SheetReleaseDebugPanel() {
  const { last: current, body, presses: pressCounts } = useSyncExternalStore(subscribe, read)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const info = current?.kind === 'release' ? current.info : null
  const lines = current?.kind === 'abandon'
    ? [
        `結果 シートは動かず（${current.info.reason === 'rejected' ? '掴んだ直後に今の持ち主に断られた' : '途中で別の部品に奪われた'}）`,
        ...gestureLines(current.info.gesture),
      ]
    : info
    ? [
        `速さ ${fmt(info.velocity)} pt/秒（${info.clock === 'event' ? 'タッチの時刻' : '受け取った時刻'}）`,
        `タッチ ${fmt(info.eventVelocity)} pt/秒・${info.eventSpan.toFixed(1)}ms`,
        `受取 ${fmt(info.receivedVelocity)} pt/秒・${info.receivedSpan.toFixed(1)}ms`,
        `予測 段 ${info.projectedSnap.toFixed(2)}（上端 約 ${fmt((1 - info.projectedSnap) * height)}pt）`,
        `弾き ${info.flick ? 'あり' : 'なし'}`,
        `結果 ${snapLabel(info.fromSnap)} → ${info.action.kind === 'close' ? '閉じる' : snapLabel(info.action.snap)}`,
        ...lowSnapLine(info),
        ...(info.gesture ? gestureLines(info.gesture) : []),
      ]
    : ['シートを動かして離すと、ここに判断が出ます']
  const allLines = [...lines, ...(body ? bodyLines(body) : []), pressLine(pressCounts)]
  return <View
    pointerEvents="none"
    testID="review-sheet-release-debug"
    style={{
      position: 'absolute',
      top: insets.top + 4,
      right: 8,
      maxWidth: 240,
      padding: 6,
      borderRadius: 6,
      borderWidth: 1,
      borderColor: theme.border['medium-emphasis'],
      backgroundColor: theme.surface.primary,
    }}
  >
    {allLines.map(line => <Text key={line} variant="caption" color={theme.text['high-emphasis']}>{line}</Text>)}
  </View>
}

/**
 * -debugSheet が付いていたら登録する（アプリの起動時に 1 回）。
 * modalTakesTouch: 確認用に、文字・余白から触れた指を RN の Modal に取らせる（起動引数 -sheetModalTakesTouch 1。直す前の動きと比べる）
 * contentOffsetOnOpen: 確認用に、開いたとき中身を下へこの量（pt）スクロールしておく（起動引数 -sheetScrollY N）
 */
export function enableSheetReleaseDebug(options: { modalTakesTouch?: boolean; contentOffsetOnOpen?: number } = {}) {
  setSheetReleaseDebug({
    modalTakesTouch: options.modalTakesTouch === true,
    contentOffsetOnOpen: options.contentOffsetOnOpen,
    onRelease: info => {
      last = { kind: 'release', info }
      notify()
    },
    onAbandon: info => {
      last = { kind: 'abandon', info }
      notify()
    },
    onBodyTouch: trace => {
      lastBody = trace
      notify()
    },
    overlay: SheetReleaseDebugPanel,
  })
}

/** 起動引数の値（NSUserDefaults の引数ドメイン）が「有効」を表すか。-debugSheet 1 / YES / true */
export function isDebugFlagOn(value: unknown): boolean {
  if (value === true || value === 1) return true
  if (typeof value !== 'string') return false
  return !['', '0', 'no', 'false', 'off'].includes(value.trim().toLowerCase())
}
