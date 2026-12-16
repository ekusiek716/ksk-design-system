/**
 * vitest browser mode の setupFiles。テストファイルごとの開始時に gc を呼び、
 * 前のファイルのレンダラーが持っていたメモリを回収する（KSK_BROWSER_GC=1 のときだけ読み込まれる。
 * 設定は vitest.browser-memory.ts）。`window.gc` は chromium を `--js-flags=--expose-gc` で
 * 起動したときだけ存在する。無ければ何もしない。
 */
const gc = (globalThis as { gc?: () => void }).gc
if (typeof gc === "function") gc()
