# KSK Design System — 設計ルールブック（Codex向け）

## CLAUDE.md / AGENTS.md の編集ルール

<!-- docs-sync-ignore -->
このファイルと `CLAUDE.md` は Claude Code 用 / Codex 用の対になる作業手順書で、
共通で守るべき内容（実装前セルフチェック・セッション開始時に読み込むファイル・
ローカル二重実装ゲート・このDSについて・最大の特徴・技術スタック・AIモデルの
使い分け方針・ドキュメント構成・判断文書・調査文書の確度ラベル・ディレクトリ構成・カラートークン体系・
クイックスタート・コンポーネント追加時のチェックリスト）は**両ファイルで内容を
同期させる**こと。

- 見出し名・本文は基本的に同一にする（ツール名など明確にツール固有の1行だけ
  <!-- docs-sync-ignore --> マーカー（単独行、次の1行を対象から除外）で除外する）
- Codex 固有の付録（AGENTS.md 末尾の Codex PR Review Guidelines）のような
  完全にツール固有のブロックは BEGIN/END マーカーコメント（例:
  末尾が `codex-pr-review-guidelines` のマーカー）で囲み同期対象から除外する
- 片方だけ編集したら **`node scripts/check-agents-docs-sync.mjs`**（`npm run check` に
  組み込み済み）を実行し、乖離が無いことを確認する
- `templates/CLAUDE.md` / `templates/AGENTS.md`（`npx ksk-ds init` で配布するテンプレート）も
  同じ仕組みで同期検査の対象

## 実装前セルフチェック（AI必読・最優先）

UI を書く前に必ず確認すること:

- [ ] 画面の骨格は `contracts/screen-patterns.json` の decisionTree で選んだか
- [ ] 既存コンポーネントを `src/components/COMPONENT_LOOKUP.md` で確認したか（手書き・再定義は禁止）
- [ ] 色は semantic token（`var(--Surface-*)` / `var(--Brand-Primary)` 等）か。Tailwind標準色・生 `#hex` は禁止
- [ ] `border` は色を併記したか（`border-[var(--Border-Low-Emphasis)]` 等）。Tailwind v4 では無色 border は currentColor になり、消費側の濃色テキストで黒ずむ（preset.css の base layer が保険だが明示が原則）
- [ ] **文脈非依存**か（テキスト要素に `text-[var(--Text-High-Emphasis)]`、サーフェス/オーバーレイに `bg-[var(--Surface-Primary)]` を明示）。親の継承や currentColor に頼ると消費側の色文脈で崩れる。Storybook ツールバーの **Hostile ctx** を loud にして、文字/アイコンがマゼンタ化・背景が透けないか確認する
- [ ] typography は `typo-*` クラスか（`font-bold` 等の直書きは禁止）
- [ ] アニメーションは Motion トークン参照か（例: `duration-[var(--Motion-Duration-Base)]` / `ease-[var(--Motion-Easing-Standard)]`）（`duration-200` や生 `cubic-bezier` の直書きは禁止。トークン参照でないと `prefers-reduced-motion` の一括制御から漏れる）
- [ ] 重なり順は用途に合うトークン（例: `z-[var(--Z-Modal)]` / `z-[var(--Z-Popover)]`）か（`z-50` 一律だと Portal のマウント順で勝敗が決まる。`z-10` / `z-20` のコンポーネント内部の重なりは対象外。順序は DESIGN.md の Layering 節）
- [ ] アイコンは `iconsax-reactjs` か（`lucide-react` / `heroicons` は使わない）
- [ ] **選んだアイコンの「絵」を実際に見たか**。iconsax は名前と絵が一致しないものがある。`Check` は小切手（checkbook）でチェックマークではない（PR #349 で出荷直前まで残った）。チェックマークは `TickSquare` / `TickCircle`。また **"i" のグリフは iconsax に存在せず**、`InfoCircle` / `Information` / `Danger` / `Warning2` はすべて感嘆符「!」の器違いなので、情報アイコンは DS 自前の `InfoCircleIcon` を使う。名前で選んだら描画結果を目視し、意味が変わると困る箇所は path で固定するテストを書く <!-- docs-drift-ignore: Check TickSquare TickCircle InfoCircle Information Danger Warning2 InfoCircleIcon -->
- [ ] 生タグ（`<button>` / `<input>` / `<a href>`）でなく DS コンポーネントを使ったか
- [ ] CSS でベンダープレフィックス併記する場合、**`-webkit-` を先・標準形を後**に書いたか（消費側の minifier が同一プロパティとして dedupe し後勝ちのみ残すため。逆順だと Firefox で静かに無効化。`node scripts/check-prefix-order.mjs` が CI で検出）
- [ ] flex 行（flex-col でない flex）で shrink-0 の兄弟と可変テキストを並べるとき、テキスト側に `flex-1`（+ 必要なら `min-w-[...]` 下限）を付けたか（`min-w-0` だけだと 1 文字ずつ折り返すまで潰れる。issue #293。`node scripts/check-flex-shrink.mjs` が CI で検出、例外は `ksk-lint-ignore KFX001 -- 理由`）
- [ ] クラス名は**完全な文字列**で書いたか（`` `bg-${color}` `` のような動的合成は静的抽出できず消費側で CSS が生成されない。分岐は三項演算子か cva variant で。`scripts/generate-source-safelist.mjs` が検出）
- [ ] コントロールの寸法（高さ・横 padding・角丸・カード余白）を書くとき、固定の `h-10` / `px-4` / `p-6` ではなく product theme の公開変数（`h-[var(--Control-Height-Md)]` / `p-[var(--Product-Card-Padding)]`）を参照したか（issue #364。許可リストは `contracts/product-theme-overrides.json`。Button 系は `--Control-*`、Input/Textarea/SelectTrigger は `--Field-*` とスケールが別）
- [ ] `.tsx` 編集後に `bash scripts/lint-scratch.sh`、コンポーネント増減時は `npm run check` を実行したか
- [ ] `FormField` を import する前にどちらか確認したか（react-hook-form の Controller と統合するなら `RhfFormField`＝`ui/form` の `FormField` を index.ts で別名 export したもの。単純な label+error 表示は `patterns/form-field` の `FormField`。迷ったら後者）

