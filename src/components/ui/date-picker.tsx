import { getActiveElement } from "@/lib/active-element"
import * as React from "react"
import { cn } from "@/lib/utils"
import { Calendar, calendarClassNames } from "./calendar"
import { Popover, PopoverContent, PopoverTrigger } from "./popover"
import { useKskLabels, useKskLocale, type KskLocale, type ResolvedKskLabels } from "./ksk-labels"
import { longWeekdays, shortWeekdays } from "@/lib/calendar-labels"

/**
 * 書式トークン（yyyy / MM / M / dd / d / EEE / EEEE）で日付を文字にする。
 * 曜日名（EEE=短い形・EEEE=長い形）は KskLabelsProvider の `calendarWeekdaysShort` / `calendarWeekdaysLong`
 * （Provider の locale="en" で "Sun" / "Sunday"。Provider 無しは「日」/「日曜日」。labels で差し替え可）。
 */
function formatDate(
  date: Date,
  fmt: string,
  labels: Pick<ResolvedKskLabels, "calendarWeekdaysShort" | "calendarWeekdaysLong">,
  locale: KskLocale
): string {
  const y = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const weekday = date.getDay()
  const values: Record<string, string> = {
    yyyy: String(y),
    MM: String(month).padStart(2, "0"),
    M: String(month),
    dd: String(day).padStart(2, "0"),
    d: String(day),
    EEEE: longWeekdays(labels, locale)[weekday],
    EEE: shortWeekdays(labels, locale)[weekday],
  }
  return fmt.replace(/yyyy|EEEE|EEE|MM|M|dd|d/g, (token) => values[token])
}

const calendarIcon = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    className="text-[var(--Object-Medium-Emphasis)] shrink-0"
    aria-hidden
  >
    <rect x="2" y="3" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
    <path d="M2 7h12" stroke="currentColor" strokeWidth="1.5" />
    <path d="M5 1v2M11 1v2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
)

function triggerClass(open: boolean, hasValue: boolean, className?: string) {
  return cn(
    "flex h-[var(--Field-Height-Md)] w-full items-center justify-between rounded-[var(--Field-Radius)] border border-[var(--Border-Control,var(--Border-Medium-Emphasis))] bg-[var(--Surface-Primary)] px-[var(--Field-Padding-X-Md)] typo-body-md transition-colors focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
    open
      ? "border-[var(--Border-Accent-Primary)] ring-[3px] ring-[var(--Focus-High-Emphasis)]"
      : "border-[var(--Border-Control,var(--Border-Medium-Emphasis))] hover:border-[var(--Border-High-Emphasis)]",
    "disabled:cursor-not-allowed disabled:opacity-50",
    "aria-invalid:border-[var(--Border-Caution)] aria-invalid:ring-[var(--Caution-Base)] aria-invalid:focus-visible:ring-[var(--Caution-Base)]",
    hasValue ? "text-[var(--Text-High-Emphasis)]" : "text-[var(--Text-Low-Emphasis)]",
    className
  )
}

/**
 * #1028: カレンダーを開いたときの最初のフォーカスを、react-day-picker が選ぶ日（選択中の日 →
 * 今日 → 月の最初の選べる日。`tabindex="0"` の日のボタン）に入れる（PopoverContent の onOpenAutoFocus）。
 *
 * react-day-picker は `autoFocus` の日へ useEffect で focus() するが、カレンダーは body へ Portal
 * されるため、Dialog / Sheet（modal）の中ではその瞬間、まだ Popover の FocusScope が積まれておらず、
 * 下の Dialog / Sheet の FocusScope（閉じ込め）が「外へ出た」と見てトリガーへ引き戻す。続く Popover の
 * FocusScope は既定で先頭の操作子（「前の月へ」）へ移すため、Enter で前の月へ移ってしまっていた。
 * この時点では Popover の FocusScope が積まれて下の閉じ込めは止まっているので、ここで日へ移せば戻されない。
 *
 * 画面に直接置いたとき（引き戻しが無い）は、日にフォーカスが残っているので Radix はこの処理を呼ばない。
 * 日のボタンが見つからないときは何もせず、Radix の既定に任せる。
 */
