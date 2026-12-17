import React, { useSyncExternalStore } from 'react'
import { View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '../../src/native/theme/ThemeProvider'
import { Text } from '../../src/native/components/Text'
import { setSheetReleaseDebug, type SheetReleaseDebugInfo } from '../../src/native/sheet-release-debug'

/**
 * 起動引数 -debugSheet 1 のときだけ、シートを離したときの判断を画面の右上に小さく出す（受付の確認用）。
 * 出すもの: 離したときの速さ（どちらの時計で測ったか）・予測した位置・選んだ段（または閉じる）と、
 * 指の動きの診断（掴みの回数・断られた回数・move の回数・g.dy と pageY の差・最後の move の
 * previousPageY / currentPageY・掴んだ時と離した時の起点）。正しい値は README の -debugSheet の節。
 * 指を通すので（pointerEvents="none"）、表示があってもシートの操作は変わらない。
 */
let last: SheetReleaseDebugInfo | null = null
const subscribers = new Set<() => void>()
const subscribe = (fn: () => void) => {
  subscribers.add(fn)
  return () => { subscribers.delete(fn) }
}
const read = () => last

const fmt = (n: number) => (Number.isFinite(n) ? Math.round(n).toString() : String(n))
const fmt1 = (n: number | null) => (n === null ? '未着' : Number.isFinite(n) ? n.toFixed(1) : '—')
const snapLabel = (snap: number) => snap.toFixed(2).replace(/0$/, '')

function SheetReleaseDebugPanel() {
  const info = useSyncExternalStore(subscribe, read)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  const lines = info
    ? [
        `速さ ${fmt(info.velocity)} pt/秒（${info.clock === 'event' ? 'タッチの時刻' : '受け取った時刻'}）`,
        `タッチ ${fmt(info.eventVelocity)} pt/秒・${info.eventSpan.toFixed(1)}ms`,
        `受取 ${fmt(info.receivedVelocity)} pt/秒・${info.receivedSpan.toFixed(1)}ms`,
        `予測 段 ${info.projectedSnap.toFixed(2)}（上端 約 ${fmt((1 - info.projectedSnap) * height)}pt）`,
        `弾き ${info.flick ? 'あり' : 'なし'}`,
        `結果 ${snapLabel(info.fromSnap)} → ${info.action.kind === 'close' ? '閉じる' : snapLabel(info.action.snap)}`,
        ...(info.gesture
          ? [
              `掴み ${info.gesture.grants}回・断られ ${info.gesture.rejects}回・move ${info.gesture.moves}回`,
              `g.dy ${fmt1(info.gesture.releaseDy)}・pageY差 ${fmt1(info.gesture.pageDy)}`,
              `最後の move prev ${fmt1(info.gesture.lastPreviousPageY)} → cur ${fmt1(info.gesture.lastCurrentPageY)}`,
              `起点 掴んだ時 ${fmt1(info.gesture.startAtGrant)}・離した時 ${fmt1(info.gesture.startAtRelease)}`,
            ]
          : []),
      ]
    : ['シートを動かして離すと、ここに判断が出ます']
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
    {lines.map(line => <Text key={line} variant="caption" color={theme.text['high-emphasis']}>{line}</Text>)}
  </View>
}

/** -debugSheet が付いていたら登録する（アプリの起動時に 1 回） */
export function enableSheetReleaseDebug() {
  setSheetReleaseDebug({
    onRelease: info => {
      last = info
      subscribers.forEach(fn => fn())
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
