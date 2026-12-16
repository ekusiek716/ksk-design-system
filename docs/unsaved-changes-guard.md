# 未保存の変更がある画面からの離脱確認（`useUnsavedChangesGuard`）

入力を保存していない画面から離れようとしたとき、「破棄して移動」か「編集を続ける」かを選ばせる。離脱の入口は 3 つあり、DS が持つのは 1 つ目と、確認ダイアログだけ。

| 入口 | 誰が止めるか |
| --- | --- |
| 再読み込み・タブを閉じる・外のページへ移る | `useUnsavedChangesGuard` が `dirty` の間だけ `beforeunload` を張る（ブラウザ標準の確認。文言は変えられない） |
| ブラウザの戻る | 利用側のルーターのつなぎ → `guard.requestLeave(...)` |
| アプリ内リンク・ルーターの遷移 | 同上 |

ルーターごとに止め方が違うので、ルーター側のつなぎは利用側で書く（DS はルーターに依存しない）。

## 基本

```tsx
import { ConfirmDialog, useUnsavedChangesGuard } from "ksk-design-system"

function ProfileForm() {
  const [dirty, setDirty] = React.useState(false)
  const guard = useUnsavedChangesGuard({ dirty })

  return (
    <>
      <form onChange={() => setDirty(true)} onSubmit={save}>…</form>
      <ConfirmDialog {...guard.dialogProps} />
    </>
  )
}
```

- `guard.requestLeave(proceed, cancel?)`: 変更が無ければ `proceed` をすぐ呼んで `true`。変更があれば止めて `false` を返し、ダイアログを出す。「変更を破棄して移動」で `proceed`、「編集を続ける」・Esc で `cancel` を呼ぶ。
- 「破棄して移動」では、`proceed` を呼ぶ前に `beforeunload` を外す。`proceed` が `location.assign` のようなページ遷移でも、標準の確認は二重に出ない。bfcache から戻ったときは張り直す。
- **保存して移動するときは、先に `dirty` を false にしてから遷移する**（`dirty` が true のままだと止まる）。
- 文言は `KskLabelsProvider`（`unsavedChangesTitle` / `unsavedChangesDescription` / `unsavedChangesLeave` / `unsavedChangesStay`）。`useUnsavedChangesGuard({ title, leaveLabel, … })` で個別に差し替えられる。
- `dialogProps` は `variant="destructive"`（破棄が赤いボタン）。

## React Router（v6.19+ のデータルーター / v7）

`useBlocker` が、アプリ内リンクとブラウザの戻る・進むの両方を止める。

```tsx
// v7 は "react-router"、v6 は "react-router-dom"（v6.19 より前は unstable_useBlocker）
import { useBlocker } from "react-router"

const guard = useUnsavedChangesGuard({ dirty })
const blocker = useBlocker(
  ({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname
)

React.useEffect(() => {
  if (blocker.state === "blocked") {
    guard.requestLeave(
      () => blocker.proceed(),
      () => blocker.reset()
    )
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- blocker.state の変化だけで要求する
}, [blocker.state])
```

保存して遷移するときは `setDirty(false)` のあとに `navigate(...)` を呼ぶ（同じイベントハンドラ内で呼ぶと `dirty` が古いままになるので、`flushSync` か、保存完了後の effect で遷移する）。

## Next.js（App Router）

App Router には遷移を止める公式の口が無い。アプリ内リンクは、クリックを捕まえて `requestLeave` に渡す。

```tsx
const router = useRouter()
const guard = useUnsavedChangesGuard({ dirty })

React.useEffect(() => {
  if (!dirty) return
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const anchor = (event.target as Element).closest?.("a[href]") as HTMLAnchorElement | null
    if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return
    const url = new URL(anchor.href)
    if (url.origin !== location.origin) return // 外のページは beforeunload が止める
    if (url.pathname === location.pathname && url.search === location.search) return
    event.preventDefault()
    event.stopPropagation()
    // basePath を使うアプリは、router.push が basePath を足すので、先頭の basePath を取り除いて渡す
    guard.requestLeave(() => router.push(url.pathname + url.search + url.hash))
  }
  // キャプチャ段階で受ける（next/link の onClick より先に止める）
  document.addEventListener("click", onClick, true)
  return () => document.removeEventListener("click", onClick, true)
}, [dirty, guard.requestLeave, router])
```

ブラウザの戻る・進む（`popstate`）は、App Router では URL が先に変わってしまうので、完全には止められない。
よく使われる回避は、`dirty` の間だけ同じ URL の履歴を 1 つ積んで（`history.pushState(null, "", location.href)`）、
`popstate` で積み直しながら `requestLeave(() => history.go(-2))` を呼ぶやり方。ただし Next の内部の履歴の状態と
ずれる可能性があるので、使うなら実機で戻る・進むを確認すること（DS ではこの回避を提供しない）。
戻るも確実に止めたい画面は、React Router のように遷移を止める口があるルーターを使う。

## 注意

- `beforeunload` の標準の確認は、ページを一度も操作していない（クリック・キー入力が無い）と、ブラウザによっては出ない。
- `dirty` は利用側が決める（フォームのライブラリの `isDirty` を渡す等）。DS はフォームの状態を持たない。
- 確認待ちの間に `dirty` が false に戻ると（保存した）、確認待ちは外れ、ダイアログは閉じる。`proceed` は呼ばれず、`cancel` が呼ばれる（React Router の `blocker.reset()` が走り、blocker が blocked のまま残らない）。遷移そのものは行われないので、保存の完了後に改めて遷移する。
- 「変更を破棄して移動」のあと、`beforeunload` は `dirty` が false になるまで外れたまま。`proceed` のあとも同じ画面に残る場合（レイアウトにガードを置いたアプリ内遷移・ダウンロードなど）は、`proceed` の中で `dirty` を false にする。
