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
 * visualViewport の値から、ソフトキーボードの状態を求める（Sheet の `computeVisualViewportInset` と共有）。
 *
 * - `keyboardInset`: 下端に固定した要素を、見えている所の下端（= キーボードの上端）まで持ち上げる量
 *   （CSS px）。`innerHeight - height - offsetTop`。1px 未満は 0（アドレスバーの伸縮などの揺れ）。
 * - `visibleHeight`: 見えている所の高さ（`height`）。持ち上げるときだけ返す（高さの上限に使う）。
 *   キーボードがあっても持ち上げる量が 0（見えている所の下端がレイアウトの下端と重なっている。
 *   拡大したまま一番下までパンしたときなど）なら null。この形では下端に付いたシートの下側がそのまま
 *   見えている所に入り、MobileAppShell の「上端から見えている高さまで縮める」は見えている所とずれる
 *   （見えている所はレイアウトの下側にある）ので、上限を付けない方が合う。拡大していないときも従来から同じ。
 * - `isKeyboardOpen`: キーボードが出ているか。
 *
 * #1006: `visualViewport.height` はキーボードでもピンチズームでも縮む。Chromium（Android の Chrome）は
 * 拡大しても `innerHeight` を変えないので、持ち上げる量だけで有無を決めると、拡大で見えなくなった分を
 * キーボードと取り違えていた（2 倍の拡大で 222px と判定し、下シートが跳ね上がり、behavior="hide" の
 * フッターが消えていた）。そこで拡大中（`scale` > 1）だけ、有無を倍率を打ち消したキーボードの高さ
 * 「`innerHeight - height * scale`」で決める（倍率 s のときの見えている高さは
 * 「(innerHeight - キーボード) / s」なので、拡大だけなら 0 になる）。この値は `offsetTop` を含まないので、
 * 拡大したままキーボードを出して画面を動かして（パンして）も、有無は変わらない。判定の下限は
 * 見えている所の 1px（= レイアウトの `scale` px）。`height` の端数の揺れが倍率の分だけ大きく効くため。
 * 持ち上げる量と高さの上限は拡大中も同じ式のまま（見えている所の下端・高さに合わせるので、
 * 拡大したままのキーボードでもシートがキーボードの裏に潜らない）。
 *
 * 拡大していない（`scale` が 1 以下・数でない・省略）ときは、従来とまったく同じ値を返す。
 * ResponsiveOverlayFrame はこの関数ではなく、自前の `resolveOverlayKeyboardInset` を使う（今回は変えていない）。
 */
function computeVisualViewportKeyboardState(
  layoutHeight: number,
  visualHeight: number,
  visualOffsetTop: number,
  scale = 1
): VisualViewportKeyboardState {
  const rawLift = layoutHeight - visualHeight - visualOffsetTop
  const keyboardInset = rawLift < 1 ? 0 : rawLift
  const usableScale = usableViewportScale(scale)
  const isKeyboardOpen =
    usableScale > 1 ? layoutHeight - visualHeight * usableScale >= usableScale : keyboardInset > 0
  if (!isKeyboardOpen) return CLOSED_STATE
  return { keyboardInset, visibleHeight: keyboardInset > 0 ? visualHeight : null, isKeyboardOpen: true }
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

export { computeVisualViewportKeyboardState, useVisualViewportKeyboardInset }
