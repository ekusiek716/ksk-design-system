import * as React from "react"
import { DayPicker } from "react-day-picker"
import { enUS, ja } from "react-day-picker/locale"
import { cn } from "@/lib/utils"
import { useKskLocale } from "./ksk-labels"

export type CalendarProps = React.ComponentProps<typeof DayPicker>

/**
 * 月・曜日の表記は KskLabelsProvider の locale に従う（"en" で英語。Provider 無しは従来どおり日本語）。
 * `locale` prop を渡したときはそちらが優先。
 */
function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  const providerLocale = useKskLocale()
  return (
    <DayPicker
      data-slot="calendar"
      showOutsideDays={showOutsideDays}
      locale={providerLocale === "en" ? enUS : ja}
      className={cn("p-4", className)}
      classNames={{
        ...calendarClassNames,
        ...(props.showWeekNumber ? weekNumberClassNames : null),
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation }) => (
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className={cn(orientation === "left" ? "rotate-90" : "-rotate-90")}
          >
            <path
              d="M4 6l4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ),
      }}
      {...props}
    />
  )
}

/**
 * #1080: 曜日と日の並びの 1 列の幅。広ければ w-9 と同じ --spacing(9)、狭ければ 44px まで縮む
 * （44px = タップ領域の下限 `tokens.json` の touchTargets。文字 100% では --spacing(9) = 36px の方が小さいので、
 * 縮まずに従来の 36px のまま）。それでも入らない幅では日の並びが親からはみ出す（吹き出しの中では横に送る）。
 */
const dayColumns = "grid justify-start grid-cols-[repeat(7,minmax(min(44px,--spacing(9)),--spacing(9)))]"

/**
 * showWeekNumber のときは行の先頭に週番号のセルが 1 つ増えるので、先頭に中身の幅の列（auto）を足す
 * （7 列のままだと土曜が次の行へ落ちる）。従来の flex の行と同じく、列の幅は行ごとに中身で決まる。
 * justify-start は、余った幅で auto の列を広げないため（従来の flex と同じく余りは右に残す）。
 */
const dayColumnsWithWeekNumber =
  "grid justify-start grid-cols-[auto_repeat(7,minmax(min(44px,--spacing(9)),--spacing(9)))]"
const weekNumberClassNames = {
  weekdays: dayColumnsWithWeekNumber,
  week: /* @__PURE__ */ cn(dayColumnsWithWeekNumber, "w-full mt-2"),
}

/**
 * Calendar の既定の classNames。`classNames` prop で渡したキーはこの値を丸ごと置き換える。
 * DatePicker / DateRangePicker が吹き出しの中の並べ方を足すときに、既定へ cn() で足すために使う
 * （index.ts からは公開しない）。
 * Calendar より後ろに置く（scripts/check-native-parity.mjs が `CalendarProps` の直後の `{` を props として読むため）。
 *
 * #1080: 文字を大きくする（root の文字 200% で日が 72px）と、カレンダーが画面より広くなり、月の名前と
 * 「次の月へ」が画面の外に出ていた。root は親の幅まで、曜日と日の並びは 7 列の grid
 * （dayColumns）で 44px まで縮める。丸い選択の形は日のボタンの aspect-square で保つ。
 * 前後の月へ（nav）は root の左右の端に置いたままなので、root が親に収まれば見える。
 * root の max-w は「日が縮める文字の大きさ（--spacing(9) が 44px より大きい）のときだけ親の幅（100%）、
 * そうでなければ上限なし（従来どおり）」。(44px − --spacing(9)) × 9999 は、日が縮めないとき（文字 100% で
 * 8px × 9999）は十分に大きく、縮めるときは 0 以下になる。文字 100% では日も root も縮まないので、
 * 親が狭い所（週番号つきの幅 320 など）でも寸法・位置は従来の w-9 / h-9 と同じ。
 *
 * トップレベルの cn() には PURE を付ける（付けないと、Calendar を使わない import にもこの表が残り、tree-shaking で消えない）。
 */
