import * as React from "react"
import { ArrowLeft2, ArrowRight2 } from "iconsax-reactjs"
import { Button } from "@/components/ui/button"
import { useComposedRef } from "@/lib/compose-ref"
import { measureScrollEdges } from "@/lib/use-scroll-edges"
import { prefersReducedMotion } from "@/lib/use-spring-driver"
import { cn } from "@/lib/utils"
import { useKskLabels } from "../ui/ksk-labels"

type ScrollRowSnap = "proximity" | "mandatory" | "none"
type ScrollRowGutter = "none" | "tight" | "default" | "fluid"
type ScrollRowGap = "sm" | "md" | "lg"

interface ScrollRowBaseProps
  extends Omit<React.ComponentProps<"ul">, "aria-label" | "aria-labelledby"> {
  /** `ScrollRowItem` を並べる。 */
  children?: React.ReactNode
  /**
   * ルート（列と送りボタンを包む要素）の class。余白・幅・表示の出し分けなど置き場所の指定に使う。
   * ルートは送りボタンの位置の基準なので `static` にしない。
   */
  className?: string
  /** ルートの style。 */
  style?: React.CSSProperties
  /**
   * 列（`ul`）の class。`gutter` の語彙に無い余白を `px-*` と `scroll-px-*` の同じ値の組で渡すときに使う。
   * 置き場所の指定（margin・幅）は `className` に渡す（こちらに付けると送りボタンの位置がずれる）。
   */
  contentClassName?: string
  /**
   * 全カードの幅（CSS の長さ。数値は px）。`"46%"` なら 2 枚と 3 枚目の端が見える。
   * `%` は左右の余白（gutter）を除いた幅に対する割合。1 枚だけ変えるときは `ScrollRowItem` の
   * `className`（`w-[60%]` 等）が優先される。省略時は中身の幅。
   */
  itemWidth?: number | string
  /**
   * 列の左右の余白。`Container` / `ChipFilterBar` と同じ語彙（`none` = 0 / `tight` = 16px / `default` = 24px /
   * `fluid` = 画面幅で 16〜28px。`--Container-Gutter-Fluid`）。スナップの止まる位置も同じだけ内側になる。
   * 語彙に無い余白は `contentClassName` に `px-*` と `scroll-px-*` を同じ値で渡す。
   *
   * `none` は親が余白を持つとき用。列の左右の端で切れるため、端のカードのフォーカスリングも左右が欠ける。
   * カードにフォーカスできる要素があるなら、リングをカードの内側に描く（`ring-inset`）か、`contentClassName` に
   * `px-1 scroll-px-1` を渡してリングの分の余白を取る。
   * @default "tight"
   */
  gutter?: ScrollRowGutter
  /**
   * カードの間隔（`sm` = 8px / `md` = 12px / `lg` = 16px）。
   * @default "md"
   */
  gap?: ScrollRowGap
  /**
   * 送った後にカードの左端へ吸い付く強さ。`proximity` = 近いときだけ / `mandatory` = 必ず / `none` = 吸い付かない。
   * @default "proximity"
   */
  snap?: ScrollRowSnap
  /**
   * 「前へ」「次へ」ボタンを出す。マウス等（`hover: hover`）の端末で、その方向に送れるときだけ見える。
   * @default true
   */
  showArrows?: boolean
  /** 「前へ」ボタンの aria-label。省略時は KskLabelsProvider の `carouselPrevious`（Provider 無しは "前へ"） */
  previousLabel?: string
  /** 「次へ」ボタンの aria-label。省略時は KskLabelsProvider の `carouselNext`（Provider 無しは "次へ"） */
  nextLabel?: string
}

/** 読み上げ名は必須。見出しがあれば `aria-labelledby` にその id、無ければ `aria-label` を渡す。 */
type ScrollRowProps = ScrollRowBaseProps &
  (
    | { "aria-labelledby": string; "aria-label"?: string }
    | { "aria-label": string; "aria-labelledby"?: string }
  )

type ScrollRowItemProps = React.ComponentProps<"li">

// padding と scroll-padding は必ず同じ値の組にする（スナップしたカードが余白の内側で止まる）。
const GUTTER_CLASS: Record<ScrollRowGutter, string> = {
  none: "",
  tight: "px-4 scroll-px-4",
  default: "px-6 scroll-px-6",
  fluid:
    "px-[var(--Container-Gutter-Fluid,clamp(1rem,4vw,1.75rem))] scroll-px-[var(--Container-Gutter-Fluid,clamp(1rem,4vw,1.75rem))]",
}

