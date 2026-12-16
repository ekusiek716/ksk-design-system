import * as React from "react"

/** これ未満の動きはドラッグではなくクリックとして扱う（px） */
const DRAG_THRESHOLD_PX = 5

/**
 * ドラッグの起点にしない要素。入力欄・ボタン・リンクなど、そこでの押下は本来の操作に使う。
 * 利用側が個別に外したい要素には `data-no-drag-scroll` を付ける。
 */
const INTERACTIVE_SELECTOR = [
  "input",
  "textarea",
  "select",
  "button",
  "a[href]",
  "label",
  "summary",
  "[contenteditable]:not([contenteditable='false'])",
  "[role='button']",
  "[role='link']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='switch']",
  "[role='slider']",
  "[role='menuitem']",
  "[role='tab']",
  "[role='textbox']",
  "[role='combobox']",
  "[role='option']",
  "[data-no-drag-scroll]",
].join(",")

interface UseDragScrollOptions {
  /** true のとき何もしない（ドラッグ送りを止める）。既定 false（呼び出し側が opt-in の prop で切り替える） */
  disabled?: boolean
  /** ドラッグとみなす最小の動き（px）。既定 5。これ未満の動きはクリックのまま */
  threshold?: number
}

/**
 * 横にはみ出す領域（表・横長の一覧）を、マウスのドラッグで横へ送れるようにするフック。
 *
 * スクロール要素そのもの（`overflow-x: auto` を持つ要素）を渡す。callback ref で受けた state を渡す
 * （`useState<HTMLElement | null>`）。
 *
 * 守っていること:
 * - **マウスだけ**（`pointerType === "mouse"`・主ボタン）。タッチ・ペンは端末のスクロールに任せる。
 * - **5px 未満の動きはクリック**。動きが閾値を超えたときだけドラッグを始める。
 * - **ドラッグの直後のクリックだけ無効**にする（ボタン・リンク・行クリックの誤発火を防ぐ）。無効化は
 *   次の押下の時点で必ず戻すので、ドラッグ後にクリックが起きない場合（要素の外で離したとき）も
 *   次のクリックまで残らない。
 * - **入力欄・ボタン・リンクの上では始めない**（文字の選択・クリックを邪魔しない）。
 * - **portal 経由で伝わったイベントは無視**する。リスナーはスクロール要素そのものに張る（React の
 *   合成イベントではない）ので、DOM の外にある Dialog・Dropdown 等（portal）の中の操作は届かない。
 *   念のため、イベントの対象がスクロール要素の中にあることも確かめる。
 * - ドラッグ中は文字の選択（領域の外へ出たときを含む）を止め、画像・リンクのネイティブのドラッグも止める。
 * - キーボード（Enter / Space）由来の click（`detail === 0`）は、ドラッグの直後でも無効にしない。
 *
 * 横にはみ出していない（スクロールできない）ときは何もしない。
 */
function useDragScroll(node: HTMLElement | null, options: UseDragScrollOptions = {}): void {
  const { disabled = false, threshold = DRAG_THRESHOLD_PX } = options

  React.useEffect(() => {
    if (disabled || !node) return
    const element = node
    const doc = element.ownerDocument
    const view = doc.defaultView
    if (!view) return

    let pointerId: number | null = null
    let startX = 0
    let startScrollLeft = 0
    let dragging = false
    // ドラッグの直後に発火するクリックを 1 回だけ握りつぶすための印。次の押下で必ず false に戻す。
    let suppressNextClick = false
    let previousUserSelect = ""
    const preventSelect = (event: Event) => event.preventDefault()

    const endDrag = () => {
      if (pointerId === null) return
      view.removeEventListener("pointermove", handlePointerMove)
      view.removeEventListener("pointerup", handlePointerEnd)
      view.removeEventListener("pointercancel", handlePointerEnd)
      view.removeEventListener("blur", endDrag)
      if (dragging) {
        element.style.userSelect = previousUserSelect
        element.removeAttribute("data-dragging")
        doc.removeEventListener("selectstart", preventSelect)
        // 離した位置で click が発火するのは同じ要素の中で離したときだけ。発火しなければ次の押下で戻る。
        suppressNextClick = true
      }
      pointerId = null
      dragging = false
    }

    function handlePointerMove(event: PointerEvent) {
      if (event.pointerId !== pointerId) return
      // ウィンドウの外・別のウィンドウで離されて pointerup を受け取れなかったとき、押されていない
      // マウスの動きに表が付いてこないよう、主ボタンが離れていたらここで終える。
      if ((event.buttons & 1) === 0) {
        endDrag()
        return
      }
      const dx = event.clientX - startX
      if (!dragging) {
        if (Math.abs(dx) < threshold) return
        dragging = true
        previousUserSelect = element.style.userSelect
        element.style.userSelect = "none"
        element.setAttribute("data-dragging", "true")
        // すでに選択されている文字があれば解除し、ポインタが領域の外へ出ても選択が始まらないようにする
        doc.getSelection()?.removeAllRanges()
        doc.addEventListener("selectstart", preventSelect)
      }
      element.scrollLeft = startScrollLeft - dx
    }

    function handlePointerEnd(event: PointerEvent) {
      if (event.pointerId !== pointerId) return
      endDrag()
    }

    const handlePointerDown = (event: PointerEvent) => {
      // 押した時点で、前のドラッグが残した「次のクリックを無効にする」を必ず戻す。
      suppressNextClick = false
      if (event.pointerType !== "mouse" || event.button !== 0) return
      const target = event.target
      // portal 経由（DOM 上はこの要素の外）で届いたイベントは対象外。
      if (!(target instanceof Element) || !element.contains(target)) return
      if (target.closest(INTERACTIVE_SELECTOR)) return
      // 横にはみ出していないなら何もしない
      if (element.scrollWidth <= element.clientWidth) return
      endDrag()
      pointerId = event.pointerId
      startX = event.clientX
      startScrollLeft = element.scrollLeft
      dragging = false
      view.addEventListener("pointermove", handlePointerMove)
      view.addEventListener("pointerup", handlePointerEnd)
      view.addEventListener("pointercancel", handlePointerEnd)
      // ウィンドウがフォーカスを失った（別アプリへの切り替えなど）ときも終える
      view.addEventListener("blur", endDrag)
    }

    // キャプチャ段階で止める（子の onClick に届く前）。ドラッグの直後の 1 回だけ。
    const handleClickCapture = (event: MouseEvent) => {
      // detail === 0 はキーボード（Enter / Space）やスクリーンリーダー由来の click。ドラッグの直後でも握りつぶさない
      if (!suppressNextClick || event.detail === 0) return
      suppressNextClick = false
      event.preventDefault()
      event.stopPropagation()
    }

    // 画像・リンクのネイティブのドラッグ（ゴースト画像）が始まると pointer イベントが途切れるので止める。
    const handleDragStart = (event: DragEvent) => {
      if (pointerId !== null) event.preventDefault()
    }

    element.addEventListener("pointerdown", handlePointerDown)
    element.addEventListener("click", handleClickCapture, true)
    element.addEventListener("dragstart", handleDragStart)
    return () => {
      element.removeEventListener("pointerdown", handlePointerDown)
      element.removeEventListener("click", handleClickCapture, true)
      element.removeEventListener("dragstart", handleDragStart)
      endDrag()
      element.removeAttribute("data-dragging")
    }
  }, [node, disabled, threshold])
}

export { useDragScroll, DRAG_THRESHOLD_PX }
export type { UseDragScrollOptions }