function focusCalendarDayOnOpen(event: Event) {
  const content = event.currentTarget
  if (!(content instanceof HTMLElement)) return
  // 日のセル（role="gridcell"）の中で、react-day-picker がフォーカスの行き先にした（tabindex="0"）ボタン
  const day = content.querySelector<HTMLElement>("[role='gridcell'] button[tabindex='0']")
  if (!day) return
  event.preventDefault()
  day.focus({ preventScroll: true })
}

interface DatePickerProps {
  id?: string
  value?: Date
  onChange?: (date: Date | undefined) => void
  /**
   * トリガーボタンのプレースホルダーテキスト。
   * 省略時は KskLabelsProvider の `datePickerPlaceholder`（Provider 無しは "日付を選択"。locale="en" で "Select date"）。
   */
  placeholder?: string
  disabled?: boolean
  className?: string
  /**
   * 表示の書式。トークン: yyyy / MM / M / dd / d / EEE（曜日・短）/ EEEE（曜日・長）。既定 "yyyy/MM/dd"。
   * 曜日名は KskLabelsProvider の `calendarWeekdaysShort` / `calendarWeekdaysLong`（Provider 無しは「日」「日曜日」）
   */
  dateFormat?: string
  /**
   * トリガーボタンのアクセシビリティラベル。
   * カレンダーポップアップを開くボタンの読み上げテキスト。
   * 未指定時は選択済みの日付、未選択なら placeholder が読み上げられる。
   */
  triggerLabel?: string
  /**
   * ポップアップを開いたときに最初に表示する月。
   * 未指定なら選択値（value）の月、value も無ければ今月を表示する。
   * 優先順: defaultMonth > value > 今月。
   */
  defaultMonth?: Date
  /** 選択可能な最小日時。Calendar では日単位で判定する。 */
  min?: Date
  /** 選択可能な最大日時。Calendar では日単位で判定する。 */
  max?: Date
  /**
   * 値があるとき、トリガーの右側（カレンダーアイコンの左）に日付のクリアボタンを出す。
   * 押すと `onChange(undefined)` を呼ぶ。既定 false。
   *
   * カレンダーで選択中の日をもう一度押しても値は外れない（ポップオーバーを閉じるだけ）。
   * 任意項目などで利用者に値を消させたい画面はこの prop でクリア手段を明示する（issue #803。
   * 以前は react-day-picker の既定動作で再押下が選択解除になり、確かめるつもりで同じ日を
   * 押しただけで値が消えていた）。disabled のときは出さない。
   *
   * クリアボタンは見た目 24px・当たり判定 44px。トリガー内に空けた場所の実位置を測って重ねるので、
   * `className` で幅・横 padding を変えても追従する。`clearable` のときはトリガーを幅いっぱいの枠
   * （`relative w-full`）で包むため、flex 行で幅を決めるときは親要素側で決める。
   */
  clearable?: boolean
  /**
   * クリアボタンの aria-label。
   * 省略時は KskLabelsProvider の `datePickerClear`（Provider 無しは "日付をクリア"。locale="en" で "Clear date"）。
   */
  clearLabel?: string
  "aria-describedby"?: string
  "aria-invalid"?: React.AriaAttributes["aria-invalid"]
}

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

/**
 * クリアボタンを、トリガー内に空けた場所（spacer）へ重ねる位置を測る（issue #803）。
 * className でトリガーの幅・余白・横 padding が変わっても（DataTableDateCell の `px-2` 等）
 * spacer の実位置に合わせて追従する。測る前（SSR・初回描画）は null で、既定 padding 前提の位置を使う。
 * 位置は transform を含まないレイアウト座標（offsetLeft / offsetTop）で測る。
 */
/**
 * el の、ancestor の padding 端からのレイアウト上の位置（transform を含まない）。
 * getBoundingClientRect は祖先の transform（Dialog の入場アニメの scale 等）を含むため、
 * それをそのまま CSS の left / top に使うと、アニメ中に測った位置がずれたまま残る（PR #847 のレビュー指摘）。
 * offsetParent をたどって ancestor に届かなければ null。
 */
