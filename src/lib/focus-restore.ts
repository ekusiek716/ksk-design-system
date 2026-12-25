import * as React from "react"
import { getActiveElement } from "./active-element"

/**
 * オーバーレイ（Dialog / Sheet / AlertDialog）を閉じたときに、開く直前に操作していた
 * 要素（opener）へフォーカスを戻すための共通処理。
 *
 * - 記録は「開くたびに上書き」する。DialogContent / SheetContent は open に関係なく
 *   マウントされ続けるため、「ref が空のときだけ記録」にすると、一覧の行ごとの
 *   ボタンから 1 つの Dialog / Sheet を開く構成で、2 回目以降も初回の opener へ
 *   戻ってしまう（issue #789。AlertDialog は #657 で同じ形に直済み）。
 * - 閉じるときは ref から取り出して null に戻す（開閉をまたいで古い opener を残さない）。
 *   ただし Sheet は Content の変種の付け替え（開いたまま）でも onCloseAutoFocus が発火する
 *   ため、Sheet 側は「実際に閉じた」ときだけ取り出す（sheet.tsx の handleSheetCloseAutoFocus）。
 * - opener が DOM から消えている・disabled・inert の中にある・body そのもの
 *   （Safari / iOS ではクリックでボタンにフォーカスが乗らず body が記録される）の
 *   ときは強制復帰しない。preventDefault せず Radix の既定（Trigger への復帰）に任せる。
 * - 戻すときは `preventScroll: true`。画面外の行へ一覧がスクロールで飛ばないようにする。
 * - メニューの項目から開いたときは、項目が消えていればメニューのトリガーへ戻す
 *   （下の menuTriggerFallback）。
 * - 閉じた時点でフォーカスがほかの開いているモーダルの中にあり、opener がその外なら戻さない
 *   （閉じると同時に別のダイアログを開いた場合。#1044。下の restoreOpenerFocus）。
 *   閉じる動きの途中の層は「開いているモーダル」に数えない（#1054。下の OPEN_MODAL_SELECTOR）。
 */

type OpenerRef = { current: HTMLElement | null } | null | undefined

/**
 * メニューの項目から開いたオーバーレイの戻り先（KebabMenu の「削除」→ ConfirmDialog など）。
 *
 * 項目の onSelect でオーバーレイを開くと、開いた瞬間のフォーカスはまだメニューの項目にあり、
 * それが opener として記録される。項目はメニューが閉じると DOM から消えるので、閉じたときに
 * 戻せずフォーカスが body へ落ちていた。メニュー自身も閉じるときにトリガーへ戻そうとするが、
 * その時点では開いたオーバーレイがフォーカスを閉じ込めているので押し戻される。
 *
 * そこで記録時に「その項目を持つメニューのトリガー」も控えておき、閉じたときに項目が消えて
 * いればトリガーへ戻す。メニューを開いたまま（onSelect で preventDefault）オーバーレイを
 * 開いた場合は項目が残っているので、従来どおり項目へ戻す。
 */
const menuTriggerFallback = new WeakMap<HTMLElement, HTMLElement>()

/**
 * 要素がメニュー（Radix の DropdownMenu / Menubar 等の role="menu"。aria-labelledby でトリガーを
 * 指す）の中にあれば、そのトリガーを返す。サブメニューのトリガーは親メニューの中にあるので、
 * メニューの外に出るまでたどる。
 */
function findMenuTrigger(element: HTMLElement): HTMLElement | null {
  let current: HTMLElement = element
  let found: HTMLElement | null = null
  for (let depth = 0; depth < 10; depth++) {
    const menu = current.closest<HTMLElement>('[role="menu"][aria-labelledby]')
    if (!menu) break
    const triggerId = menu.getAttribute("aria-labelledby")?.trim().split(/\s+/)[0]
    const trigger = triggerId ? current.ownerDocument.getElementById(triggerId) : null
    if (!trigger || trigger === current || menu.contains(trigger)) break
    found = trigger
    current = trigger
  }
  return found
}

/**
 * 開くときに呼ぶ。今フォーカスがある要素で ref を毎回上書きする。
 *
 * 例外として、戻せる opener を既に記録していて、今のフォーカスが body / html（どこにも
 * 無い）のときは上書きしない。Sheet は開いたまま Content の変種（snap / swipe / 通常）が
 * 切り替わると Content が付け替わり、新しい側の onOpenAutoFocus が「古い Content が消えて
 * body に落ちた」瞬間に呼ばれる。ここで上書きすると本来の opener を失う（#789 レビュー指摘）。
 * 通常の開閉では閉じるときに ref を null に戻すため、この例外は付け替え時にしか効かない。
 */
