import * as React from "react"

/**
 * CheckboxGroup / RadioGroup が「いまグループ全体がエラーか」を、中の選択肢へ渡すための内部 context
 * （public export しない）。
 *
 * 選択肢の枠を赤くするだけの情報なので、子に `aria-invalid` を重複して付けない。
 * エラーの読み上げはグループ側（fieldset / radiogroup の aria-invalid と、エラー文の role="alert"）が担い、
 * 子は描画用の `data-invalid` だけを持つ（読み上げに出ない）。
 * チェックボックス・ラジオは `ui/` 内なので、どちらからも読める `lib/` に置く。
 */
const ChoiceInvalidContext = React.createContext(false)

/** 選択肢の枠を赤くする条件。未選択のときだけ、フォーカス中は控える（フォーカスの輪郭を食わない）。 */
const CHOICE_INVALID_BORDER_CLASS =
  "data-[invalid]:data-[state=unchecked]:not-focus-visible:border-[var(--Border-Caution)]"

export { ChoiceInvalidContext, CHOICE_INVALID_BORDER_CLASS }
