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

/**
 * カードの中に Tab で止まれる要素があるか（あれば列自身を Tab の順に足さない）。
 * display: none・visibility: hidden・inert の中の要素は数えない。
 */
function hasTabStop(node: HTMLElement): boolean {
  return Array.from(node.querySelectorAll<HTMLElement>(`${FOCUSABLE_SELECTOR}, ${EDITABLE_SELECTOR}`)).some(
    (element) =>
      (element.tabIndex >= 0 || element.matches(EDITABLE_SELECTOR)) &&
      !element.matches(":disabled") &&
      !element.closest("[inert]") &&
      // checkVisibility の無い環境では見えている扱い
      (element.checkVisibility?.({ visibilityProperty: true }) ?? true),
  )
}

const HIDDEN_LEFT = 1
const HIDDEN_RIGHT = 2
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
      return (edges.left ? HIDDEN_LEFT : 0) | (edges.right ? HIDDEN_RIGHT : 0) | (tabStop ? 0 : NEEDS_TAB_STOP)
    },
  }
}

const getServerSnapshot = () => 0

/** 列の状態。サーバー描画では全て false。 */
function useRowState(node: HTMLElement | null) {
  const store = React.useMemo(() => createRowStore(node), [node])
  const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot, getServerSnapshot)
  return {
    canScrollLeft: (state & HIDDEN_LEFT) !== 0,
    canScrollRight: (state & HIDDEN_RIGHT) !== 0,
    needsTabStop: (state & NEEDS_TAB_STOP) !== 0,
  }
}

/** 全体が見えているかの判定で許す誤差（小数の位置の丸め） */
const TOLERANCE_PX = 1

/**
 * 送りボタンの行き先（scrollLeft）。カードの先頭＝スナップ位置にそろえるので、どの `snap` でも同じ位置に止まり、
 * 端で切れていたカードを全体を見せないまま通り過ぎない。左から右に並ぶ列（LTR）が前提。
 *
 * - 次へ: 右端が切れている（または隠れている）最初のカードを先頭へ。
 * - 前へ: 左側で切れている（または隠れている）いちばん右のカードが全体表示のまま入る、最も左のカードを先頭へ。
 * - 表示幅より広いカードは、中身を飛ばさないよう表示幅ずつ、カードの端を越えない範囲で送る。
 */
function getScrollTarget(row: HTMLElement, direction: "previous" | "next"): number {
  const style = getComputedStyle(row)
  const startInset = parseFloat(style.scrollPaddingLeft) || 0
  const endInset = parseFloat(style.scrollPaddingRight) || 0
  const current = row.scrollLeft
  const view = row.clientWidth
  const page = Math.max(view - startInset - endInset, 1)
  const origin = row.getBoundingClientRect().left + row.clientLeft
  // 表示範囲の左端を 0 とした、各カードの左右の位置。display: none のカードは位置が全て 0 で返り、
  // 列の外で切れているように見えてしまうので除く
  const cards = Array.from(row.children)
    .filter((child) => child.getClientRects().length > 0)
    .map((child) => {
      const rect = child.getBoundingClientRect()
      return { left: rect.left - origin, right: rect.right - origin }
    })
  const alignStart = (card: { left: number }) => current + card.left - startInset
  const alignEnd = (card: { right: number }) => current + card.right - (view - endInset)

  if (direction === "next") {
    const target = cards.find((card) => card.right > view + TOLERANCE_PX)
    if (!target) return row.scrollWidth - view
    const start = alignStart(target)
    if (start > current + TOLERANCE_PX) return start
    return Math.min(current + page, alignEnd(target))
  }

  const cut = cards.filter((card) => card.left < -TOLERANCE_PX)
  const target = cut[cut.length - 1]
  if (!target) return 0
  const first = cut.find((card) => target.right - card.left + startInset <= view + TOLERANCE_PX)
  if (first) return alignStart(first)
  return Math.max(alignStart(target), Math.min(current - page, alignEnd(target)))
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

  // 端に着いてこのボタンが消えるとき、フォーカスが body に落ちないよう列へ移す。
  // layout effect の後始末は要素が DOM から外れる前に走るので、まだフォーカスの位置が分かる。
  React.useLayoutEffect(() => {
    const button = buttonRef.current
    return () => {
      if (button && document.activeElement === button) row?.focus({ preventScroll: true })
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
        previous ? "left-2" : "right-2",
      )}
    >
      <Icon size={16} color="currentColor" aria-hidden="true" />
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
 * - 送りボタンはカード単位で送り、端で切れていたカードを飛ばさない。LTR 前提（RTL は未対応）。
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
  ref,
  ...props
}: ScrollRowProps) {
  const [row, setRow] = React.useState<HTMLUListElement | null>(null)
  const composedRef = useComposedRef<HTMLUListElement>(setRow, ref)
  const { canScrollLeft, canScrollRight, needsTabStop } = useRowState(row)
  const width = typeof itemWidth === "number" ? `${itemWidth}px` : (itemWidth ?? "auto")

  return (
    <div data-slot="scroll-row" className={cn("relative min-w-0", className)} style={style}>
      {showArrows && canScrollLeft && <ScrollRowArrow row={row} direction="previous" label={previousLabel} />}
      <ul
        // list-style: none のリストは Safari の VoiceOver がリストとして読まないので明示する
        role="list"
        {...props}
        ref={composedRef}
        data-slot="scroll-row-content"
        // -1 は、送りボタンが消えるときのフォーカスの移し先にするため（Tab の順には入らない）
        tabIndex={tabIndex ?? (needsTabStop ? 0 : -1)}
        style={{ "--scroll-row-item-width": width } as React.CSSProperties}
        className={cn(
          // 上下の 4px は、カードのフォーカスリング（3px）が overflow で切れないための余白。外側の余白は負の margin で打ち消す
          "-my-1 flex list-none overflow-x-auto overscroll-x-contain py-1 scrollbar-hide",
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
      {showArrows && canScrollRight && <ScrollRowArrow row={row} direction="next" label={nextLabel} />}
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