function layoutOffsetWithin(el: HTMLElement, ancestor: HTMLElement): { left: number; top: number } | null {
  let left = 0
  let top = 0
  let node: HTMLElement | null = el
  while (node && node !== ancestor) {
    left += node.offsetLeft
    top += node.offsetTop
    const parent = node.offsetParent as HTMLElement | null
    // 途中の offsetParent の枠線の分（offsetLeft は親の padding 端が基準）
    if (parent && parent !== ancestor) {
      left += parent.clientLeft
      top += parent.clientTop
    }
    node = parent
  }
  return node === ancestor ? { left, top } : null
}

function useClearButtonPosition(
  enabled: boolean,
  wrapperRef: React.RefObject<HTMLDivElement | null>,
  spacerRef: React.RefObject<HTMLSpanElement | null>
) {
  const [pos, setPos] = React.useState<{ left: number; top: number } | null>(null)
  useIsomorphicLayoutEffect(() => {
    const wrapper = wrapperRef.current
    const spacer = spacerRef.current
    if (!enabled || !wrapper || !spacer) return
    const measure = () => {
      // 寸法が取れない環境（jsdom 等）では既定位置のままにする
      if (spacer.offsetWidth === 0 && spacer.offsetHeight === 0) return
      const offset = layoutOffsetWithin(spacer, wrapper)
      if (!offset) return
      // ボタン（24px）を spacer（44px 幅）の中央に置く。当たり判定（44px）が spacer にぴったり重なる
      const next = {
        left: offset.left + (spacer.offsetWidth - 24) / 2,
        top: offset.top + (spacer.offsetHeight - 24) / 2,
      }
      setPos((prev) => (prev && prev.left === next.left && prev.top === next.top ? prev : next))
    }
    measure()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(measure)
    observer.observe(wrapper)
    observer.observe(spacer)
    return () => observer.disconnect()
  }, [enabled, wrapperRef, spacerRef])
  return pos
}

/**
 * #1077: 吹き出しの中のカレンダーの並べ方（DatePicker / DateRangePicker 共通）。
 *
 * 吹き出し（PopoverContent）は開いた側で使える高さ（安全域を除く）までに縮む。縮んだときは日の並び
 * （months）だけを中で縦に送り、月の名前と「前の月へ」「次の月へ」は見えたままにする。
 * 縮まないとき（幅 375 以上の多くの画面・PC）の寸法・位置は Calendar の既定と同じ。
 * - root: 吹き出し（flex-col）の中で縮めるよう flex-col + min-h-0
 * - months: 中で送る領域。-m-1 p-1 で、端の日のフォーカスリング（ring-2 + offset-2 = 4px）を切らない。
 *   scroll-pt は月の名前の高さ（h-9）+ p-1。キーボードで日を移ったとき、日が月の名前の下に潜らない。
 *   #1080: 文字を大きくして幅 320 などで日が 44px まで縮んでも入りきらないときは、日の並びだけを横にも送る
 *   （overflow-y-auto は CSS の決まりで横も auto）。root は吹き出しの幅（max-w-full）までなので、
 *   月の名前と前後の月へは開いた直後から見える
 * - month_caption: 送っても上に残す（sticky）。下を通る日を隠す面を持ち、日の並びより上（z-10）に重ねる
 * - month_grid: isolate で、フォーカスのある日の z-20（隣の日より上に出すためのもの）を日の並びの中に閉じ込める。
 *   閉じ込めないと、送って月の名前の下を通るフォーカスのある日が、月の名前の上に出る
 * - nav: root に対して absolute なので months と一緒に動かない。月の名前の面より上（z-20）に重ねる
 *
 * 定数ではなく関数にする。トップレベルで cn(calendarClassNames.root, ...) を呼ぶと、DatePicker を使わない import にも
 * calendarClassNames ごと残り、tree-shaking で消えない（cn() に PURE を付けても、引数の読み出しが残る）。
 */
