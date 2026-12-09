/**
 * P053: @layer の外で、タグ / role / 汎用属性セレクタに寸法・余白・角丸・文字サイズ・outline を当てない
 *
 * 由来: belle-todo（2026-10-01）。消費側の globals.css に @layer 無しで書いた
 *   `[role="radio"] { min-height: 44〜52px }`   → DS Chip（32px）が見た目ごと膨らむ
 *   `:focus-visible { outline; border-radius: 8px }` → pill のボタンがフォーカス中だけ角ばる・
 *                                                     DS 部品でフォーカス枠が二重になる
 *   `input:focus-visible { border-radius: 16px }`    → 入力欄の角丸がフォーカス中だけ変わる
 *   `nav { padding-bottom: env(safe-area-inset-bottom) }` → 浮いたタブバーに safe-area が二重
 * がいずれも DS の見た目を壊した。CSS の仕様上、layer 外の宣言は @layer の中の宣言
 * （Tailwind / DS のユーティリティは @layer utilities）に詳細度と無関係に勝つため、
 * DS 部品の className では打ち消せない。
 *
 * 報告しないもの（誤検知を出さない方を優先）:
 * - @layer の中（base に置けば DS のユーティリティが勝つ）・@theme の中
 * - クラスで始まるセレクタ（消費側の独自クラス）、html / body / :root / *、keyframes
 * - data-slot を含むセレクタ（DS の公開 data-slot を明示的に狙う・:not([data-slot]) で外すのは意図的）
 *
 * CSS の入れ子（nesting）は、親と子の宣言をそれぞれのルールとして分けて数える。子のセレクタの
 * `&` は親のセレクタに置き換えて判定し、`&` の無い子は書かれたセレクタのまま判定する。
 */

const PROPS = ["min-height", "height", "padding", "border-radius", "font-size", "line-height", "outline"]
// 接尾辞 (-bottom / -left 等) は全候補に掛ける (padding-bottom / outline-offset 等)
const PROP_RE = new RegExp(String.raw`(?:^|[;{\s])((?:${PROPS.join("|")})(?:-[a-z]+)?)\s*:`)

/** コメントを同じ長さの空白に置き換える（行番号を保つ） */
function maskCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, " "))
}

/** セレクタ群をカンマで分ける。:is(a, button) / :not(...) / [a="b,c"] の中のカンマでは分けない */
export function splitSelectors(prelude) {
  const out = []
  let depth = 0
  let current = ""
  for (const ch of prelude) {
    if (ch === "(" || ch === "[") depth++
    else if (ch === ")" || ch === "]") depth--
    if (ch === "," && depth === 0) {
      out.push(current)
      current = ""
      continue
    }
    current += ch
  }
  out.push(current)
  return out.map((selector) => selector.trim()).filter(Boolean)
}

/** DS 部品にも当たりうるセレクタか */
export function isBroadSelector(selector) {
  if (/^(?:html|body|:root|::selection|\*)(?![\w-])/.test(selector)) return false
  if (/^\./.test(selector)) return false
  if (/^(?:\d+(?:\.\d+)?%|from|to)$/.test(selector)) return false
  if (/data-slot/.test(selector)) return false
  return true
}

/** 直近の祖先のスタイルルール（入れ子の @media 等は飛ばす） */
function nearestRule(stack) {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i].kind === "rule") return stack[i]
  }
  return null
}

/**
 * CSS の入れ子（nesting）の子セレクタのうち `&` を含むものを、親のセレクタに置き換える
 * （`&.is-front` を `&` のまま判定すると、クラス起点の親の下でも「DS に当たりうる」になる）。
 * `&` の無い子は、従来どおり書かれたセレクタのまま判定する（判定の基準は変えない）。
 */
function resolveNestedSelectors(selectors, parentSelectors) {
  if (!parentSelectors) return selectors
  const resolved = []
  for (const selector of selectors) {
    if (!selector.includes("&")) {
      resolved.push(selector)
      continue
    }
    for (const parent of parentSelectors) resolved.push(selector.split("&").join(parent))
  }
  return resolved
}

/** body から入れ子のスタイルルールの範囲（絶対位置）を除く */
function ownBody(css, start, end, childRanges) {
  let body = ""
  let cursor = start
  for (const [childStart, childEnd] of childRanges) {
    body += css.slice(cursor, childStart)
    cursor = childEnd
  }
  return body + css.slice(cursor, end)
}

/**
 * @returns {{ line: number, selector: string, property: string }[]}
 */
export function inspectUnlayeredGlobalOverrides(source) {
  const css = maskCssComments(source)
  const findings = []
  const stack = []
  let segmentStart = 0
  let quote = null
  for (let index = 0; index < css.length; index++) {
    const ch = css[index]
    // 文字列の中の ; { } では区切らない（[title="a;b"]・content: "}" 等）。
    // CSS の字句と同じく、\ は次の 1 文字をエスケープし（.before\:content-\[\'\'\] の \' は
    // 文字列の始まりではない）、閉じていない文字列は改行で終わる
    if (ch === "\\") {
      index++
      continue
    }
    if (quote) {
      if (ch === quote || ch === "\n") quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (ch === "{") {
      const prelude = css.slice(segmentStart, index)
      const trimmed = prelude.trim()
      const kind = /^@layer\b/.test(trimmed) ? "layer" : /^@theme\b/.test(trimmed) ? "theme" : /^@/.test(trimmed) ? "at" : "rule"
      // 行番号はセレクタの先頭（前置の空白・改行を除いた位置）で数える
      const leading = prelude.length - prelude.trimStart().length
      const selectorStart = segmentStart + leading
      const parentRule = kind === "rule" ? nearestRule(stack) : null
      const selectors =
        kind === "rule" ? resolveNestedSelectors(splitSelectors(trimmed), parentRule?.selectors) : null
      stack.push({ kind, selectors, bodyStart: index + 1, selectorStart, childRanges: [] })
      segmentStart = index + 1
    } else if (ch === "}") {
      const block = stack.pop()
      if (block && block.kind === "rule") {
        // 入れ子のルールの宣言は、そのルール自身として判定する（親の宣言に数えない）
        nearestRule(stack)?.childRanges.push([block.selectorStart, index + 1])
        const insideLayer = stack.some((entry) => entry.kind === "layer" || entry.kind === "theme")
        const body = ownBody(css, block.bodyStart, index, block.childRanges)
        const match = !insideLayer && body.match(PROP_RE)
        if (match) {
          const broad = block.selectors.filter(isBroadSelector)
          if (broad.length > 0) {
            const line = css.slice(0, block.selectorStart).split("\n").length
            findings.push({ line, selector: broad.join(", "), property: match[1] })
          }
        }
      }
      segmentStart = index + 1
    } else if (ch === ";") {
      // @import / @charset 等の文、またはルールの中の宣言の終わり。
      // 宣言の後ろに入れ子のルールが来ても、セレクタに宣言文を混ぜない
      segmentStart = index + 1
    }
  }
  return findings
}
