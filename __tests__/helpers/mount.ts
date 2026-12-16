/**
 * 部品を DOM に出して、テストが終わったら自動で片付ける（jsdom 用）。
 *
 * 各テストファイルが `createRoot` / `IS_REACT_ACT_ENVIRONMENT` / 後始末の `afterEach` を
 * 自分で書いていた型の置き換え。使い方:
 *
 *   // @vitest-environment jsdom（ファイル先頭のコメントで jsdom を指定する）
 *   import { mount } from "./helpers"
 *
 *   it("...", () => {
 *     const view = mount(<Button>保存</Button>)
 *     view.host.querySelector("button")
 *     view.render(<Button disabled>保存</Button>) // 同じ root へ再描画
 *   })                                            // 後始末は afterEach で自動
 *
 * 後始末は、この module を import した時点で `afterEach` に登録される（テストファイルごとに
 * module が分かれるので、他のファイルには影響しない）。`mount()` を何回呼んでもよい。
 */
import type * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach } from "vitest"

// React に「テストの act の中で更新する」と伝える。無いと、act の外の更新で警告が出る。
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

export interface Mounted {
  /** 部品を描く先の要素（document.body の直下に置かれている）。 */
  host: HTMLDivElement
  root: Root
  /** act の中で描画する。同じ root に描くので、2 回目以降は再描画（state は残る）。 */
  render(node: React.ReactNode): void
  /** 途中で外したいときだけ。呼ばなくても、テストの後で自動で外す。何回呼んでもよい。 */
  unmount(): void
}

const live = new Set<Mounted>()

export interface MountOptions {
  /** host を差し込む先。省略は document.body。 */
  container?: HTMLElement
}

/** host を作って root を張り、node があれば描画する。 */
export function mount(node?: React.ReactNode, options: MountOptions = {}): Mounted {
  const host = document.createElement("div")
  ;(options.container ?? document.body).appendChild(host)
  const root = createRoot(host)
  let done = false
  const mounted: Mounted = {
    host,
    root,
    render(next) {
      act(() => root.render(next))
    },
    unmount() {
      if (done) return
      done = true
      live.delete(mounted)
      act(() => root.unmount())
      host.remove()
    },
  }
  live.add(mounted)
  if (node !== undefined) mounted.render(node)
  return mounted
}

/** act の中で非同期の更新（Promise の解決・マイクロタスク）を流し切る。 */
export async function flush(): Promise<void> {
  await act(async () => {})
}

afterEach(() => {
  for (const mounted of [...live]) mounted.unmount()
})
