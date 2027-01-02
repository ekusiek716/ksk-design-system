type AnimationComplete = (finished: boolean) => void
type StartAnimation = (complete: AnimationComplete) => void

export interface RevealLifecycleDelays {
  /** 入口アニメーションが完了しなかった場合に最終状態へ復旧するまでの猶予 */
  animationFallbackDelay: number
  /** Modal の onShow が届かなかった場合に最終状態へ復旧するまでの猶予 */
  showFallbackDelay: number
}

/**
 * Modal の表示完了（onShow）を起点に入口アニメーションを開始し、
 * 「不可視な Modal だけが残って操作を遮断する」状態に落ちないよう二重に保険を張る。
 *
 * - onShow は来たがアニメーションが完了しない  → animationFallbackDelay 後に最終状態へ復旧（#248）
 * - onShow がそもそも届かない                  → showFallbackDelay 後に最終状態へ復旧（#250）
 *
 * cancel 後に古い animation callback / timer が到着しても次の open へ影響させない。
 *
 * 呼び出し側の約束（#753）: open の切り替えで呼ぶ cancel / onOpen（と、その前の
 * 入場前の値への巻き戻し）は useLayoutEffect で行う。react-native-web の Modal は
 * visible が true になった commit の中で、子の useEffect から onShow を呼ぶ。React は
 * 子の effect を親より先に実行するため、useEffect だと onShow で始めた入口アニメーションを
 * open 処理が止め、Web では showFallbackDelay が切れるまで不可視のまま残って最後に一気に出る。
 * layout effect は commit の中で全ての useEffect より先に走るので「open 処理 → onShow」の
 * 順になる。iOS / Android の onShow は表示完了後に非同期で届くため、順序は従来どおり。
 */
export function createRevealLifecycle({
  animationFallbackDelay,
  showFallbackDelay,
}: RevealLifecycleDelays) {
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let revealedWithoutShow = false
  // この open の入場が終わった（最終状態に着いた）ときに 1 回だけ呼ぶ（issue #1094）。
  // 引数は onShow が届いていたか（保険で最終状態に置いたときは false）
  let settled: ((shown: boolean) => void) | null = null

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  /** 世代を進めて、古い animation callback / timer を無効にする（この open の settled は残す） */
  const bump = () => {
    generation += 1
    revealedWithoutShow = false
    clearTimer()
  }

  /** open の切り替え・unmount で呼ぶ。この open の settled も捨てる */
  const cancel = () => {
    bump()
    settled = null
  }

  const notifySettled = (shown: boolean) => {
    const notify = settled
    settled = null
    notify?.(shown)
  }

  const arm = (delay: number, run: () => void) => {
    const currentGeneration = generation
    timer = setTimeout(() => {
      if (generation !== currentGeneration) return
      timer = null
      run()
    }, delay)
  }

  /**
   * open を検知した時点で呼ぶ。onShow が届かない環境のための保険。
   * onSettled は、この open の入場が終わったとき（アニメーションの完了・中断・保険）に 1 回だけ呼ぶ。
   * 終わる前に cancel（閉じた・外した）したら呼ばない。
   */
  const onOpen = (revealAtFinalState: () => void, onSettled?: (shown: boolean) => void) => {
    cancel()
    settled = onSettled ?? null
    arm(showFallbackDelay, () => {
      revealedWithoutShow = true
      revealAtFinalState()
      notifySettled(false)
    })
  }

  const onModalShow = (
    startAnimation: StartAnimation,
    revealAtFinalState: () => void,
  ) => {
    // 保険が先に発火して既に最終状態なら、巻き戻して再生し直さない。
    if (revealedWithoutShow) {
      clearTimer()
      return
    }
    bump()
    const currentGeneration = generation
    arm(animationFallbackDelay, () => {
      revealAtFinalState()
      notifySettled(true)
    })

    startAnimation((finished) => {
      if (generation !== currentGeneration) return
      clearTimer()
      if (!finished) revealAtFinalState()
      notifySettled(true)
    })
  }

  return { cancel, onOpen, onModalShow }
}

/**
 * Modal のライフサイクルには依存しないが、途中で落ちると要素が不可視のまま残る
 * 単発アニメーション（emoji のバウンス等）用の保険。
 * 戻り値を cleanup で呼ぶと保険ごと解除する。
 */
export function startAnimationWithFallback(
  fallbackDelay: number,
  startAnimation: StartAnimation,
  revealAtFinalState: () => void,
): () => void {
  let cancelled = false
  let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
    timer = null
    if (!cancelled) revealAtFinalState()
  }, fallbackDelay)

  const clear = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
  }

  startAnimation((finished) => {
    clear()
    if (!cancelled && !finished) revealAtFinalState()
  })

  return () => {
    cancelled = true
    clear()
  }
}