const GAP_CLASS: Record<ScrollRowGap, string> = {
  sm: "gap-2",
  md: "gap-3",
  lg: "gap-4",
}

const SNAP_CLASS: Record<ScrollRowSnap, string> = {
  proximity: "snap-x snap-proximity",
  mandatory: "snap-x snap-mandatory",
  none: "snap-none",
}

const FOCUSABLE_SELECTOR =
  "a[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [tabindex]"
// tabindex の無い編集領域は Tab で止まれるのに、tabIndex プロパティは -1 を返す
const EDITABLE_SELECTOR = '[contenteditable]:not([contenteditable="false" i]):not([tabindex])'

/** Tab で止まれる要素か。display: none・visibility: hidden・inert の中・無効の要素は数えない。 */
function isTabStop(element: HTMLElement): boolean {
  return (
    (element.tabIndex >= 0 || element.matches(EDITABLE_SELECTOR)) &&
    !element.matches(":disabled") &&
    !element.closest("[inert]") &&
    // checkVisibility の無い環境では見えている扱い
    (element.checkVisibility?.({ visibilityProperty: true }) ?? true)
  )
}

/** root の中で、Tab の順で最初に止まる要素。 */
function firstTabStop(root: Element): HTMLElement | null {
  return (
    Array.from(root.querySelectorAll<HTMLElement>(`${FOCUSABLE_SELECTOR}, ${EDITABLE_SELECTOR}`)).find(isTabStop) ??
    null
  )
}

/** カードの中に Tab で止まれる要素があるか（あれば列自身を Tab の順に足さない）。 */
function hasTabStop(node: HTMLElement): boolean {
  return firstTabStop(node) !== null
}

/**
 * Home / End を横取りしない要素。文字の中のカーソル移動・値の増減に使う入力欄と、先頭 / 末尾の項目へ
 * 移るのに使う複合部品（タブ・リストボックス・メニュー等。WAI-ARIA の決まり）。
 * 文字列のまま書く（トップレベルで .join() を呼ぶと、この部品を使わない import にも残り、tree-shaking で消えない）。
 */
const KEY_OWNER_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false" i]), ' +
  '[role="textbox"], [role="searchbox"], [role="combobox"], [role="spinbutton"], [role="slider"], ' +
  '[role="tablist"], [role="listbox"], [role="menu"], [role="menubar"], [role="radiogroup"], ' +
  '[role="toolbar"], [role="tree"], [role="treegrid"], [role="grid"]'

/** キーボード由来のフォーカス（:focus-visible）か。擬似クラスを知らない古いブラウザでは true とみなす。 */
function isKeyboardFocus(element: Element): boolean {
  try {
    return element.matches(":focus-visible")
  } catch {
    return true
  }
}

/** 列の見えている範囲（左右の余白 = scroll-padding を除く）の左右の端（画面の座標）。 */
function visibleRange(row: HTMLElement) {
  const style = getComputedStyle(row)
  const left = row.getBoundingClientRect().left + row.clientLeft
  return {
    start: left + (parseFloat(style.scrollPaddingLeft) || 0),
    end: left + row.clientWidth - (parseFloat(style.scrollPaddingRight) || 0),
  }
}

/** 要素が列の見えている範囲に収まっているか（小数の丸めの誤差は許す）。 */
function isFullyVisible(row: HTMLElement, element: Element): boolean {
  const { start, end } = visibleRange(row)
  const rect = element.getBoundingClientRect()
  return rect.left >= start - TOLERANCE_PX && rect.right <= end + TOLERANCE_PX
}

/** 要素の幅が、列の見えている範囲の幅に収まるか。 */
function fitsInView(row: HTMLElement, element: Element): boolean {
  const { start, end } = visibleRange(row)
  return element.getBoundingClientRect().width <= end - start + TOLERANCE_PX
}

function isRtl(row: HTMLElement): boolean {
  return getComputedStyle(row).direction === "rtl"
}

// 隠れている側は読み進める向きで持つ（LTR は左 = 前・右 = 次、RTL は右 = 前・左 = 次）
const HIDDEN_PREVIOUS = 1
const HIDDEN_NEXT = 2
const NEEDS_TAB_STOP = 4