const getPopoverCalendarClassNames = () => ({
  root: cn(calendarClassNames.root, "flex flex-col min-h-0"),
  months: cn(calendarClassNames.months, "-m-1 min-h-0 overflow-y-auto p-1 scroll-pt-10"),
  // #1080: 日の並びが入りきらないとき、月の幅を日の並び（44px × 7）まで広げる。日の並びが月からはみ出す形だと、
  // 送る領域の右の padding が送れる範囲に入らず、右端の土曜のフォーカスリングが切れる。入りきるときは変わらない
  month: cn(calendarClassNames.month, "min-w-min"),
  // top-0: sticky は送る領域の padding の内側（p-1 の下）に貼り付く。縮まないときと同じ位置に残る
  month_caption: cn(calendarClassNames.month_caption, "sticky top-0 z-10 bg-[var(--Surface-Primary)]"),
  month_grid: cn(calendarClassNames.month_grid, "isolate"),
  nav: cn(calendarClassNames.nav, "z-20"),
})

/** 吹き出しの中のカレンダーが縮めるよう、PopoverContent を縦の flex にする */
const popoverCalendarContentClass = "flex w-auto flex-col p-0"

/**
 * #1077: 吹き出しが縮んで日の並びを中で送るとき、キーボードで入った日（:focus-visible）を見える所へ送る。
 * react-day-picker は開いた直後（吹き出しが縮む前）に日へ focus するので、縮んだ後は最後の週の日に
 * フォーカスがあっても隠れたままになる。ページや下の Sheet は動かさず、日を含む送る領域だけを送る。
 * ポインタで開いたとき（:focus-visible でない）は送らない（曜日の行と月の頭を見せたままにする）。
 * #1080: 横に送れるとき（文字を大きくした狭い画面）は、右端の土曜などにフォーカスがあれば横にも送る。
 */
function revealFocusedDay(content: HTMLElement) {
  const active = getActiveElement()
  if (!(active instanceof HTMLElement) || active === content || !content.contains(active)) return
  try {
    if (!active.matches(":focus-visible")) return
  } catch {
    return
  }
  // #1080: 文字を大きくして幅 320 などで日の並びが入りきらないときは、横にも送る（縦と同じ送る領域）
  const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll"
  let scroller = active.parentElement
  while (scroller && scroller !== content) {
    const style = window.getComputedStyle(scroller)
    if (
      (scrolls(style.overflowY) && scroller.scrollHeight > scroller.clientHeight) ||
      (scrolls(style.overflowX) && scroller.scrollWidth > scroller.clientWidth)
    )
      break
    scroller = scroller.parentElement
  }
  if (!scroller || scroller === content) return
  const view = scroller.getBoundingClientRect()
  const rect = active.getBoundingClientRect()
  const style = window.getComputedStyle(scroller)
  const px = (value: string) => Number.parseFloat(value) || 0
  // #1080: 開く動き（zoom-in-95）の途中は getBoundingClientRect が縮んでいる。縮みの比で割って、
  // 送る領域の枠線の内側（padding の外側の角）を 0 とするレイアウトの px に直してから比べる
  const sx = scroller.offsetWidth ? view.width / scroller.offsetWidth : 1
  const sy = scroller.offsetHeight ? view.height / scroller.offsetHeight : 1
  const day = {
    top: (rect.top - view.top) / sy - scroller.clientTop,
    bottom: (rect.bottom - view.top) / sy - scroller.clientTop,
    left: (rect.left - view.left) / sx - scroller.clientLeft,
    right: (rect.right - view.left) / sx - scroller.clientLeft,
  }
  // 上は月の名前（sticky）の下、下と左右は送る領域の padding（フォーカスリングの分）の内側に収める。
  // 見える範囲はスクロールバーを除いた clientWidth / clientHeight
  const top = px(style.scrollPaddingTop)
  const bottom = scroller.clientHeight - px(style.paddingBottom)
  if (day.bottom > bottom) scroller.scrollTop += day.bottom - bottom
  else if (day.top < top) scroller.scrollTop -= top - day.top
  const left = px(style.paddingLeft)
  const right = scroller.clientWidth - px(style.paddingRight)
  if (day.right > right) scroller.scrollLeft += day.right - right
  else if (day.left < left) scroller.scrollLeft -= left - day.left
}

