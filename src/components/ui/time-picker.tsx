import * as React from "react"
import { Popover, PopoverContent, PopoverTrigger } from "./popover"
import { cn } from "@/lib/utils"
import { useKskLabels } from "./ksk-labels"

export interface TimePickerProps {
  id?: string
  /** "HH:mm" 形式の値。例: "09:30" */
  value?: string
  onChange?: (time: string) => void
  /** トリガーのプレースホルダー。省略時は KskLabelsProvider の `timePickerPlaceholder`（Provider 無しは "時刻を選択"。locale="en" で "Select time"） */
  placeholder?: string
  disabled?: boolean
  /** 分の刻み幅。@default 1 */
  minuteStep?: number
  className?: string
  /** トリガーボタンの aria-label。@default placeholder */
  triggerLabel?: string
  "aria-describedby"?: string
  "aria-invalid"?: React.AriaAttributes["aria-invalid"]
}

function pad2(n: number) {
  return String(n).padStart(2, "0")
}

function parseTime(v?: string): { h: number; m: number } | null {
  if (!v) return null
  const [hStr, mStr] = v.split(":")
  const h = parseInt(hStr, 10)
  const m = parseInt(mStr, 10)
  if (isNaN(h) || isNaN(m)) return null
  return { h: Math.min(23, Math.max(0, h)), m: Math.min(59, Math.max(0, m)) }
}

const clockIcon = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-[var(--Object-Medium-Emphasis)] shrink-0" aria-hidden>
    <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.5" />
    <path d="M8 5v3.5l2 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