/**
 * 列の状態（左右に隠れたカードがあるか・列自身に Tab の停止が要るか）を読む store。
 *
 * 端の測り方は useScrollEdges（DataTable）と同じ measureScrollEdges。あちらは購読した時点の子だけを
 * 観測するため、カードが後から増減する列では MutationObserver で観測対象を更新する。
 */
function createRowStore(node: HTMLElement | null) {
  // 全カードの中を探すので、スクロールのたびには調べず、中身か大きさが変わったときだけ調べ直す。
  let tabStop: boolean | undefined

  return {
    subscribe(notify: () => void) {
      if (!node) return () => {}
      const refresh = () => {
        tabStop = undefined
        notify()
      }
      tabStop = undefined
      // hover の間だけ見えるボタンを「止まれる」と数えたままにしないよう、ポインタが離れたら調べ直す。
      // visibility に transition があると離れた直後はまだ見えているので、その終わりでも調べ直す
      const onTransitionEnd = (event: TransitionEvent) => {
        if (event.propertyName === "visibility") refresh()
      }
      node.addEventListener("scroll", notify, { passive: true })
      node.addEventListener("pointerleave", refresh)
      node.addEventListener("transitionend", onTransitionEnd)
      const resize = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(refresh)
      const observeSizes = () => {
        resize?.disconnect()
        resize?.observe(node)
        for (const child of Array.from(node.children)) resize?.observe(child)
      }
      observeSizes()
      const mutation = new MutationObserver((records) => {
        if (records.some((record) => record.type === "childList" && record.target === node)) observeSizes()
        refresh()
      })
      mutation.observe(node, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["href", "disabled", "tabindex", "contenteditable", "hidden", "inert", "class", "style"],
      })
      return () => {
        node.removeEventListener("scroll", notify)
        node.removeEventListener("pointerleave", refresh)
        node.removeEventListener("transitionend", onTransitionEnd)
        resize?.disconnect()
        mutation.disconnect()
      }
    },
    // 数値で返し、値が変わらないスクロールでは再描画しない。
    getSnapshot() {
      if (!node) return 0
      const edges = measureScrollEdges(node)
      if (!edges.left && !edges.right) return 0
      tabStop ??= hasTabStop(node)
      const rtl = isRtl(node)
      const hiddenPrevious = rtl ? edges.right : edges.left
      const hiddenNext = rtl ? edges.left : edges.right
      return (hiddenPrevious ? HIDDEN_PREVIOUS : 0) | (hiddenNext ? HIDDEN_NEXT : 0) | (tabStop ? 0 : NEEDS_TAB_STOP)
    },
  }
}

const getServerSnapshot = () => 0

/** 列の状態。サーバー描画では全て false。 */
function useRowState(node: HTMLElement | null) {
  const store = React.useMemo(() => createRowStore(node), [node])
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot)
  return {
    canScrollPrevious: (state & HIDDEN_PREVIOUS) !== 0,
    canScrollNext: (state & HIDDEN_NEXT) !== 0,
    needsTabStop: (state & NEEDS_TAB_STOP) !== 0,
  }
}

/** 全体が見えているかの判定で許す誤差（小数の位置の丸め） */
const TOLERANCE_PX = 1

/**
 * 送りボタンの行き先（scrollLeft）。カードの先頭＝スナップ位置にそろえるので、どの `snap` でも同じ位置に止まり、
 * 端で切れていたカードを全体を見せないまま通り過ぎない。
 *
 * 位置は読み始めの端（LTR は左・RTL は右）からの距離で計算し、最後に scrollLeft へ戻す
 * （scrollLeft は LTR では 0 → 最大、RTL では 0 → −最大）。
 *
 * - 次へ: 読み進める側の端が切れている（または隠れている）最初のカードを先頭へ。
 * - 前へ: 読み始めの側で切れている（または隠れている）いちばん後ろのカードが全体表示のまま入る、最も前のカードを先頭へ。
 * - 表示幅より広いカードは、中身を飛ばさないよう表示幅ずつ、カードの端を越えない範囲で送る。
 */
