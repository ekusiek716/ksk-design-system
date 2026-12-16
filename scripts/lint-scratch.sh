#!/bin/bash
# =============================================================
# KSK Design System — スクラッチ検出スクリプト
#
# 禁止パターンをgrepで検出し、違反があればCI失敗させる。
# 実行: bash scripts/lint-scratch.sh [ファイルパス...]
# 引数なしの場合は src 配下の全 .tsx を対象（components 本体も含む）
# ※ 生タグ系の構造チェック(1-6)のみ DS 本体(ui/patterns/icons)では
#    スキップする（プリミティブ実装は <button>/<input> 等を正当に使うため）。
#    色・typo・spacing 系チェック(7-12)は DS 本体にも適用（段階導入のため警告扱い）。
#    W1-W11 の警告系は従来どおり全ファイルに適用する。
# =============================================================

set -euo pipefail

RED='\033[0;31m'
YELLOW='\033[0;33m'
GREEN='\033[0;32m'
NC='\033[0m'
ERRORS=0
WARNINGS=0
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CLASS_START='(^|[^[:alnum:]_-])'
CLASS_END='($|[^[:alnum:]_-])'
COMMENT_LINE='(^|:)[[:space:]]*//|/\*'
# W11 専用: JSDoc 継続行（`* ...`）も除外する（doc コメント中の `<header>` 等を実タグと
# 誤検知しない）。全チェック共通の COMMENT_LINE に足すと `*render() { ... }` のような
# 正当な TSX 行まで除外されるため、W11 だけに適用する。
DOC_COMMENT_LINE="$COMMENT_LINE"'|(^|:)[[:space:]]*\*'

# 色・typo 系の検出を severity 付きで報告する。
# DS 本体(ui/patterns/icons)は段階導入として WARNING（CI は落とさない）、
# 消費側スクラッチ等は ERROR。$1=severity(err|warn) $2=メッセージ $3=該当行
report() {
  if [ "$1" = "err" ]; then
    echo -e "${RED}❌ $2${NC}"
    echo "$3" | head -3
    ERRORS=$((ERRORS + 1))
  else
    echo -e "${YELLOW}⚠️  $2${NC}"
    echo "$3" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi
}

