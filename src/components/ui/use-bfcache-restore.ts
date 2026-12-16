import * as React from "react"
import { useLatestRef } from "@/lib/use-latest-ref"

/**
 * ブラウザの「戻る / 進む」でページが bfcache（往復キャッシュ）から復元されたときに `onRestore` を呼ぶ。
 *
 * 決済画面・外部の認証画面など、別のページへ移るボタンは、移る直前に `loading` にして二度押しを防ぐ。
 * その後ブラウザの戻るで帰ってくると、ページは bfcache から**JavaScript の状態ごと**復元されるので、
 * ボタンが「処理中」のまま固まる（ページを読み込み直さないので初期化も走らない）。
 * 復元は `pageshow` イベントの `persisted === true` で分かるので、そこで状態を戻す。
 *
 * - 通常の表示（初回読み込み・リロード）は `persisted === false` なので呼ばない。
 * - `onRestore` は最新の関数を ref 越しに呼ぶ。インラインのアロー関数で渡しても購読は張り直さない。
 * - サーバー描画では何もしない（effect はブラウザでだけ走る）。
 *
 * @example 外へ移るボタン
 * ```tsx
 * const [leaving, setLeaving] = React.useState(false)
 * useBfcacheRestore(() => setLeaving(false))
 * <Button loading={leaving} onClick={() => { setLeaving(true); window.location.assign(checkoutUrl) }}>
 *   お支払いへ進む
 * </Button>
 * ```
 */
export function useBfcacheRestore(onRestore: () => void): void {
  const latest = useLatestRef(onRestore)
  React.useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) latest.current()
    }
    window.addEventListener("pageshow", handlePageShow)
    return () => window.removeEventListener("pageshow", handlePageShow)
  }, [latest])
}
