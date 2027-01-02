# Publishing — `ksk-design-system`

`ksk-design-system` のリリース・配布手順。

> **配布方式**: v1.36.0 以降は npm レジストリ経由で配布する。
> 公開経路は `.github/workflows/publish.yml` の Trusted Publishing (OIDC) に
> 一本化しており、`main` への version 変更 push が公開の唯一のトリガー。
> 各消費リポジトリの `package.json` は `ksk-design-system@X.Y.Z` を参照する。
> 対象の消費リポ一覧は `scripts/update-consumers.sh` の `DEFAULT_REPO_NAMES` が正本
> （単体リポ・monorepo が混在する。ExamKit 本体と資格アプリは含めず、ExamKit で
> `npm i ksk-design-system@X.Y.Z --save-exact` → `kit:bump` → `kit:rollout` の順で届ける。
> 資格アプリは DS を ExamKit と同じ版に完全固定しているため、`^X.Y.Z` を書く一括 bump を流すと版がずれる）。

## 前提

- main ブランチが clean (`git status` で何もない)、リモートと一致
- 消費リポ（`belle-todo` `trip-todo` `ninshin-todo` `okuno-todo-suite` `yokoku-app` `pawly` `camera-app` `aikoibito`）が
  `~/LocalDev/<name>` か `~/LocalDev/<カテゴリ>/<name>` に clone 済みで、`gh` CLI が使えること（PR 自動作成に使用）
  - 既定は名前だけで持ち、置き場所は実行時にルート直下と 1 階層下から名前の完全一致で探す。
    配置がフラット⇔カテゴリ別と変わってもスクリプトを直す必要はない（#403・#785 で直書きのパスが2度ずれた）
  - ルートだけ違う環境では `KSK_CONSUMER_ROOT=<ルート>` で差し替える（既定 `~/LocalDev`）
  - 引数なし実行は、処理前に既定の全件がちょうど 1 か所ずつ見つかるかを確かめ、欠けている・複数の場所にある
    ものが 1 件でもあれば一覧を出して何もせず止まる
  - リポ名だけを渡したとき（例: `belle-todo pawly`）も同じ探し方で、1 件ならそれを使い、
    複数あれば（直下とカテゴリ配下の両方にある場合も）曖昧としてフルパス指定を求めて止まる

## 最短手順（推奨）

```bash
# release branch で package.json / package-lock.json の version を更新し、
# node scripts/sync-version.mjs を実行して contracts/components.json の
# meta.version・contracts/token-hex-cache.json を追従させる（issue #259）
# PR を main にマージ（このブランチではタグは作らない・push もしない）

# マージ後の main HEAD の commit SHA に紐づく run が出るまで待ってから watch する。
# --branch=main --limit=1 だけだと GitHub Actions のインデックス遅延時に
# 直前の（無関係な）run を掴んで誤って「成功」判定してしまうため（issue #269 レビュー指摘）、
# 必ず --commit で今回の SHA を指定する。
MERGE_SHA="$(git rev-parse origin/main)"
RUN_ID=""
for i in $(seq 1 20); do
  RUN_ID="$(gh run list --workflow=publish.yml --commit "$MERGE_SHA" --limit=1 \
    --json databaseId --jq '.[0].databaseId')"
  [ -n "$RUN_ID" ] && break
  sleep 5
done
gh run watch "$RUN_ID" --exit-status
```

main への version 変更を `.github/workflows/publish.yml` が検知し、npm Trusted
Publishing (OIDC) で以下を自動実行する:

1. npm 上の最新版と `package.json` の version を比較（build job）
2. `npm ci --ignore-scripts` → `npm run build:lib` → `npm pack --ignore-scripts` で tarball を作り、artifact に上げる（build job）
3. artifact の tarball を `npm publish <tgz> --ignore-scripts` で公開（publish job）
4. `vX.Y.Z` tag と GitHub Release を作成（publish job）