### 新規・変更するコンポーネントの API チェック（2026-08 の consumer 実機点検で3件連続した型）

「DS 部品の既定値が consumer の想定とズレていた」不具合が同じ週に3件出た（#308 / #311 / exam-kit 側で発覚した ChipSelector の複数選択既定）。部品の props を設計・変更するときは次を確認する:

- [ ] **押せる要素は、押せると見て分かる面を既定で持つか**。素の Pressable + テキストだけの操作子を作らない。面・タップ領域（44pt）は `IconButton` 等の既存部品に委ねる（#308: Calendar の月送り矢印が面を持たず、consumer から差し替え口も無かった）
- [ ] **インタラクティブな部品は a11y 既定値を自分で持つか**。`accessibilityRole` と、状態（selected / disabled / checked）の `accessibilityState` 反映は**呼び出し側の義務にしない**。呼び出し側の明示値が優先される形で部品が既定を持つ（#311: Chip が role を持たず、スクリーンリーダーにただのテキストとして扱われた）
- [ ] **モードを持つ部品（単一/複数選択・開閉など）の既定値は、間違えて使うと壊れる側にしていないか**。既定で済ませた呼び出しが静かに誤動作する組み合わせ（例: ChipSelector の既定 `multiple=true` を単一選択のつもりで使うと、押しても values[0] が現在値のまま切り替わらない）は、既定を安全側へ倒すか、必須 prop にして省略をコンパイルエラーにする
- [ ] **名前付きスロット（meta / description 等）は「何を・どこに置くか」を JSDoc に書いたか**。書いていないスロットは consumer に流用され、想定外の位置崩れになる（#309: ActionTile の meta に選択チェックを入れられ、左下に浮いた）
- [ ] **内部で要素を掴む部品は、consumer の `ref` を `useComposedRef` で合成したか**（`src/lib/compose-ref.ts`）。自前で `typeof ref === "function" ? ref(node) : ...` と書くと consumer のコールバック ref が返した cleanup を捨てる。インラインのアロー ref も毎 render で identity が変わり detach → attach を繰り返す（#510: dialog / responsive-overlay-frame / use-value-length / quick-action-grid の4か所で同じ型を出した）

いずれも lint では拾えない設計判断なので、レビューではこの5点を明示的に見る。

props の名前は軸ごとに 1 つに決めてある（見た目の段階 `variant`・色の意味 `tone`・形 `shape`・密度 `density`・選択中 `selected`・現在地 `active`・有効 `disabled` など）。**新しい props を作る前に `contracts/prop-vocabulary.json` を見て、その軸の正しい名前を使う**。`isActive` / `isSelected` / `compact` / `variant="success"` のような別名は `npm run lint:prop-vocabulary`（`npm run check` に組み込み済み）が落とす。今ある揺れは同ファイルの `knownExceptions` に固定してあり、利用側が壊れるので名前は変えない。

`contracts/components.json` の `props` 欄は手書きの説明文字列で、実際の型とずれても気付けない。props を足す・消す・改名したら、**契約の `props` 欄も同じ変更で直す**。契約に書いた名前が型に無い・DS が宣言した props が契約に無い、は `npm run lint:contract-props`（`npm run check` に組み込み済み）が件数つきで検査する。契約にあるが型に無い名前（stale）は `--strict` で 1 件でもあれば失敗し（型を引けない部品・読めないキーも失敗）、`npm run check` と CI が止まる。型にあるが契約に無い props（missing）は警告だけ（`--report` で全件）。契約の props 欄は「目立つ props だけを書く」運用で、使い方を間違えると見た目・動き・読み上げ・入力の値が壊れる props を優先して書く。props ではない説明は props 欄に書かず rules / description へ。props の形は契約の文字列から推測せず、実際の型（tsx）を読む。名前の揺れは `lint:prop-vocabulary`、契約と型の食い違いは `lint:contract-props` が担当する。

---

## main へのマージの条件

main は branch protection で保護している（2027-01-02 から）。必須の check は CI の集約ジョブ `CI result` だけで、これが成功していない PR（実行中・失敗・未実行）は `gh pr merge` が断る。

