import * as React from "react"
import { getActiveElement } from "../../lib/active-element"
import { formatKskLabel, useKskLabels } from "./ksk-labels"

/**
 * 行を追加・削除できるリスト（入力行・連絡先・タグ入力など）の、追加・削除の後のフォーカスの行き先。
 * 要素を返す関数か、ref。どちらも「消した後」に評価するので、追加ボタンの ref をそのまま渡せる。
 */
type DynamicListFocusTarget =
  | (() => HTMLElement | null | undefined)
  | { current: HTMLElement | null }

interface UseDynamicListFocusOptions {
  /**
   * 今の並び順の項目キー（表示している順）。毎回の render で最新を渡す。
   * 削除したとき「直前の項目」を決めるのに使う。
   */
  keys: readonly string[]
  /**
   * 削除した後に直前の項目が無いとき（先頭を消した・最後の 1 件を消した）の移し先。追加ボタンなど。
   * これも移せないときは、直後の項目へ移す。
   */
  fallback?: DynamicListFocusTarget
  /** 読み上げる文を差し替える。名前を渡さなかったときは `name` が undefined。省略時は KskLabelsProvider の `listItemRemoved` / `listItemRemovedUnnamed` */
  removedMessage?: (name: string | undefined) => string
}

interface DynamicListStatusProps {
  role: "status"
  "aria-live": "polite"
  "aria-atomic": true
  className: "sr-only"
  children: string
}

interface UseDynamicListFocusResult {
  /**
   * 項目（行）の要素に付ける ref。`<li ref={list.itemRef(item.id)}>` の形で、キーごとに同じ関数を返す。
   * フォーカスを移すときは、行の中の最初の入力欄（`[data-autofocus]` があればそれ）に移す。
   * 行の中にフォーカスできる要素が無ければ、行そのもの（`tabIndex` を付けたもの）に移す。
   */
  itemRef: (key: string) => (element: HTMLElement | null) => void
  /**
   * 項目を追加する **前に** 呼ぶ（追加の state 更新と同じイベントハンドラの中で）。
   * 次の描画で新しい項目が現れたら、その項目へフォーカスを移す。
   */
  focusAfterAdd: (key: string) => void
  /**
   * 項目を削除する **前に** 呼ぶ（削除の state 更新と同じイベントハンドラの中で）。
   * 削除する項目の中（または画面の先頭）にフォーカスがあったときだけ、削除後に直前の項目（無ければ
   * `fallback`、それも無ければ直後の項目）へフォーカスを移し、「「○○」を削除しました」を読み上げる。
   * フォーカスが別の場所にあるとき（外から削除したとき）はフォーカスに触らず、読み上げだけする。
   * @param name 読み上げる項目名。省略すると「項目を削除しました」
   */
  focusAfterRemove: (key: string, name?: string) => void
  /**
   * 読み上げ用の領域に展開する props。**常に描画しておく**（削除と同時に描画すると読み上げられない）。
   * `<div {...list.statusProps} />`（画面には出ない `sr-only`）。
   */
  statusProps: DynamicListStatusProps
}

/** 削除・追加の結果を待つ上限（ms）。この間に項目が現れなければ諦める */
const PENDING_LIMIT_MS = 2000

const FOCUSABLE_SELECTOR =
  'input:not([type="hidden"]), textarea, select, button, a[href], [tabindex]:not([tabindex="-1"])'

const isUsable = (el: HTMLElement) =>
  el.isConnected && !el.matches(":disabled") && el.getAttribute("aria-disabled") !== "true"

