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
 * Calendar の既定の classNames。`classNames` prop で渡したキーはこの値を丸ごと置き換える。
 * DatePicker / DateRangePicker が吹き出しの中の並べ方を足すときに、既定へ cn() で足すために使う
 * （index.ts からは公開しない）。
 * Calendar より後ろに置く（scripts/check-native-parity.mjs が `CalendarProps` の直後の `{` を props として読むため）。
 */
export const calendarClassNames = {
  root: "relative w-fit",
  months: "flex flex-col sm:flex-row gap-4",
  month: "flex flex-col gap-4",
  month_caption: "flex justify-center pt-1 items-center h-9",
  caption_label: "typo-label-md text-[var(--Text-High-Emphasis)]",
  nav: "absolute top-4 inset-x-0 z-10",
  button_previous: cn(
    "absolute left-1 top-0 h-7 w-7 flex items-center justify-center rounded-lg",
    "text-[var(--Object-Medium-Emphasis)] hover:text-[var(--Object-High-Emphasis)]",
    "hover:bg-[var(--Surface-Secondary)] transition-colors"
  ),
  button_next: cn(
    "absolute right-1 top-0 h-7 w-7 flex items-center justify-center rounded-lg",
    "text-[var(--Object-Medium-Emphasis)] hover:text-[var(--Object-High-Emphasis)]",
    "hover:bg-[var(--Surface-Secondary)] transition-colors"
  ),
  month_grid: "w-full border-collapse",
  weekdays: "flex",
  weekday: "text-[var(--Text-Low-Emphasis)] typo-label-xs w-9 font-normal text-center",
  week: "flex w-full mt-2",
  day: "h-9 w-9 text-center relative p-0 focus-within:relative focus-within:z-20 text-[var(--Text-High-Emphasis)]",
  day_button: cn(
    "h-9 w-9 typo-body-sm rounded-full transition-colors text-[var(--Text-High-Emphasis)]",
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
