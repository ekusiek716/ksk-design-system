/**
 * メディアクエリ文字列を「ブラウザの表示設定」に対して評価する（jsdom は CSS の @media を評価しない）。
 * display-preferences.ts（設定を切り替える偽の matchMedia）と、dom-stubs.ts の stubDomApis が使う。
 *
 * 読める形: `(feature: value)` / `(feature)` を `and` でつないだもの、`,`（または）、`screen` / `all` /
 * `only screen`、`(min-width: 768px)` `(max-width: 48rem)`（px / rem / em。1rem = 16px）、
 * 範囲の書き方 `(width >= 768px)` `(width < 600px)`。対応する feature は DisplayPreferences の項目。
 * 読めない形（`not`・未対応の feature・`print` 等）は **throw する**。黙って false にすると、
 * 違う分岐を通ったテストが「通る」ので、読めるようにするか、そのテストでは別の偽物を使う。
 */

export interface DisplayPreferences {
  /** prefers-color-scheme: dark（既定 false = light） */
  dark?: boolean
  /** prefers-reduced-motion: reduce（既定 false = no-preference） */
  reducedMotion?: boolean
  /** forced-colors: active（既定 false = none） */
  forcedColors?: boolean
  /** prefers-contrast（既定 "no-preference"） */
  contrast?: "more" | "less" | "custom" | "no-preference"
  /** prefers-reduced-transparency: reduce（既定 false） */
  reducedTransparency?: boolean
  /** hover / any-hover: hover（既定 true = マウス） */
  hover?: boolean
  /** pointer / any-pointer（既定 "fine"） */
  pointer?: "fine" | "coarse" | "none"
  /** width 系の比較に使う画面幅（px。既定 1024） */
  viewportWidth?: number
}

export const DEFAULT_DISPLAY_PREFERENCES: Required<DisplayPreferences> = {
  dark: false,
  reducedMotion: false,
  forcedColors: false,
  contrast: "no-preference",
  reducedTransparency: false,
  hover: true,
  pointer: "fine",
  viewportWidth: 1024,
}

/** `768px` / `48rem` / `48em` を px にする。 */
function toPx(raw: string, query: string): number {
  const match = /^(\d+(?:\.\d+)?)(px|rem|em)$/.exec(raw.trim())
  if (!match) throw unsupported(query, `長さ「${raw}」は px / rem / em だけ読めます`)
  return match[2] === "px" ? Number(match[1]) : Number(match[1]) * 16
}

function unsupported(query: string, why: string): Error {
  return new Error(`stubDisplayPreferences が読めないメディアクエリ: ${query}（${why}）。__tests__/helpers/display-query.ts に対応を足してください`)
}

/** `(...)` 1 件を評価する。 */
function evaluateFeature(raw: string, prefs: Required<DisplayPreferences>, query: string): boolean {
  const text = raw.trim()
  if (text === "screen" || text === "only screen" || text === "all") return true
  const range = /^\(\s*width\s*(>=|<=|>|<|=)\s*([^)]+?)\s*\)$/.exec(text)
  if (range) {
    const limit = toPx(range[2], query)
    const width = prefs.viewportWidth
    switch (range[1]) {
      case ">=":
        return width >= limit
      case "<=":
        return width <= limit
      case ">":
        return width > limit
      case "<":
        return width < limit
      default:
        return width === limit
    }
  }
  const match = /^\(\s*([a-z-]+)\s*(?::\s*([^)]+?))?\s*\)$/.exec(text)
  if (!match) throw unsupported(query, `「${text}」の形を読めません`)
  const feature = match[1]
  const value = match[2]?.trim()
  const booleanForm = value === undefined
  switch (feature) {
    case "prefers-color-scheme":
      return booleanForm ? true : value === (prefs.dark ? "dark" : "light")
    case "prefers-reduced-motion":
      return booleanForm ? prefs.reducedMotion : value === (prefs.reducedMotion ? "reduce" : "no-preference")
    case "forced-colors":
      return booleanForm ? prefs.forcedColors : value === (prefs.forcedColors ? "active" : "none")
    case "prefers-contrast":
      return booleanForm ? prefs.contrast !== "no-preference" : value === prefs.contrast
    case "prefers-reduced-transparency":
      return booleanForm ? prefs.reducedTransparency : value === (prefs.reducedTransparency ? "reduce" : "no-preference")
    case "hover":
    case "any-hover":
      return booleanForm ? prefs.hover : value === (prefs.hover ? "hover" : "none")
    case "pointer":
    case "any-pointer":
      return booleanForm ? prefs.pointer !== "none" : value === prefs.pointer
    case "min-width":
      if (booleanForm) throw unsupported(query, "min-width に値がありません")
      return prefs.viewportWidth >= toPx(value, query)
    case "max-width":
      if (booleanForm) throw unsupported(query, "max-width に値がありません")
      return prefs.viewportWidth <= toPx(value, query)
    default:
      throw unsupported(query, `feature「${feature}」は未対応です`)
  }
}

/** メディアクエリ文字列（`,` で または、`and` で かつ）を設定に対して評価する。読めない形は throw する。 */
export function matchesDisplayQuery(query: string, prefs: DisplayPreferences = {}): boolean {
  const resolved = { ...DEFAULT_DISPLAY_PREFERENCES, ...prefs }
  if (/(^|[\s,(])not\s/i.test(query)) throw unsupported(query, "`not` は未対応です")
  return query.split(",").some((alternative) => alternative.split(/\s+and\s+/i).every((part) => evaluateFeature(part, resolved, query)))
}