job を 2 つに分けているのは、公開権限（OIDC の `id-token: write`）と書き込み権限
（`contents: write`）を持つ job で、依存のインストールやビルド（＝外部ライブラリのコード）を
動かさないため（issue #801）。依存のコードがこの 2 つのトークンに触れられないようにする。
build job は読み取り権限だけで動き、publish job はリポジトリを checkout せず、build job の
tarball を公開するだけにする。checkout は `persist-credentials: false`、
`npm ci` は `--ignore-scripts`（`visual-baselines-update.yml` と同じ方針）。この形は
`__tests__/publish-workflow-permissions.test.ts` が固定している。

この分離が防ぐのは「依存のコードによるトークンの奪取・悪用」で、「不正な中身の公開」ではない。
build job では依存のコードが引き続き動くため、build:lib や npm pack に細工できる乗っ取り依存は
中身を改ざんした tarball を作れる（publish job は版の一致しか確かめない）。tarball の中身の
完全性は lockfile の固定や dist 内容の検査など、別の防御の範囲になる。

公開後、レジストリ反映を確認してから消費リポへ配布する:

```bash
npm view ksk-design-system@<version> version --json
npm dist-tag ls ksk-design-system
bash scripts/update-consumers.sh <version>
```

PR では `npm run check`、`npm test`、`npm pack --dry-run` を通してからマージする。
ローカルでワンライナーとして回したい場合は `bash scripts/release.sh <version>` を使う
（version bump・push・publish.yml 完了待ち・consumers 配布まで一括。publish 自体は
このスクリプトもローカルでは行わず、push 後に publish.yml の Trusted Publishing に委ねる）。

> v1.35.0 で旧名 `@ksk/design-system` 互換 tgz の生成は廃止。
> 消費5リポ + todo-shared が新名 `ksk-design-system` に移行済。
> 旧名復活が必要になった場合は git history で v1.35.0 期の release.sh を参照。

個別に手作業したい場合は以下の手動フローを参照。

## リリースフロー（手動）

### 1. ローカルで動作確認

```bash
npm run check         # tsc + lint + deps + drift + lookup
npm test              # vitest スイート
npm run storybook     # 目視確認（特に新機能のストーリー）
```

すべて green であること。失敗があれば修正してコミット。

### 2. バージョン更新

```bash
# patch (bug fix)        例: 1.15.2 → 1.15.3
npm version patch --no-git-tag-version

# minor (feature add, 互換あり) 例: 1.15.2 → 1.16.0
npm version minor --no-git-tag-version

# major (破壊変更)        例: 1.15.2 → 2.0.0
npm version major --no-git-tag-version
```

**タグ・コミットは作らない（`--no-git-tag-version`）。** タグ・GitHub Release
の作成は必ず `.github/workflows/publish.yml` に任せる（issue #269 レビュー
指摘）。ローカルで `npm version` の既定動作（タグ作成 + コミット）を使って
`git push --tags` すると、CI（publish.yml）より先にタグが公開リポジトリに
届いてしまい、publish.yml がタグ既存と判定して GitHub Release の作成を
スキップしてしまう。

`--no-git-tag-version` を付けても `"version"` ライフサイクル
（`scripts/sync-version.mjs`）は変わらず発火し、`contracts/components.json` の
`meta.version` と `contracts/token-hex-cache.json` を新バージョンに同期して
`git add` する（`--no-git-tag-version` が省略するのは git のコミット・タグ
作成だけ）。手動更新は不要。同期後、`package.json`（および変更されていれば
`package-lock.json`）を含めて自分でコミットする:

```bash
git add package.json package-lock.json
git commit -m "chore(release): vX.Y.Z"
```

`npm version` を使わない bump 経路（release PR で `package.json` を直接
書き換える等）の場合は、コミット前に `node scripts/sync-version.mjs` を単体実行する。

`dist/` の再ビルド・コミットはこの version bump のタイミングでのみ行う。

### 3. pack で中身確認（publish はしない）

```bash
npm pack --dry-run
```

