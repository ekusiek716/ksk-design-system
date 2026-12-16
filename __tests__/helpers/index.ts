/**
 * 新しいテストが使う共通の道具（jsdom 用）。ファイルの先頭に `@vitest-environment jsdom` を書き、
 * `import { mount, stubDisplayPreferences, fixTime } from "./helpers"` で使う。
 *
 *   mount.ts               部品を出す・テスト後に自動で外す（createRoot / act 環境 / afterEach の代わり）
 *   dom-stubs.ts           matchMedia / ResizeObserver / IntersectionObserver / scrollIntoView の偽物（自動で戻る）
 *   display-preferences.ts ダーク・視差効果を減らす・強制カラー等の表示設定の切り替え（読めるクエリは display-query.ts）
 *   time.ts                時刻の固定と、act に包んだ時間送り
 *   cleanup.ts             上の後始末を 1 本の afterEach にまとめる（部品 → DOM の偽物 → 時計の順に走る。
 *                          import の順や vitest の hooks の順には依らない）
 *
 * 後始末は、`mount()` や `stubMatchMedia()` などを呼んだ時に登録され、テストが終わると自動で走る。
 * 既存のテストの大半は、まだ自前の `createRoot` / `vi.stubGlobal` を持っている（順次寄せる）。
 * 使い方は image-carousel-autoplay-pause / auto-dismiss-timer-rerender / data-table-cell-keyboard の
 * 各テスト（この道具へ寄せた 3 ファイル）、動作の固定は test-helpers.test.tsx を参照。
 * 画像の寸法の偽物（fake-image.ts）は用途が狭いので、ここには入れず別に置いている。
 */
export * from "./cleanup"
export * from "./dom-stubs"
export * from "./display-preferences"
export * from "./time"
export * from "./mount"
