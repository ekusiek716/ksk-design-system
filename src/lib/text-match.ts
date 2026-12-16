/**
 * 候補の絞り込みに使う共通の照合（Combobox / MultiSelect）。
 *
 * 日本語の検索では、利用者が打つ文字と候補の文字が見た目も意味も同じなのに、文字コードだけ違うことが多い。
 * 次の違いは同じものとして当てる:
 *  - 大文字・小文字（`Tokyo` / `tokyo`）
 *  - 全角・半角（`ＡＢＣ１２３` / `ABC123`、半角カナ `ﾄｳｷｮｳ` / `トウキョウ`）。NFKC でそろえる
 *  - ひらがな・カタカナ（`とうきょう` / `トウキョウ`）
 *  - 漢字に挟まれた「ヶ / ケ / ヵ / が」（`市ヶ谷` / `市ケ谷`・`霞が関` / `霞ケ関`）
 *
 * 同一視は「追加で当てる」だけで、素の部分一致は失わない。ノ/の・長音・濁点の有無などは
 * 広げすぎになるため扱わない。
 *
 * React に依存しない純関数（server で import しても安全）。
 */

const HAN = /\p{Script=Han}/u
// 文言ではなく文字コードの表なので、コードポイントで持つ（日本語直書きの検査対象外）。
const KATAKANA_FIRST = 0x30a1 // ァ
const KATAKANA_LAST = 0x30f6 // ヶ
const KATAKANA_TO_HIRAGANA = 0x60
// カタカナ→ひらがな変換後の「ヶ / ケ / ヵ / が」（ゖ U+3096 / け U+3051 / ゕ U+3095 / が U+304C）。
const KE_CANONICAL = String.fromCharCode(0x3096)
const KE_VARIANTS = new Set([0x3096, 0x3051, 0x3095, 0x304c].map((c) => String.fromCharCode(c)))

/** 文脈に依らない正規化: 大文字小文字・全角半角（NFKC）・カタカナ→ひらがな。 */
export function normalizeSearchText(text: string): string {
  return Array.from(text.normalize("NFKC").toLowerCase(), (c) => {
    const code = c.charCodeAt(0)
    return code >= KATAKANA_FIRST && code <= KATAKANA_LAST ? String.fromCharCode(code - KATAKANA_TO_HIRAGANA) : c
  }).join("")
}

/**
 * 表記ゆれ用の正規化。normalizeSearchText に加えて、漢字に挟まれた「ヶ/ケ/ヵ/が」を同じ字にする。
 * 直後が文字列の終わりでも同一視する（「市ヶ」まで打った途中でも当たるように）。`isQuery` のときは
 * 先頭の直前を漢字とみなす（「ヶ谷」「が関」と打っても候補側の「漢字 + ケ」に当たるように）。
 */
function normalizeKeVariants(base: string, isQuery: boolean): string {
  const chars = Array.from(base)
  return chars
    .map((c, i) => {
      if (!KE_VARIANTS.has(c)) return c
      const prev = chars[i - 1]
      const next = chars[i + 1]
      const prevIsHan = prev == null ? isQuery : HAN.test(prev)
      const nextIsHanOrEnd = next == null || HAN.test(next)
      return prevIsHan && nextIsHanOrEnd ? KE_CANONICAL : c
    })
    .join("")
}

/**
 * `texts` のどれかに `query` が部分一致すれば true。`query` は前後の空白を除いたものを渡す
 * （空文字は何にでも当たる）。
 */
export function matchesText(texts: string | readonly string[], query: string): boolean {
  const qBase = normalizeSearchText(query)
  const qKe = normalizeKeVariants(qBase, true)
  const list = typeof texts === "string" ? [texts] : texts
  return list.some((text) => {
    const base = normalizeSearchText(text)
    return base.includes(qBase) || normalizeKeVariants(base, false).includes(qKe)
  })
}
