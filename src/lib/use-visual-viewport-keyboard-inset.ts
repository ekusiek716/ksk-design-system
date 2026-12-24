import * as React from "react"

export interface VisualViewportKeyboardState {
  keyboardInset: number
  visibleHeight: number | null
  isKeyboardOpen: boolean
}

const CLOSED_STATE: VisualViewportKeyboardState = { keyboardInset: 0, visibleHeight: null, isKeyboardOpen: false }

/** 数でない・0 以下の倍率は 1（拡大なし）として扱う */
function usableViewportScale(scale: number | undefined): number {
  return scale != null && Number.isFinite(scale) && scale > 0 ? scale : 1
}

/**
 * ズームを打ち消したソフトキーボード高さ（レイアウト px / issue #487・#1006）。
 *
 * `visualViewport.height` はソフトキーボードでもピンチズームでも縮む。Chromium（Android の Chrome）は
 * 拡大しても `innerHeight` を変えないので、`innerHeight - height - offsetTop` だけを見ると、拡大で
 * 見えなくなった分をキーボードと取り違える（#1006: 2 倍の拡大で 222px のキーボードと判定し、下シートが
 * 跳ね上がり、behavior="hide" のフッターが消えていた）。倍率 s でズーム中の可視高さは
 * 「(レイアウト高 - キーボード高) / s」なので、CSS px で返ってくる `height` / `offsetTop` を s 倍して
 * レイアウト px へ戻せば、キーボード分だけを取り出せる:
 *
 *   kb = layoutHeight - (visualHeight + visualOffsetTop) * scale
 *
 * ズームだけなら kb ≈ 0（負は 0）、等倍なら従来式と一致し、「ズームしたまま入力欄にフォーカスして
 * キーボードが出た」場合もキーボード分だけが残る。scale で分岐するゲートだと後者を丸ごと落として
 * しまう（#487 の Codex レビュー指摘）。
 *
 * 端数は 1px 未満を 0 とみなす（倍率のゆらぎ・アドレスバーの伸縮で微小値が出続けるため）。
 * Sheet（`computeVisualViewportInset`）・ResponsiveOverlayFrame（`resolveOverlayKeyboardInset`）・
 * 下の hook の 3 か所がこの式を共有する。
 */
function resolveViewportKeyboardInset(
  layoutHeight: number,
  visualHeight: number,
  visualOffsetTop: number,
  scale = 1
): number {
  const inset = layoutHeight - (visualHeight + visualOffsetTop) * usableViewportScale(scale)
  return inset < 1 ? 0 : inset
}

/**
 * @param scale `visualViewport.scale`（省略時 1）。キーボードの高さはズームを打ち消して求め
 *   （{@link resolveViewportKeyboardInset}）、`visibleHeight` は「キーボードの上に見えている高さ」を
 *   拡大していないときの px に戻した値（`visualHeight * scale`）にする。等倍なら従来どおり `visualHeight`。
 *   拡大中の CSS px の値をそのまま上限に使うと、拡大した倍率の分だけシートが縮むため（#1006）。
 */
function computeVisualViewportKeyboardState(
  layoutHeight: number,
  visualHeight: number,
  visualOffsetTop: number,
  scale = 1
): VisualViewportKeyboardState {
  const keyboardInset = resolveViewportKeyboardInset(layoutHeight, visualHeight, visualOffsetTop, scale)
  if (keyboardInset <= 0) {
    return { keyboardInset: 0, visibleHeight: null, isKeyboardOpen: false }
  }
  return { keyboardInset, visibleHeight: visualHeight * usableViewportScale(scale), isKeyboardOpen: true }
}

/**
 * @param enabled false の間は購読しない（常に閉じた状態を返す）。既定 true（従来どおり）。
 *   MobileAppShell viewport="fixed" のように、条件付きでだけ追従したい部品向け（issue #715）
 */
function useVisualViewportKeyboardInset(enabled = true): VisualViewportKeyboardState {
  const [state, setState] = React.useState<VisualViewportKeyboardState>({
    keyboardInset: 0,
    visibleHeight: null,
    isKeyboardOpen: false,
  })

  React.useEffect(() => {
    if (typeof window === "undefined") return
    if (!enabled) return
    const viewport = window.visualViewport

    const update = () => {
      const rootKeyboardOpen =
        document.documentElement.hasAttribute("data-kb-open") ||
        document.body?.hasAttribute("data-kb-open") === true

      if (!viewport) {
        setState({
          keyboardInset: 0,
          visibleHeight: null,
          isKeyboardOpen: rootKeyboardOpen,
        })
        return
      }

      const nextState = computeVisualViewportKeyboardState(
        window.innerHeight,
        viewport.height,
        viewport.offsetTop,
        viewport.scale ?? 1
      )

      setState(
        rootKeyboardOpen && !nextState.isKeyboardOpen
          ? { ...nextState, isKeyboardOpen: true }
          : nextState
      )
    }

    update()
    viewport?.addEventListener("resize", update)
    viewport?.addEventListener("scroll", update)
    const observer = typeof MutationObserver !== "undefined"
      ? new MutationObserver(update)
      : null
    observer?.observe(document.documentElement, { attributes: true, attributeFilter: ["data-kb-open"] })
    if (document.body) {
      observer?.observe(document.body, { attributes: true, attributeFilter: ["data-kb-open"] })
    }
    return () => {
      viewport?.removeEventListener("resize", update)
      viewport?.removeEventListener("scroll", update)
      observer?.disconnect()
    }
  }, [enabled])

  // 無効の間は購読していないので、最後に見た値ではなく常に「閉じている」を返す
  return enabled ? state : CLOSED_STATE
}

export { computeVisualViewportKeyboardState, resolveViewportKeyboardInset, useVisualViewportKeyboardInset }
