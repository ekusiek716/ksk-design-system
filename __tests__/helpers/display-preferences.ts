/**
 * ブラウザの表示設定（ダーク・視差効果を減らす・強制カラー・コントラスト・ポインタ・画面幅）を
 * テストの中で切り替える。`window.matchMedia` を差し替えるので、`matchMedia` で設定を読む部品
 * （Carousel の自動送り・Toast のアニメーション・ResponsiveDialog の幅判定など）が対象。
 * CSS の `@media` は jsdom では評価されないので、ここでは検証できない（実ブラウザの
 * `__tests__/browser/` と Storybook の play 関数で確かめる）。
 *
 *   const prefs = stubDisplayPreferences({ reducedMotion: true })
 *   mount(<ImageCarousel autoPlay={1000} />)
 *   prefs.set({ reducedMotion: false })   // 設定を変えた、と購読している部品へ通知する
 *
 * 読めるクエリ: prefers-color-scheme / prefers-reduced-motion / prefers-contrast /
 * prefers-reduced-transparency / forced-colors / hover / any-hover / pointer / any-pointer /
 * min-width / max-width（px）/ screen・all。`and` と `,`（または）に対応し、`not` と未知の
 * feature は不一致（false）として扱う。
 */
import { stubMatchMedia, type MatchMediaStub } from "./dom-stubs"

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
  /** min-width / max-width の比較に使う画面幅（px。既定 1024） */
  viewportWidth?: number
}

const DEFAULTS: Required<DisplayPreferences> = {
  dark: false,
  reducedMotion: false,
  forcedColors: false,
  contrast: "no-preference",
  reducedTransparency: false,
  hover: true,
  pointer: "fine",
  viewportWidth: 1024,
}

/** `(feature: value)` / `(feature)` 1 件を評価する。 */
function evaluateFeature(raw: string, prefs: Required<DisplayPreferences>): boolean {
  const text = raw.trim()
  if (text === "screen" || text === "all") return true
  const match = /^\(\s*([a-z-]+)\s*(?::\s*([^)]+?))?\s*\)$/.exec(text)
  if (!match) return false
  const feature = match[1]
  const value = match[2]?.trim()
  switch (feature) {
    case "prefers-color-scheme":
      return value === (prefs.dark ? "dark" : "light")
    case "prefers-reduced-motion":
      return value === (prefs.reducedMotion ? "reduce" : "no-preference")
    case "forced-colors":
      return value === (prefs.forcedColors ? "active" : "none")
    case "prefers-contrast":
      return value === prefs.contrast
    case "prefers-reduced-transparency":
      return value === (prefs.reducedTransparency ? "reduce" : "no-preference")
    case "hover":
    case "any-hover":
      return value === (prefs.hover ? "hover" : "none")
    case "pointer":
    case "any-pointer":
      return value === prefs.pointer
    case "min-width":
    case "max-width": {
      const px = /^(\d+(?:\.\d+)?)px$/.exec(value ?? "")
      if (!px) return false
      return feature === "min-width" ? prefs.viewportWidth >= Number(px[1]) : prefs.viewportWidth <= Number(px[1])
    }
    default:
      return false
  }
}

/** メディアクエリ文字列（`,` で または、`and` で かつ）を設定に対して評価する。 */
export function matchesDisplayQuery(query: string, prefs: DisplayPreferences = {}): boolean {
  const resolved = { ...DEFAULTS, ...prefs }
  return query.split(",").some((alternative) => alternative.split(/\s+and\s+/i).every((part) => evaluateFeature(part, resolved)))
}

export interface DisplayPreferencesStub {
  /** 一部の設定を変え（残りは今のまま）、結果が変わったクエリの change 購読者へ通知する。 */
  set(next: DisplayPreferences): void
  /** 今の設定。 */
  get(): Required<DisplayPreferences>
  matchMedia: MatchMediaStub
}

/** 表示設定を指定して `window.matchMedia` を差し替える。指定しない項目は既定（light・動き可・強制カラーなし・マウス・幅 1024）。 */
export function stubDisplayPreferences(initial: DisplayPreferences = {}): DisplayPreferencesStub {
  let current: Required<DisplayPreferences> = { ...DEFAULTS, ...initial }
  const resolver = (query: string) => matchesDisplayQuery(query, current)
  const matchMedia = stubMatchMedia(resolver)
  return {
    matchMedia,
    get: () => current,
    set(next) {
      current = { ...current, ...next }
      matchMedia.set(resolver)
    },
  }
}