公開経路は `.github/workflows/publish.yml` の Trusted Publishing に一本化した
（下記「npm 公開について」参照）。ローカルから `npm publish` を直接実行する
経路は廃止した。ここでは `npm pack --dry-run` で公開物の中身だけ確認する。
実際の publish は次の push で CI が行う。CI の build job が `npm run build:lib`
を明示的に実行してから `npm pack` し（ローカルの `npm pack` では `prepack` フックが
同じ `build:lib` を自動実行する）、公開パッケージに入る `dist/` / `contracts/` / `tokens.json` /
docs の中身が更新される。

中身を確認したい場合:

```bash
npm pack --dry-run | tail -50
```

公開ファイル一覧を確認。`package.json#files` で許可した中身だけが入っているはず:
- `dist/`
- `bin/`
- `templates/`
- `contracts/`
- `eslint/`
- `scripts/codemod/`
- `src/preset.css` / `src/styles/` / `src/themes/`
- `tokens.json`
- `AGENTS.md` / `CLAUDE.md` / `MIGRATION.md` / `PUBLISHING.md` / `RELEASE.md`
- `src/components/COMPONENT_LOOKUP.md`

### 4. push

```bash
git push origin main
```

`--tags` は付けない。タグ・GitHub Release は push 後に publish.yml が作成する。

### 5. 消費リポへ配布

```bash
# 全リポ一括
bash scripts/update-consumers.sh 1.16.0

# 特定リポのみ
bash scripts/update-consumers.sh 1.16.0 belle-todo pawly
```

各消費リポで `chore/bump-ds-<version>` ブランチを切り、`package.json` の
`ksk-design-system` 参照書換・`npm install`・commit・push・PR 作成まで自動で行う。
失敗したリポはスキップされ最後にまとめて報告されるので、個別にリトライする。

### 6. PR マージ

各消費リポの PR で CI が green なことを確認してマージ。
破壊変更を含む場合は、全リポ一括でなく 1〜2 リポで先に動作確認してから残りを配布する。

## 緊急ホットフィックス

本番障害時の応急対応:

```bash
# main から直接でも OK（hotfix ブランチを切る暇がない時）
# 修正コミット
git commit -m "fix: 重大なバグの説明"

npm version patch --no-git-tag-version  # sync-version.mjs が自動で追従・git add（タグ/コミットは作らない）
git add package.json package-lock.json && git commit -m "chore(release): vX.Y.Z"
git push origin main  # --tags なし。publish.yml が npm publish・タグ・GitHub Release を自動実行
npm view ksk-design-system@<version> version  # 反映確認
bash scripts/update-consumers.sh <version> <影響リポ...>
```

修正コミットの背景・影響範囲を `RELEASE.md` の「ホットフィックス履歴」セクションに必ず追記。

## バージョニング規約

