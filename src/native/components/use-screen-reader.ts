import { useEffect, useState } from "react"
import { AccessibilityInfo } from "react-native"

export interface ScreenReaderState {
  /** 画面の読み上げ（VoiceOver / TalkBack）が動いているか */
  screenReader: boolean
  /** 初回取得または設定変更イベントで OS 設定を確認できたか */
  resolved: boolean
}

/**
 * OS の画面の読み上げ（VoiceOver / TalkBack）の設定を購読する。
 * 確認できるまでは resolved: false（読み上げが有効かもしれない前提で扱う側が判断する）。
 * 取得に失敗したら未確認のまま残し、後の設定変更イベントで確認する（useReduceMotionState と同じ形）。
 */
export function useScreenReaderState(): ScreenReaderState {
  const [state, setState] = useState<ScreenReaderState>({ screenReader: false, resolved: false })

  useEffect(() => {
    let mounted = true
    let receivedEvent = false
    // react-native-web は対応していないイベントで購読を返さない（undefined）ことがあるので、後片付けで落ちないようにする（#757 と同じ）
    const subscription = AccessibilityInfo.addEventListener("screenReaderChanged", (enabled: boolean) => {
      if (!mounted) return
      receivedEvent = true
      setState({ screenReader: enabled, resolved: true })
    }) as { remove: () => void } | undefined
    AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
      // 設定変更後に届いた初回取得結果で、新しい設定を巻き戻さない
      if (mounted && !receivedEvent) setState({ screenReader: enabled, resolved: true })
    }).catch(() => {
      // 未確認のままにする
    })
    return () => {
      mounted = false
      subscription?.remove()
    }
  }, [])

  return state
}
