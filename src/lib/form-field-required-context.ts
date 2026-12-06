import * as React from "react"

/**
 * FormField（as="field"）の required と、RhfFormField 系の FormItem の中の `FormLabel required`（内部用・public export しない）。
 * どちらも「*」「必須」を aria-hidden で描くだけなので、そのままでは入力欄に必須が伝わらない。
 * Input / Textarea（とそれを描く AutoGrowTextarea・Commit* 等）はこの値を読み、呼び出し側が
 * aria-required / required を渡していなければ aria-required="true" を自分に付ける。
 * 子へ cloneElement で注入しないのは、div で包んだ子や button を描く部品に付くと
 * aria-required を持てない要素になり（axe: aria-allowed-attr）、子が複数のときに届かないため。
 * React の context はポータルも越えるので、FormField の中で Popover 等に DS の Input を描くと、そちらにも付く。
 * Input（ui/）も参照するため lib/ に置く（ui/ は patterns/ に依存できない）。
 */
const FormFieldRequiredContext = React.createContext(false)

/**
 * aria-required を足す input の type（テキスト・数値・日付時刻の入力欄）。未指定は text。
 * checkbox / radio / range / color / file / button 系は足さない（単体の FormField で必須を表す使い方ではないため）。
 */
const ARIA_REQUIRED_INPUT_TYPES = new Set([
  "text", "email", "password", "search", "tel", "url", "number",
  "date", "datetime-local", "month", "week", "time",
])

/**
 * Input / Textarea が付ける aria-required を決める。
 * 呼び出し側の aria-required を最優先し（false で止められる。明示の undefined は「指定なし」）、
 * ネイティブの required（それ自体で必須が伝わる）があれば足さない。
 */
function useFormFieldAriaRequired(
  ariaRequired: React.AriaAttributes["aria-required"],
  required: boolean | undefined,
  inputType?: string,
): React.AriaAttributes["aria-required"] {
  const fieldRequired = React.useContext(FormFieldRequiredContext)
  if (ariaRequired !== undefined) return ariaRequired
  if (!fieldRequired || required) return undefined
  if (inputType !== undefined && !ARIA_REQUIRED_INPUT_TYPES.has(inputType)) return undefined
  return true
}

export { FormFieldRequiredContext, useFormFieldAriaRequired }