function getScrollTarget(row: HTMLElement, direction: "previous" | "next"): number {
  const style = getComputedStyle(row)
  const rtl = style.direction === "rtl"
  const startInset = parseFloat(rtl ? style.scrollPaddingRight : style.scrollPaddingLeft) || 0
  const endInset = parseFloat(rtl ? style.scrollPaddingLeft : style.scrollPaddingRight) || 0
  // LTR は scrollLeft そのまま（元の式と同じ値）、RTL は符号を反転して読み始めからの距離にする
  const current = rtl ? -row.scrollLeft : row.scrollLeft
  const view = row.clientWidth
  const page = Math.max(view - startInset - endInset, 1)
  const viewLeft = row.getBoundingClientRect().left + row.clientLeft
  const viewRight = viewLeft + view
  const toScrollLeft = (distance: number) => (rtl ? -distance : distance)
  // 表示範囲の読み始めの端を 0 とした、各カードの前後の位置。display: none のカードは位置が全て 0 で返り、
  // 列の外で切れているように見えてしまうので除く
  const cards = Array.from(row.children)
    .filter((child) => child.getClientRects().length > 0)
    .map((child) => {
      const rect = child.getBoundingClientRect()
      return rtl
        ? { left: viewRight - rect.right, right: viewRight - rect.left }
        : { left: rect.left - viewLeft, right: rect.right - viewLeft }
    })
  const alignStart = (card: { left: number }) => current + card.left - startInset
  const alignEnd = (card: { right: number }) => current + card.right - (view - endInset)

  if (direction === "next") {
    const target = cards.find((card) => card.right > view + TOLERANCE_PX)
    if (!target) return toScrollLeft(row.scrollWidth - view)
    const start = alignStart(target)
    if (start > current + TOLERANCE_PX) return toScrollLeft(start)
    return toScrollLeft(Math.min(current + page, alignEnd(target)))
  }

  const cut = cards.filter((card) => card.left < -TOLERANCE_PX)
  const target = cut[cut.length - 1]
  if (!target) return 0
  const first = cut.find((card) => target.right - card.left + startInset <= view + TOLERANCE_PX)
  if (first) return toScrollLeft(alignStart(first))
  return toScrollLeft(Math.max(alignStart(target), Math.min(current - page, alignEnd(target))))
}

/** 端まで送る（Home / End）。 */
function scrollToEdge(row: HTMLElement, edge: "start" | "end") {
  const max = row.scrollWidth - row.clientWidth
  const distance = edge === "end" ? max : 0
  row.scrollTo({
    left: isRtl(row) ? -distance : distance,
    behavior: prefersReducedMotion() ? "auto" : "smooth",
  })
}

interface ScrollRowArrowProps {
  row: HTMLElement | null
  direction: "previous" | "next"
  label?: string
}

function ScrollRowArrow({ row, direction, label }: ScrollRowArrowProps) {
  const labels = useKskLabels()
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const previous = direction === "previous"
  const Icon = previous ? ArrowLeft2 : ArrowRight2

  // 端に着いてこのボタンが消えるとき、フォーカスが body に落ちないよう列の中へ移す。
  // 移し先は見えている先頭のカードの中の最初に止まる要素（無ければ列）。列へ移すと、次の Tab で 1 枚目の
  // カードへ進み、列が先頭まで戻ってしまう。
  // layout effect の後始末は要素が DOM から外れる前に走るので、まだフォーカスの位置が分かる。
  React.useLayoutEffect(() => {
    const button = buttonRef.current
    return () => {
      if (!button || !row || !row.isConnected || document.activeElement !== button) return
      for (const card of Array.from(row.children)) {
        if (card.getClientRects().length === 0 || !isFullyVisible(row, card)) continue
        const target = firstTabStop(card)
        if (target) {
          target.focus({ preventScroll: true })
          return
        }
      }
      row.focus({ preventScroll: true })
    }
  }, [row])

  return (
    <Button
      ref={buttonRef}
      variant="tertiary"
      size="icon-sm"
      aria-label={label ?? (previous ? labels.carouselPrevious : labels.carouselNext)}
      onClick={() => {
        if (!row) return
        row.scrollTo({
          left: getScrollTarget(row, direction),
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        })
      }}
      className={cn(
        // ホバーの面はダークで半透明になり、下のカードが透けるので不透明な面に替える
        "absolute top-1/2 z-10 hidden -translate-y-1/2 shadow-[var(--shadow-md)] hover:bg-[var(--Surface-Secondary)] [@media(hover:hover)]:inline-flex",
        // 読み始めの側に「前へ」、読み進める側に「次へ」（RTL では左右が入れ替わる）
        previous ? "start-2" : "end-2",
      )}
    >
      {/* RTL では読み進める向きが左なので、矢印を左右反転する */}
      <Icon size={16} color="currentColor" aria-hidden="true" className="rtl:-scale-x-100" />
    </Button>
  )
}

