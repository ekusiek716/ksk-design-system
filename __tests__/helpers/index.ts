/**
 * 新しいテストが使う共通の道具（jsdom 用）。ファイルの先頭に `@vitest-environment jsdom` を書き、
 * `import { mount, stubDisplayPreferences, fixTime } from "./helpers"` で使う。
 *
 *   mount.ts               部品を出す・テスト後に自動で外す（createRoot / act 環境 / afterEach の代わり）
 *   dom-stubs.ts           matchMedia / ResizeObserver / IntersectionObserver / scrollIntoView の偽物（自動で戻る）
 *   display-preferences.ts ダーク・視差効果を減らす・強制カラー等の表示設定の切り替え
 *   time.ts                時刻の固定と、act に包んだ時間送り
 *
 * import するだけで、各 module が `afterEach` に後始末を登録する。既存のテストは書き換えていない
 * （使い方は image-carousel-autoplay-pause / auto-dismiss-timer-rerender / data-table-cell-keyboard の各テスト、
 * 動作の固定は test-helpers.test.tsx を参照）。画像の寸法の偽物（fake-image.ts）は用途が狭いので別に置いている。
 */
// 後始末は afterEach の登録の逆順（後に登録したものが先）で走る。部品を外す mount を最後に
// 登録して、偽の時計・偽の DOM API が生きている間に外す（外すときの cleanup が呼ぶものを残す）。
export * from "./dom-stubs"
export * from "./display-preferences"
export * from "./time"
export * from "./mount"