function TimePickerColumn({
  label,
  items,
  selected,
  onSelect,
}: {
  /** 列の見出し（「時」「分」）。列の group の名前にもする */
  label: string
  items: number[]
  selected: number
  onSelect: (v: number) => void
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const labelId = React.useId()
  // 列は開くたびに作り直される（閉じると PopoverContent ごと外れる）。開いた直後の 1 回だけ即時に寄せる
  const scrolledOnceRef = React.useRef(false)

  React.useEffect(() => {
    const el = ref.current?.querySelector(`[data-selected="true"]`) as HTMLElement | null
    // #1063: 開いた直後はフォーカスを選択中のボタンへ入れるので、スクロールも即時にして位置をずらさない。
    // 開いたまま値が変わったときは、これまでどおり滑らかに寄せる
    el?.scrollIntoView({ block: "center", behavior: scrolledOnceRef.current ? "smooth" : "auto" })
    scrolledOnceRef.current = true
  }, [selected])

  // 選択中は背景色だけでなく aria-pressed でも伝える。数字だけでは時か分か分からないので、
  // 見出しを名前に持つ group でまとめる（読み上げ: 「時、グループ / 09、切り替えボタン、オン」）
  return (
    <>
      <div id={labelId} className="typo-label-xs text-[var(--Text-Low-Emphasis)] text-center mb-1">{label}</div>
      <div
        ref={ref}
        role="group"
        aria-labelledby={labelId}
        className="flex flex-col overflow-y-auto h-48 scrollbar-hide snap-y snap-mandatory"
      >
        {items.map((v) => (
          <button
            key={v}
            type="button"
            data-selected={v === selected}
            aria-pressed={v === selected}
            onClick={() => onSelect(v)}
            className={cn(
              "shrink-0 h-10 flex items-center justify-center rounded-lg typo-body-md transition-colors snap-center",
              v === selected
                ? "bg-[var(--Brand-Primary)] text-[var(--Text-on-Inverse)]"
                : "text-[var(--Text-High-Emphasis)] hover:bg-[var(--Surface-Secondary)]"
            )}
          >
            {pad2(v)}
          </button>
        ))}
      </div>
    </>
  )
}

/**
 * #1063: 開いたときの最初のフォーカスを、時の列の選択中のボタン（値が無いときは先頭の「00」）に入れる
 * （PopoverContent の onOpenAutoFocus）。
 *
 * Radix の既定は中の最初の操作子（時の列の先頭「00」）へフォーカスする。列は選択中の時が真ん中に来るよう
 * スクロールするので「00」は見えない位置にあり、そのまま Enter / Space を押すと時刻が 0 時に変わっていた。
 * 選択中のボタンが見つからないときは何もせず、Radix の既定に任せる。
 */
function focusSelectedHourOnOpen(event: Event) {
  const content = event.currentTarget
  if (!(content instanceof HTMLElement)) return
  const selected = content.querySelector<HTMLElement>('[data-slot="time-picker-hours"] [data-selected="true"]')
  if (!selected) return
  event.preventDefault()
  // 選択中への寄せは列の useEffect が先に済ませている（即時）。ここで二重にスクロールさせない
  selected.focus({ preventScroll: true })
}

function TimePicker({
  id,
  value,
  onChange,
  placeholder: placeholderProp,
  disabled = false,
  minuteStep = 1,
  className,
  triggerLabel,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
}: TimePickerProps) {
  const defaultLabels = useKskLabels()
  const placeholder = placeholderProp ?? defaultLabels.timePickerPlaceholder
  const [open, setOpen] = React.useState(false)
  const parsed = parseTime(value)

  const hours = Array.from({ length: 24 }, (_, i) => i)
  const minutes = Array.from(
    { length: Math.ceil(60 / minuteStep) },
    (_, i) => i * minuteStep
  )

  const currentH = parsed?.h ?? 0
  const currentM = parsed?.m ?? 0

  const handleH = (h: number) => onChange?.(`${pad2(h)}:${pad2(currentM)}`)
  const handleM = (m: number) => onChange?.(`${pad2(currentH)}:${pad2(m)}`)

  const displayValue = parsed ? `${pad2(parsed.h)}:${pad2(parsed.m)}` : null

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          data-slot="time-picker-trigger"
          disabled={disabled}
          aria-expanded={open}
          aria-label={triggerLabel ?? (displayValue ? undefined : placeholder)}
          aria-describedby={ariaDescribedBy}
          aria-invalid={ariaInvalid}
          className={cn(
            "flex h-[var(--Field-Height-Md)] w-full items-center justify-between rounded-[var(--Field-Radius)] border border-[var(--Border-Control,var(--Border-Medium-Emphasis))] bg-[var(--Surface-Primary)] px-[var(--Field-Padding-X-Md)] typo-body-md transition-colors focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
            open
              ? "border-[var(--Border-Accent-Primary)] ring-[3px] ring-[var(--Focus-High-Emphasis)]"
              : "border-[var(--Border-Control,var(--Border-Medium-Emphasis))] hover:border-[var(--Border-High-Emphasis)]",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "aria-invalid:border-[var(--Border-Caution)] aria-invalid:ring-[var(--Caution-Base)] aria-invalid:focus-visible:ring-[var(--Caution-Base)]",
            displayValue ? "text-[var(--Text-High-Emphasis)]" : "text-[var(--Text-Low-Emphasis)]",
            className
          )}
        >
          <span>{displayValue ?? placeholder}</span>
          {clockIcon}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-44 p-3" align="start" onOpenAutoFocus={focusSelectedHourOnOpen}>
        <div className="flex gap-2 items-start">
          {/* Hour column */}
          <div className="flex-1" data-slot="time-picker-hours">
            <TimePickerColumn label={defaultLabels.timePickerHour} items={hours} selected={currentH} onSelect={handleH} />
          </div>
          <div className="flex items-center justify-center h-48 typo-heading-md text-[var(--Text-Low-Emphasis)] select-none pt-6">:</div>
          {/* Minute column */}
          <div className="flex-1">
            <TimePickerColumn label={defaultLabels.timePickerMinute} items={minutes} selected={currentM} onSelect={handleM} />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export { TimePicker }