/** 行の中でフォーカスを受ける要素の候補（優先順）。 */
function focusCandidates(row: HTMLElement): HTMLElement[] {
  const marked = Array.from(row.querySelectorAll<HTMLElement>("[data-autofocus]"))
  const inside = Array.from(row.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
  return [...marked, ...inside, row].filter(isUsable)
}

/** 候補を順に試し、実際にフォーカスが乗った時点で止める（hidden・display:none の先は focus() しても移らない）。 */
function focusFirstAvailable(candidates: Array<HTMLElement | null | undefined>): boolean {
  for (const target of candidates) {
    if (!target || !isUsable(target)) continue
    target.focus()
    if (getActiveElement(target) === target) return true
  }
  return false
}

const resolveTarget = (target: DynamicListFocusTarget | undefined) =>
  typeof target === "function" ? target() : target?.current

type Pending =
  | { type: "add"; key: string }
  | { type: "remove"; key: string; previous: string | undefined; next: string | undefined; move: boolean }

/**
 * 行を追加・削除できるリストの、フォーカスと読み上げの面倒を見るフック。
 *
 * 行を消すと、× にフォーカスがあったまま要素が DOM から外れ、フォーカスが画面の先頭（body）へ落ちる。
 * キーボード・スクリーンリーダーの利用者は現在地を失い、何が消えたのかも分からない。
 * 追加でも、増えた行がどこにあるのか分からない。このフックは次を行う。
 *
 * - 追加: 新しい行の最初の入力欄へフォーカスを移す
 * - 削除: 直前の行 → `fallback`（追加ボタンなど）→ 直後の行の順で、フォーカスを移す。
 *   併せて「「○○」を削除しました」を読み上げる（文言は `KskLabelsProvider` の `listItemRemoved`）
 *
 * ```tsx
 * const list = useDynamicListFocus({ keys: rows.map((r) => r.id), fallback: addButtonRef })
 * <ul>{rows.map((r) => <li key={r.id} ref={list.itemRef(r.id)}>…<Button onClick={() => { list.focusAfterRemove(r.id, r.name); remove(r.id) }}>削除</Button></li>)}</ul>
 * <Button ref={addButtonRef} onClick={() => { const id = newId(); list.focusAfterAdd(id); add(id) }}>追加</Button>
 * <div {...list.statusProps} />
 * ```
 *
 * 触らない場合: 削除のとき、フォーカスが削除する行の外（別の入力欄など）にあるときは移さない。
 * 追加・削除した結果が 2 秒以内に描画へ現れなかったとき（非同期で消すなど）は何もしない。
 */
function useDynamicListFocus({ keys, fallback, removedMessage }: UseDynamicListFocusOptions): UseDynamicListFocusResult {
  const labels = useKskLabels()
  const elements = React.useRef(new Map<string, HTMLElement>())
  const refCallbacks = React.useRef(new Map<string, (element: HTMLElement | null) => void>())
  const pending = React.useRef<Pending | null>(null)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = React.useRef({ keys, fallback })
  const [message, setMessage] = React.useState("")
  // 同じ文言が続けて出ても読み上げ直されるように、末尾の不可視文字を交互に変える
  const flip = React.useRef(false)

  const clearPending = React.useCallback(() => {
    pending.current = null
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])
  const setPending = React.useCallback(
    (value: Pending) => {
      clearPending()
      pending.current = value
      timer.current = setTimeout(clearPending, PENDING_LIMIT_MS)
    },
    [clearPending],
  )

  // 描画のたびに最新の並びを控え、予約された移動を行う（追加・削除の state 更新が描画された直後）
  React.useEffect(() => {
    latest.current = { keys, fallback }
    for (const key of Array.from(refCallbacks.current.keys())) {
      if (!keys.includes(key) && !elements.current.has(key)) refCallbacks.current.delete(key)
    }
    const job = pending.current
    if (!job) return
    // 消す行がまだ描画に残っている（消費側が非同期で消す途中）なら、消えるまで待つ（上限は PENDING_LIMIT_MS）
    if (job.type === "remove" && keys.includes(job.key) && elements.current.get(job.key)?.isConnected) return
    clearPending()
    const rowFocus = (key: string | undefined) => {
      const row = key === undefined ? undefined : elements.current.get(key)
      return row?.isConnected ? focusCandidates(row) : []
    }
    if (job.type === "add") {
      focusFirstAvailable(rowFocus(job.key))
      return
    }
    if (!job.move) return
    // 先頭を消した・最後の 1 件を消したとき（直前が無い）は fallback、それも駄目なら直後の行
    if (focusFirstAvailable(rowFocus(job.previous))) return
    if (focusFirstAvailable([resolveTarget(fallback)])) return
    focusFirstAvailable(rowFocus(job.next))
  })

  React.useEffect(() => clearPending, [clearPending])

  const itemRef = React.useCallback((key: string) => {
    let callback = refCallbacks.current.get(key)
    if (!callback) {
      callback = (element: HTMLElement | null) => {
        if (element) elements.current.set(key, element)
        else elements.current.delete(key)
      }
      refCallbacks.current.set(key, callback)
    }
    return callback
  }, [])

  const focusAfterAdd = React.useCallback((key: string) => {
    setPending({ type: "add", key })
  }, [setPending])

  const focusAfterRemove = React.useCallback(
    (key: string, name?: string) => {
      const currentKeys = latest.current.keys
      const index = currentKeys.indexOf(key)
      const row = elements.current.get(key)
      const active = getActiveElement(row)
      const doc = row?.ownerDocument ?? (typeof document === "undefined" ? undefined : document)
      // 消す行の中にフォーカスがある、またはフォーカスが失われている（Safari のクリックなど）ときだけ移す
      const lost = !active || active === doc?.body || active === doc?.documentElement
      const move = lost || (row?.contains(active) ?? false)
      setPending({
        type: "remove",
        key,
        previous: index > 0 ? currentKeys[index - 1] : undefined,
        next: index >= 0 ? currentKeys[index + 1] : undefined,
        move,
      })
      const text = removedMessage
        ? removedMessage(name)
        : name
          ? formatKskLabel(labels.listItemRemoved, { name })
          : labels.listItemRemovedUnnamed
      flip.current = !flip.current
      setMessage(text + (flip.current ? "" : "\u200b"))
    },
    [labels, removedMessage, setPending],
  )

  return {
    itemRef,
    focusAfterAdd,
    focusAfterRemove,
    statusProps: {
      role: "status",
      "aria-live": "polite",
      "aria-atomic": true,
      className: "sr-only",
      children: message,
    },
  }
}

export { useDynamicListFocus }
export type { UseDynamicListFocusOptions, UseDynamicListFocusResult, DynamicListFocusTarget, DynamicListStatusProps }
