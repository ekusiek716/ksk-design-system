import * as React from "react"

const subscribe = () => () => {}

/**
 * ブラウザでマウントされたあとだけ true になる。
 *
 * サーバー描画と hydration の最初の描画は false（`getServerSnapshot`）、hydration が済んだ
 * 直後の再描画から true。「いまの時刻」「ブラウザの時刻帯」のように、サーバーとブラウザで
 * 値が変わるものを描画するときの目印に使う。false の間は両者で同じ見た目（プレースホルダー）を
 * 描き、true になってから実際の値に切り替えると、hydration の不一致（文字・属性のずれ）が起きない。
 *
 * ブラウザだけで描く部品（hydration を通らない）では、最初の描画から true になる。
 */
export function useMounted(): boolean {
  return React.useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  )
}
