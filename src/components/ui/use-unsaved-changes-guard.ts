import * as React from "react"
import { useKskLabels } from "./ksk-labels"
import { useBfcacheRestore } from "./use-bfcache-restore"

interface UseUnsavedChangesGuardOptions {
  /** 保存していない変更があるか。true の間だけ離脱を止める */
  dirty: boolean
  /**
   * 再読み込み・タブを閉じる・外のページへ移るとき、ブラウザ標準の確認（`beforeunload`）を出すか。既定 true。
   * ブラウザ標準の確認は文言を変えられず、操作していない（クリック等が無い）ページでは出ないブラウザもある。
   */
  beforeUnload?: boolean
  /** 確認ダイアログの見出し。省略時は KskLabelsProvider の `unsavedChangesTitle` */
  title?: string
  /** 確認ダイアログの説明。省略時は KskLabelsProvider の `unsavedChangesDescription` */
  description?: string
  /** 「変更を破棄して移動」ボタンの文言。省略時は KskLabelsProvider の `unsavedChangesLeave` */
  leaveLabel?: string
  /** 「編集を続ける」ボタンの文言。省略時は KskLabelsProvider の `unsavedChangesStay` */
  stayLabel?: string
}

/** `ConfirmDialog` へそのまま展開できる props（`<ConfirmDialog {...guard.dialogProps} />`） */
interface UnsavedChangesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  confirmLabel: string
  cancelLabel: string
  variant: "destructive"
  onConfirm: () => void
}

interface UnsavedChangesGuard {
  /** 離脱の確認待ち（ダイアログを出している間）か */
  blocked: boolean
  /**
   * 離脱しようとしたとき（ルーターの遷移・アプリ内リンク・ブラウザの戻る）に呼ぶ。
   *
   * - 変更が無い（`dirty` が false）: `proceed` をすぐ呼び、`true` を返す。
   * - 変更がある: 離脱を止めて確認待ちにし、`false` を返す。ユーザーが「破棄して移動」を選んだら
   *   `proceed` を呼び、「編集を続ける」（Esc を含む）を選んだら `cancel` を呼ぶ。
   *
   * ルーターごとのつなぎ方（React Router の `useBlocker`・Next.js のリンクのクリックなど）は利用側で書く。
   * 確認待ちの間にもう一度呼ぶと、前の要求の `cancel` を呼んでから新しい要求に差し替える。
   */
  requestLeave: (proceed: () => void, cancel?: () => void) => boolean
  /** 「変更を破棄して移動」を選んだ扱いにする（`proceed` を呼ぶ）。ダイアログの確認ボタンが呼ぶ */
  confirmLeave: () => void
  /** 「編集を続ける」を選んだ扱いにする（`cancel` を呼ぶ）。ダイアログのキャンセル・Esc が呼ぶ */
  stay: () => void
  /** `ConfirmDialog` へ展開する props */
  dialogProps: UnsavedChangesDialogProps
}

interface PendingLeave {
  proceed: () => void
  cancel?: () => void
}

/**
 * 保存していない変更がある画面からの離脱を止め、破棄するか続けるかを選ばせるフック。
 *
 * 離脱は 3 つの入口がある。
 * 1. **再読み込み・タブを閉じる・外のページへ移る**: このフックが `dirty` の間だけ `beforeunload` を張る
 *    （ブラウザ標準の確認が出る）。
 * 2. **ブラウザの戻る** と 3. **アプリ内リンク / ルーターの遷移**: ルーターによって止め方が違うので、
 *    利用側が遷移を検知して `requestLeave(proceed, cancel)` を呼ぶ。ブロック中（`blocked`）は
 *    `<ConfirmDialog {...guard.dialogProps} />` が確認ダイアログを出す。
 *    つなぎ方の例（React Router / Next.js）は docs/unsaved-changes-guard.md。
 *
 * 「変更を破棄して移動」を選ぶと、`proceed` を呼ぶ前に `beforeunload` を外す
 * （`proceed` が `location.assign` のようなページ遷移でも、ブラウザ標準の確認が二重に出ない）。
 *
 * `dirty` を false に戻す（保存した）と `beforeunload` を外し、確認待ちの要求があれば `cancel` を呼んで外す
 * （`proceed` は呼ばない）。保存して遷移するときは、先に `dirty` を false にしてから遷移する。
 *
 * 注意: 「破棄して移動」のあと `beforeunload` は、`dirty` が false になる・bfcache から復元される・次の
 * `requestLeave` が来る、のどれかまで無効のまま。`proceed` のあとも同じ画面に残る（レイアウトにガードを置いた
 * アプリ内遷移・ダウンロードへの `location.assign` など）ときは、`proceed` の中で `dirty` を false にすること。
 */