export const calendarClassNames = {
  root: "relative w-fit max-w-[max(100%,calc((44px_-_--spacing(9))_*_9999))]",
  months: "flex flex-col sm:flex-row gap-4",
  month: "flex flex-col gap-4",
  month_caption: "flex justify-center pt-1 items-center h-9",
  caption_label: "typo-label-md text-[var(--Text-High-Emphasis)]",
  nav: "absolute top-4 inset-x-0 z-10",
  button_previous: /* @__PURE__ */ cn(
    "absolute left-1 top-0 h-7 w-7 flex items-center justify-center rounded-lg",
    "text-[var(--Object-Medium-Emphasis)] hover:text-[var(--Object-High-Emphasis)]",
    "hover:bg-[var(--Surface-Secondary)] transition-colors"
  ),
  button_next: /* @__PURE__ */ cn(
    "absolute right-1 top-0 h-7 w-7 flex items-center justify-center rounded-lg",
    "text-[var(--Object-Medium-Emphasis)] hover:text-[var(--Object-High-Emphasis)]",
    "hover:bg-[var(--Surface-Secondary)] transition-colors"
  ),
  month_grid: "w-full border-collapse",
  weekdays: dayColumns,
  weekday: "text-[var(--Text-Low-Emphasis)] typo-label-xs font-normal text-center",
  week: /* @__PURE__ */ cn(dayColumns, "w-full mt-2"),
  // 日の枠は列の幅の正方形（文字 100% では従来の h-9 w-9 と同じ 36px）。mode を渡さない表示だけの Calendar と
  // 隠れた日（showOutsideDays={false} の月の外）は中にボタンが無いので、枠の側で正方形を持つ
  day: "w-full aspect-square text-center relative p-0 focus-within:relative focus-within:z-20 text-[var(--Text-High-Emphasis)]",
  day_button: /* @__PURE__ */ cn(
    "block w-full aspect-square typo-body-sm rounded-full transition-colors text-[var(--Text-High-Emphasis)]",
    "hover:bg-[var(--Surface-Secondary)] hover:text-[var(--Text-High-Emphasis)]",
    "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--Focus-High-Emphasis)]"
  ),
  // 通常選択（単一 or range の start/end）
  selected:
    "[&>button]:bg-[var(--Brand-Primary)] [&>button]:text-[var(--Text-on-Inverse)] [&>button]:hover:bg-[var(--Brand-Primary)] [&>button]:hover:text-[var(--Text-on-Inverse)] [&>button]:focus-visible:ring-offset-2 [&>button]:focus-visible:ring-offset-[var(--Surface-Primary)]",
  // range の start: 右半分を帯で塗る
  range_start:
    "bg-[var(--Brand-Ultra-Light)]",
  // range の end: 左半分を帯で塗る
  range_end:
    "bg-[var(--Brand-Ultra-Light)]",
  // range の中間: 全幅を帯で塗り、ボタンの円を消す
  range_middle:
    "bg-[var(--Brand-Ultra-Light)] [&>button]:bg-transparent! [&>button]:text-[var(--Text-High-Emphasis)]! [&>button]:rounded-none [&>button]:hover:bg-[var(--Brand-Ultra-Light)]!",
  today: "[&>button]:text-[var(--Brand-Primary)]",
  // opacity-30 だと白背景で ≈1.9:1 と AA 未達（アクティブなボタンなので
  // 1.4.3 の inactive 例外は適用不可）。色トークンで減衰させる。
  // `!` は today（Brand-Primary 文字）が outside 側にも当たるケースの上書き。
  // :not([data-selected]) は隣月の選択日（selected+outside 複合）で
  // selected 側の白文字 on Brand を殺さないためのガード。
  outside: "[&:not([data-selected])>button]:text-[var(--Text-Low-Emphasis)]!",
  disabled: "text-[var(--Text-Low-Emphasis)] opacity-50",
  hidden: "invisible",
} satisfies NonNullable<CalendarProps["classNames"]>

export { Calendar }
