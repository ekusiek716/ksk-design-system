/**
 * 時刻の固定と、act に包んだ時間送り。
 *
 *   fixTime("2026-12-17T03:00:00Z")   // 偽のタイマー + 現在時刻の固定。afterEach で本物に戻る
 *   advance(1500)                     // 1500ms 進める。10ms ずつ act に包むので、途中の再描画も反映される
 *
 * 日付を扱う部品は `new Date()` の呼び出し時刻で結果が変わるので、固定してから描く。
 * （サーバーと環境の時刻帯の差は別の問題。部品に `today` を渡せるものは渡す方が確実。）
 */
import { act } from "react"
import { vi } from "vitest"
import { CLEANUP_ORDER, onCleanup } from "./cleanup"

/** 既定の固定時刻。日本時間 2026-12-17 12:00（UTC 03:00）。 */
export const DEFAULT_NOW = "2026-12-17T03:00:00.000Z"

/** 偽のタイマーを入れ、現在時刻を `now` に固定する。テストが終われば自動で本物に戻る。 */
export function fixTime(now: string | number | Date = DEFAULT_NOW): void {
  vi.useFakeTimers({ now: new Date(now) })
  onCleanup(CLEANUP_ORDER.time, () => vi.useRealTimers())
}

function assertStep(step: number) {
  if (!(step > 0)) throw new Error(`advance の step は 0 より大きい数にしてください（${step}）`)
}

/**
 * ms ミリ秒進める。act は抜けるときにまとめて描画するので、再描画しながら進む部品
 * （親が短い間隔で state を更新するなど）でも毎回反映されるよう、step ごとに act を分ける。
 * fixTime() か vi.useFakeTimers() の後で呼ぶ。
 */
export function advance(ms: number, step = 10): void {
  assertStep(step)
  for (let left = ms; left > 0; left -= step) {
    act(() => {
      vi.advanceTimersByTime(Math.min(step, left))
    })
  }
}

/** advance の非同期版。Promise の解決（マイクロタスク）も流しながら進める。 */
export async function advanceAsync(ms: number, step = 10): Promise<void> {
  assertStep(step)
  for (let left = ms; left > 0; left -= step) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(step, left))
    })
  }
}