- 設定: 必須 check は `CI result` / 最新 main への追従は求めない / レビューの承認は求めない / 管理者には強制しない / force push とブランチの削除は不可。確認は `gh api repos/ekusiek716/ksk-design-system/branches/main/protection`
- 赤いままマージしない。失敗が自分の差分のせいでなく main に元からあるものなら、先にそれを直す PR を出す。2027-01-01 に、配布物サイズの予算超過で `check` が途中で止まったまま 8 件をマージし、その後ろの検査（単体テスト・a11y・強制配色・配布物の検査）が実行されていなかった（#1088 で復旧）
- `gh pr merge --admin` での回避は、GitHub Actions の課金停止で `CI result` が動かないときだけにする。実際に走って赤いとき・原因が分からないとき・同じ PR で赤くなって直っていない検査があるときには使わない（課金停止で始まらなかったジョブも画面では失敗と表示されるが、これは「実際に走って赤い」に含めない）。使う前に次の 3 つを満たす。1 つでも欠けたら使わない
  - 今の head に run があり、その成功していないジョブのすべてについて、ログか annotation に課金停止の記載（`account payments have failed` など）があると確かめた
  - マージする head で、`CI result` が束ねている検査（`.github/workflows/ci.yml` の `check` と `webkit` の各ステップ）を手元で流し、全部通った。手元で流せない検査が残るなら使わない
  - PR に「どの check が、なぜ動かなかったか」と、手元で流した検査と結果を書いた
- `--admin` を使うときは `gh pr merge --squash --admin --match-head-commit <確かめた head の SHA>` で head を固定する。保護の設定は変えない・外さない
- CI にジョブを足したら、`.github/workflows/ci.yml` の `CI result` の `needs` にも足す（足さないと、そのジョブが落ちてもマージできる）

## DS公開通知

DSへ依頼するときは、DSの通常issueとappの取り込み待ち通常issueを作成する。DS正本の作業ブランチで `node bin/init.js register-consumer-request --ds-issue N --consumer-issue URL` を実行し、台帳変更をPRに含める。未公開CLIで古いnpm版を起動しないようsourceのコマンドを使う。公開済みCLIでは `npx ksk-ds register-consumer-request` も同じ引数で使える。

登録CLIは既存のgh認証で両issueを確認し、app issueへ `ds:waiting` を自動付与する。closedまたは `ds:released` のissueは降格させない。修正PR作成後は同じコマンドに `--fix-pr N` を付けて紐付ける。省略時は既存fixPrを維持し、累積台帳を削除しない。`--dry-run` は通信・書き込みなしのローカルプレビューで、issue実在や権限は確認しない。失敗は非zero。台帳保存後のラベル失敗は同じコマンドで再試行する。

