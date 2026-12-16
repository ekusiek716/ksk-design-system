import { getActiveElement } from "./active-element"

/**
 * Chip を × で消した後のフォーカスの行き先（親が指定する最後の候補）。
 * 要素を返す関数か、ref。どちらも「消した後」に評価するので、入力欄の ref をそのまま渡せる。
 */
export type ChipRemoveFocusFallback =
  | (() => HTMLElement | null | undefined)
  | { current: HTMLElement | null }

/** 消した後の待ち時間の上限（ms）。消費側が非同期で消すときだけ使う */
const WAIT_LIMIT_MS = 2000

const isFocusableTarget = (el: HTMLElement) =>
  el.isConnected && !el.matches(":disabled") && el.getAttribute("aria-disabled") !== "true"

/** Chip の本体（押す側）。× は含めない。無効（売り切れ・disabled）の Chip には移さない */
function chipBody(chip: HTMLElement): HTMLElement | null {
  const candidates = chip.matches("button, a[href]")
    ? [chip]
    : Array.from(chip.querySelectorAll<HTMLElement>("a[href], button")).filter(
        (el) => el.getAttribute("data-slot") !== "chip-remove",
      )
  return candidates.find(isFocusableTarget) ?? null
}

/**
 * 同じ並びの Chip（DOM の順）。親要素の中に他の Chip があればそれ。
 * 親が `<li>` だけを包んでいる並び（`<ul><li><Chip/></li>…</ul>`）は 1 段上まで見る。
 * それより外は、無関係な Chip が混ざるので見ない（その場合は fallback へ）。
 */
function siblingChips(chip: HTMLElement): { next: HTMLElement[]; prev: HTMLElement[] } {
  let scope = chip.parentElement
  for (let level = 0; scope && level < 2; level++) {
    const all = Array.from(scope.querySelectorAll<HTMLElement>('[data-slot="chip"]'))
    if (all.length > 1) {
      const at = all.indexOf(chip)
      return { next: all.slice(at + 1), prev: all.slice(0, at).reverse() }
    }
    const isListItem = scope.tagName === "LI" || scope.getAttribute("role") === "listitem"
    if (!isListItem) break
    scope = scope.parentElement
  }
  return { next: [], prev: [] }
}

const resolveFallback = (fallback: ChipRemoveFocusFallback | undefined) =>
  typeof fallback === "function" ? fallback() : fallback?.current

/**
 * Chip の × を押した直後に呼び、`onRemove` を呼んだ後に返り値の関数を呼ぶ。
 *
 * × にフォーカスがある状態で Chip が消える（× が DOM から外れる）と、フォーカスが body へ落ちて
 * キーボード・スクリーンリーダーの利用者が現在地を失う。消えた後にフォーカスが失われていたら、次の順で移す。
 *   1. 同じ Chip の本体（Chip が残り × だけ消えるとき。保険。ChipSelector の複数選択は Chip の外側の要素が
 *      作り直されるうえ、ChipSelector 自身が先にフォーカスを戻すので、実際はここまで届かない）
 *   2. 次の Chip → 3. 前の Chip（どちらも本体。無効の Chip は飛ばす）
 *   4. 親が指定した `fallback`（入力欄など。最後の 1 個を消したとき）
 *
 * 触らない場合:
 * - × にフォーカスが無い（マウスで押した Safari など）
 * - 消えた後にフォーカスがどこかに有る（消費側が `onRemove` の中で自分で移した）
 * - × がまだ DOM にある（消費側が非同期で消す途中、または消さなかった）。消えるまで 2 秒だけ待つ
 */
export function prepareChipRemoveFocus(
  removeButton: HTMLElement,
  fallback?: ChipRemoveFocusFallback,
): () => void {
  const chip = removeButton.closest<HTMLElement>('[data-slot="chip"]')
  if (!chip || getActiveElement(removeButton) !== removeButton) return () => {}

  const { next, prev } = siblingChips(chip)
  const rootNode = removeButton.getRootNode()

  const attempt = (): boolean => {
    if (removeButton.isConnected) {
      // × が残っている。フォーカスもそのままなら削除待ち、動いていれば誰かが移したので終わり
      return getActiveElement(removeButton) !== removeButton
    }
    // iframe の中へ描いた Chip もあるので、グローバルの document でなく Chip が属する document と比べる
    const doc = chip.ownerDocument
    const active = getActiveElement(chip)
    if (active && active !== doc.body && active !== doc.documentElement) return true
    // hidden・display:none の先は focus() しても移らないので、実際にフォーカスが乗るまで次の候補を試す
    const candidates = [
      chip.isConnected ? chipBody(chip) : null,
      ...next.map(chipBody),
      ...prev.map(chipBody),
      (() => {
        const el = resolveFallback(fallback)
        return el && isFocusableTarget(el) ? el : null
      })(),
    ]
    for (const target of candidates) {
      if (!target) continue
      target.focus()
      if (getActiveElement(target) === target) break
    }
    return true
  }

  return () => {
    // React の更新が済んだ後に 1 回見る（クリックのハンドラの中では DOM がまだ古い）
    queueMicrotask(() => {
      if (attempt()) return
      // 消費側が非同期で消すとき: 消えるまで DOM の変化を見て、2 秒で諦める
      const observer = new MutationObserver(() => {
        if (attempt()) stop()
      })
      const timer = setTimeout(() => stop(), WAIT_LIMIT_MS)
      function stop() {
        observer.disconnect()
        clearTimeout(timer)
      }
      observer.observe(rootNode, { childList: true, subtree: true })
    })
  }
}