export function captureOpener(ref: OpenerRef): void {
  if (!ref || typeof document === "undefined") return
  const active = getActiveElement() as HTMLElement | null
  const doc = document
  const activeIsNowhere = active == null || active === doc.body || active === doc.documentElement
  // 記録済みの opener がメニューの項目で、もう消えていても、控えたトリガーへ戻せるなら上書きしない
  //（メニューの項目から開いた Sheet の Content 付け替えでも戻り先を失わない）
  if (activeIsNowhere && canRestoreFocusTo(resolveOpener(ref.current))) return
  ref.current = active
  if (active && !activeIsNowhere) {
    const trigger = findMenuTrigger(active)
    if (trigger) menuTriggerFallback.set(active, trigger)
    else menuTriggerFallback.delete(active)
  }
}

/** opener がメニューの項目で、もう DOM に無いときは、控えたメニューのトリガーに置き換える */
function resolveOpener(opener: HTMLElement | null): HTMLElement | null {
  if (opener && !opener.isConnected) {
    const trigger = menuTriggerFallback.get(opener)
    if (trigger?.isConnected) return trigger
  }
  return opener
}

/**
 * #1029: 開閉を持つ Root（Dialog / Sheet / AlertDialog）が、open が偽から真になった描画の時点で
 * 控える「フォーカスがあった要素」。
 *
 * Content の onOpenAutoFocus での記録（captureOpener）は、中の入力欄に React の `autoFocus` が
 * あると走らない。autoFocus は Content が DOM に入った直後（commit の中）に入力欄へフォーカスを
 * 移し、その後に走る Radix の FocusScope のマウント処理は「もう中にフォーカスがある」と見て
 * onOpenAutoFocus を呼ばない（`@radix-ui/react-focus-scope` の hasFocusedCandidate）。Radix 自身が
 * 覚える「開く前のフォーカス」も入力欄になるため、Trigger を使わない構成では閉じたときの戻り先が
 * 無く body へ落ちていた。描画は子の commit より前なので、その時点のフォーカスはまだ開いたボタンにある。
 */
export type OpenerSnapshot = { element: HTMLElement; menuTrigger: HTMLElement | null } | null

function readOpenerSnapshot(): OpenerSnapshot {
  if (typeof document === "undefined") return null
  const active = getActiveElement() as HTMLElement | null
  if (!active || active === document.body || active === document.documentElement) return null
  // メニューの項目から開いたときに備えて、captureOpener と同じくメニューのトリガーも控える
  return { element: active, menuTrigger: findMenuTrigger(active) }
}

/**
 * #1029: open が偽から真になった描画の時点のフォーカスを控えて返す（Root で呼ぶ）。
 * 開くたびに上書きし、閉じても消さない（閉じたときの onCloseAutoFocus は退場の動きの後に
 * 呼ばれるため）。`open` が undefined（非制御）のあいだは何も控えない。非制御は Trigger で
 * 開くので、Radix の既定（Trigger へ戻す）が働く。
 */
export function useOpenerSnapshot(open: boolean | undefined): OpenerSnapshot {
  const [snapshot, setSnapshot] = React.useState<OpenerSnapshot>(() => (open ? readOpenerSnapshot() : null))
  const [prevOpen, setPrevOpen] = React.useState(open)
  // 描画中に前回の値と比べて state を直す（React の「前回の描画からの情報を保存する」書き方）。
  // effect では子の autoFocus より後になり、入力欄を拾ってしまう。
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) setSnapshot(readOpenerSnapshot())
  }
  return snapshot
}

function resolveSnapshot(snapshot: OpenerSnapshot | undefined): HTMLElement | null {
  if (!snapshot) return null
  if (!snapshot.element.isConnected && snapshot.menuTrigger?.isConnected) return snapshot.menuTrigger
  return snapshot.element
}

/**
 * 閉じるときに呼ぶ。記録していた opener を取り出し、ref を null に戻す。
 * opener がメニューの項目で、もう DOM に無いときは、そのメニューのトリガーを返す。
 *
 * #1029: Content での記録が戻せない（記録が無い・消えた・無効）ときは、Root が開いた瞬間に
 * 控えた要素（`atOpen`）を使う。どちらも戻せなければ従来どおり Content での記録を返す
 * （restoreOpenerFocus が何もせず Radix の既定に任せる）。
 */
export function takeOpener(ref: OpenerRef, atOpen?: OpenerSnapshot): HTMLElement | null {
  if (!ref) return null
  const opener = ref.current
  ref.current = null
  // メニューの項目から開いて、その項目がもう消えているときはメニューのトリガーへ戻す
  const resolved = resolveOpener(opener)
  if (canRestoreFocusTo(resolved)) return resolved
  const fallback = resolveSnapshot(atOpen)
  return canRestoreFocusTo(fallback) ? fallback : resolved
}