公開通知はDSの一括bump（`scripts/update-consumers.sh VERSION`）時だけ実行する。公開版に修正が含まれることを確認し、bump PR付きの通知と `ds:released` を付ける。6時間pollingとapp側workflow/scriptは廃止し、`init-release-notices` は移行案内を出して停止する。app側の取り込み・動作確認が完了するまで追従issueは閉じない。詳しくは [公開通知手順](https://github.com/ekusiek716/ksk-design-system/blob/main/docs/consumer-release-notices.md) を参照。

同じapp issueに複数のDS依頼がある場合、公開台帳内の該当依頼がすべて公開・通知済みになるまで `ds:waiting` を残す（`ds:released` と併存する場合あり）。通知はrepo owner本人 `ekusiek716` のPAT認証が前提。通知失敗時は既存bump PRを保持して同じversion・対象repoの一括bumpを再実行し、通知runtime単独実行・並列実行はしない。

## このDSについて

**KSK Design System** は、フリーランスデザイナー / エンジニア / PdM が **複数クライアント案件を1つのDSで高速に回す** ために設計された統合デザインシステムです。

2つのドメインの設計思想を統合:
- BtoB / SaaS / リクルート系（信頼感・業務効率を重視）
- EC / BtoC / コマース系（購買体験・温かみを重視）

---

## 必須: セッション開始時に読み込むファイル

コードを書く前に、以下を必ず読み込むこと:

```
.claude/skills/ksk-design-system/SKILL.md  # 判断Skill: 実装・レビューの判断基準（正本への索引）
contracts/rules.json                     # 禁止パターン・AIアンチパターン・a11y要件（件数・内容は rules.json が正本）
contracts/components.json               # 全コンポーネントの定義・バリアント・ルール
contracts/design-context.json           # DESIGN.md と正本ファイルの関係・AI向け検査方針
tokens.json                             # カラー・スペーシング・シャドウトークン
contracts/token-hex-cache.json          # semantic トークンのデフォルトテーマ解決済み hex（テーマ依存キーは meta.themeDependentKeys 参照・自動生成）
src/components/COMPONENT_LOOKUP.md      # バリアント・インポートパス一覧（自動生成）
contracts/screen-patterns.json          # 画面実装前にどのシェル/パターンを使うかの decisionTree・crudMatrix
contracts/product-theme-overrides.json   # プロダクト単位で上書きしてよい CSS 変数の許可リスト（寸法・面）
contracts/composition.json              # 選んだパターン内部の並べ方（骨格構造・余白リズム・カード階層・テキスト階層・CTA優先度）
```

画面（ページ/ダイアログ等）を実装・修正する場合は、まず `contracts/screen-patterns.json` の
decisionTree でシェル/パターンを選び、`contracts/composition.json` で内部の並べ方を確認すること。

UI コンポーネント・画面の生成/修正・レビューの前には、必ず
`.claude/skills/ksk-design-system/SKILL.md` を読み、その判断基準に従うこと
（トークン選定・コンポーネント選択・レビュー優先順位・例外運用。迷ったら同ディレクトリの `references/` を参照）。

**必ず `contracts/rules.json` の `prohibited` と `aiPatterns` を確認してから実装すること。**
特に `aiPatterns` は AI が典型的に犯すパターン集 — 自分が生成しようとしているコードと照合すること。

コンポーネントを新規作成する前に `COMPONENT_LOOKUP.md` で同等品がないか確認すること。

`FormField` は同名で2種類ある: react-hook-form の Controller と統合するなら `RhfFormField`（`ui/form` の `FormField` を index.ts で別名 export したもの）、単純な label+error 表示なら `FormField`（`patterns/form-field`）。迷ったら後者を使う。

### ローカル二重実装ゲート

DS に無いと思っても consumer 側に別台帳を作らないこと。最初に `contracts/components.json` と
`COMPONENT_LOOKUP.md` を検索し、consumer では `npx ksk-ds check-duplicates ./src --strict` を実行する。
それでも不足する場合は DS 側に issue を登録する。やむを得ない一時実装には、削除条件と issue を
`// ksk-ds-local-fallback: DS に X が追加されたら削除 (issue #123)` の形式で残すこと。

Storybook 全体を横断で視覚監査する（定期監査・リリース前総点検）場合は `.claude/skills/audit-pages/SKILL.md` の手順に従うこと。

---

## 必須: ファイル編集後に実行するコマンド

**.tsx ファイルを作成・編集した後は必ず実行:**

```bash
bash scripts/lint-scratch.sh
```

**.css を編集した後は必ず実行:**

```bash
node scripts/check-prefix-order.mjs
```

ベンダープレフィックスは **`-webkit-` を先・標準形を後** に書く（消費側の
minifier が同一プロパティとして dedupe し後勝ちのみ残すため、逆順だと
標準形が消えて Firefox で静かに無効化される）。

**新しい Tailwind クラスを使った後は必ず実行:**

```bash
npm run generate:safelist
```

DS 内部でしか出現しないクラスを消費側で確実に生成させるための safelist
（`src/styles/source-safelist.css`・自動生成）を更新する。未更新は
`npm run check` が検出する。クラス名は必ず完全な文字列で書くこと
（`` `bg-${color}` `` のような動的合成は静的抽出できず、同スクリプトがエラーにする）。

**コンポーネントを追加・削除した後は必ず実行:**

```bash
bash scripts/check-drift.sh
npm run generate:lookup
```

**play 関数のあるコンポーネントを触った後は必ず実行:**

```bash
npm run test:interaction
```

対象は Button / Dialog / AlertDialog / Sheet / Select / DropdownMenu /
Combobox / Tabs / Form / Toast。Storybook の play 関数を playwright chromium で
ヘッドレス実行する（設定は `vitest.storybook.config.ts`、対象は
`tags: ["interaction"]` か `["interaction-demo"]` を付けたストーリーのみ）。初回のみ
`npx playwright install chromium` が必要なため `npm run check` には含まれない。
CI では常時実行される。

**UI コンポーネントを追加・修正した後は `npm run test:a11y` も実行:**

```bash
npm run test:a11y
```

axe-core による a11y 機械検証（issue #261）。`@storybook/addon-a11y` の
afterEach フックが全ストーリー（tags フィルタなし）に対して axe-core を
実行する（設定は `vitest.a11y.config.ts`）。color-contrast ルールも有効
（AA 未達トークンの darken と opacity 減衰の廃止により全ストーリー通過。
トークンペアの正本チェックは `scripts/check-contrast.mjs`）。CI では常時実行される。

**WebKit（Safari 系）でも実行できる:**

```bash
npx playwright install webkit   # 初回のみ
npm run test:interaction:webkit
npm run test:a11y:webkit
npm run test:browser:webkit
```

同じ設定（`vitest.storybook.config.ts` / `vitest.a11y.config.ts`）を環境変数
`KSK_BROWSER=webkit` で WebKit に切り替えて回す。Chromium では見えない差
（フォーカス・スクロール・描画差）を拾う。CI では専用ジョブ `webkit` で Chromium 側と
並列に常時実行される。現状は全ストーリーが WebKit でも通っており、**除外している
ストーリー・検査はない**（WebKit 固有の制限で除外が必要になったら、理由付きでここに一覧を残す）。
ボタン・リンク・Select 等のフォーカス/キーボード操作を触ったときは WebKit 側も回すこと。
`npm run test:browser:webkit` は `__tests__/browser/` のうち、CDP（chromium だけの仕組み）を使わず、
WebKit で動きが違ったことのある部品のファイルだけを回す（一覧と理由は `vitest.forced-colors.config.ts` の
`webkitFiles`。カレンダー・日付の欄など）。DatePicker・Calendar を触ったときは WebKit 側も回すこと。

**Button など、フォーカス表示の `outline-none` / `outline-hidden` 系クラスを触ったら `npm run test:forced-colors` も実行:**

```bash
npm run test:forced-colors
```

強制配色（forced-colors / Windows ハイコントラスト等）モードでのフォーカス表示を
chromium 実機で検証する（issue #620）。axe-core はフォーカスリングの視認性を
検証できないため、CDP で forced-colors を有効化し、`outline-hidden` を使う
コンポーネント（対象例: Button）がキーボードフォーカス時に outline を出すことを
`__tests__/browser/` の専用テストで確認する。設定は `vitest.forced-colors.config.ts`。
CI では常時実行される。

エラーが出た場合は修正してから次に進むこと。

---

## 最大の特徴: マルチテーマ対応

**Brand色の10行を差し替えるだけで、全コンポーネントの見た目が自動的に切り替わります。**

```
Brand色を差し替え（10行）→ Primitive Layer → Semantic Layer → Bridge Layer → 全コンポーネント
```

| テーマ | Brand-500 | 想定業種 |
|--------|-----------|---------|
| Default (Blue) | `#3B82F6` | 汎用・SaaS・BtoB |
| Orange | `#F97316` | EC・フード・エンタメ |
| Green | `#16A34A` | ヘルスケア・サステナ・金融 |
| Violet | `#7C3AED` | プレミアム・クリエイティブ・教育 |

---

## 技術スタック

- React 19 + TypeScript / Vite / **Tailwind CSS v4**（`@import "tailwindcss"` 構文。`@tailwind base` 等の v3 構文は使わない）
- shadcn/ui（Radix UI ベース） / CVA（バリアント管理）
- **iconsax-reactjs**（アイコン。`lucide-react` / `heroicons` は使わない） / Storybook（ドキュメント）

---

## AIモデルの使い分け方針

正本は `~/.claude/playbooks/agent-contracts.md`（モデル割当・委譲・報告・自己改善の契約）。
サブエージェントを起動する前に読む。要点: 親（Fable 5）は監督専任 / 委譲時の `model:` は
省略禁止（実装=sonnet 既定・設計判断を含む実装=opus・検証=実装と別モデル・下書き=haiku）/
同一モデルで実装と検証を兼ねない。

---

## ドキュメント構成

| ファイル | 内容 |
|---------|------|
<!-- docs-sync-ignore -->
| **CLAUDE.md** | 同上（Claude Code用） |
<!-- docs-sync-ignore -->
| **AGENTS.md**（本ファイル） | 概要・技術スタック・コマンド・クイックスタート（Codex用。Codex PR Review Guidelines を追記） |
| **contracts/components.json** | 全コンポーネントの構造化定義（バリアント・アクセシビリティ要件。総数は meta.counts が正本） |
| **contracts/rules.json** | 禁止パターン・AIアンチパターン・アクセシビリティ要件（正本: rules.json） |
| **contracts/design-context.json** | `DESIGN.md` の役割・正本ファイル・外部 DESIGN.md 参照方針 |
| **tokens.json** | カラー・スペーシング・シャドウトークンの機械可読定義 |
| **contracts/token-hex-cache.json** | semantic トークンのデフォルトテーマ解決済み hex（テーマ依存キーは meta.themeDependentKeys 参照・自動生成） |
| **src/components/COMPONENT_LOOKUP.md** | 全コンポーネントのバリアント・インポートパス一覧（自動生成） |
| **DESIGN.md** | AI エージェント向け視覚言語サマリ（トークン＋意図・voice・motion） |
| **contracts/screen-patterns.json** | 画面実装前にどのシェル/パターンを使うかを決める decisionTree・crudMatrix |
| **contracts/deprecations.json** | 非推奨 API の正本台帳（移行先・削除予定。MIGRATION.md の一覧節と check-migration CLI の入力） |
| **contracts/prop-vocabulary.json** | props の名前の正本（軸ごとの正しい名前・別名・既存の揺れの台帳。検査は scripts/check-prop-vocabulary.mjs） |
| **contracts/product-theme-overrides.json** | プロダクト単位で上書きしてよい CSS 変数の許可リスト（寸法・面。既定値は src/styles/product-theme.css・lint は P049） |
| **contracts/composition.json** | 選んだパターン内部の並べ方（骨格構造・余白リズム・カード階層・テキスト階層・CTA優先度） |
| **contracts/a11y-guarantees.json** | 読みやすさ（a11y）の保証の語彙と、部品ごとの保証・それを守るテスト（未記入の部品は pending。検査は `scripts/check-a11y-guarantees.mjs`） |

---

## 判断文書・調査文書の確度ラベル

設計判断・調査・ふりかえり（`docs/`・PR 本文の調査節・issue の調査コメント）では、文ごとに確かさが違うことを読み手に分かる形で書く。API リファレンスや自動生成物は対象外。

| ラベル | 意味 | 必ず添えるもの |
|---|---|---|
| **確認済み** | 実際にコードを読んだ・コマンドを実行した・測った結果 | 根拠（`ファイル:行`・実行したコマンド・実測値） |
| **仮説** | 筋は通るが、まだ確かめていない | 確かめ方（何を見れば真偽が分かるか） |
| **提案** | 「こうするべき」という意見。採用はまだ | 採らない場合の代替案・影響 |
| **確認待ち** | 本人や他の担当の回答がないと決まらない | 誰に・何を聞くか・推奨とその理由 |

- 確かめていない文には、書き手が必ずラベル（仮説・提案・確認待ち）を付ける。ラベルの無い文は「確認済み」と読まれる。
- 仮説を確認済みへ上げるときは、根拠を書き換える（ラベルだけ変えない）。
- 調べるときは**固定した commit を書く**（`main@<sha>`）。ブランチ名だけだと、読み手が見る時点で中身が変わる。他リポ・外部ページは取得した日付も書く。
- 提案と確認待ちは、結論の欄に混ぜず別の欄に分ける。

---

## ディレクトリ構成

```
src/
├── components/
│   ├── ui/           # 汎用UIコンポーネント
│   ├── patterns/
│   │   ├── commerce/ # EC系
│   │   ├── admin/    # 管理画面系
│   │   ├── shells/   # レイアウトシェル
│   │   └── ...       # 汎用パターン
│   └── icons/
├── styles/
│   ├── primitive.css  # Layer 1: 原色パレット
│   ├── semantic.css   # Layer 2: 用途別トークン
│   ├── typography.css # typo-* ユーティリティ
│   ├── motion.css     # duration / easing トークン（--Motion-*）
│   ├── product-theme.css    # プロダクト単位で上書きしてよい寸法・面の公開変数（issue #364）
│   └── source-safelist.css  # @source safelist（自動生成・手で編集しない / issue #258）
├── themes/            # default / orange / green / violet / blue
├── preset.css         # 外部プロジェクト向けプリセット
└── index.ts           # Public API（全コンポーネント）
```

---

## コマンド

```bash
# 開発サーバー（Storybook）
npm run storybook

# ビルド
npm run build-storybook

# 初回のみ: mcp-server のテスト（npm test に含まれる）が MCP SDK を使うため依存を入れる
npm ci --prefix mcp-server

# スクラッチ検出（実装後に必ず実行）
bash scripts/lint-scratch.sh

# ドリフト検出（コンポーネント追加後に実行）
bash scripts/check-drift.sh

# COMPONENT_LOOKUP.md 再生成（コンポーネント追加後に実行）
npm run generate:lookup

# DESIGN.md contract 検査
npm run lint:design

# 非推奨 API 台帳の整合検査（台帳 ⇔ 実ソースの @deprecated JSDoc）
npm run lint:deprecations

# props の名前の揺れ検査（--report で軸ごとの件数と全 enum/boolean props の一覧）
npm run lint:prop-vocabulary

# 契約（components.json）の props 欄と実際の型の照合（警告のみ。--report で全件・--strict で型に無い名前があれば失敗）
npm run lint:contract-props

# 未定義 CSS 変数の参照検査（変数名のタイプミス検出。実行時注入の変数は scripts/check-css-vars.mjs の ALLOWLIST）
npm run lint:css-vars

# 配布物サイズ予算の検査（先に npm run build:lib が必要。エントリ別 gzip と tree-shaking 後サイズを contracts/bundle-size-budget.json と比較。npm run check には入っていない・CI は build:lib 直後に実行。リリースのたびに `node scripts/check-bundle-size.mjs --update` で全項目を実測から置き直す。リリースの間は意図したサイズ増の項目だけ上げる）
npm run lint:bundle-size

# `Closes #N` 誤リンク監査（gh 必須。npm run check には入っていない）
npm run audit:issue-links -- --recent 60

# MIGRATION.md の「非推奨 API 一覧」節を台帳から再生成
npm run generate:migration-doc

# @source safelist 再生成（新しい Tailwind クラスを使ったら実行）
npm run generate:safelist

# 全チェック（tsc + lint + drift + lookup + safelist 一括）
npm run check

# interaction テスト（Storybook play 関数を playwright chromium で実行）
npm run test:interaction

# a11y 機械検証（axe-core。全ストーリー対象。issue #261）
npm run test:a11y

# 旧 Radix 固定の回帰テスト（consumer が古い Radix を掴む条件を再現。issue #516）
npm run test:legacy-radix

# 強制配色モードのフォーカス表示検証（chromium の CDP で forced-colors を再現。issue #620）
npm run test:forced-colors
```

**`Closes #N` 誤リンク監査について（issue #486 が由来）:**

- PR 本文の `Closes #N` が**別 issue を閉じてしまう**事故を検出する。実例:
  PR #488 が `Closes #486` を書きながら実装したのは ResponsiveOverlayFrame で、
  issue #486（BottomTabBar pill の面）は**未実装のまま自動クローズ**され、
  消費側がリリースされない要望を待ち続けていた。
- 判定は `contracts/components.json` のコンポーネント名を語彙にして、
  「PR が触った / 言及したコンポーネント」と「issue が指すコンポーネント」に
  共通要素が 1 つも無ければ疑う。どちらかが空（インフラ・トークン系）なら
  判定材料なしとして黙って飛ばす — **見逃してでも誤検知を出さない**方針。
- `gh` CLI（ネットワーク）が要るため `npm run check` には**含めない**。
  リリース前の棚卸しと、疑わしい PR を見つけたときに手で回す。
- 単発検査は `npm run audit:issue-links -- --pr 488`。

**interaction テストについて（issue #256）:**

- 実体は Storybook の play 関数。`@storybook/addon-vitest` + vitest browser mode（playwright chromium）で
  ヘッドレス実行する。設定は `vitest.storybook.config.ts`。
- 対象は `tags: ["interaction"]` か `["interaction-demo"]` を付けたストーリーだけ（全ストーリーのスモークはしない）。
- 初回のみ `npx playwright install chromium` が必要。**この前提があるため `npm run check` /
  `check:agent` には含めていない**（CI と、下記に該当する変更をしたときに手で回す）。
- 押下でレイアウトが沈む・入場アニメーション中に操作不能・フォーカストラップ崩れ、といった
  v1.48.x で連続した種類の不具合をここで落とす。
- **play 関数のあるコンポーネント（Button / Dialog / AlertDialog / Sheet / Select /
  DropdownMenu / Combobox / Tabs / Form / Toast）を触ったら `npm run test:interaction` を回すこと。**
- ビジュアル回帰（画像比較）は固定場面 + `tags: ["vrt"]` を付けた主要部品の代表ストーリー
  × light/dark だけを撮る（全ストーリーは撮らない）。手順・基準画像の撮り直し・使われなく
  なった基準画像の検出は `docs/visual-and-docs-checks.md`。横断の視覚監査は
  `.claude/skills/audit-pages/SKILL.md`。
- `tags: ["interaction"]` の story は検証用（開くと play が自動で動く）。`.storybook/main.ts` の
  `tags` 設定でサイドバーと Docs の「バリエーション・状態検証」から隠してあるが、`index.json`・
  URL・上記のテスト実行には残る。見本としても見せたい story（Guides/操作できる完成例）には
  `interaction` でなく `interaction-demo` を付ける（同じ play を回すが隠さない）。
- play 関数の `findBy*` / `waitFor` の待ちの上限は `.storybook/preview.ts` で 5 秒にしてある
  （既定は 1 秒で、CI の WebKit の閉じる動きが落ちた）。個別に `{ timeout }` を足さなくてよい。

**a11y 機械検証について（issue #261）:**

- `@storybook/addon-a11y` の afterEach フック（axe-core）が全ストーリー（tags フィルタなし）に
  対して実行される。設定は `vitest.a11y.config.ts`、実行は `npm run test:a11y`。CI では常時実行。
- color-contrast ルールも有効（全ストーリー対象）。当初はトークン債務のため無効化していたが、
  AA 未達トークンの darken（Success/Warning-Base・Text-Caution/Warning・Text-Low-Emphasis）と
  opacity 減衰の廃止で解消済み。無効状態デモ等 WCAG 1.4.3 の inactive 例外だけ、ストーリー側で
  理由コメント付きの rule 除外を許可（`.storybook/preview.ts` 参照）。除外は
  `test/known-exceptions.json` に理由・issue・見直し期限（reviewBy）付きで登録し、未登録・
  期限切れ・使われていない登録は `npm run check` と `npm run test:a11y` が落とす。トークンペアの正本チェックは
  `scripts/check-contrast.mjs`（`npm run check` 経由）。
- story が無い公開部品は axe の対象から漏れる。`node scripts/check-story-coverage.mjs`
  （`npm run check` に組み込み済み）が ui / patterns の部品に story があるかを調べ、無いものは
  `test/known-exceptions.json` の `stories` 区分に理由・issue・見直し期限つきで載せたものだけ通す。
- rules.json の `accessibility.requirements` に `machineVerified` / `verifiedBy` を追加済み。
  axe でカバーできない項目（フォーカスリング視認・タッチターゲット実測・エラー表示の
  色+アイコン+テキスト3点セット等）は今後も目視レビューが必要。
- icon-only の `<Button size="icon*">` に `aria-label` が無いパターンは
  `eslint/icon-button-aria-label.js`（`ksk-a11y/icon-button-aria-label`）で lint 時に検出する
  （`.stories.tsx` は対象外）。

**単体テスト（`npm test`）の共通の道具:**

- 新しい jsdom のテストは、部品を出す・後始末・act 環境・matchMedia / ResizeObserver /
  scrollIntoView の偽物・表示設定（ダーク・視差効果を減らす等）の切り替え・時刻の固定を、
  `__tests__/helpers/`（`import { mount, stubDisplayPreferences, fixTime } from "./helpers"`）から使う。
  `createRoot` や `vi.stubGlobal("matchMedia", …)` を各ファイルに書き直さない（既存のテストは順次寄せる）。

**forced-colors（強制配色）テストについて（issue #620）:**

- axe-core はフォーカスリングが実際に見えるかまでは検証しない。DS のフォーカス表示は
  `focus-visible:ring-*`（box-shadow）だが、box-shadow は forced-colors モードで
  描画されないため、`focus-visible:outline-hidden` を併用し、forced-colors 時だけ
  `outline: 2px solid transparent` を出して OS 側の枠に委ねる（`outline-none` では
  このメディアクエリ自体が生成されず枠が消えたままになる）。
- `__tests__/browser/` に置いた専用テストが CDP (`Emulation.setEmulatedMedia`) で
  forced-colors を有効化し、Tab フォーカス後の `outlineStyle` が `none` でないことを
  chromium 実機で確認する。設定は `vitest.forced-colors.config.ts`（`vitest.config.ts`
  の既定テストからは `__tests__/browser/**` を除外し、`npm run test:forced-colors` で
  個別に実行する）。
- DS コンポーネント本体で `outline-none`（前置バリアント付き含む）の新規追加が
  無いことは `__tests__/focus-ring-outline-pairing.test.ts` の機械検証（`npm test`）で
  検出する。consumer 向けの `outline-none` 検出は `contracts/rules.json` P023（`bin/lint.js`）
  と `scripts/lint-scratch.sh` W7 が担う。

**旧 Radix 回帰テストについて（issue #516）:**

- DS の node_modules は ref churn 修正済みの Radix を解決するため、`npm test` では
  「consumer が古い Radix を掴んだときだけ落ちる」種類の回帰を**原理的に再現できない**
  （#516 は belle-todo で初めて表面化した）。
- `npm run test:legacy-radix` は当時 belle-todo が解決していた radix-ui@1.4.3 を
  `node_modules/.ksk-legacy-radix` へ install し、`vitest.legacy-radix.config.ts` の
  alias でそちらを掴ませて `test/legacy-radix/` を回す。CI では常時実行。
- 併せて `package.json` の `radix-ui` / `@radix-ui/react-slot` の下限を安全版へ固定して
  いる（`scripts/check-radix-floor.mjs` が `npm run check` で検査。正本データと版ごとの
  差分は `scripts/radix-ref-churn.mjs`）。
- **オーバーレイ系（Dialog / Sheet / ResponsiveOverlayFrame）や `useComposedRef` を
  触ったら `npm run test:legacy-radix` を回すこと。**

---

## カラートークン体系（3層構造）

```
Layer 1 — Primitive  : --Primitive-{ColorName}-{Shade}  （10色ファミリー × 10シェード）
Layer 2 — Semantic   : --{Category}-{Role}              （Surface / Text / Border / Brand / Focus 等）
Layer 3 — Bridge     : --primary / --secondary 等        （shadcn/ui 互換マッピング）
```

セマンティックトークン早見表:

| 用途 | トークン |
|------|---------|
| 背景（白） | `var(--Surface-Primary)` |
| 背景（薄灰） | `var(--Surface-Secondary)` |
| テキスト（強） | `var(--Text-High-Emphasis)` |
| テキスト（中） | `var(--Text-Medium-Emphasis)` |
| テキスト（弱） | `var(--Text-Low-Emphasis)` |
| テキスト（白抜き） | `var(--Text-on-Inverse)` |
| ブランド色 | `var(--Brand-Primary)` |
| フォーカス | `var(--Focus-High-Emphasis)` |

**カテゴリ識別色（質的パレット・テーマ非依存）:**
`var(--Categorical-{1..16})`（ドット/アイコン）/ `-Subtle`（背景ティント）/ `-Bold`（文字・ラベル）。
Brand に連動しない固定値で、カレンダー予定ドット・カテゴリ chip・グラフ系列など「N 番目のカテゴリ」を色で区別する用途専用。
文字には必ず `-Bold` を使う（base は明色相だと白背景でコントラスト不足）。詳細・WCAG/CVD 注記は `src/styles/categorical.css`。

**モーション（`src/styles/motion.css`）:**
`duration-[var(--Motion-Duration-{Fast,Base,Slow,Slower})]` /
`ease-[var(--Motion-Easing-{Standard,Emphasized,Decelerate,Bounce})]`。
生の `duration-200` / `cubic-bezier(...)` は禁止（`prefers-reduced-motion` の一括制御から漏れる）。

**重なり順（`src/preset.css`）:**
`z-[var(--Z-{Sticky,Nav,Overlay,Modal,Popover,Toast,Tooltip,SkipLink})]`。
`z-50` 一律だと Portal のマウント順で勝敗が決まる。`z-10` / `z-20` のコンポーネント内部の重なりは対象外。
いずれも詳細は DESIGN.md の Motion / Layering 節。

---

## クイックスタート（新規クライアント案件）

**1. テーマファイルを作成:**

```css
/* src/themes/my-client.css */
@theme {
  --Primitive-Brand-500: #0EA5E9;  /* ← クライアントのブランドカラー */
  /* ... Brand-50 〜 900 の10行 */
}
```

**2. プロジェクトで import:**

```css
@import "ksk-design-system/preset";
@import "./themes/my-client.css";
```

**3. コンポーネントを使う:**

```tsx
import { Button, Card, Input, FormField } from "ksk-design-system"
```

以上で完了。全コンポーネントがクライアントのブランドカラーで動作します。

---

## コンポーネント追加時のチェックリスト

新しいコンポーネントを追加したら、以下を必ず更新:

- [ ] `src/index.ts` にエクスポートを追加
- [ ] `contracts/components.json` にコンポーネント定義を追加
- [ ] `contracts/components.json` の `meta.counts` を更新
- [ ] `bash scripts/check-drift.sh` を実行して乖離がないことを確認
- [ ] Storybook のストーリーファイル（`.stories.tsx`）を作成
- [ ] `npm run generate:lookup` を実行して COMPONENT_LOOKUP.md を更新
- [ ] `contracts/a11y-guarantees.json` の `components`（保証とそれを守るテスト）か `pending` に部品名を足す（`node scripts/check-a11y-guarantees.mjs`）

<!-- BEGIN:codex-pr-review-guidelines -->
## Codex PR Review Guidelines

Codex code review is expected to run on pull requests for this repository after the repository is enabled in ChatGPT Codex Code review settings. If an immediate review is needed, comment `@codex review` on the pull request.

When reviewing, prioritize P0/P1 issues: security/privacy regressions, data loss, broken auth, broken build/test, user-visible behavior changes, and missing validation around env vars, migrations, background jobs, notifications, payments, storage, and external APIs.

For UI changes, verify design-system usage before accepting scratch components or hard-coded styling. Reusable primitives that belong in the design system should be moved there instead of duplicated locally.

Respect this repository's local ownership rules and validation commands. A review should mention the commands that were run, or explicitly state what could not be run. Do not approve or recommend merge while required checks, migrations, secrets, or runtime configuration are unverified.

Do not implement or change payment, billing, or subscription logic without explicit user confirmation.
<!-- END:codex-pr-review-guidelines -->