/**
 * #1082: ポインタで開いたとき（フォーカスのある日が :focus-visible でない）に、開いた直後にブラウザが送った
 * 吹き出しの中（日の並び）を一番上・左へ戻す。
 * react-day-picker の autoFocus の focus() は、吹き出しが縮む前に呼ばれる。Chromium は focus() のその場で送る
 * （縮む前なので送らない）が、WebKit は送りを次のレイアウトまで遅らせ、縮んだ後に選んである日まで送る。
 * 送ると、曜日の行と月の頭の週が月の名前（sticky）の下に隠れ、#1077 の決まり（ポインタで開いたときは送らない）と
 * 食い違う。選んである日が下の週・右の列にあって戻すと見えなくなるときも戻す（Chromium の見え方と同じ。
 * 選んである日は欄の文字で見えている）。キーボードで開いたときは何もしない（revealFocusedDay が送る）。
 */
function undoPointerOpenScroll(content: HTMLElement, scroller: EventTarget | null) {
  if (!(scroller instanceof HTMLElement) || !content.contains(scroller)) return
  const active = getActiveElement()
  if (!(active instanceof HTMLElement) || !content.contains(active)) return
  try {
    if (active.matches(":focus-visible")) return
  } catch {
    return
  }
  if (scroller.scrollTop !== 0) scroller.scrollTop = 0
  if (scroller.scrollLeft !== 0) scroller.scrollLeft = 0
}

/**
 * 吹き出しの大きさが変わる（縮む・月が変わる）たびに revealFocusedDay を呼ぶ ref（identity は固定）。
 * #1080: 日から日へフォーカスが移ったとき（focusin）も呼ぶ。ブラウザの focus() の送りは、一部だけ見えている
 * 日を送らない（横に送れるとき、右端から矢印で日曜へ戻ると日曜が左で切れたままだった）。
 * #1082: 開いた直後に中が送られたら、undoPointerOpenScroll で戻す。開いた直後とは、最後に大きさが変わってから
 * 2 フレームの間（吹き出しが縮むのが遅れても、縮んだ後の送りを取りこぼさないよう、大きさが変わるたびに数え直す）。
 * 利用者が吹き出しを触ったら（押す・ホイール・キー）そこで終える。期間を区切るのは、その後に利用者が送った位置
 * （読み上げの操作で送った場合を含む）を戻さないため。
 */
const openingEndEvents = ["pointerdown", "touchstart", "wheel", "keydown"] as const

function useRevealFocusedDayRef() {
  return React.useCallback((content: HTMLDivElement | null) => {
    if (!content || typeof ResizeObserver === "undefined") return
    const reveal = () => revealFocusedDay(content)
    let opening = true
    let frame = 0
    const endOpening = () => {
      opening = false
      cancelAnimationFrame(frame)
    }
    const onScroll = (event: Event) => {
      if (opening) undoPointerOpenScroll(content, event.target)
    }
    const observer = new ResizeObserver(() => {
      reveal()
      if (!opening) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(endOpening)
      })
    })
    observer.observe(content)
    content.addEventListener("focusin", reveal)
    // scroll は泡立たないので、中の日の並びの scroll は capture で受ける
    content.addEventListener("scroll", onScroll, true)
    for (const type of openingEndEvents) content.addEventListener(type, endOpening, { capture: true, passive: true })
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      content.removeEventListener("focusin", reveal)
      content.removeEventListener("scroll", onScroll, true)
      for (const type of openingEndEvents) content.removeEventListener(type, endOpening, { capture: true })
    }
  }, [])
}

const clearIcon = (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden>
    <path d="M1 1L9 9M9 1L1 9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
)

