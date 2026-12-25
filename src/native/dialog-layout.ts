// native Dialog の「文字の大きさ・画面の高さに合わせた並べ方」（issue #1024）。
// 部品から切り出しているのは、RN を起動しない単体テストで境界値を固定するため（公開 API ではない）。
import { resolveInsetEdge, type SafeAreaInsets } from "./safe-area"

/**
 * フッターのボタンを縦に積み始める文字の倍率（これより大きいとき縦に積む）。
 *
 * iOS の「標準の最大」（アクセシビリティの外の最大）の RN fontScale 1.353 と、アクセシビリティの最小
 * 1.786 の間に置く。Android は Android 13 までの最大 1.3 が横のまま、Android 14 の 1.5 以上が縦。
 * iOS 自身のアラート（UIAlertController）も、アクセシビリティの大きさではボタンを縦に積む。
 * 標準の文字の範囲（〜1.353）は従来どおり横に並べる（見た目を変えない）。
 */
export const DIALOG_FOOTER_STACK_FONT_SCALE = 1.4

export function shouldStackDialogFooter(fontScale: number): boolean {
  if (!Number.isFinite(fontScale) || fontScale <= 0) return false
  return fontScale > DIALOG_FOOTER_STACK_FONT_SCALE
}

/**
 * center の Dialog の上下の余白に足す safe-area。
 *
 * 上下に同じ量（上下の inset の大きい方）を足すので、パネルの中央の位置は変わらない。
 * 効くのは、文字が大きくてパネルが画面の高さいっぱいになったときだけ（見出しがノッチ・
 * ステータスバーの下に、ボタンがホームインジケータの上に入らない）。未供給・`safeArea=false` は 0。
 */
export function resolveCenterDialogVerticalInset(
  insets: SafeAreaInsets | null | undefined,
  enabled: boolean,
): number {
  return Math.max(resolveInsetEdge(insets, "top", enabled), resolveInsetEdge(insets, "bottom", enabled))
}

/**
 * 中身（見出し・説明・children）のスクロールを有効にするか。
 * 中身がスクロールの枠に収まっている間は止めておく（標準の文字では従来どおり、中のジェスチャ
 * ——図の拡大の指の操作・中のリストのスクロール——と取り合わない）。1px までの差は丸めの誤差として扱う。
 */
export function shouldScrollDialogBody(viewportHeight: number, contentHeight: number): boolean {
  if (!Number.isFinite(viewportHeight) || !Number.isFinite(contentHeight)) return false
  if (viewportHeight <= 0) return false
  return contentHeight > viewportHeight + 1
}