/**
 * ScrollRow — 任意のカードを横 1 列に並べ、次のカードの端を見せながら送る列。
 *
 * 指・トラックパッドで自由に送れ、マウス等の端末では左右の端に「前へ」「次へ」が出る。
 * 1 枚ずつ見せて現在位置をドットで示すなら ContentCarousel、商品一覧なら ProductCarousel、
 * チップの列なら ChipFilterBar を使う。
 *
 * ```tsx
 * <h2 id="new-items">新着</h2>
 * <ScrollRow aria-labelledby="new-items" itemWidth="46%">
 *   {items.map((item) => (
 *     <ScrollRowItem key={item.id}><ThumbnailCard {...item} /></ScrollRowItem>
 *   ))}
 * </ScrollRow>
 * ```
 *
 * - `className` / `style` は列と送りボタンを包むルートに付く（余白・幅・`md:hidden` 等の置き場所の指定）。
 *   `contentClassName` と、`ref`・`id`・`aria-*`・`role`・`tabIndex`・イベントなど残りの属性は、送る要素の `ul` に付く。
 * - カードの中にボタンやリンクが無い列は、はみ出している間だけ列自身が Tab で止まり、矢印キーで送れる。
 *   ボタンやリンクがある列では Tab の停止を増やさない。
 *   hover したときだけ見えるボタン（`invisible group-hover:visible` 等）は「無い」と数え、列自身が Tab で止まる。
 * - 送りボタンはカード単位で送り、端で切れていたカードを飛ばさない。端に着いて消えるときにフォーカスがあれば、
 *   見えている先頭のカード（無ければ列）へ移す。
 * - Tab / Shift+Tab で一部しか見えていないカードへ進むと、そのカードが全部見える所まで送る（キーボードのときだけ。
 *   カードが列より広いときはフォーカスした要素を見せる）。
 * - Home / End: カードの中では先頭 / 末尾のカードへフォーカスを移し、列そのものでは端まで送る。入力欄・スライダー等の上では横取りしない。
 * - 右から左の文（`dir="rtl"`）では、「前へ」が右・「次へ」が左に出て、読み進める向き（左）へ送る。
 */
