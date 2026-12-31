import * as React from "react"
import { cn } from "@/lib/utils"
import { isImeComposing } from "@/lib/ime"
import { addStep } from "@/lib/step-value"
import { useKskLabels } from "./ksk-labels"

interface NumberInputProps extends Omit<React.ComponentProps<"input">, "value" | "onChange" | "type" | "size" | "min" | "max" | "step" | "defaultValue"> {
  value?: number
  onChange?: (value: number) => void
  min?: number
  max?: number
  step?: number
  /**
   * フォーカスを外したときの表示を整える（例: 通貨の `¥1,000`）。フォーカス中は数だけを出す。
   * 数の欄は中身に合わせて広がるので、長い文字列でも切れない（最小幅は sm=32px・md=40px）。
   * 「か月」「年」「個」のような単位は format に混ぜず `unit` に渡す（数の右に出て、読み上げにも伝わる）。
   */
  format?: (value: number) => string
  /**
   * 数の右（「＋」の左）に出す単位の文字（例: "か月" / "年" / "個"）。欄の値には入らず、
   * フォーカス中も出たまま。読み上げには、欄の aria-describedby の先頭に単位を入れて伝える
   * （呼び出し側・FormField の説明文とエラーはその後ろに残る）。省略時は何も出さない（issue #1010）。
   */
  unit?: string
  placeholder?: string
  disabled?: boolean
  size?: "sm" | "md"
  className?: string
  /** 減算ボタンの aria-label。省略時は KskLabelsProvider の `numberInputDecrement`（Provider 無しは "減らす"。locale="en" で "Decrease"） */
  decrementLabel?: string
  /** 加算ボタンの aria-label。省略時は KskLabelsProvider の `numberInputIncrement`（Provider 無しは "増やす"。locale="en" で "Increase"） */
  incrementLabel?: string
}

// minW: 数の欄の最小幅（以前の固定幅と同じ）。中身がこれより長いときだけ欄が広がる（issue #1010）。
// 欄そのものではなく寸法用の写し（::before）に付ける（下の Value のコメント）
const SIZE = {
  sm: { wrap: "h-9 gap-2", btn: "w-8 h-8", icon: 14, text: "typo-label-sm", minW: "before:min-w-8" },
  md: { wrap: "h-12 gap-3", btn: "w-10 h-10", icon: 16, text: "typo-body-md", minW: "before:min-w-10" },
} as const

// 文言ではなく文字コードの表なので、コードポイントで持つ（日本語直書きの検査対象外。combobox.tsx と同じ）。
const FULLWIDTH_DIGIT_0 = 0xff10 // ０（〜 ９ = 0xff19）
const NUMERIC_SYMBOL_MAP: Record<number, string> = {
  0xff0b: "+", // ＋
  0xff0c: ",", // ，
  0xff0d: "-", // －
  0xff0e: ".", // ．
  0x2212: "-", // − 数学のマイナス
  0x30fc: "-", // ー IME で「-」キーが変わる長音
  0x3002: ".", // 。 IME で「.」キーが変わる句点
  0xff61: ".", // ｡ 半角の句点
}

/**
 * 日本語入力（IME）が ON のまま打った数字を半角にそろえる。
 * 対象は全角の数字・符号・小数点・桁区切りと、IME で「-」「.」キーが変わる「ー」「。」だけ。
 * NFKC は使わない（丸数字・上付き・分数まで数字に変え、無効として元に戻るはずの入力が別の値で確定するため）。
 */
function toHalfWidthNumber(str: string) {
  return Array.from(str, (c) => {
    const code = c.charCodeAt(0)
    if (code >= FULLWIDTH_DIGIT_0 && code <= FULLWIDTH_DIGIT_0 + 9) return String(code - FULLWIDTH_DIGIT_0)
    return NUMERIC_SYMBOL_MAP[code] ?? c
  }).join("")
}

/** 打った文字を数に読む。読めなければ null（確定時は元の値に戻す・↑↓ は確定済みの値から増減する） */
function parseTypedNumber(str: string): number | null {
  const num = parseFloat(toHalfWidthNumber(str).replace(/[^0-9.-]/g, ""))
  return isNaN(num) ? null : num
}

