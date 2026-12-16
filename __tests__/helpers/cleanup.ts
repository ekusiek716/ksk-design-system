/**
 * helpers の後始末を 1 か所に集める。
 *
 * 部品を外す（mount）→ 偽の DOM API を戻す（dom-stubs）→ 偽の時計を戻す（time）の順で走らせたい
 * （部品の cleanup が matchMedia や timer を呼ぶので、それらが生きている間に外す）。
 * vitest の afterEach は登録の逆順に走る（`sequence.hooks` の既定は "stack"）ため、各 module が
 * 自分で afterEach を登録すると、import の順で後始末の順が変わってしまう。そこで afterEach は
 * ここの 1 本だけにし、各 module は order つきで登録する（小さい順に走る）。
 */
import { afterEach } from "vitest"

/** 走らせる順。 */
export const CLEANUP_ORDER = { mount: 0, domStubs: 10, time: 20 } as const

const tasks: Array<{ order: number; run: () => void }> = []

/**
 * afterEach で 1 回だけ走る後始末を登録する。beforeEach かテストの中で呼ぶこと
 * （beforeAll やファイルの先頭で呼ぶと、最初のテストの後に片付いてしまう）。
 * 同じ order の中は登録の逆順（後に入れたものが先）。
 */
export function onCleanup(order: number, run: () => void): void {
  tasks.push({ order, run })
}

afterEach(() => {
  // 同じ order は登録の逆順に走らせたいので、先に反転してから order で安定ソートする
  const queue = tasks.splice(0).reverse().sort((a, b) => a.order - b.order)
  const errors: unknown[] = []
  for (const task of queue) {
    try {
      task.run()
    } catch (error) {
      errors.push(error)
    }
  }
  if (errors.length) throw errors[0]
})