# 検査対象: 引数があればそれを使う、なければ全 .tsx
if [ $# -gt 0 ]; then
  FILES="$@"
else
  FILES=$(find src -name '*.tsx' \
    -not -path '*/node_modules/*' \
    -not -name '*.stories.tsx' \
    -not -name '*-data.tsx' \
    2>/dev/null)
fi

echo "🔍 KSK Design System — スクラッチ検出"
echo "======================================="

for FILE in $FILES; do
  echo "$FILE" | grep -qE '\.(css|json|js|mjs)$' && continue

  # DS 本体（プリミティブ実装）か判定。
  # true の場合は生タグ系の構造チェックをスキップ（色・typo 系は適用）。
  IS_DS=false
  echo "$FILE" | grep -qE '/components/(ui|patterns|icons)/' && IS_DS=true
  HAS_DS_ESCAPE=false
  grep -q 'ksk-ds-allow-custom-ui' "$FILE" 2>/dev/null && HAS_DS_ESCAPE=true
  # 色・typo 系の severity（DS 本体は段階導入のため warn）
  SEV=err
  [ "$IS_DS" = true ] && SEV=warn

  # ──────────────────────────────────────────
  # 構造チェック（生タグ）: DS 本体ではスキップ
  # ──────────────────────────────────────────
  if [ "$IS_DS" = false ]; then

  # 1. 生の <button>
  MATCHES=$(grep -nE '<button([[:space:]>]|$)' "$FILE" 2>/dev/null \
    | grep -Ev "data-slot|asChild|Comp|Primitive|$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${RED}❌ $FILE: 生の<button> → <Button variant=\"...\" size=\"...\">を使う${NC}"
    echo "$MATCHES" | head -3
    ERRORS=$((ERRORS + 1))
  fi

  # 2. 生の <input>
  MATCHES=$(grep -nE '<input([[:space:]>]|$)' "$FILE" 2>/dev/null \
    | grep -Ev "type=\"hidden\"|type=\"search\"|type=\"file\"|data-slot|asChild|Comp|Primitive|$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${RED}❌ $FILE: 生の<input> → <Input>コンポーネントを使う${NC}"
    echo "$MATCHES" | head -3
    ERRORS=$((ERRORS + 1))
  fi

  # 3. 生の <textarea>
  MATCHES=$(grep -nE '<textarea([[:space:]>]|$)' "$FILE" 2>/dev/null \
    | grep -Ev "data-slot|asChild|Comp|Primitive|$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${RED}❌ $FILE: 生の<textarea> → <Textarea>コンポーネントを使う${NC}"
    echo "$MATCHES" | head -3
    ERRORS=$((ERRORS + 1))
  fi

  # 4. 生の <select>
  MATCHES=$(grep -nE '<select([[:space:]>]|$)' "$FILE" 2>/dev/null \
    | grep -Ev "data-slot|asChild|Comp|Primitive|$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${RED}❌ $FILE: 生の<select> → <Select>コンポーネントを使う${NC}"
    echo "$MATCHES" | head -3
    ERRORS=$((ERRORS + 1))
  fi

  # 5. 生の <table>
  MATCHES=$(grep -nE '<table([[:space:]>]|$)' "$FILE" 2>/dev/null \
    | grep -Ev "data-slot|asChild|Comp|Primitive|$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${RED}❌ $FILE: 生の<table> → DataTable等のDSコンポーネントを使う${NC}"
    echo "$MATCHES" | head -3
    ERRORS=$((ERRORS + 1))
  fi

  # 6. 生の <a href>（asChild 内を除く）
  MATCHES=""
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    LN=$(echo "$line" | cut -d: -f1)
    S=$((LN - 3)); [ $S -lt 1 ] && S=1
    if ! sed -n "${S},${LN}p" "$FILE" 2>/dev/null | grep -q 'asChild'; then
      MATCHES="${MATCHES}${line}\n"
    fi
  done < <(grep -n '<a href' "$FILE" 2>/dev/null | grep -Ev "$COMMENT_LINE" || true)
  MATCHES=$(printf "%b" "$MATCHES" | sed '/^[[:space:]]*$/d')
  if [ -n "$MATCHES" ]; then
    echo -e "${RED}❌ $FILE: 生の<a href> → <Button variant=\"link\">を使う${NC}"
    echo "$MATCHES" | head -3
    ERRORS=$((ERRORS + 1))
  fi

  fi  # ← 構造チェック（生タグ）ここまで

  # ──────────────────────────────────────────
  # 色・typo・spacing チェック: DS 本体にも適用
  # ──────────────────────────────────────────

  # 7. HEX ハードコード
  MATCHES=$(grep -n '#[0-9a-fA-F]\{6\}' "$FILE" 2>/dev/null \
    | grep -Ev "var\(|fill=\"|stroke=\"|src=|$COMMENT_LINE" || true)
  [ -n "$MATCHES" ] && report "$SEV" "$FILE: HEXハードコード → var(--Token-Name)を使う" "$MATCHES"

  # 8. Tailwind 標準色クラス
  MATCHES=$(grep -nE "${CLASS_START}(text|bg|border)-(gray|slate|zinc|neutral|stone|red|orange|amber|yellow|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-[0-9]+${CLASS_END}" \
    "$FILE" 2>/dev/null | grep -Ev "$COMMENT_LINE" || true)
  [ -n "$MATCHES" ] && report "$SEV" "$FILE: Tailwind標準色 → セマンティックトークン var(--)を使う" "$MATCHES"

  # 9. text-white / bg-white
  MATCHES=$(grep -nE "${CLASS_START}(text-white|bg-white)${CLASS_END}" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  [ -n "$MATCHES" ] && report "$SEV" "$FILE: text-white/bg-white → セマンティックトークンを使う" "$MATCHES"

  # 10. フォントサイズ直書き text-[14px]
  MATCHES=$(grep -nE "${CLASS_START}text-\[[0-9]+px\]${CLASS_END}" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  [ -n "$MATCHES" ] && report "$SEV" "$FILE: フォントサイズ直書き → typo-*クラスを使う" "$MATCHES"

  # 11. 任意値スペーシング px-[17px] 等
  MATCHES=$(grep -nE "${CLASS_START}(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|space-x|space-y)-\[[0-9]+px\]${CLASS_END}" \
    "$FILE" 2>/dev/null | grep -Ev "$COMMENT_LINE" || true)
  [ -n "$MATCHES" ] && report "$SEV" "$FILE: 任意値スペーシング → spacingトークン（4の倍数）を使う" "$MATCHES"

  # 12. AI 生成パターン: カラーバー border-l-4 等
  MATCHES=$(grep -nE "${CLASS_START}(border-l-4|border-t-4|border-r-4|border-b-4)${CLASS_END}" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  [ -n "$MATCHES" ] && report "$SEV" "$FILE: カラーバー（AI生成パターン禁止）→ 全周ボーダーを使う" "$MATCHES"

  # 13. pravatar.cc（ダミー画像サービス禁止）
  MATCHES=$(grep -n 'pravatar\.cc' "$FILE" 2>/dev/null || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${RED}❌ $FILE: pravatar.cc → DiceBear shapes を使う${NC}"
    echo "$MATCHES" | head -3
    ERRORS=$((ERRORS + 1))
  fi

  # ──────────────────────────────────────────
  # 警告（推奨修正）
  # ──────────────────────────────────────────

  # W1. font-bold 等の直書き
  MATCHES=$(grep -nE "${CLASS_START}font-(bold|semibold|medium|light|normal)${CLASS_END}" \
    "$FILE" 2>/dev/null \
    | grep -Ev "typo-|cva\(|variants|$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: font-*直接使用 → typo-*クラスを使う${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W2. text-black
  MATCHES=$(grep -nE "${CLASS_START}text-black${CLASS_END}" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: text-black → text-[var(--Text-High-Emphasis)]を使う${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W3. DS 外の角丸（tokens.json borderRadius キー none/sm/md/lg/xl/2xl/full が許可セット。3xl 等は非トークン）
  MATCHES=$(grep -nE "${CLASS_START}rounded-3xl${CLASS_END}" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: DS外の角丸 → rounded-none/sm/md/lg/xl/2xl/full のみ${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W4. DS 外のシャドウ
  MATCHES=$(grep -nE "${CLASS_START}shadow-(md|lg|xl|2xl)${CLASS_END}" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: DS外シャドウ → shadow-[var(--shadow-*)]を使う${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W5. グラデーション背景（AI 生成パターン）
  MATCHES=$(grep -nE "${CLASS_START}bg-gradient-to-" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: グラデーション → DSにグラデーション定義なし${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W6. tracking-tight（日本語可読性低下）
  MATCHES=$(grep -nE "${CLASS_START}(tracking-tight|tracking-tighter)${CLASS_END}" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: tracking-tight → 日本語の可読性が低下${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W7. outline-none（フォーカスリング削除。issue #620 フォローアップ）
  # 以前は `grep -Ev "focus-visible|..."` で focus-visible:outline-none を
  # 含む行ごと除外していたため、まさに forced-colors モードで問題になる
  # 「outline-none + ring」の組み合わせを見逃していた（レビュー指摘）。
  # outline-hidden は別の文字列なのでこのパターンには元々マッチしない。
  MATCHES=$(grep -nE "${CLASS_START}outline-none${CLASS_END}" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: outline-none → outline-hidden + focus-visible:ring で代替（強制配色モードでは outline-none だと枠が消える。issue #620）${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W8. 素の z-index（グローバル重なり層は --Z-* トークンで表す）
  MATCHES=$(grep -nE "${CLASS_START}(z-\[9999\]|z-\[999\]|z-30|z-40|z-50)${CLASS_END}" "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: 素の z-index → z-[var(--Z-Sticky|Nav|Overlay|Modal|Popover|Toast|Tooltip|SkipLink)] を使う（DESIGN.md の Layering 節）${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W13. モーション値の直書き
  # → src/styles/motion.css の --Motion-* トークンを使う。
  #   トークン参照していないと prefers-reduced-motion の一括制御からも漏れる。
  #
  #   検出対象:
  #     - Tailwind クラス: duration-200 / delay-150
  #     - 生の曲線: cubic-bezier(...) と CSS/Tailwind の easing キーワード全部
  #       （ease / ease-in / ease-out / ease-in-out / linear）。
  #       同じ綴りでも CSS キーワードと Tailwind クラスで曲線が違う（ease-out は
  #       (0,0,0.58,1) と (0,0,0.2,1)）ため、キーワードのままだと取り違える。
  #       SVG の linearGradient / paint0_linear_… は単語境界で除外される。
  #     - インライン style の生 ms: style={{ transition: "height 200ms ..." }} や
  #       `transform ${x}ms ...` のようなテンプレート文字列
  #     - 秒単位の指定: "stroke-dashoffset 0.4s ease" / ".5s"
  #       前後に区切り文字を要求して SVG path の `a.8.8s...`（s は滑らかな曲線コマンド）
  #       を誤検出しないようにしている
  #
  #   演出専用の尺（celebration の 360/600/1400ms 等）は行内か直前行に
  #   `ksk-motion-exception` を書いて除外する。
  # 先頭は「空白 / ( / 引用符 / : 」を許す（transitionDuration: "0.4s" のような
  # 宣言のみの値も拾うため）。数字や '.' の直後は許さないので、SVG path の
  # smooth-curve コマンド（a.8.8s...）は引き続き除外される。
  MOTION_SECONDS='[[:space:]("'"'"':][[:space:]]*(\.[0-9]+|[0-9]+(\.[0-9]+)?)s([[:space:];,")'"'"']|$)'
  MOTION_EASING_KEYWORDS="${CLASS_START}(ease-in-out|ease-in|ease-out|ease|linear)${CLASS_END}"
  # Tailwind の任意値: duration-[400ms] / duration-[.4s] / delay-[0.2s] 等。
  # duration-[var(--Motion-...)] は数字始まりでないので当たらない。
  MOTION_ARBITRARY='(duration|delay)-\[[0-9.]+m?s\]'
  MOTION_TARGET=$(grep -nE "${CLASS_START}(duration|delay)-[0-9]+${CLASS_END}|cubic-bezier\(|${MOTION_EASING_KEYWORDS}|[0-9]+ms|${MOTION_ARBITRARY}|${MOTION_SECONDS}" "$FILE" 2>/dev/null || true)
  # 例外コメントが直前行にあるものを除外する（行内の指定は grep -v で落ちる）
  MATCHES=""
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    LN=$(echo "$line" | cut -d: -f1)
    PREV=$(sed -n "$((LN > 1 ? LN - 1 : 1))p" "$FILE" 2>/dev/null)
    echo "$PREV" | grep -q 'ksk-motion-exception' && continue
    MATCHES="${MATCHES}${line}\n"
  # 注意: 「var(--Motion-* を含む行は一律スキップ」にしないこと。
  # `animate-[pop_360ms_var(--Motion-Easing-Bounce)_both]` のようにトークン参照と
  # 生 ms が同居する行を素通ししてしまう。除外は ksk-motion-exception の明示だけに絞る。
  done < <(printf "%s\n" "$MOTION_TARGET" \
    | grep -Ev "ksk-motion-exception|$COMMENT_LINE" \
    | grep -Ev "^[0-9]+:[[:space:]]*\*" || true)
  MATCHES=$(printf "%b" "$MATCHES" | sed '/^[[:space:]]*$/d')
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: モーション値の直書き → duration-[var(--Motion-Duration-*)] / ease-[var(--Motion-Easing-*)] を使う（演出専用の尺は ksk-motion-exception コメントで除外）${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W15. 押下で縮める scale の直書き（contracts/rules.json P056）
  # → 共通クラス ksk-press-strong / -medium / -weak（src/styles/press.css）を使う。
  #   拡大（active:scale-110 のように 1 を超える値）は対象外。独自の縮み率が要る行は
  #   行内か直前行に ksk-press-exception を書く。
  #   利用側の lint（rules.json の P056）は warning だが、DS 自身は ERROR で止める
  #   （共通クラスへ寄せ切るのがこの規則の目的で、DS 内に直書きを残さないため）。
  PRESS_TARGET=$(grep -nE '((^|[^[:alnum:]_])active:|:active\]:)scale-([xy]-)?(\[0?\.[0-9]+\]|[0-9]{1,2}($|[^0-9]))' "$FILE" 2>/dev/null || true)
  MATCHES=""
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    LN=$(echo "$line" | cut -d: -f1)
    PREV=$(sed -n "$((LN > 1 ? LN - 1 : 1))p" "$FILE" 2>/dev/null)
    echo "$PREV" | grep -q 'ksk-press-exception' && continue
    MATCHES="${MATCHES}${line}\n"
  done < <(printf "%s\n" "$PRESS_TARGET" | grep -Ev "ksk-press-exception|$COMMENT_LINE" | grep -Ev "^[0-9]+:[[:space:]]*\*" || true)
  MATCHES=$(printf "%b" "$MATCHES" | sed '/^[[:space:]]*$/d')
  if [ -n "$MATCHES" ]; then
    echo -e "${RED}❌ $FILE: 押下の scale 直書き → ksk-press-strong / -medium / -weak を使う（独自値が要る行は ksk-press-exception コメントで除外）${NC}"
    echo "$MATCHES" | head -3
    ERRORS=$((ERRORS + 1))
  fi

  # W9. <div onClick> / <span onClick>（アクセシビリティ）
  MATCHES=$(grep -nE '<(div|span).*onClick' "$FILE" 2>/dev/null \
    | grep -Ev "$COMMENT_LINE" || true)
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: <div onClick> → <button>/<Button>を使う（キーボード操作不可）${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W10. <img> に alt なし
  MATCHES=""
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    LN=$(echo "$line" | cut -d: -f1)
    BLOCK=$(sed -n "${LN},$((LN + 20))p" "$FILE" 2>/dev/null | sed '/>/q')
    if ! echo "$BLOCK" | grep -q 'alt='; then
      MATCHES="${MATCHES}${line}\n"
    fi
  done < <(grep -nE '<img([[:space:]>]|$)' "$FILE" 2>/dev/null | grep -Ev "$COMMENT_LINE" || true)
  MATCHES=$(printf "%b" "$MATCHES" | sed '/^[[:space:]]*$/d')
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: <img>にalt属性なし → alt=\"説明テキスト\"を必ず付ける${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # W11. 生の <header> / <footer>
  MATCHES=""
  while IFS= read -r line; do
    [ -z "$line" ] && continue
    LN=$(echo "$line" | cut -d: -f1)
    BLOCK=$(sed -n "${LN},$((LN + 20))p" "$FILE" 2>/dev/null | sed '/>/q')
    if ! echo "$BLOCK" | grep -q 'data-slot'; then
      MATCHES="${MATCHES}${line}\n"
    fi
  done < <(grep -nE '<(header|footer)([[:space:]>]|$)' "$FILE" 2>/dev/null | grep -Ev "$DOC_COMMENT_LINE" || true)
  MATCHES=$(printf "%b" "$MATCHES" | sed '/^[[:space:]]*$/d')
  if [ -n "$MATCHES" ]; then
    echo -e "${YELLOW}⚠️  $FILE: 生の<header>/<footer> → AppShell等のDSシェルを検討${NC}"
    echo "$MATCHES" | head -3
    WARNINGS=$((WARNINGS + 1))
  fi

  # ──────────────────────────────────────────
  # DS-first recipe guardrails（consumer 側のみ）
  # ──────────────────────────────────────────
  # G1〜G4 は撤去済み（issue #389 対応）。contracts/rules.json を読まない
  # grep 独自判定が bin/lint.js + contracts/rules.json の P033〜P036 と
  # パターン・excludes とも完全に重複していたため削除した。
  #   G1 (Button aria-pressed toggle 手組み)      → P033
  #   G2 (一時的成功/同期通知の Banner 化禁止)      → P034
  #   G3 (icon button の独自 utility class 禁止)   → P035
  #   G4 (EmptyState CTA の className 手組み禁止)  → P036
  # これらの検査は `node bin/init.js lint <path>` / `node bin/lint.js <path>`
  # （contracts/rules.json が正本）が consumer 向け lint として担う。
  # DS 自身の src への適用は、同じ lint 経路で P008/P049 が大量誤検知する
  # 既知issue（#407 / #408）が解決してから検討する。
  if [ "$IS_DS" = false ] && [ "$HAS_DS_ESCAPE" = false ]; then
    # G5. SheetHeader + KebabMenu は DetailSheetHeader recipe を使う。
    # bin/lint.js の P037（contracts/rules.json）と同じ 500 文字近接窓で判定する。
    # 旧実装はファイル全体に SheetHeader / KebabMenu が1つずつ存在するかだけを見る
    # 距離上限の無い判定で、issue #389 が bin/lint.js 側で直したのと同型の誤検知
    # （ファイルのどこにあっても無関係に発火する）を持っていた。
    if grep -q 'SheetHeader' "$FILE" 2>/dev/null && grep -q 'KebabMenu' "$FILE" 2>/dev/null && ! grep -q 'DetailSheetHeader' "$FILE" 2>/dev/null; then
      G5_LINE=$(node -e '
        const fs = require("fs")
        const src = fs.readFileSync(process.argv[1], "utf8")
        const re = /SheetHeader[\s\S]{0,500}KebabMenu|KebabMenu[\s\S]{0,500}SheetHeader/
        const m = re.exec(src)
        if (m) console.log(src.slice(0, m.index).split(/\r?\n/).length)
      ' "$FILE" 2>/dev/null || true)
      if [ -n "$G5_LINE" ]; then
        MATCHES=$(grep -n 'SheetHeader\|KebabMenu' "$FILE" 2>/dev/null | head -3 || true)
        echo -e "${RED}❌ $FILE: SheetHeader + KebabMenu の手配置（${G5_LINE}行目付近、近接500文字以内）→ DetailSheetHeader trailing={<KebabMenu ... />} を使う${NC}"
        echo "$MATCHES"
        ERRORS=$((ERRORS + 1))
      fi
    fi
  fi

done

# W12. default Card 直下の縦 margin / space-y（二重余白）
# TypeScript AST は全ファイルを一度の Node 起動で検査する。direct child のみを
# 見るため CardContent 等の内側は対象外で、variant="media" も除外する。
MATCHES=$(node "$ROOT/scripts/check-card-child-spacing.mjs" $FILES 2>/dev/null || true)
if [ -n "$MATCHES" ]; then
  echo -e "${YELLOW}⚠️  Card 直下の縦余白 → default Card の gap-6 に任せる（media variant は対象外）${NC}"
  echo "$MATCHES" | head -3
  WARNING_COUNT=$(printf "%s\n" "$MATCHES" | sed '/^[[:space:]]*$/d' | wc -l | tr -d ' ')
  WARNINGS=$((WARNINGS + WARNING_COUNT))
fi

# W14. ResponsiveOverlayFrame（plain / float 系）+ ResponsiveOverlayFooter の padding={false} 付け忘れ
# （P051 / issue #619）。公開 CLI と共通の TypeScript AST 検査。Frame の side / preset が
# リテラルで確定し、spread props が無く、Footer が JSX 子孫に直接ある場合だけ報告する。
MATCHES=$(node "$ROOT/scripts/check-overlay-footer-padding.mjs" $FILES 2>/dev/null || true)
if [ -n "$MATCHES" ]; then
  echo -e "${YELLOW}⚠️  ResponsiveOverlayFooter を置く plain / float の ResponsiveOverlayFrame に padding={false} が無い → 下余白が二重になる${NC}"
  echo "$MATCHES" | head -3
  WARNING_COUNT=$(printf "%s\n" "$MATCHES" | sed '/^[[:space:]]*$/d' | wc -l | tr -d ' ')
  WARNINGS=$((WARNINGS + WARNING_COUNT))
fi

# border 色指定チェック（scripts/check-border-color.mjs）。
# package.json の "check" スクリプトは変更せず、lint-scratch.sh 経由で
# npm run check に組み込む（lint-scratch.sh は check の中で既に呼ばれている）。
if ! node "$ROOT/scripts/check-border-color.mjs"; then
  ERRORS=$((ERRORS + 1))
fi

echo ""
echo "======================================="
if [ $ERRORS -gt 0 ]; then
  echo -e "${RED}✗ エラー: ${ERRORS}件  警告: ${WARNINGS}件${NC}"
  echo "  エラーを修正してください（contracts/rules.json を参照）"
  exit 1
elif [ $WARNINGS -gt 0 ]; then
  echo -e "${YELLOW}△ 警告: ${WARNINGS}件${NC}"
  echo "  修正を推奨します"
  exit 0
else
  echo -e "${GREEN}✓ 問題なし${NC}"
  exit 0
fi
