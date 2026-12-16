# KSK Design System

[![npm version](https://img.shields.io/npm/v/ksk-design-system.svg)](https://www.npmjs.com/package/ksk-design-system)
[![npm downloads/month](https://img.shields.io/npm/dm/ksk-design-system.svg)](https://npm-stat.com/charts.html?package=ksk-design-system)
[![npm downloads total](https://img.shields.io/npm/dt/ksk-design-system.svg)](https://npm-stat.com/charts.html?package=ksk-design-system)
[![license](https://img.shields.io/npm/l/ksk-design-system.svg)](./LICENSE)

複数クライアント案件を **1つのデザインシステム** で高速に回すために設計された、React 製のマルチテーマ対応 UI ライブラリ。BtoB / SaaS の信頼感と EC / BtoC の購買体験、2つのドメインの設計思想を統合しています。

**🔗 ライブ Storybook → https://ksk-design-system.vercel.app**

133 コンポーネントを実際に操作・確認できます。

---

## ✨ 特徴

- **マルチテーマ** — Brand 色の 10 行を差し替えるだけで、全コンポーネントの見た目が自動で切り替わる（Primitive → Semantic → Bridge の 3 層トークン構造）
- **アクセシブル** — shadcn/ui（Radix UI ベース）+ `@storybook/addon-a11y` で a11y を担保
- **Tailwind CSS v4 ネイティブ** — `@theme` ベースのトークン設計
- **型安全** — React 19 + TypeScript、CVA によるバリアント管理
- **133 Web コンポーネント + 134 React Native exports** — Web 133（UI 58 / パターン 52 / EC 12 / 管理 8 / シェル 3）+ RN `native/ui` 公開 export 134
- **iOS 26 Liquid Glass 対応** — RN 側 `GlassView` + `Button variant="glass"`、Web 側 `.glass` CSS マテリアル

## 🎨 テーマ

Brand 色を差し替えるだけで業種に合わせた配色に切り替わります。

| テーマ | Brand-500 | 想定業種 |
|--------|-----------|---------|
| Default (Blue) | `#3B82F6` | 汎用・SaaS・BtoB |
| Orange | `#F97316` | EC・フード・エンタメ |
| Green | `#16A34A` | ヘルスケア・サステナ・金融 |
| Violet | `#7C3AED` | プレミアム・クリエイティブ・教育 |

## 🧱 技術スタック

React 19 + TypeScript / Vite / **Tailwind CSS v4** / shadcn/ui（Radix UI）/ CVA / iconsax-reactjs / Storybook

**Peer dependencies**: `react` 18 or 19, `react-dom`, `tailwindcss` ^4.1（preset が同梱する safelist が
Tailwind 4.1 で導入された `@source inline()` を使うため）

## 🚀 使い方

### 動作要件

**React 19 以上が必須です。** コンポーネントは React 19 の ref-as-prop（関数コンポーネントが
`ref` を通常の prop として受け取る仕様）を前提に実装しているため、React 18 では
`Function components cannot be given refs` の警告が出て `ref` が届きません（issue #502）。

| 依存 | 必要バージョン |
|---|---|
| react / react-dom | `^19.0.0` |
| react-native（Native を使う場合） | `>=0.78.0`（React 19 を同梱する最初の RN） |
| tailwindcss（Web を使う場合） | `^3.4.17 \|\| ^4.1.0` |
| typescript | `>=5.0.0` |

### Web (Next.js / Vite / 任意の React 環境)

```bash
npm install ksk-design-system
```

AI コーディング（Claude Code / Codex）を使うプロジェクトでは、続けて 1 回だけ実行します。

```bash
npx ksk-ds init
```

プロジェクトルートに `CLAUDE.md` / `AGENTS.md`（`node_modules` 内の DS ルールを指す薄いポインタ）を
設置します。AI エージェントは `node_modules` 配下を自動では読まないため、このファイルが無いと
DS のルールが適用されません。既存ファイルはスキップされ、更新は `--force` で上書きします。

> **v1.60.0 で `postinstall` による自動設置を廃止しました。** install 時にプロジェクトルートへ
> AI 指示ファイルを書き込む挙動は、サプライチェーン検査で「同意なき AI エージェント制御面の設置」
> として Critical 判定されるためです（LPM Firewall が 1.49.2 / 1.51.1 をこの理由でブロック判定）。
> v1.59.0 以前から更新する場合、既に設置済みのファイルはそのまま使えます。

<!-- consumer-example:css:start -->
```css
/* src/styles/app.css（アプリのルートで一度だけ読み込む） */
@import "tailwindcss";
@import "ksk-design-system/preset";
@import "ksk-design-system/themes/default";
@source "../../node_modules/ksk-design-system/dist";
```
<!-- consumer-example:css:end -->

独自ブランドのテーマを使う場合は、この後にテーマCSSをimportしてください。

メニュー・Popover・Tooltip・Select・Dialog の開閉アニメと Accordion の高さアニメに使う
`tw-animate-css` は preset（`preset-core`）が読み込みます。DS の dependencies に入っているため、
consumer 側で別途インストールや `@import "tw-animate-css";` をする必要はありません（issue #827）。

`preset` を使わずトークン CSS を個別 subpath で import する構成では、角丸トークン
（`--Radius-Surface` / `--Radius-Modal` / `--Radius-Sheet`）は
`ksk-design-system/tokens/product-theme` に含まれます（issue #553）。
product-theme を読まず Radius だけが欲しい場合は
`@import "ksk-design-system/tokens/radius";` を使ってください。
同様にセクション余白トークン（`--Space-Section-*`）も
`ksk-design-system/tokens/product-theme` に含まれます（issue #560）。
Section Spacing だけが欲しい場合は
`@import "ksk-design-system/tokens/section-spacing";` を使ってください。
同様に重なり順トークン（`--Z-*`）と影トークン（`--shadow-*`）も
`ksk-design-system/tokens/product-theme` に含まれます（issue #563）。
それぞれ単体が欲しい場合は
`@import "ksk-design-system/tokens/z-index";` /
`@import "ksk-design-system/tokens/shadow";` を使ってください。
押せる範囲を 44px に広げる共通クラス（`ksk-tap-target` / `ksk-tap-target-y`。Button・Chip・タブ等が使う）も
`ksk-design-system/tokens/product-theme` に含まれます。

Tailwind CSS v4 は `node_modules` を既定では走査しません。`@source` がないと、
DS 内部だけで使うレイアウト・サイズ・状態クラスが生成されず、コンポーネントの表示や操作が崩れます。
consumer 側の Tailwind と DS を同じビルドで処理するため、上記の設定をセットで使用してください。

なお preset には DS 内部ユーティリティの safelist
（`src/styles/source-safelist.css` / 自動生成）が同梱されており、`@source` を書き忘れても
DS のクラス CSS は生成されます（issue #258）。ただし consumer 自身のコードは
consumer 側の走査対象なので、`@source` は引き続き推奨構成です。

#### DS 部品を使わない consumer は `preset-core`

safelist は DS 部品（`Button` 等）が内部で使う Tailwind クラスを、consumer が 1 つも
部品を使っていなくても生成します（safelist は約 1,150 クラス。consumer のクラスが無い状態の
実測で、出力 CSS が `preset` 179KB → `preset-core` 54KB、gzip 25.8KB → 9.8KB）。**DS 部品を import しない
consumer**（`ksk-design-system/class-names` とトークンだけで UI を組む公開ページ等）は、
safelist だけを除いた `preset-core` を使えます。トークン・shadcn 互換の変数・アニメーション・
container 幅・`scrollbar-hide`・base layer のボーダー色の保険は `preset` と同じです。

```css
@import "tailwindcss";
@import "ksk-design-system/preset-core";
@import "ksk-design-system/themes/default";
```

| consumer | 使う入口 |
|---|---|
| DS 部品を 1 つでも使う（どこか 1 ルートでも） | `ksk-design-system/preset`（従来どおり。`preset-core` + `safelist` と同じ） |
| DS 部品を使わない（トークン・`class-names` だけ） | `ksk-design-system/preset-core` |

Tailwind は CSS を 1 本にまとめるため、DS 部品を使うルートが 1 つでもあるビルドでは
`preset` を使ってください（`preset-core` を選ぶと、そのルートで部品の見た目が崩れます）。
`preset-core` と safelist を分けて読みたい場合は
`@import "ksk-design-system/preset-core"; @import "ksk-design-system/safelist";` が
`preset` と同じ結果になります。

#### Server Component から className だけ使う（`class-names`）

`ksk-design-system`（本体）は先頭に `"use client"` を持つ Client Module です。Next.js App Router の
Server Component（`"use client"` の無いファイル）から部品を**描画する**のは問題ありませんが、
`buttonVariants()` のような**関数を呼ぶ**と、サーバーでは Client Module の関数を呼べないため実行時エラーになります。
className だけが欲しい Server Component は、`"use client"` を持たない `ksk-design-system/class-names` から import してください。

```tsx
// app/page.tsx（Server Component）
import { buttonVariants } from "ksk-design-system/class-names"
```

#### 独自の `@layer` を足すとき

Tailwind と DS は `@layer theme, base, components, utilities` の順で層を使います。CSS の層は
**後から初めて出てきた層ほど強い**ため、DS の後に `@layer app { … }` のような新しい層を作ると、
その中身は `utilities`（DS 部品の className）より強くなり、部品側で打ち消せません。
タグの既定は `@layer base`、独自クラスは `@layer components` に入れ、新しい層名は作らないでください。
`@layer base, utilities, components;` のように並び順を宣言し直すのも同じ理由で避けます。

<!-- consumer-example:tsx:start -->
```tsx
import { Button, Input, Label } from "ksk-design-system"

export function Example() {
  return (
    <form>
      <Label htmlFor="company">会社名</Label>
      <Input id="company" name="company" defaultValue="サンプル株式会社" />
      <Button type="submit">保存</Button>
    </form>
  )
}
```
<!-- consumer-example:tsx:end -->

DSリポジトリの開発者向け検査として、`npm run test:consumer:web` は、配布READMEの上記例を空consumerで型検査・CSSビルドし、Node SSRからChromiumへのhydrationと操作を検査します。初回は `npx playwright install chromium` が必要です。

### SSR で日付・時刻の部品を使うとき

サーバー（UTC など）とブラウザの時刻帯が違うと、「いまの日付」や「ブラウザの時刻帯」で表示を決める部品は、サーバーが作った画面とブラウザが作る画面が食い違い、hydration エラーになります。

- **DatePicker / DateTimePicker**: `value` に渡す日時は、その環境の時刻帯で描かれます。サーバーとブラウザで同じ壁時計の値になるよう、`new Date(y, m - 1, d, h, mi)` で作ってください（`new Date("2027-01-01T15:30:00Z")` のような絶対時刻は、UTC では 1/1・日本時間では 1/2 と描かれます）。日付だけなら `DateField`（`"YYYY-MM-DD"` の文字列）が安全です。
- **Calendar / MonthCalendar / AgendaList**: 「今日」の強調がその環境の現在日で決まります。`today`（Calendar は `defaultMonth` も）を、サーバーとブラウザで同じ値で渡してください。
- **CountdownTimer / CountdownHero**: 部品側で対処済みです。最初の描画（サーバー描画と hydration）は数字が「--」で、マウント後に残りの時間・日数が出ます。

この挙動は `npm run test:consumer:web` が、境界の時刻（日本時間の 0:30 など）× サーバーの時刻帯（UTC / Asia/Tokyo）で検査しています。上の「渡せば避けられる」部品の既定の挙動は `test/known-exceptions.json` の `hydration` 区分に期限付きで登録しています（issue #956）。

`npm run test:consumer:types` は、pack した tarball を空consumerに入れ、4つの公開エントリ（`.` / `./class-names` / `./native` / `./native/ui`）の型が `moduleResolution` の `nodenext` / `node16` / `bundler` のどれでも解決される（`any` に落ちない）ことを検査します。

新規クライアント案件では、テーマファイルで `--Primitive-Brand-500` などブランドカラーの 10 行を定義するだけで、全コンポーネントがそのブランドカラーで動作します。

### 段階移行レシピ（既存 CSS を保ったまま DS 化する）

既存の手書き CSS で作られた画面を DS へ移すときは、**見た目を後回しにして挙動と
アクセシビリティだけ先に統一する**のが最も安全です。生タグ（`<button>` / `<input>` /
`<textarea>`）を DS コンポーネントへ置き換え、既存クラスを `className` へ渡し、
`unstyled` を付けます。

```tsx
// before — 生タグ + 手書き CSS
<button className="btn btn-primary" onClick={submit}>ログイン</button>
<textarea className="composer-input" value={text} onChange={onChange} />

// after — 挙動と a11y は DS、見た目は既存 CSS のまま
<Button unstyled className="btn btn-primary" onClick={submit}>ログイン</Button>
<Textarea unstyled className="composer-input" value={text} onChange={onChange} />
```

**なぜ `unstyled` が要るのか。** 手書き CSS は非レイヤー、DS のユーティリティは
`@layer utilities` なので、宣言が衝突すれば手書き側が勝ちます。しかし手書きクラスの
大半は height / white-space / font-weight / border-radius / background を宣言して
おらず、**衝突しないプロパティは DS の base + variant がそのまま効きます**。
`className` を渡すだけでは見た目は保てません。aikoibito web の実測では、
チャット入力欄が `--Field-Min-Height: 5rem` の流入で **43px → 80px** に、
ログイン CTA が **52px → 40px** に変わりました（issue #420）。

`unstyled` を付けたときに DS が出すのは次だけです。

| コンポーネント | 維持されるもの | 出さないもの |
|---|---|---|
| `Button` | `type` 既定 `"button"` / disabled・aria-disabled クリックの抑止 / `haptic` / `asChild` | `inline-flex` `items-center` `justify-center` `gap-*` `whitespace-nowrap` `typo-*` `cursor-pointer` と variant・size・layout の全クラス |
| `Input` | `showCount`（IME 追従）/ adornment の配置土台 | `h-*` `w-full` `border-*` `bg-*` `px-*` `typo-*` `placeholder:*` |
| `Textarea` | `autoGrow` / `showCount` | `min-h-*` `w-full` `border-*` `bg-*` `px-*` `py-*` `typo-*` `placeholder:*` |
| `Label` | Radix Label の挙動（クリックで対象コントロールへフォーカス移動） | `typo-label-md` `text-[var(--Text-High-Emphasis)]` `peer-disabled:cursor-not-allowed` `peer-disabled:opacity-50` |

キーボード操作時の `focus-visible` リングだけは a11y のため既定で残ります（`Label` は
フォーカス可能要素ではないため対象外）。手書き CSS が自前のフォーカス表現を持つ場合は
`className="focus-visible:ring-0"` で消せます。

移行の順番は次のとおりです。

1. 生タグを DS コンポーネント + `unstyled` + 既存クラスへ置き換える（見た目は 1px も変わらない）
2. この状態で `npx ksk-ds lint src` の P001〜P006 を通す
3. 画面ごとに、既存クラスを DS のトークン・variant へ置き換えて `unstyled` を外す

`unstyled` は移行の足場であって最終形ではありません。3 が済んだ画面から順に外してください。

### Consumer doctor

導入のしかた（版の組み合わせ・DS の CSS の読み込み方・`@layer`・Server Component からの呼び出し・
テーマの上書き）を、**ファイルを読むだけで**診断します。ファイルは書き換えず、ネットワークも使いません。
npm / yarn / pnpm のワークスペース（`apps/*` のような 1 段の `*` まで）は、`ksk-design-system` を依存に持つパッケージごとに見ます。

```bash
npx ksk-ds doctor                 # カレントのプロジェクトを診断
npx ksk-ds doctor apps/web        # ディレクトリを指定
npx ksk-ds doctor --format json   # CI 向け
npx ksk-ds doctor --strict        # warning でも exit 1
```

指摘ごとに「直し方」1 行と「根拠」（この README / `UPDATING.md` / `DESIGN.md` の節）を出します。
error があれば exit 1、info は終了コードに影響しません。版の要件（peerDependencies・Radix の下限）は
**入っている DS の `package.json`** で判定します（新しい doctor を `npx` で叩いても、古い DS に新しい要件を当てません）。

| ID | 重さ | 見ること |
|---|---|---|
| D000 | error | `package.json` が読めない（プロジェクトのルートで実行していない） |
| D001 | error | どの `package.json` の依存にも `ksk-design-system` が無い |
| D100 | info | `node_modules` が無い（版の検査を飛ばしたことを知らせる） |
| D101 | error | 入っている DS が `package.json` の範囲を満たさない・未インストール（`file:` / git 等の範囲でない指定は判定しない） |
| D102 | error | react / react-dom / react-native / tailwindcss / typescript が DS の peerDependencies を満たさない |
| D103 | error | 解決された `radix-ui` が DS の下限未満（`UPDATING.md` の Radix の節） |
| D104 | info | 実行した doctor の版と、入っている DS の版が違う |
| D201 | warning | DS の CSS の入口（`preset` / `preset-core` / `styles.css`）を同じパッケージで 2 回以上読んでいる |
| D202 | error | DS の CSS を読むファイルに `@import "tailwindcss"`（`tailwindcss/*.css` の分割記法・それを読む自前の CSS を含む）が無い・DS より後にある |
| D203 | error | テーマ（`themes/*` や `--Primitive-Brand-*` を持つ自前の CSS）を preset より前に読んでいる |
| D204 | warning | `:root` / `@theme` で `--Primitive-Brand-*` の段を一部だけ上書きしている（`.dark` 等での部分的な持ち上げは対象外） |
| D205 | info | `preset` を使うのに `@source` で `ksk-design-system/dist` を走査していない |
| D301 | warning | `html` / `:root` の `font-size` を上書きしている（`--Product-Type-Unit` を rem にしていれば error） |
| D302 | error | `@layer` の並び順の宣言が `theme, base, components, utilities` と違う |
| D303 | warning | 独自の名前の `@layer` を作っている（先に `utilities` より前へ並べた層は対象外） |
| D401 | error | Next.js App Router の `page` / `layout` / `template` / `default` / `loading` / `not-found` / `route`（`"use client"` なし）が `*Variants()` を `ksk-design-system`（本体）から呼んでいる |
| D501 | warning | DS にも自分にも無い CSS 変数の参照（P055 と同じ判定・同じ ignore。件数と先頭 5 件） |
| D601 | info | ルートの `CLAUDE.md` / `AGENTS.md` が DS のルールを指していない（`npx ksk-ds init`） |

自動生成ヘッダを持つファイルと、Tailwind がビルドした CSS（先頭に `/*! tailwindcss v4…` のバナー）は、
直す先が生成元なので見ません。

### Consumer lint

consumer 側のローカル grep script が古くならないよう、DS 本体から `contracts/rules.json` を読む lint CLI を同梱しています。

```bash
npx ksk-ds lint src
npx ksk-ds lint src --format json
npx ksk-ds lint --changed
npx ksk-ds lint src --platform native
npx ksk-ds lint src --strict            # warning も exit 1
npx ksk-ds lint src --max-warnings=0    # warning が N 件を超えたら exit 1
```

既定では `severity: "error"` のルールだけが exit code に影響します。a11y 系を含む
`warning` ルールも CI で締めたい場合は `--strict` か `--max-warnings N` を使ってください。
**未知のオプションはエラー終了**します（黙って捨てないので、CI に書いたフラグが
無言で効かないことはありません）。
`--changed` は origin/main との差分・未コミットの変更・未追跡（未 add）の新規ファイルを対象にし、
指定したパス（省略時は実行ディレクトリ）の配下に絞ります。origin/main が取れないときは警告を出し、
未コミット分と未追跡だけを検査します。対象が 0 件のときは「違反なし」ではなく 0 件と表示します。
`--format json` では 0 件の告知を stderr に出し（stdout の JSON は汚さない）、`summary.scannedFiles` に
実際に検査したファイル数を入れます（`summary.files` は従来どおり違反のあったファイル数）。
**存在しないパスを指定すると** stderr に `検査対象が見つかりません` を出します。指定したパスが
すべて存在しないときは exit 1、一部だけ存在しないときは警告のみ（`--strict` 付きなら exit 1）です。

ルールはファイルごとに **capability（そのファイルがどの記法を持ちうるか）** を判定して
出し分けます（`contracts/rules.json` の `appliesTo`）。

| ファイル | capability | 当たるルール |
|---|---|---|
| web（native シグナルなし） | `dom` `tailwind` `web` | 全部 |
| React Native ＋ `className` あり（**NativeWind**） | `native` `tailwind` | Tailwind 系は当たる／DOM 生タグ系と CSS 変数系は外れる |
| React Native ＋ `className` なし（**StyleSheet**） | `native` | Tailwind 系も外れる |

native の判定シグナルは `*.native.tsx` というファイル名、`react-native` /
`ksk-design-system/native` の **import 文**、`StyleSheet.create` の使用です。
自動判定が合わない場合は `--platform web` / `--platform native` で上書きできます
（ファイル判定より優先）。ただし `--platform native` を付けても Tailwind を持つかどうかは
ソースの `className` の有無で決まるので、NativeWind の consumer が Tailwind 系ルールを
失うことはありません。

`appliesTo` を持たないルール（`#hex` 直書きの P008 等）は従来どおり全ファイルに適用され、
native では RN 向けの fix 文言を表示します。

出力は `file:line rule severity fix` を含みます。severity の語彙は `error` / `warning` で、
`contracts/rules.json` と JSON 出力・text 出力すべてで一致しています。

#### 例外（escape）

どうしても DS で表現できない箇所は、**ルール単位・理由付き**の escape コメントを置きます
（理由は 5 文字以上が必須。空虚な理由は `ESCAPE002` として報告され、ignore は効きません）。

```tsx
// ksk-ds-lint-ignore P008 -- ブランドロゴの規定色のため
const BRAND = "#06C755"
```

| 書き方 | スコープ |
|---|---|
| `// ksk-ds-lint-ignore P008 -- 理由` | そのコメント行から**下 2 行以内**・指定ルールのみ |
| `// ksk-ds-lint-ignore-file P008 -- 理由` | **そのファイル全体**・指定ルールのみ |
| `// ksk-ds-allow-custom-ui: 理由` | そのファイル全体・**全ルール**（非推奨・後方互換） |

`ksk-ds-allow-custom-ui` はスコープが広すぎて将来の違反まで隠すため、新規では使わず
ルール単位の `ksk-ds-lint-ignore` を使ってください。escape マーカーは**コメントの中でのみ**
有効で、文字列リテラル（ドキュメント URL 等）の中では発火しません。
理由は 5 文字以上が必須です。また理由文字列に `*` は使えません
（`*/` を誤って飲み込まないための制約で、`*` 以降は理由として認識されません）。

#### lint されないファイル

- 先頭 12 行に自動生成マーカー（`AUTO-GENERATED` / `DO NOT EDIT` / `自動生成` 等）を持つ
  ファイルは全ルールを skip します。直す先は生成物ではなく生成元です。
- DS 自身のトークン定義 CSS（`src/styles/*.css` / `src/themes/*.css` / `src/preset.css` と、
  それを再梱包したベンダリングコピー）は P049 / P050 の対象外です。トークンを**定義**している側で
  あって、consumer による上書き・並行実装ではないためです。

#### P050: DS を参照しない並行パレットの検出（issue #393）

P049 は「DS の名前空間の変数（`--Primitive-Brand-500` 等）に触れている CSS」しか見ないため、DS を
一切使わない独自パレット（`--bg` / `--accent` / `--surface` 等）を持つ consumer には
無言でした。P050 は `:root` / `.dark` / `[data-theme=...]` のようなルート的セレクタの中で、
DS 名前空間に属さないカスタムプロパティへ色値（`#hex` / `rgb()` / `hsl()` / `oklch()`）を
<!-- docs-drift-ignore: --Primitive- -->
5 個以上定義していたら「並行パレットの疑い」を warn します。値が `var(--Primitive-...)` の
ように DS トークンを参照しているだけのものはカウントしません。意図的な独立パレット
（LINE 風チャット画面のライトなど）は `// ksk-ds-lint-ignore P050 -- 理由` で抑制できます。

#### P051: ResponsiveOverlayFrame + Footer の `padding={false}` 付け忘れ（issue #619）

`preset="plain"` / `side="float"` / `side="float-glass"` の `ResponsiveOverlayFrame` は、
既定で `p-6` と safe-area 込みの下余白を持ちます。`ResponsiveOverlayFooter` も自前で
safe-area 込みの下余白を持つため、併用するときは Frame に `padding={false}` が必要です。
付け忘れると下の余白が二重になるので、P051 が warn します。

誤検知を出さない方を優先し、`side` / `preset` が文字列リテラルで確定していて、Frame に
spread props（`{...props}`）が無く、`padding` が未指定・値なし・`{true}` で、Footer が
Frame の JSX の中に直接書かれているときだけ報告します。`padding={cond}` のような式、
Footer を別コンポーネントに切り出した構成、preset 経路（`mobile-form` 等。余白を持たない）は
対象外です。P046 と同じく TypeScript の構文解析を使うため、`typescript` が無いプロジェクトでは
P051 だけ skip して案内を1行出します。

#### P052: DS 部品の `className` で形（角丸・高さ・左右 padding）を上書きしない

`Button` / `Input` / `Textarea` / `SelectTrigger` / `DateField` / `Chip` / `Skeleton` などの角丸・高さ・
左右 padding は DS が token（`--Control-Radius` / `--Field-Radius` / `--Field-Height-*` /
`--Field-Padding-X-*`）と prop（`size` / `rounded` / `unstyled` / `startAdornment`）で持っています。
部品ごとに `rounded-2xl` / `h-12` / `px-4` を被せると、同じ画面の他の部品と形が揃わなくなるため
P052 が warn します（belle-todo で、ボタンが pill と角丸長方形で混在し、入力欄も欄ごとに角丸・高さが
ずれていた事例が由来）。

```tsx
// ❌ 部品単位で形を被せる
<Button className="w-full rounded-2xl">保存</Button>
<Input className="h-12 rounded-2xl pl-8" />      // ¥ を自前で絶対配置

// ✅ 既定に任せ、変えたいときは product theme で 1 箇所だけ
<Button className="w-full">保存</Button>
<Input startAdornment="¥" />
```

アプリ全体でボタンや入力欄の角丸を変えたいときは、`--Control-Radius` / `--Field-Radius` を
product theme（P049 の許可リスト）で上書きします。枠なしのインライン編集欄は `unstyled`、
`Skeleton` の角丸は `rounded` prop を使います。

`"ksk-design-system"` から import した部品の `className` に書かれた文字列リテラル（`cn()` / 三項 /
テンプレートの固定部分を含む）だけを見ます。`unstyled` を付けた部品、`h-auto` / `h-full` / `min-h-0`
等のレイアウト用の高さ、変数経由のクラスは対象外です。ボタンをカード状のタイルとして使う等の
正当な例外は `// ksk-ds-lint-ignore P052 -- 理由` で外します。P046 / P051 と同じく
`typescript` が無いプロジェクトでは skip します。

#### P053: `@layer` の外のグローバル CSS で DS 部品の形を変えない

CSS の仕様上、`@layer` の外に書いた宣言は `@layer` の中の宣言（Tailwind / DS のユーティリティは
`@layer utilities`）に**詳細度と無関係に勝ちます**。消費側の `globals.css` に layer 外で
タグ / role / 汎用属性セレクタの寸法・余白・角丸・文字サイズ・outline を書くと、DS 部品の
`className` では打ち消せず、DS 部品の形が壊れます。belle-todo では次がすべてこれでした。

| layer 外のルール | 起きたこと |
|---|---|
| `[role="radio"] { min-height: var(--touch-min) }` | DS Chip（32px）が 44〜52px に膨らむ |
| `:focus-visible { border-radius: 8px }` | pill のボタンがフォーカス中だけ角ばる / DS 部品のフォーカス枠が二重 |
| `input:focus-visible { border-radius: 16px }` | 入力欄の角丸がフォーカス中だけ変わる |
| `nav { padding-bottom: env(safe-area-inset-bottom) }` | 浮いたタブバーに safe-area が二重 |

```css
/* ❌ layer 外 */
:focus-visible { outline: 2px solid var(--Brand-Primary); }

/* ✅ base に置けば DS 部品は DS のフォーカスリングが勝ち、素の要素だけにこの outline が当たる */
@layer base {
  :focus-visible { outline: 2px solid var(--Brand-Primary); }
}

/* ✅ layer 外に残すなら DS 部品を外す */
a:not([data-slot]) { min-height: 44px; }
```

`@layer` / `@theme` の中、クラスで始まるセレクタ（消費側の独自クラス）、`html` / `body` / `:root` /
`*`、keyframes、`data-slot` を含むセレクタ（DS の公開 data-slot を明示的に狙う・外す）は対象外です。
DS 自身 / ベンダリングされた DS の CSS も P049 と同じく対象外。例外は
`/* ksk-ds-lint-ignore P053 -- 理由 */` で外します。

#### P054: フォーカスリングを半透明にしない

`ring-[var(--Focus-High-Emphasis)]/50` のようにフォーカスリングの色へ不透明度を付けると、実効コントラストが
WCAG 1.4.11（非テキスト 3:1）を割ります（旧実装は白の上で 1.34〜1.67:1、Gray-900 の上でも
2.43〜3.44:1）。DS はトークンをライト Brand-600 / ダーク Brand-400 に直し、リングを不透明で使う形に
揃えました。旧い書き方をコピーした consumer のクラスを P054（warning）が検出します。

```tsx
/* ❌ 半透明 */
className="focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]/50"

/* ✅ 不透明 */
className="focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]"

/* ✅ Brand 塗りの面の上では、面と同色にならないよう 2px 離す */
className="bg-[var(--Brand-Primary)] focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--Surface-Primary)]"
```

`/数字` と `/[任意値]` の両方を検出します。shadcn 既定の `ring-ring/50`・`ring-sidebar-ring/50`（`--ring` / `--sidebar-ring` は `Focus-High-Emphasis` を指す）、Tailwind v4 の省略記法 `ring-(--Focus-High-Emphasis)/50`、フォールバック付きの `ring-[var(--Focus-High-Emphasis,#3B82F6)]/50` も同じです。別トークン（`ring-[var(--Caution-Base)]/20` 等）は対象外です。

#### P055: DS にも自分にも無い CSS 変数を参照しない

<!-- docs-drift-ignore -->
`var(--Surfce-Primary, #fff)` のように DS に無い名前を予備の値つきで参照すると、画面には予備の値が
ずっと出続け、DS を上げても追従しません。ビルドも型検査も通るので気付けません。P055 は、
<!-- docs-drift-ignore -->
DS が知っている名前（DS の CSS の宣言・DS の CSS が `var(--X, 既定)` で読む公開フック・`tokens.json`・
利用側の `node_modules` の `tailwindcss/theme.css`）にも、利用側がプロジェクトのどこかで定義した名前
<!-- docs-drift-ignore -->
（CSS の `--X:`、`style={{ "--X": v }}`、`setProperty("--X")`、Tailwind の `[--X:v]`、`@property --X`、
<!-- docs-drift-ignore -->
next/font の `variable: "--font-x"` のような名前だけの文字列）にも無い `var(--X)` / Tailwind v4 の `bg-(--X)` を warning にします。

<!-- docs-drift-ignore -->
- DS の命名（`--Surface-` 等の DS 名前空間、または大文字で始まる区切り）に見える名前は「DS に無いトークン名」と表示します。
- 定義はプロジェクト全体（実行ディレクトリ以下）から探すので、`lint src/components` のように対象を絞っても誤検知しません。
<!-- docs-drift-ignore -->
- `--tw-*` / `--radix-*` は実行時に注入されるので対象外です。`var(--Border-${tone})` のように名前の途中に式がある参照は見ません。
- 実行時に外から注入される独自の変数は `/* ksk-ds-lint-ignore P055 -- 理由 */` で外します。

#### ルールごとの除外（rules.json の excludes 系）

`contracts/rules.json` の除外指定は、当てる対象ごとに 3 つに分かれています。

| フィールド | 当てる対象 | 効く範囲 |
|---|---|---|
| `excludePaths` | ファイルパス | 全リポジトリ（`.stories.` 等） |
| `excludeDsPaths` | ファイルパス | **DS パッケージ配下のファイルだけ**（`components/ui/` 等） |
| `excludeLines` | 行の内容 | 全リポジトリ（`data-slot` / `asChild` 等） |

`excludeDsPaths` は「DS 自身の実装だから生タグを書いてよい」という意味の除外なので、
consumer が shadcn 既定の `src/components/ui/` に部品を置いても中核ルールは無効化されません
（v1.63.x までは単一の `excludes` をパスと行内容の両方に OR で当てていたため、
このディレクトリ名だけで 13 ルールが同時に黙っていました）。

`excludeLines` の各値は **literal 文字列**として `line.includes(value)` で判定されます
（正規表現ではありません）。`shadow-\[` のように正規表現エスケープした値を書くと、実ソースの
`shadow-[var(--shadow-md)]` と一致せず除外が一度も効きません（issue #463）。
`scripts/check-rules-contract.mjs`（`npm run check` に組み込み済み）が `excludeLines` /
`excludePaths` / `excludeDsPaths` 内のバックスラッシュ混入を検出します。

#### タグ単位のルール（`"scope": "tag"`、issue #805）

`<Button[^>]*aria-pressed` のようにタグの属性を見るルール（P002 / P025 / P033 / P034 / P036 / P039 /
P042 / P043 / P044）には `"scope": "tag"` が付いています。これらはファイル全体で照合するため、
Prettier が長いタグを複数行に折り返しても 1 行で書いたときと同じ判定になります。`excludeLines` と
行スコープの `ksk-ds-lint-ignore` は、タグの開始行から閉じる `>` の行までのどこに書いても効きます。
v2.22.0 までは 1 行ずつ照合していたため、複数行のタグで P033 / P044 等を見逃し、alt が次の行にある
`<img>` を P025 と誤検知していました。修正後は、これまで見逃していた箇所が新たに error になることがあります。

#### P029: テンプレートリテラル className の許容範囲（issue #464）

`className={\`...\${...}...\`}` の補間部（`${...}`）が**文字列リテラルのみで構成される式**
（単純三項 `cond ? "a" : "b"` / `&&` / ネスト三項）なら、Tailwind の静的クラス抽出を壊さないため
P029 の対象外です。CLAUDE.md の実装前セルフチェックにある「クラス名は完全な文字列で書く。分岐は
三項演算子か cva variant で」という方針と一致させています。

識別子・関数呼び出し・メンバーアクセスの補間（`` `bg-${color}` `` 等）や、テンプレートリテラルの
入れ子は静的抽出できないため引き続き検出します。`cn()` / `clsx()` / CVA を使ってください。

判定するのは `className={...}` の式の中にあるテンプレートリテラルだけです。className が普通の文字列で、
同じ行の子要素・`aria-label`・`id` 等にテンプレートリテラルがある行（`` <caption className="sr-only">{`選んだ ${n} 点`}</caption> `` 等）は
対象外です（v2.23.1 までは同じ行のどこかの `${` に当たっていました）。照合は行単位なので、`className={` と `${` が別の行にある形は見ません。

`&&` は左辺が条件で出力されないため右辺だけを見ますが、`||` は左辺が truthy ならその値が
そのまま出力されるので両辺を見ます（issue #468）。したがって
`` `base ${props.className || ""}` `` は `` `base ${props.className ?? ""}` `` と同じく検出対象です。

### Jest（CommonJS）でコンポーネントをテストする

このパッケージは **ESM-only** です。CJS との dual build は配布せず、Jest
側で DS とその ESM 依存を `babel-jest` の変換対象にします。Vitest など
ESM をネイティブに扱うランナーでは、以下の設定は不要です。

Jest 29 では Babel 7 系を使います（Babel 8 は `babel-jest@29` の peer
範囲外です）。

```bash
npm install --save-dev \
  jest@29.7.0 babel-jest@29.7.0 jest-environment-jsdom@29.7.0 \
  @babel/core@^7.28.0 @babel/preset-env@^7.28.0 \
  @babel/preset-react@^7.28.0 @babel/preset-typescript@^7.28.0
```

```js
// babel.config.cjs
module.exports = {
  presets: [
    ["@babel/preset-env", { targets: { node: "current" } }],
    ["@babel/preset-react", { runtime: "automatic" }],
    ["@babel/preset-typescript", { allExtensions: true, isTSX: true }],
  ],
}
```

```js
// jest.config.cjs
module.exports = {
  testEnvironment: "jsdom",
  transform: {
    "^.+\\.m?[jt]sx?$": "babel-jest",
  },
  transformIgnorePatterns: [
    "<rootDir>/node_modules/.pnpm/(?!(ksk-design-system|radix-ui|iconsax-reactjs|@radix-ui\\+[^@]+)@)",
    "node_modules/(?!.pnpm|ksk-design-system|radix-ui|@radix-ui|iconsax-reactjs)",
  ],
  moduleNameMapper: {
    "\\.(css|less|sass|scss)$": "<rootDir>/test/style-mock.cjs",
    "^ksk-design-system/(preset(?:-core)?|safelist|styles(?:\\.css)?|glass|tokens/(?:primitive|semantic|typography|categorical|motion)|themes/(?:default|blue|orange|green|violet|cobalt))$":
      "<rootDir>/test/style-mock.cjs",
  },
}
```

```js
// test/style-mock.cjs
module.exports = {}
```

この構成なら `ksk-design-system` をコンポーネント単位で mock せず、そのまま
render できます。リポジトリ内では、実際に `npm pack` した tgz を空の Jest
プロジェクトへインストールする再現テストを実行できます。

```bash
npm run test:jest-consumer
```

React Native / Expo の `jest-expo` でも考え方は同じです。既存の Expo preset
は維持し、`transformIgnorePatterns` の除外対象へ
`ksk-design-system` と利用する ESM peer を加えてください。

### Consumer duplicate check

DS に存在する部品を consumer 側で再実装しないよう、コンポーネント名の重複検査を同梱しています。

```bash
npx ksk-ds check-duplicates
npx ksk-ds check-duplicates ./src --strict
```

既定は助言モードで終了コード 0、`--strict` は重複候補があると終了コード 1 です。正本は同梱の `contracts/components.json` であり、consumer 側に別の「昇格候補台帳」を作らないでください。

DS を import して委譲するだけの薄いラッパー（段階移行の型）は、DS と同名でも重複報告から除外され、`ℹ ラッパー（DS 委譲済み）として除外` として件数のみ表示されます。

<!-- docs-drift-ignore: PrimaryButton AppTextInput BottomSheet CandidateOverflowMenu CrisisBanner AvatarView -->
さらに、`contracts/components.json` と完全一致しない名前でも、DS 部品を連想させる命名パターン（`PrimaryButton` → `Button` / `AppTextInput` → `Input` / `BottomSheet` → `Sheet` / `CandidateOverflowMenu` → `DropdownMenu` / `CrisisBanner` → `Banner` / `AvatarView` → `Avatar` 等）は「重複の疑い」として `⚠` 付きで warn 表示されます。これは名前一致のみによる推測（AST は使いません）のため確度は下がり、`--strict` でも exit code には影響しません。誤検知の場合は無視して構いませんが、恒常的に抑制したい場合はそのファイル内のコメントに `ksk-ds-local-fallback` を含めてください。

<!-- docs-drift-ignore: CandidateOverflowMenu -->
ただし、ファイルが `ksk-design-system`（`/native` 等のサブパス含む）から named import し、その import した識別子を JSX またはコールとして実際に使っている場合は、名前が DS と異なっていても「DS 委譲ラッパー」とみなし疑い検出の対象から除外します（例: `CandidateOverflowMenu` が `DropdownMenu` を import して `<DropdownMenu>` として使うケース）。DS を import しているだけで実際には使っていない場合はこの除外の対象外です。

### Consumer ignore report

consumer アプリが DS の lint を外すときは、理由付きのコメントを残します（`ksk-ds-lint-ignore` / `ksk-ds-lint-ignore-file` / `ksk-ds-allow-custom-ui` / `ksk-ds-local-fallback`）。複数のアプリが同じ理由で DS を迂回していれば、それは DS に足りない部品・API の候補です。`report-ignores` はその理由コメントを複数リポ横断で集計します（読み取り専用）。

```bash
# 引数の各ディレクトリを 1 リポ（プロダクト）として集計
npx ksk-ds report-ignores ../app-a ../app-b ../app-c
npx ksk-ds report-ignores ../app-a ../app-b --min-repos 3 --rule P008
npx ksk-ds report-ignores ../app-a ../app-b --json
```

- ルール ID 別に件数・リポ数・代表的な理由（小文字化・空白圧縮・句読点除去で重複をまとめる）・出現ファイルを出し、末尾に「`--min-repos`（既定 2）以上のリポで同じルールが外されている」DS issue 候補を並べます。`ksk-ds-local-fallback` は理由中の `issue #N` も抽出します。
- `--rule` は `P008` のようなルール ID のほか、`ksk-ds-allow-custom-ui` / `ksk-ds-local-fallback` を指定できます。`--json` は `{ repos, byRule, candidates, invalid }` を出力します。
- 対象拡張子は `.ts` `.tsx` `.js` `.jsx` `.mjs` `.css`。`node_modules` / `dist` / `build` / `.git` / `.expo` / `storybook-static` 等は除外し、文字列リテラル中のマーカーは数えません。
- 理由が 5 文字未満（lint が ignore として無効扱いにするもの）は「理由不足」として別に数えます。
- 終了コードは常に 0（集計ツールのため）。引数不正のみ 2 です。

候補になったルールは、consumer 側に別の台帳を作らず、DS 側に issue を登録してください（[DS依頼の登録](#ds公開通知)を参照）。

### Media overlay utilities

動画・写真の上に文字や操作を置く場合は、`--Text-on-Media` と `.text-on-media` / `.text-on-media-secondary`、上下の `.media-scrim-top` / `.media-scrim-bottom` を使います。TikTok / Reels 型の操作群は `MediaActionCluster` が glass ボタン、ラベル、safe-area anchor、idle auto-hide をまとめて扱います。

```tsx
import { MediaActionCluster } from "ksk-design-system"

<div className="relative">
  <div className="absolute inset-x-0 top-0 h-32 media-scrim-top" />
  <h1 className="text-on-media">メディア上のタイトル</h1>
  <MediaActionCluster
    anchor="bottom-right"
    items={[
      { label: "いいね", icon: <HeartIcon />, active: true },
      { label: "シェア", icon: <ShareIcon /> },
    ]}
  />
</div>
```

### Fullscreen screen primitives

フルスクリーン画面は `Screen` で固定高 root、本文の内部スクロール、下部 CTA の safe-area 余白をまとめて扱います。写真背景の入口画面やオンボーディングスライドは `PhotoHero` と `typo-on-image` を組み合わせます。

```tsx
import { Screen, PhotoHero, Button } from "ksk-design-system"

<Screen scroll={false} padding="none">
  <PhotoHero src="/onboarding/slide-1.jpg" overlay="dark">
    <PhotoHero.Eyebrow>さあ、始めよう</PhotoHero.Eyebrow>
    <PhotoHero.Title>ふたりの準備、ここから。</PhotoHero.Title>
    <PhotoHero.Actions>
      <Button variant="glass-inverse" className="w-full">はじめる</Button>
    </PhotoHero.Actions>
  </PhotoHero>
</Screen>
```

### Liquid Glass bottom navigation

Web のグローバルナビで iOS 26 風の Liquid Glass を使う場合は、`BottomTabBar variant="pill"` を使います。実アプリの中央 CTA は `centerAction`、ラベル付き構成は `showLabels`、暗い写真・動画・gradient 上では `tone="inverse"` を指定します。

```tsx
import { BottomTabBar } from "ksk-design-system"

<BottomTabBar
  variant="pill"
  items={[
    { label: "トーク", icon: <TalkIcon />, href: "/talk", isActive: true },
    { label: "ギャラリー", icon: <GalleryIcon />, href: "/gallery" },
  ]}
  centerAction={{ label: "作成", icon: <PlusIcon />, href: "/create" }}
  tone="inverse"
  maxWidth={430}
/>
```

`pillPosition` は実アプリでは既定の `fixed`、Storybook や mobile shell 内のデモでは `absolute` を使います。safe-area は内部で `env(safe-area-inset-bottom)` を見ます。入力フォーム画面では keyboard 表示時に被らないよう、画面側で nav を隠すか bottom action に切り替えてください。

### React Native / Expo

React Native は **0.78 以上**（React 19 を同梱する最初の RN）が必要です。

### OS のモーション設定

```tsx
import { useReduceMotion } from "ksk-design-system/native/ui"

const { reduceMotion, resolved } = useReduceMotion()
const suppressMotion = !resolved || reduceMotion
```

`resolved` は OS 設定の初回取得または設定変更イベントで `true` になります。
取得前・取得失敗時は `false` のため、`suppressMotion` の間は演出を開始せず、
実行中の演出は停止して元の表示へ戻してください。設定変更は即時反映され、
遅れて届いた初回取得結果では上書きしません。アンマウント時には購読を解除します。
この hook は `native/ui` の公開 API です。トークン専用の `native` エントリには含みません。

DS の部品自身もこの約束に従います（#802）。`Celebration` / `CelebrationDialog` は
`suppressMotion` の間は紙吹雪を出さず、カードを弾ませず最終状態で表示します。
`Skeleton`（`SkeletonText` を含む）は明滅を始めず、設定オンと分かった時点で固定の
不透明度にします。取得前（`!resolved`）も止める側に倒すため、初回表示の一瞬は演出が
出ないことがあります（取得は通常すぐ終わり、設定オフと分かりしだい始まります）。
これらの部品のために consumer 側で設定を読んで回避する必要はありません。

`ksk-design-system/native/ui` から直接 RN 用コンポーネント export（134 個）を import できます。iOS 26 の **Liquid Glass** にも対応:

```tsx
import { ThemeProvider, Button, Card, GlassView } from "ksk-design-system/native/ui"
```

```bash
# Liquid Glass を本物の UIVisualEffectView で出したい場合
npx expo install expo-glass-effect expo-blur
```

Web は backdrop-filter で擬似、Android は半透明 surface でフォールバックします。

**アプリ独自のブランド色（#866）**: `ThemeProvider` に PC 版の `--Primitive-Brand-50〜900` と同じ 10 段を `brandRamp` で渡すと、Button・Chip・Switch・リンク・選択の印・フォーカスなど Brand から決まる 15 項目（ライト・ダーク）だけが差し替わります。それ以外は `initialName` のテーマのままで、`brandRamp` を渡さない既存の呼び出しは変わりません。

```tsx
<ThemeProvider brandRamp={RAMP} brandRampDark={RAMP_DARK /* 省略するとライトと同じ段 */}>
```

暗いブランド色（例 `#1E5F4B`）はダークの塗りボタンの押下面（hover = Brand-500・active = Brand-600）で AA に届かないことがあるため、`brandRampDark` で段を別に渡せます（`npx ksk-ds theme --check` が同じ点を注意として出します）。解決済みのテーマを自分で組みたいときは `createBrandTheme(ramp, { base, brandDark })` で `{ light, dark }` を作り、`<ThemeProvider customTheme={…}>` に渡します（`customTheme` が `brandRamp` より優先）。値は `#RGB` / `#RRGGBB` のみで、不正な段は描画時にその段を示して例外になります。

既存コンポーネントの確認は `src/native/COMPONENT_LOOKUP.md`、Expo Router / React Navigation の tab bar、native `GlassView`、Button loading、fullscreen/media/settings/attachment/mobile shell recipes は `NATIVE_RECIPES.md` を参照してください。

## 🧪 試してみる（1コマンドお試し）

```bash
npx ksk-design-system demo
cd ksk-ds-demo
npm run dev               # → http://localhost:5173 で全プロトタイプ
# or
npm run storybook         # → http://localhost:6010 で全コンポーネントカタログ
```

`npx ksk-design-system demo my-trial` のように引数で名前指定もできます。
中身は git clone + npm install を自動でやるだけなので、もちろん手動でもOK:

```bash
git clone https://github.com/ekusiek716/ksk-design-system.git
cd ksk-design-system && npm install
```

### Notion 仕様からモック自動生成（オプション）

Claude Code をこのリポで開いて:

```
/mock https://notion.so/your-spec
# or
/mock 「ECサイトの商品詳細画面、カート追加と画像ギャラリー付き」
```

DS コンポーネントを最大限活用したモックが `src/prototypes/` に生成され、`http://localhost:5173` のプレビューに即反映されます。スクラッチで UI を組まず、既存コンポーネントを組み合わせて作るのでブレません。

## 🤖 MCP サーバー（AI エージェント向け）

`mcp-server/`（`ksk-ds-mcp`）は DS の正本を MCP で配信する。リポジトリを clone した環境で `npm run mcp:build` → `npm run mcp:start`（stdio）。

| 種別 | 名前 | 内容 |
|------|------|------|
| tool | `get_component` / `get_token` / `check_rule` / `search` | コンポーネント・トークン・禁止ルールの照会と横断検索 |
| tool | `list_contracts` | 配信している正本の名前・説明・URI の一覧 |
| tool | `get_contract` | 正本を名前で取得。JSON は `path`（例: `meta.counts`）、Markdown は `section`（見出しの部分一致）で部分取得。大きい契約は目次のみ返し、`full: true` で全文 |
| resource | `ksk-ds://contracts/<name>` | `contracts/*.json`・`tokens.json`（components / rules / tokens / composition / screen-patterns 等） |
| resource | `ksk-ds://docs/<name>` | `DESIGN.md`・`COMPONENT_LOOKUP.md`（web / native） |

- resources を読めないクライアントでも `get_contract` で同じ内容を取得できる。
- 配信するのは npm パッケージ（`package.json` の `files`）に同梱されるファイルだけ。新しい `contracts/*.json` を足したら `mcp-server/src/tools/get-contract.ts` の一覧にも追加する（`mcp-server/__tests__/get-contract.test.ts` が登録漏れと同梱漏れを検出する）。
- テストは MCP SDK のクライアントを使うため、先に `npm ci --prefix mcp-server` が要る。
- Storybook の MCP（`@storybook/addon-mcp`）は `npm run storybook` の起動中だけ `http://localhost:6010/mcp` で使える。リポジトリ直下の `.mcp.json` に登録済みなので、Claude Code はこのリポジトリを開くと接続を確認される（先に Storybook を起動する）。Codex が `.mcp.json` を自動で読むかは未確認なので、使うときは同じ URL を Codex の MCP 設定へ登録する。

## 📖 ドキュメント

- **ライブ Storybook**: https://ksk-design-system.vercel.app — 全コンポーネントのバリアント・テーマ切り替えを操作可能
- **npm**: https://www.npmjs.com/package/ksk-design-system
- 設計思想・トークン体系の詳細は `CLAUDE.md` / `DESIGN.md` を参照
- バージョンアップ時の確認事項・PR 手順は `UPDATING.md` を参照

## 📈 ダウンロード数

npm の公開統計から、インストール数を確認できます。

```bash
npm run metrics                 # 直近の DL 数・推移・バージョン別内訳を表示
npm run metrics -- --json       # 生データを JSON で出力
npm run metrics -- --range last-year
```

- リアルタイムのグラフ: https://npm-stat.com/charts.html?package=ksk-design-system
- README 冒頭のバッジは shields.io 経由で常時最新の月間 DL 数を表示

> npm は匿名集計のため、CI やミラーの重複を含む **install 回数の目安** です（ユニークユーザー数ではありません）。

## DS公開通知

DSへ依頼するときは、DSの通常issueとappの取り込み待ち通常issueを作成する。DS正本の作業ブランチで `node bin/init.js register-consumer-request --ds-issue N --consumer-issue URL` を実行し、台帳変更をPRに含める。未公開CLIで古いnpm版を起動しないようsourceのコマンドを使う。公開済みCLIでは `npx ksk-ds register-consumer-request` も同じ引数で使える。

登録CLIは既存のgh認証で両issueを確認し、app issueへ `ds:waiting` を自動付与する。closedまたは `ds:released` のissueは降格させない。修正PR作成後は同じコマンドに `--fix-pr N` を付けて紐付ける。省略時は既存fixPrを維持し、累積台帳を削除しない。`--dry-run` は通信・書き込みなしのローカルプレビューで、issue実在や権限は確認しない。失敗は非zero。台帳保存後のラベル失敗は同じコマンドで再試行する。

公開通知はDSの一括bump（`scripts/update-consumers.sh VERSION`）時だけ実行する。公開版に修正が含まれることを確認し、bump PR付きの通知と `ds:released` を付ける。6時間pollingとapp側workflow/scriptは廃止し、`init-release-notices` は移行案内を出して停止する。app側の取り込み・動作確認が完了するまで追従issueは閉じない。詳しくは [公開通知手順](https://github.com/ekusiek716/ksk-design-system/blob/main/docs/consumer-release-notices.md) を参照。

同じapp issueに複数のDS依頼がある場合、公開台帳内の該当依頼がすべて公開・通知済みになるまで `ds:waiting` を残す（`ds:released` と併存する場合あり）。通知はrepo owner本人 `ekusiek716` のPAT認証が前提。通知失敗時は既存bump PRを保持して同じversion・対象repoの一括bumpを再実行し、通知runtime単独実行・並列実行はしない。

## 📄 ライセンス

[MIT](./LICENSE) © 奥野圭祐 (Keisuke Okuno)