function NumberInput({
  value = 0,
  onChange,
  min = -Infinity,
  max = Infinity,
  step = 1,
  format,
  unit,
  placeholder = "0",
  disabled = false,
  size = "md",
  className,
  decrementLabel: decrementLabelProp,
  incrementLabel: incrementLabelProp,
  onFocus,
  onBlur,
  onKeyDown,
  ...inputProps
}: NumberInputProps) {
  const defaultLabels = useKskLabels()
  const decrementLabel = decrementLabelProp ?? defaultLabels.numberInputDecrement
  const incrementLabel = incrementLabelProp ?? defaultLabels.numberInputIncrement
  const [raw, setRaw] = React.useState(String(value))
  const [focused, setFocused] = React.useState(false)
  // フォーカス後に利用者が打ったか。打っていなければ ↑↓・確定は value（親が途中で変えた値を含む）から
  const [edited, setEdited] = React.useState(false)
  // フォーカス中に親が value を変えた（フォームのリセット等）とき、打っていなければ表示中の raw も
  // 新しい value にそろえる。そろえないと古い raw が表示され、確定（blur / Enter）で親の更新を上書きする。
  // NaN でも止まるよう Object.is で比べる
  const [prevValue, setPrevValue] = React.useState(value)
  if (!Object.is(prevValue, value)) {
    setPrevValue(value)
    if (focused && !edited) setRaw(String(value))
  }

  const commit = (str: string) => {
    setEdited(false)
    const num = parseTypedNumber(str)
    if (num === null) { setRaw(String(value)); return }
    const clamped = Math.min(max, Math.max(min, num))
    setRaw(String(clamped))
    onChange?.(clamped)
  }

  // base: 増減の起点。ボタンは確定済みの value、キーボードの ↑↓ は打っている途中の値（keyboardBase）
  // 足し引きの結果は起点と刻みの小数の桁で丸めてから範囲に収める（0.2 + 0.1 を 0.3 にする。issue #1059）
  const increment = (base = value) => {
    setEdited(false)
    const next = Math.min(max, addStep(base, step))
    setRaw(String(next))
    onChange?.(next)
  }

  const decrement = (base = value) => {
    setEdited(false)
    const next = Math.max(min, addStep(base, -step))
    setRaw(String(next))
    onChange?.(next)
  }

  // フォーカス中に ↑↓ を押したら、打っている途中の値から増減する（打った値を捨てて value から
  // 増減しない）。打った値は確定時と同じく範囲に収めてから使う。数として読めない入力なら value から。
  const keyboardBase = () => {
    // 打っていなければ value のまま。raw と value の比較で判断しない: 親がフォーカス中に value を
    // 変えた（フォームのリセット等）とき、フォーカス時に写した古い raw を打った値と取り違えるため
    if (!focused || !edited) return value
    const typed = parseTypedNumber(raw)
    return typed === null ? value : Math.min(max, Math.max(min, typed))
  }

  const blurredValue = format ? format(value) : String(value)
  const displayValue = focused ? raw : blurredValue
  const s = SIZE[size]
  const unitId = React.useId()
  const hasUnit = unit != null && unit !== ""
  const describedBy = hasUnit
    ? [unitId, inputProps["aria-describedby"]].filter(Boolean).join(" ")
    : inputProps["aria-describedby"]

  const btnBase = cn(
    "flex items-center justify-center rounded-full border border-[var(--Border-Control,var(--Border-Medium-Emphasis))] shrink-0 ksk-press-strong select-none",
    s.btn,
    "border-[var(--Border-Control,var(--Border-Medium-Emphasis))] text-[var(--Object-Medium-Emphasis)]",
    "hover:border-[var(--Brand-Primary)] hover:text-[var(--Text-Accent-Primary)] hover:bg-[var(--Brand-Ultra-Light)]",
    "disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:border-[var(--Border-Control,var(--Border-Medium-Emphasis))] disabled:hover:text-[var(--Object-Medium-Emphasis)] disabled:hover:bg-transparent"
  )

  return (
    <div
      data-slot="number-input"
      className={cn("inline-flex items-center", s.wrap, disabled && "opacity-50 pointer-events-none", className)}
    >
      {/* Decrement */}
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled || value <= min}
        onClick={() => decrement()}
        aria-label={decrementLabel}
        className={btnBase}
      >
        <svg width={s.icon} height={s.icon} viewBox="0 0 16 16" fill="none">
          <path d="M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {/* Value（+ 単位）
          以前は欄の幅が sm=32px・md=40px に固定で、format の「0.5か月」「¥1,000」や打った長い数が切れていた
          （issue #1010）。同じ格子のセルに見えない寸法用の写し（疑似要素の文字なので DOM のテキストにも
          読み上げにも出ない）を重ね、欄の幅を「最小幅・フォーカスを外した表示・いま欄にある文字」の
          いちばん広いものにする。フォーカスを外した表示も写すので、フォーカスで数だけ（「1000」）に
          変わっても欄は縮まず「＋」が動かない。写しの右の 2px はカーソルの分（WebKit は文字の後ろに
          カーソルの幅を足して測り、ちょうどの幅だと末尾にカーソルがあるとき文字が 1〜2px 横にずれる）。
          文字の幅が最小幅より 2px 以上狭い短い数（DS 既定の書体の sm で「123」「12.5」「-12」程度）は
          最小幅に収まり、寸法は以前と同じ。
          欄（input）は w-0 + min-w-full で列の幅の計算に加わらず、決まった列の幅いっぱいに広がる。input の
          既定の幅（size 属性と書体の「最大の文字幅」で決まる）を列へ持ち込むと、書体によっては短い数でも
          欄が広がる（Linux の chromium で size=1 でも sm 34px・md 45px になった）。最小幅は写しの側に付ける。 */}
      <span
        data-slot="number-input-field"
        data-value-text={blurredValue || placeholder}
        data-input-text={displayValue || placeholder}
        className={cn(
          "inline-grid items-center tabular-nums",
          s.text,
          s.minW,
          "before:invisible before:col-start-1 before:row-start-1 before:h-0 before:pr-0.5 before:whitespace-pre before:content-[attr(data-value-text)]",
          "after:invisible after:col-start-1 after:row-start-1 after:h-0 after:pr-0.5 after:whitespace-pre after:content-[attr(data-input-text)]"
        )}
      >
        <input
          {...inputProps}
          aria-describedby={describedBy}
          type="text"
          inputMode="decimal"
          value={displayValue}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(e) => { setEdited(true); setRaw(e.target.value) }}
          onFocus={(e) => { setEdited(false); setFocused(true); setRaw(String(value)); onFocus?.(e) }}
          onBlur={(e) => { setFocused(false); commit(e.target.value); onBlur?.(e) }}
          onKeyDown={(e) => {
            onKeyDown?.(e)
            if (e.defaultPrevented) return
            // IME 変換中は Enter が「確定」、ArrowUp/Down が「変換候補の選択」なので、
            // blur / 増減に横取りさせない（issue #301 と同一原因。全角数字入力時に起きる）。
            if (isImeComposing(e)) return
            if (e.key === "Enter") (e.target as HTMLInputElement).blur()
            if (e.key === "ArrowUp") { e.preventDefault(); increment(keyboardBase()) }
            if (e.key === "ArrowDown") { e.preventDefault(); decrement(keyboardBase()) }
          }}
          className={cn(
            "col-start-1 row-start-1 w-0 min-w-full text-center bg-transparent focus-visible:outline-hidden text-[var(--Text-High-Emphasis)] placeholder:text-[var(--Text-Low-Emphasis)] tabular-nums",
            s.text
          )}
        />
        {hasUnit && (
          <span
            id={unitId}
            data-slot="number-input-unit"
            className="col-start-2 row-start-1 pl-0.5 whitespace-nowrap text-[var(--Text-Medium-Emphasis)]"
          >
            {unit}
          </span>
        )}
      </span>

      {/* Increment */}
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled || value >= max}
        onClick={() => increment()}
        aria-label={incrementLabel}
        className={btnBase}
      >
        <svg width={s.icon} height={s.icon} viewBox="0 0 16 16" fill="none">
          <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  )
}

export { NumberInput }
export type { NumberInputProps }