/** opener へ戻してよいか（DOM 上にあり、disabled / inert ではなく、body / html でない）。 */
export function canRestoreFocusTo(opener: HTMLElement | null): opener is HTMLElement {
  if (!opener?.isConnected) return false
  const doc = opener.ownerDocument
  if (opener === doc.body || opener === doc.documentElement) return false
  return !opener.matches(":disabled, [inert], [inert] *")
}

/**
 * 開いているモーダルな層。DS の Dialog / Sheet / AlertDialog は modal のときだけ aria-modal="true" を
 * 出す（#505）。DS の 3 種に限らず、CoachMarkOverlay や使う側が作った aria-modal="true" の
 * role=dialog / alertdialog も同じく「フォーカスを閉じ込めている層」として扱う。
 *
 * #1054: 閉じる動きの途中の層は数えない。Radix の Content は閉じる動きの間も DOM に残り
 * aria-modal も付いたままだが、`data-state="closed"` になる（forceMount で自前で外す Sheet も同じ）。
 * Dialog の上の AlertDialog で両方を一度に閉じると、下の Dialog（150ms）が上（200ms）より先に
 * 外れ、その戻し処理の時点ではフォーカスが閉じる途中の AlertDialog の中にある。これを開いている
 * モーダルと数えると戻しを止めてしまい、上が外れた後にフォーカスが body に落ちる。
 * data-state を持たない層（使う側が作ったもの）は従来どおり数える。
 */
const OPEN_MODAL_SELECTOR =
  '[role="dialog"][aria-modal="true"]:not([data-state="closed"]), [role="alertdialog"][aria-modal="true"]:not([data-state="closed"])'

/** shadow root の境目を越えて親をたどる（getActiveElement は open な shadow root の中まで降りるため） */
function composedParent(node: Node): Node | null {
  if (node.parentNode) return node.parentNode
  const root = node.getRootNode()
  return root instanceof ShadowRoot ? root.host : null
}

/**
 * #1044: 今のフォーカスが、ほかの開いているモーダルの中にあれば、そのモーダルを返す。
 * onCloseAutoFocus は Radix の FocusScope が外れた後（退場の動きが終わって Presence が Content を
 * 外した後の setTimeout の中）に呼ばれるので、閉じた側の Content はもう DOM に無く、見つかるのは別の層だけ。
 * 別の層でも、閉じる動きの途中のものは返さない（#1054）。
 */
function openModalContainingFocus(): HTMLElement | null {
  const active = getActiveElement()
  if (!active?.isConnected) return null
  for (let node: Node | null = active; node; node = composedParent(node)) {
    if (node instanceof Element && node.matches(OPEN_MODAL_SELECTOR)) return node as HTMLElement
  }
  return null
}

function containsComposed(ancestor: Node, node: Node): boolean {
  for (let current: Node | null = node; current; current = composedParent(current)) {
    if (current === ancestor) return true
  }
  return false
}

/**
 * onCloseAutoFocus の中で呼ぶ。opener へ戻せるときだけ既定の復帰を止めて
 * `focus({ preventScroll: true })` する。戻せないときは何もしない（Radix 既定に任せる）。
 * ただし、フォーカスがほかの開いているモーダルの中にあるときは下のとおり既定の復帰も止める。
 *
 * #1044: 閉じると同時に別のモーダルを開いた（「次へ」で Dialog A → Dialog B 等）ときは、
 * フォーカスはもう B の中にある。ここで opener（B の外）へ戻すと、B が開いたまま打った文字が
 * B に入らず Tab も背面を巡る（B の入力欄の autoFocus は Radix の閉じ込めの監視より先に走るので
 * 引き戻されない）。そのため、フォーカスがほかの開いているモーダルの中にあり、opener がその
 * モーダルの外なら、戻さずに既定の復帰（Radix が開く前のフォーカスや Trigger へ戻す）も止める。
 * opener が同じモーダルの中（重ねて開いた層を閉じた等）なら従来どおり戻す。
 */
export function restoreOpenerFocus(event: Event, opener: HTMLElement | null): void {
  const focusedModal = openModalContainingFocus()
  if (focusedModal && !(canRestoreFocusTo(opener) && containsComposed(focusedModal, opener))) {
    event.preventDefault()
    return
  }
  if (!canRestoreFocusTo(opener)) return
  event.preventDefault()
  opener.focus({ preventScroll: true })
}
