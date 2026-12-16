import * as React from "react"

/**
 * 横スクロールする要素の「隠れている側」。
 *
 * 向きは物理方向（left / right）で持つ。固定列（sticky の left / right）も物理方向で
 * 指定するため、両者を突き合わせやすくするため。RTL でも左右は画面の左右。
 */
export interface ScrollEdges {
  /** 左端の外に、まだ見えていない内容がある */
  left: boolean
  /** 右端の外に、まだ見えていない内容がある */
  right: boolean
}

const NO_EDGES: ScrollEdges = { left: false, right: false }

/** 端まで 1px 以内なら「端に着いた」とみなす（小数のスクロール位置の丸め誤差） */
const EDGE_TOLERANCE_PX = 1

/**
 * 横スクロール要素のスクロール位置から、隠れた内容がある側を求める。
 * スクロール要素そのもの（`overflow-x: auto` を持つ要素）を渡す。
 */
export function measureScrollEdges(node: HTMLElement): ScrollEdges {
  const max = node.scrollWidth - node.clientWidth
  if (max <= EDGE_TOLERANCE_PX) return NO_EDGES
  const position = node.scrollLeft
  // scrollLeft は LTR では 0 → max、RTL では 0 → -max（現行ブラウザ共通）。
  // 起点（読み始めの端）からの距離を求めて、左右へ割り当て直す。
  const rtl = getComputedStyle(node).direction === "rtl"
  const hiddenLeft = rtl ? max + position : position
  const hiddenRight = rtl ? -position : max - position
  return {
    left: hiddenLeft > EDGE_TOLERANCE_PX,
    right: hiddenRight > EDGE_TOLERANCE_PX,
  }
}

/**
 * 横スクロールする要素に、画面の外へ隠れた内容がある側を返す。
 *
 * - 初期（SSR・hydration の最初の描画）は両側 false。マウント後に実測するので、サーバーと
 *   ブラウザで描画が食い違わない（hydration のずれが出ない）。`useSyncExternalStore` の
 *   `getServerSnapshot` がこの役を担う。
 * - スクロール・要素と中身の大きさの変化で更新する。値が変わらないときは再描画しない。
 * - `ResizeObserver` が無い環境（古い WebView・テスト環境）ではスクロールとリサイズの
 *   イベントだけで更新する。
 *
 * @param node スクロール要素。callback ref で受けた state を渡す（`useState<HTMLElement | null>`）
 * @param covered すでに別の手段（固定列の影など）で示している側。その側は false にする。
 *   描画の途中で何度も呼ばれるので、軽く、同じ入力に同じ結果を返すこと。参照は固定する（モジュール直下の関数）
 */
export function useScrollEdges(
  node: HTMLElement | null,
  covered?: (node: HTMLElement) => ScrollEdges
): ScrollEdges {
  const subscribe = React.useCallback(
    (notify: () => void) => {
      if (!node) return () => {}
      node.addEventListener("scroll", notify, { passive: true })
      window.addEventListener("resize", notify)
      let observer: ResizeObserver | undefined
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(notify)
        observer.observe(node)
        // 中身（表）の幅が変わったとき（列の増減・内容の折り返し）にも測り直す。
        for (const child of Array.from(node.children)) observer.observe(child)
      }
      return () => {
        node.removeEventListener("scroll", notify)
        window.removeEventListener("resize", notify)
        observer?.disconnect()
      }
    },
    [node]
  )
  // スナップショットは 2 ビットの整数（左 = 1・右 = 2）。同じ値なら React は再描画しない。
  const getSnapshot = React.useCallback(() => {
    if (!node) return 0
    const edges = measureScrollEdges(node)
    if (!edges.left && !edges.right) return 0
    const skip = covered ? covered(node) : NO_EDGES
    return (edges.left && !skip.left ? 1 : 0) | (edges.right && !skip.right ? 2 : 0)
  }, [node, covered])
  const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  return React.useMemo(() => ({ left: (snapshot & 1) !== 0, right: (snapshot & 2) !== 0 }), [snapshot])
}

const getServerSnapshot = () => 0
