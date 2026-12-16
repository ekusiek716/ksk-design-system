/**
 * ブラウザの表示設定（ダーク・視差効果を減らす・強制カラー・コントラスト・ポインタ・画面幅）を
 * テストの中で切り替える。`window.matchMedia` を差し替えるので、`matchMedia` で設定を読む部品
 * （ImageCarousel / ContentCarousel の自動送り、Celebration、CollapsibleChipField、MenuDrawer、
 * AdminShell、ResponsiveDialog の幅判定など）が対象。
 *
 *   const prefs = stubDisplayPreferences({ reducedMotion: true })
 *   mount(<ImageCarousel autoPlay={1000} />)
 *   prefs.set({ reducedMotion: false })   // 設定を変えた、と購読している部品へ通知する
 *
 * できないこと:
 * - CSS の `@media` は jsdom では評価されない（実ブラウザの `__tests__/browser/` と Storybook の play 関数で確かめる）。
 * - `resize` イベントと `window.innerWidth` で幅を判定する部品には、`viewportWidth` を変えても届かない
 *   （matchMedia を読む部品だけが対象。そういう部品は innerWidth を自分で変えて resize を送る）。
 * - 読めないクエリは throw する（読める形と理由は display-query.ts）。
 */
import { stubMatchMedia, type MatchMediaStub } from "./dom-stubs"
import { DEFAULT_DISPLAY_PREFERENCES, matchesDisplayQuery, type DisplayPreferences } from "./display-query"

export { matchesDisplayQuery }
export type { DisplayPreferences }

export interface DisplayPreferencesStub {
  /** 一部の設定を変え（残りは今のまま）、結果が変わったクエリの change 購読者へ通知する。 */
  set(next: DisplayPreferences): void
  /** 今の設定。 */
  get(): Required<DisplayPreferences>
  matchMedia: MatchMediaStub
}

/** 表示設定を指定して `window.matchMedia` を差し替える。指定しない項目は既定（light・動き可・強制カラーなし・マウス・幅 1024）。 */
export function stubDisplayPreferences(initial: DisplayPreferences = {}): DisplayPreferencesStub {
  let current: Required<DisplayPreferences> = { ...DEFAULT_DISPLAY_PREFERENCES, ...initial }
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