function ScrollRow({
  children,
  itemWidth,
  gutter = "tight",
  gap = "md",
  snap = "proximity",
  showArrows = true,
  previousLabel,
  nextLabel,
  className,
  style,
  contentClassName,
  tabIndex,
  onFocus,
  onKeyDown,
  ref,
  ...props
}: ScrollRowProps) {
  const [row, setRow] = React.useState<HTMLUListElement | null>(null)
  const composedRef = useComposedRef<HTMLUListElement>(setRow, ref)
  const { canScrollPrevious, canScrollNext, needsTabStop } = useRowState(row)
  const width = typeof itemWidth === "number" ? `${itemWidth}px` : (itemWidth ?? "auto")

  // Tab で一部しか見えていないカードへ進んだとき、そのカードが全部見える所まで送る。ブラウザ（Chrome）の
  // フォーカスの送りは一部でも見えている要素を送らないため、3 枚目（端だけ見えているカード）へ進むと約 2 割しか
  // 見えないまま止まっていた。ボタン・リンクをマウス・指で押したときは送らない（押している最中にカードが動くと、
  // 押したのと違うカードを押してしまう）。文字の入力欄はマウスで押しても :focus-visible になるので送る
  const handleFocus = (event: React.FocusEvent<HTMLUListElement>) => {
    onFocus?.(event)
    const list = event.currentTarget
    const target = event.target as Element
    if (target === list || !isKeyboardFocus(target)) return
    let card: Element | null = target
    while (card && card.parentElement !== list) card = card.parentElement
    if (!card) return
    // カードが見える幅より広いときは、カードの先頭へそろえるとフォーカスした要素が外へ出るので、その要素だけを見せる
    const reveal = fitsInView(list, card) ? card : target
    if (isFullyVisible(list, reveal)) return
    // スナップがあるときはカードの先頭（スナップの止まる位置）へそろえる。端へ寄せるだけ（nearest）だと、
    // mandatory では手前のカードの先頭へ引き戻され、また一部しか見えなくなる
    const snapping = reveal === card && getComputedStyle(list).scrollSnapType !== "none"
    reveal.scrollIntoView({ block: "nearest", inline: snapping ? "start" : "nearest" })
  }

  // Home / End: カードの中では先頭 / 末尾のカードへフォーカスを移す（カードの多い列を Tab を重ねずに抜けるため）。
  // 列そのものにフォーカスがあるときは端まで送る（ブラウザは横だけに送れる要素を Home / End で送らない）。
  // 入力欄・スライダーなど Home / End を自分で使う要素の上と、修飾キー付き・処理済みのキーは横取りしない
  const handleKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || (event.key !== "Home" && event.key !== "End")) return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const list = event.currentTarget
    const target = event.target as Element
    // カードから開いた Dialog・Popover など列の外（portal）のキーも React の伝播で届くので、列の中のキーだけを扱う
    if (!list.contains(target)) return
    const toEnd = event.key === "End"
    if (target === list) {
      event.preventDefault()
      scrollToEdge(list, toEnd ? "end" : "start")
      return
    }
    // 列そのものが複合部品の中に置かれていても Home / End を扱えるよう、列の中の持ち主だけを数える
    const owner = target.closest(KEY_OWNER_SELECTOR)
    if (owner && owner !== list && list.contains(owner)) return
    const cards = Array.from(list.children)
    if (toEnd) cards.reverse()
    for (const card of cards) {
      const stop = firstTabStop(card)
      if (!stop) continue
      event.preventDefault()
      // フォーカスの移動で見える所まで送られる（一部しか見えないときは上の handleFocus が送る）
      stop.focus()
      return
    }
  }

  return (
    <div data-slot="scroll-row" className={cn("relative min-w-0", className)} style={style}>
      {showArrows && canScrollPrevious && <ScrollRowArrow row={row} direction="previous" label={previousLabel} />}
      <ul
        // list-style: none のリストは Safari の VoiceOver がリストとして読まないので明示する
        role="list"
        {...props}
        ref={composedRef}
        data-slot="scroll-row-content"
        // -1 は、送りボタンが消えるときのフォーカスの移し先にするため（Tab の順には入らない）
        tabIndex={tabIndex ?? (needsTabStop ? 0 : -1)}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
        style={{ "--scroll-row-item-width": width } as React.CSSProperties}
        className={cn(
          // 上下の 4px は、カードのフォーカスリング（3px）が overflow で切れないための余白。外側の余白は負の margin で打ち消す
          // relative: カードの中の absolute の子（Spinner などの読み上げ用の隠し文字 sr-only）の基準をこの列にして、
          // 列のスクロールで切る。無いと基準が外のルートになり、後ろのカードの隠し文字の位置までページが横に広がる
          // （issue #1093。幅 390 で約 850px）。送りボタン（z-10）の基準はルートのままで、列の上に重なる
          "relative -my-1 flex list-none overflow-x-auto overscroll-x-contain py-1 scrollbar-hide",
          // フォーカス表示は内側の outline。box-shadow と違ってカードに覆われにくく、forced-colors でも描かれる
          "focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-[var(--Focus-High-Emphasis)]",
          GUTTER_CLASS[gutter],
          GAP_CLASS[gap],
          SNAP_CLASS[snap],
          contentClassName,
        )}
      >
        {children}
      </ul>
      {showArrows && canScrollNext && <ScrollRowArrow row={row} direction="next" label={nextLabel} />}
    </div>
  )
}

/**
 * ScrollRow の 1 枚。縮まない指定とスナップ位置を持つ。
 * 幅は `ScrollRow` の `itemWidth` か、この部品の `className`（`w-[46%]` 等・こちらが優先）で決める。
 */
function ScrollRowItem({ className, ...props }: ScrollRowItemProps) {
  return (
    <li
      {...props}
      data-slot="scroll-row-item"
      className={cn(
        "w-[var(--scroll-row-item-width,auto)] max-w-full shrink-0 snap-start",
        className,
      )}
    />
  )
}

export { ScrollRow, ScrollRowItem }
export type { ScrollRowProps, ScrollRowItemProps, ScrollRowSnap, ScrollRowGutter, ScrollRowGap }