function useUnsavedChangesGuard({
  dirty,
  beforeUnload = true,
  title: titleProp,
  description: descriptionProp,
  leaveLabel: leaveLabelProp,
  stayLabel: stayLabelProp,
}: UseUnsavedChangesGuardOptions): UnsavedChangesGuard {
  const labels = useKskLabels()
  const [blocked, setBlocked] = React.useState(false)
  const pendingRef = React.useRef<PendingLeave | null>(null)
  // 「破棄して移動」を選んだあとは beforeunload を無効にする。
  const bypassRef = React.useRef(false)

  // 変更が無くなったら（保存して要らなくなった）確認待ちを外す。state は描画中に調整する
  // （effect の中で setState すると 1 回余分に描画する）。
  const [prevDirty, setPrevDirty] = React.useState(dirty)
  if (prevDirty !== dirty) {
    setPrevDirty(dirty)
    if (!dirty) setBlocked(false)
  }
  // ref は描画中に書かない。commit のあとで、確認待ちの要求と beforeunload の無効化を戻す。
  // 確認待ちの要求は捨てずに cancel を呼ぶ（ルーターの blocker を blocked のまま残さない）。
  React.useEffect(() => {
    if (dirty) return
    bypassRef.current = false
    const pending = pendingRef.current
    pendingRef.current = null
    pending?.cancel?.()
  }, [dirty])

  // bfcache から復元されたときは、離脱の途中で無効にしていたものを戻す。
  useBfcacheRestore(() => {
    bypassRef.current = false
  })

  React.useEffect(() => {
    if (!dirty || !beforeUnload) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (bypassRef.current) return
      // 標準の確認を出す仕様上の書き方（preventDefault + 空の returnValue）。文言は表示されない。
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [dirty, beforeUnload])

  const requestLeave = React.useCallback(
    (proceed: () => void, cancel?: () => void) => {
      if (!dirty) {
        proceed()
        return true
      }
      bypassRef.current = false
      pendingRef.current?.cancel?.()
      pendingRef.current = { proceed, cancel }
      setBlocked(true)
      return false
    },
    [dirty]
  )

  const confirmLeave = React.useCallback(() => {
    const pending = pendingRef.current
    pendingRef.current = null
    setBlocked(false)
    if (!pending) return
    bypassRef.current = true
    pending.proceed()
  }, [])

  const stay = React.useCallback(() => {
    const pending = pendingRef.current
    pendingRef.current = null
    setBlocked(false)
    pending?.cancel?.()
  }, [])

  const handleOpenChange = React.useCallback(
    (open: boolean) => {
      if (!open) stay()
    },
    [stay]
  )

  const title = titleProp ?? labels.unsavedChangesTitle
  const description = descriptionProp ?? labels.unsavedChangesDescription
  const confirmLabel = leaveLabelProp ?? labels.unsavedChangesLeave
  const cancelLabel = stayLabelProp ?? labels.unsavedChangesStay

  const dialogProps = React.useMemo<UnsavedChangesDialogProps>(
    () => ({
      open: blocked,
      onOpenChange: handleOpenChange,
      title,
      description,
      confirmLabel,
      cancelLabel,
      variant: "destructive",
      onConfirm: confirmLeave,
    }),
    [blocked, handleOpenChange, title, description, confirmLabel, cancelLabel, confirmLeave]
  )

  return React.useMemo(
    () => ({ blocked, requestLeave, confirmLeave, stay, dialogProps }),
    [blocked, requestLeave, confirmLeave, stay, dialogProps]
  )
}

export { useUnsavedChangesGuard }
export type { UseUnsavedChangesGuardOptions, UnsavedChangesGuard, UnsavedChangesDialogProps }