function DatePicker({
  id,
  value,
  onChange,
  placeholder: placeholderProp,
  disabled = false,
  className,
  dateFormat = "yyyy/MM/dd",
  triggerLabel,
  defaultMonth,
  min,
  max,
  clearable = false,
  clearLabel: clearLabelProp,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
}: DatePickerProps) {
  const defaultLabels = useKskLabels()
  const placeholder = placeholderProp ?? defaultLabels.datePickerPlaceholder
  const clearLabel = clearLabelProp ?? defaultLabels.datePickerClear
  const locale = useKskLocale() ?? "ja"
  const [open, setOpen] = React.useState(false)
  const formatted = value ? formatDate(value, dateFormat, defaultLabels, locale) : null
  // ポインタ（マウス/タップ）で日付を選んで閉じたかの記録。
  // その場合 Radix のフォーカス返却でトリガーの focus-visible リングが一瞬点灯し、
  // open 中リングの消灯と重なって明滅（ちらつき）して見えるため、返却を抑止する。
  // キーボード操作（Enter で選択）ではフォーカス返却を維持する（a11y）。
  const pointerSelectionRef = React.useRef(false)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const showClear = clearable && !!value && !disabled
  const wrapperRef = React.useRef<HTMLDivElement>(null)
  const spacerRef = React.useRef<HTMLSpanElement>(null)
  const clearPos = useClearButtonPosition(showClear, wrapperRef, spacerRef)
  const revealRef = useRevealFocusedDayRef()

  const trigger = (
    <PopoverTrigger asChild>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        data-slot="date-picker-trigger"
        disabled={disabled}
        aria-expanded={open}
        aria-label={triggerLabel ?? (formatted ? undefined : placeholder)}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        className={triggerClass(open, !!formatted, className)}
      >
        <span>{formatted ?? placeholder}</span>
        {/* クリアボタン（トリガーの兄弟として重ねる）の当たり判定 44px の分だけ文字の右側を空ける。
            幅を当たり判定と同じにして、広げた判定がカレンダーアイコンや文字に掛からないようにする */}
        {showClear && <span ref={spacerRef} aria-hidden className="ml-auto h-6 w-11 shrink-0" />}
        {calendarIcon}
      </button>
    </PopoverTrigger>
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {clearable ? (
        // button の中に button は置けないので、クリアはトリガーの兄弟にして上に重ねる
        // （MultiSelect / FilterPill と同じ構成）。clearable でない既定の DOM は変えない。
        <div ref={wrapperRef} className="relative w-full">
          {trigger}
          {showClear && (
            <button
              type="button"
              data-slot="date-picker-clear"
              aria-label={clearLabel}
              onClick={() => {
                onChange?.(undefined)
                // 値が空になるとクリアボタン自体が消えるので、フォーカスを body に落とさずトリガーへ戻す
                triggerRef.current?.focus()
              }}
              // 位置はトリガー内の spacer を測って合わせる（測る前は既定 padding 前提の位置）
              style={clearPos ? { left: clearPos.left, top: clearPos.top } : undefined}
              className={cn(
                "absolute z-[1] flex size-6 items-center justify-center rounded-full text-[var(--Object-Low-Emphasis)] transition-colors hover:bg-[var(--Surface-Secondary)] hover:text-[var(--Object-High-Emphasis)] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--Focus-High-Emphasis)]",
                // 見た目は 24px のまま、当たり判定だけ 44px に広げる（タップ領域 44pt の基準）
                "before:absolute before:-inset-2.5 before:content-['']",
                !clearPos && "right-[calc(var(--Field-Padding-X-Md)_+_1.625rem)] top-1/2 -translate-y-1/2"
              )}
            >
              {clearIcon}
            </button>
          )}
        </div>
      ) : (
        trigger
      )}
      <PopoverContent
        ref={revealRef}
        className={popoverCalendarContentClass}
        align="start"
        onOpenAutoFocus={focusCalendarDayOnOpen}
        onPointerDownCapture={() => {
          pointerSelectionRef.current = true
        }}
        onCloseAutoFocus={(e) => {
          if (pointerSelectionRef.current) {
            pointerSelectionRef.current = false
            e.preventDefault()
            // フォーカスを閉じかけのカレンダー内に残さない（unmount 時の唐突な
            // フォーカス移動を避け、明示的に手放す）
            const active = getActiveElement()
            if (active instanceof HTMLElement) active.blur()
          }
        }}
      >
        <Calendar
          classNames={getPopoverCalendarClassNames()}
          mode="single"
          // required: 選択中の日の再押下で選択を外さない（issue #803）。react-day-picker は
          // required が無いと再押下で onSelect(undefined) を呼び、値が消えていた。
          // 値を消す手段は clearable のクリアボタンに分ける。
          required
          selected={value}
          defaultMonth={defaultMonth ?? value ?? undefined}
          startMonth={min}
          endMonth={max}
          disabled={[
            ...(min ? [{ before: min }] : []),
            ...(max ? [{ after: max }] : []),
          ]}
          onSelect={(date: Date | undefined) => {
            // 選択中の日を押したときは値を変えずに閉じるだけにする。同じ日で onChange を
            // 呼ぶと、onChange で即保存する画面が無駄に保存し、DateTimePicker では
            // min/max の丸めで時刻が動きうる。
            if (date && !(value && isSameDay(date, value))) onChange?.(date)
            setOpen(false)
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  )
}

interface DateRangePickerProps {
  value?: { from?: Date; to?: Date }
  onChange?: (range: { from?: Date; to?: Date } | undefined) => void
  /**
   * トリガーボタンのプレースホルダーテキスト。
   * 省略時は KskLabelsProvider の `dateRangePickerPlaceholder`（Provider 無しは "期間を選択"。locale="en" で "Select date range"）。
   */
  placeholder?: string
  /**
   * 開始日フィールドのプレースホルダー（分割レイアウト用）。
   * @default "開始日"
   */
  fromPlaceholder?: string
  /**
   * 終了日フィールドのプレースホルダー（分割レイアウト用）。
   * @default "終了日"
   */
  toPlaceholder?: string
  disabled?: boolean
  className?: string
  /**
   * 表示の書式。トークン: yyyy / MM / M / dd / d / EEE（曜日・短）/ EEEE（曜日・長）。既定 "yyyy/MM/dd"。
   * 曜日名は KskLabelsProvider の `calendarWeekdaysShort` / `calendarWeekdaysLong`（Provider 無しは「日」「日曜日」）
   */
  dateFormat?: string
  /**
   * トリガーボタンのアクセシビリティラベル。
   * 未指定時は選択済みの期間、未選択なら placeholder が読み上げられる（DatePicker と同じ）。
   */
  triggerLabel?: string
  /**
   * ポップアップを開いたときに最初に表示する月。
   * 未指定なら開始日（value.from）の月、それも無ければ今月を表示する。
   * 優先順: defaultMonth > value.from > 今月。
   */
  defaultMonth?: Date
}

function DateRangePicker({
  value,
  onChange,
  placeholder: placeholderProp,
  disabled = false,
  className,
  dateFormat = "yyyy/MM/dd",
  triggerLabel,
  defaultMonth,
}: DateRangePickerProps) {
  const defaultLabels = useKskLabels()
  const placeholder = placeholderProp ?? defaultLabels.dateRangePickerPlaceholder
  const locale = useKskLocale() ?? "ja"
  const [open, setOpen] = React.useState(false)
  const revealRef = useRevealFocusedDayRef()
  const formatted = value?.from
    ? value.to
      ? `${formatDate(value.from, dateFormat, defaultLabels, locale)}${defaultLabels.dateRangePickerSeparator}${formatDate(value.to, dateFormat, defaultLabels, locale)}`
      : formatDate(value.from, dateFormat, defaultLabels, locale)
    : null

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-slot="date-range-picker-trigger"
          disabled={disabled}
          aria-expanded={open}
          // DatePicker と同じ規則: triggerLabel が無ければ、選んだ期間（中身の文字）を名前にし、
          // 未選択のときだけ placeholder を使う（以前は選んだ後も placeholder のままで、期間が読まれなかった）
          aria-label={triggerLabel ?? (formatted ? undefined : placeholder)}
          className={triggerClass(open, !!formatted, className)}
        >
          <span>{formatted ?? placeholder}</span>
          {calendarIcon}
        </button>
      </PopoverTrigger>
      <PopoverContent ref={revealRef} className={popoverCalendarContentClass} align="start" onOpenAutoFocus={focusCalendarDayOnOpen}>
        <Calendar
          classNames={getPopoverCalendarClassNames()}
          mode="range"
          selected={value?.from ? { from: value.from, to: value.to } : undefined}
          defaultMonth={defaultMonth ?? value?.from ?? undefined}
          onSelect={(r) => onChange?.(r ? { from: r.from, to: r.to } : undefined)}
          numberOfMonths={2}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  )
}

export { DatePicker, DateRangePicker }
export type { DatePickerProps, DateRangePickerProps }
