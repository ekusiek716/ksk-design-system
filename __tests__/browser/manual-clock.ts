import { vi } from "vitest"
import { act } from "react"

/**
 * 実ブラウザのテストで、部品の時計（setTimeout・requestAnimationFrame・performance・Date）を止め、
 * テストから進める。
 *
 * 「動きの途中で押す・掴む」「時間が来たら消える」を実時間の待ちで作ると、負荷でフレームや操作が
 * 遅れた回だけ、動きがもう終わっている・まだ始まっていない状態を確かめてしまう。時計を止めておけば、
 * 実マウスの操作に何秒かかっても、部品は同じ途中の状態のまま待つ。
 *
 * - CSS の transition / animation、Playwright の操作、当たり判定（:active・inert・pointer-events）は
 *   本物のまま。止まるのは部品の JS の時計だけ。
 * - 止めている間は、テスト側の setTimeout / requestAnimationFrame の待ちも進まない（advance で進める）。
 * - 止めた瞬間に performance.now() は 0 に戻る。止める前に記録した時刻と混ぜると、経過時間が負になる。
 * - event.timeStamp は偽物にならない（本物の時刻のまま）。指の速さを決めたいときは、イベント側で差し替える。
 * - act の外から送ったイベントの描き直しは、続く advance の前に流れるとは限らない（閉じたのに、まだ
 *   画面にあるように見える）。止めた時計の下で送るイベントは act で包む。
 * - 使ったテストのファイルは、afterEach で restoreClock() を呼ぶ。
 */
export function stopClock() {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"],
  })
}

/**
 * 止めた時計を ms 進める。その間のタイマーとフレームが順に走る。
 * 1 フレーム（16ms）ずつ進め、そのつど React の描き直しを流す（まとめて進めると、途中のタイマーで
 * 変わった状態が最後まで描かれず、「消え始めてから動いて外れる」のような続きの動きが始まらない）。
 */
export function advance(ms: number) {
  for (let rest = ms; rest > 0; rest -= 16) {
    act(() => {
      vi.advanceTimersByTime(Math.min(16, rest))
    })
  }
}

/** check が真になるまで 1 フレーム（16ms）ずつ進める。limit（ms）進めても真にならなければ落とす */
export function advanceUntil(check: () => boolean, label: string, limit = 3000) {
  for (let passed = 0; !check(); passed += 16) {
    if (passed >= limit) throw new Error(`止めた時計を ${passed}ms 進めても起きなかった: ${label}`)
    advance(16)
  }
}

/** 時計を本物へ戻す（止めていなければ何もしない） */
export function restoreClock() {
  vi.useRealTimers()
}