`ksk-design-system` は [Semantic Versioning](https://semver.org/lang/ja/) に従う:

| 種類 | 内容 | 例 |
|---|---|---|
| patch | バグ修正・内部最適化 | 1.15.2 → 1.15.3 |
| minor | 新コンポーネント追加・新 prop 追加（既存壊さない） | 1.15.x → 1.16.0 |
| major | 既存 prop 削除・コンポーネント rename・利用側が壊れる変更（定義は [RELEASE.md の「何が破壊的変更か」](./RELEASE.md#何が破壊的変更か)） | 1.x → 2.0.0 |

default 値（既定の見た目・読み上げ・動き）の変更は、従来に戻す手段があり、RELEASE.md / MIGRATION.md に前後と戻し方を書き、アクセシビリティの改善か不具合修正であるときだけ minor で出してよい（RELEASE.md の「要確認の変更」）。条件を満たさなければ major。

破壊変更時は `scripts/codemod/` に migration script を必ず添える。
`MIGRATION.md` に rename テーブル / before-after を文書化。

## 注意

- 配布前に必ず `npm pack --dry-run` で中身確認
- 公開経路は `.github/workflows/publish.yml` の Trusted Publishing (OIDC) に一本化。
  `scripts/release.sh` を含め、ローカルから `npm publish` を直接叩く経路はない
  （`npm login` / `NPM_TOKEN` は不要）
- `package.json#exports` を変更したら必ず利用側プロジェクトでの import を試す
- メジャーリリースは月初の月曜が望ましい（フィードバック収集期間が取れる）

## npm 公開について

v1.36.0 以降は npm registry 経由配布。公開経路は
`.github/workflows/publish.yml` と npm Trusted Publishing (OIDC) に一本化した
（issue #259）。長寿命の `NPM_TOKEN` やローカルの `npm login` は不要で、
`scripts/release.sh` を含めローカルから `npm publish` を直接実行する経路はない。
push 後は publish.yml の完了を待ち、レジストリ反映を確認してから consumers へ配布する。

## 公開済みの版を非推奨にする（npm deprecate）

公開した版に問題があり、利用側に「この版は使わないで」と伝えたいときは、`.github/workflows/deprecate.yml`（手動実行のみ）を使う。版を取り下げる（unpublish）わけではなく、`npm install` 時に警告が出るだけで、取り消せる。API を段階的に消すための非推奨（RELEASE.md の「非推奨にしてから消すまで」）とは別物。

```bash
# 付ける（版は完全一致の X.Y.Z のみ。main から実行する）
gh workflow run deprecate.yml --ref main -f version=2.23.0 -f message="2.23.1 で直りました。更新してください"
# 取り消す（message を空にする）
gh workflow run deprecate.yml --ref main -f version=2.23.0 -f message=""
```

- 実行後に registry の値を読み直して、付いた / 外れたことを確かめる。
- 認証は publish.yml と同じ npm Trusted Publishing (OIDC)。**初回の実行前に**、npmjs.com のパッケージ設定で `deprecate.yml` を Trusted Publisher に登録する（登録は workflow のファイル名ごと）。npm 公式文書の Trusted Publishing の対象一覧（publish・stage publish・dist-tag）に `deprecate` は無く、**OIDC では通らない見込みが高い**（この workflow は未実行で、動作は未検証）。初回の実行で 401 / 403 になったら、認証方式をけいすけさんが判断する。トークンを Secret に置く方式は、長寿命のトークンを持たない現在の方針（上の「npm 公開について」）に反するので、判断なしには入れない。その場合の手元での実行は、npm にログインした本人の端末で `npm deprecate ksk-design-system@X.Y.Z "文言"`（取り消しは文言を空にする。2FA が要る）を実行する。
- 公開済みの版への警告は利用側全員に出る。実行は、版・文言を確認したうえで行う。

## 緊急時（publish.yml が失敗した場合）

**ローカルから `npm publish` する break-glass 経路は用意していない**
（`scripts/release.sh` と本ドキュメントの記述を issue #269 レビューで統一）。
publish.yml が失敗・スタックした場合の実行可能な手順は次の2つのみ:

1. **workflow_dispatch で再実行する**（推奨）:
   ```bash
   gh workflow run publish.yml --ref main
   # または GitHub Actions の UI から Publish workflow → Run workflow
   ```
   `package.json` の version が npm 上の最新版より新しければ、再実行のたびに
   `npm publish` を試みる（`publish.yml` 内の version 比較ロジックが冪等性を担保）。
   npm publish 自体は既に成功していてタグ / GitHub Release 作成だけが失敗した
   場合でも、再実行は復旧手段として機能する: `Create git tag + GitHub Release`
   ステップは「publish した場合のみ」ではなく「対象タグの GitHub Release が
   まだ無ければ作る」でゲートしているため、npm 側は publish 済み（＝再実行時は
   `publish=false`）でも Release が無ければこのステップは実行され、作成される
   （issue #269 レビュー指摘。旧ロジックは publish=false だとこのステップごと
   スキップされ、タグ/Release が永久に作られなかった）。
2. 失敗の原因（OIDC 設定・npm 側障害等）を取り除いてから 1 を実行する。

GitHub Actions の「Re-run failed jobs」で publish job だけを再実行しても復旧できる。
このとき build job の判定（publish=true）は前回のものが再利用されるが、publish job の
`Check registry` が npm 上の有無を改めて確かめ、公開済みなら `Download tarball` と
`Publish tarball` を飛ばして Verify と Release 作成へ進む（artifact の保持期限 1 日を
過ぎていても落ちない。issue #801 レビュー指摘）。迷ったら「Re-run all jobs」か
workflow_dispatch（上の 1）を使えば、版の判定からやり直せる。

`Verify registry metadata and tarball` の落ち方は 2 種類あり、対処が違う:

- **`registry did not expose X.Y.Z within 1200s`**（待ち切れ）: npm は publish を受け付けたあと、
  数分かけて版を記録する（v2.3.0〜v2.26.0 の 28 回の実測で 56〜386 秒）。Verify はそれを最大 20 分待つ。
  それでも見えずに落ちたときは、公開自体は成功していることが多い。数分おいて
  「Re-run failed jobs」を使う（`Check registry` が公開済みを見て `Publish tarball` を飛ばすので、
  二重に公開されない）。2027-01-02 の v2.26.0 は旧上限の 6 分で落ち、記録はその約 1 秒後だった。
- **`the published content of X.Y.Z does not match the tarball the build job made`**（中身の不一致）:
  配布先の dist.integrity か、配布先から取り直した tarball の sha512 が、build job で作った
  tarball の sha512 と違う。再実行では直らない。npm 上のその版の中身を調べる（公開済みの版は
  取り消せないので、必要なら次の版を出す）。

それでも解消しない場合は、npm 側の障害か Trusted Publishing 設定（npmjs.com の
Trusted Publisher 登録）を疑い、対応後に再度 workflow_dispatch で実行する。

## 依頼元appへの公開通知

DSへ依頼するときは、DSの通常issueとappの取り込み待ち通常issueを作成する。DS正本の作業ブランチで `node bin/init.js register-consumer-request --ds-issue N --consumer-issue URL` を実行し、台帳変更をPRに含める。未公開CLIで古いnpm版を起動しないようsourceのコマンドを使う。公開済みCLIでは `npx ksk-ds register-consumer-request` も同じ引数で使える。

登録CLIは既存のgh認証で両issueを確認し、app issueへ `ds:waiting` を自動付与する。closedまたは `ds:released` のissueは降格させない。修正PR作成後は同じコマンドに `--fix-pr N` を付けて紐付ける。省略時は既存fixPrを維持し、累積台帳を削除しない。`--dry-run` は通信・書き込みなしのローカルプレビューで、issue実在や権限は確認しない。失敗は非zero。台帳保存後のラベル失敗は同じコマンドで再試行する。

公開通知はDSの一括bump（`scripts/update-consumers.sh VERSION`）時だけ実行する。公開版に修正が含まれることを確認し、bump PR付きの通知と `ds:released` を付ける。6時間pollingとapp側workflow/scriptは廃止し、`init-release-notices` は移行案内を出して停止する。app側の取り込み・動作確認が完了するまで追従issueは閉じない。詳しくは [公開通知手順](https://github.com/ekusiek716/ksk-design-system/blob/main/docs/consumer-release-notices.md) を参照。

同じapp issueに複数のDS依頼がある場合、公開台帳内の該当依頼がすべて公開・通知済みになるまで `ds:waiting` を残す（`ds:released` と併存する場合あり）。通知はrepo owner本人 `ekusiek716` のPAT認証が前提。通知失敗時は既存bump PRを保持して同じversion・対象repoの一括bumpを再実行し、通知runtime単独実行・並列実行はしない。

## 関連

- [UPDATING.md](./UPDATING.md) — 消費側（DS を npm 依存に持つプロジェクト）向けのアップデート手順
