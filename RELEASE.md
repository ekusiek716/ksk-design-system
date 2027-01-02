# Release Cadence — `ksk-design-system`

`ksk-design-system` のリリーススケジュール・運用ルール。

## v2.26.0（2027-01-02）

2.25.0以降に、段付きの Sheet を中身から引いても動くようにし（Web・native）、横スクロールの列 `ScrollRow` と native の「開き終わった」「閉じ終わった」の口を足し、Dialog・吹き出し・日付部品・表・読み上げ・文字を大きくしたときの崩れなどの不具合修正をまとめたminorリリース（63 PR。うちテスト・文書・公開通知の道具が 8 件）。次の点は既定の挙動・見た目・読み上げが変わります。

- 段付きの Sheet（snapPoints）を、中身から引いても動くようにしました（iOS 標準のシートと同じ決まり）。中身が一番上までスクロールされているとき中身から下へ引くとシートが下がり、一番上でない段では中身から上へ引くと先にシートが広がります（Web #990・native #988 / #989 / #993）。native は、中身の文字・余白や入力欄から引いた指も同じ経路で掴み、シートを動かした指で入力欄にフォーカスが入らなくなりました（#991 / #992）。Web で中身から引かせたくない領域は `data-no-swipe` で従来どおりつまみだけにできます。**native の「低い段で中身から上へ引くと先に広がる」（#989）には、呼び出し側で元の動きに戻す設定がありません**（下の「要確認の変更」の条件 1 を満たさない）。iOS 標準のシートと同じ動きへの不具合修正で、API・型・ビルドは変わらず導入時の作業も要らないため、minor に含めました。Android は中身がバウンスしないため、中身から下へ引いてもシートが動かないことがあります。
- 2 つ並びのボタン（`ConfirmDialog`・`AlertDialog`・`Dialog`・`Sheet`・`ResponsiveDialog` の `split` のフッターと `CookieConsent`）が、横に入りきらないときは 2 段に積まれます（#1068）。左右から出る `Sheet` にも `safeArea` が効き、上・下・出てくる側の安全域を余白に足します。中身の子要素で自前に安全域を足している画面は二重になるので外すか `safeArea={false}` にしてください（#1079）。
- 吹き出し（`PopoverContent`・`DropdownMenuContent`・`SelectContent`）が時計・ホームバーをよけ、入りきらないときは中で縦に送ります（#1078）。`Calendar` は文字を大きくしても親より広くならず、開いた直後から月の名前と前後の月へが見え、Safari 系でポインタで開いても日の並びを送りません（#1081 / #1086）。`DataTable` は `width="flex"` の列があっても固定の幅の列を縮めず、はみ出す表はキーボードで送れます（#1072）。
- ダークモードでだけ AA に届かなかった文字（`Footer`・`StatCard` の `accent`・選択中の `ActionTile` の `meta`・`CountdownTimer` の終了表示）を直しました（#1071）。`Footer` のリンクのまとまりはスマホでは 2 列になり（#1058）、`NavigationBar` は題名と文字付きの戻るが重ならず（#1070）、`CategoryNav` は選んだカテゴリを読み上げに伝え長い名前を折り返します（#1055）。`FileUpload` はドロップされたファイルも `accept` で検査し、ファイルを含まないドロップで選んだファイルが消えません（#996 / #1004）。
- Web のフォーカスと操作: Dialog・Sheet の中の `autoFocus`・日付部品・閉じると同時に開いた別のダイアログ・重ねた確認から両方を閉じたとき、のフォーカスの戻り先を直しました（#1030 / #1031 / #1051 / #1057）。Sheet・Dialog を開いている間の Toast を押せ、× の二度押しが下の画面に届きません。Toast のカードは `data-slot="toast-hit-area"` の包みに入ったので、カードの並びを CSS・テストで指定している場合は包みの側へ移してください（カードの `data-slot="toast"` はそのまま。包みを外して元に戻す設定はありません。#1007 / #1014）。シートの中から開いた Select・メニューのマウス操作で後ろのシートが動かず（#1015）、ピンチで拡大しただけでキーボードが出たと判断せず（#1008）、中身の表示が遅れても下シートが外から入ってきます（#1091）。`ScrollRow`・`DataTable`・`SubNav`・`KanbanColumn` の読み上げ用の隠し文字で、スマホのページ全体が横にずれなくなりました（#1097 / #1099）。ほかに `NumberInput`（#1011 / #1060）・`TimePicker`（#1067）・`TagInput`（#1069）・`CountdownTimer`（#997）・`CoachMarkOverlay`（#1047）・`ImageOverlayAction` の重なり順（#1046）を直しました。
- native: 文字を大きくしても `Dialog`・`AlertDialog`・`ConfirmDialog` の確定のボタンが画面の外に出ず、中の入力欄でキーボードが出ても隠れません。自前の `KeyboardAvoidingView` で包んでいた場合は二重に避けるので外してください（#1025 / #1034）。`ActionTile`・`SettingsListRow` の見出しが「…」で切れず（#1018 / #1020）、`Chip` の文字が面からはみ出さず（#1049）、`Calendar` の 1 週が幅 390pt などで折り返しません（#1074）。Sheet（snapPoints）の VoiceOver での操作と閉じる途中の `footer`（#1002 / #1003）、`Slider`・`NumberInput` の読み上げ（#1048 / #1056 / #1027）、`DatePicker`・`MultiSelect`・`TimePicker` の読み上げ（#1053）も直しました。
- 追加（既存の呼び出しは変わらない）: 次のカードの端を見せながら送る横スクロールの列 `ScrollRow` / `ScrollRowItem`（Web、#1084 / #1085）。native の `Sheet`・`Dialog`・`ResponsiveDialog` とその上の部品に `onOpenComplete` / `onCloseComplete`（#1095）。`NumberInput` の `unit`（Web、#1011）。native の `Alert` の `live`（#1026）、`Combobox`・`Select`・`NumberInput`・`Slider`・`TimePicker` などの `accessibilityLabel`、`DateTimePicker` の `dateTriggerLabel` / `timeTriggerLabel`、選ぶ画面の見出し `title`（#1036 / #1027 / #1048 / #1083）。
- 配布物: `Calendar` の class の表と安全域の測定用の文字列が、使わない import から消えるようになりました（#1088）。配布物サイズの予算を全 11 項目、実測 +10% に置き直しました（index 232,248B → 240,501B、native/ui 79,245B → 86,786B、dialog-only 9,058B → 9,526B。ほかは ±60B 以内）。
- DS 側だけの変更（利用側の作業なし）: 公開通知の道具（#986 / #987）、テストの安定化（#1009 / #1089 / #1092 / #1096）、main の保護と CI の手順書（#1090）、MIGRATION の追記（#1087）。
- 確認の状況: 使う側 5 製品（belle-todo・ninshin-todo・yokoku-app・aikoibito・pawly）で、main@d716914 の取り込みの試し（2027-01-02。型検査・DS の lint・関係するテスト・build・新旧の撮影）をし、止める問題はありませんでした。使う側の直しが要るのは yokoku-app の横向きの作品の詳細のシートだけです（#1079 の二重の余白。MIGRATION の先頭に記載）。試しの後に入った #1099 は、使っている belle-todo・ninshin-todo で試し直しました（結果は release PR に記載）。native の変更は、実機での確認（`contracts/native-device-verification.json`）の記録がこのリリースの revision に無く、**実機未確認**です。

導入時は [2.26.0の注意](./MIGRATION.md#v2260-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。

## v2.25.0（2026-12-17）

2.24.0以降に、Web / native の Sheet・SwipeRow・Toast を指で掴める・投げられる・端で粘る動きにそろえ、触覚の差し込み口と、Button / Chip の折り返しの口 `wrap` を足したminorリリース（11 PR）。次の点は既定の挙動・見た目が変わります。

- Web の下シート（`side="bottom"` / `"bottom-glass"` / `"float"` / `"float-glass"`・snapPoints・swipeToClose のドロワー）が、下（横）からばねで入り、下（横）へ出ていきます（これまでは瞬時に出て消えていた）。開く途中・戻る途中・段を移る途中でも掴めて、弾けば勢いのまま閉じる・段を選び、一番上の段より上へ引くと重くなって戻ります。背景の暗さは指の位置に連動し、動きを減らす設定ではフェード（150ms）になります。閉じてから DOM から外れるまで出ていく動きの間（0.2〜0.4 秒ほど）`data-state="closed"` のまま残るので、実ブラウザのテストで閉じた直後にダイアログが無いことを確かめている箇所は待つようにしてください（#972）。
- Web の Sheet（snapPoints）は、掴んだときと違う段に落ち着いたとき `selection` の触覚を 1 回鳴らします。止めたいときは `HapticsProvider onHaptic={null}`（#978）。
- native の Sheet も、入場・段を移る途中で掴める・弾いて段を選べる・閉じられる・端で粘る（以前は 4px の壁）・ばねで着地するようになりました。ゆっくり引いて閉じるのに必要な距離は「一番下の段の半分より下」（Web と同じ）に変わり、以前（パネルの高さの 18%）より長くなりました。下へ払って閉じたときの `onClose` は閉じた位置に届いてから呼びます。入場が止まるまで約 0.55 秒です。動きを減らす設定（iOS の視差効果を減らす／Android のアニメーションを削除）では入場はフェード・着地は置くだけになり、iOS の「透明度を下げる」が有効なとき GlassView は不透明な面で描きます。別の段に落ち着いたときだけ `selection` の触覚が鳴ります（#979）。
- Sheet の指を離したときの判断を直しました（Web・native）: 止めてから離すと一番近い段へ戻り、400px/秒以上で弾くと（予測が届かなくても）速度の向きの次の段へ進み、一番下の段より 16px 以上下で下へ弾くと閉じます（閉じられるシートのとき）。止めてから離して閉じるのは、一番下の段の半分より下で離したときだけです。`pickSnapPoint` に省略可能な第 5 引数 `{ flickVelocity }` を足しました（追加のみ、#983）。
- **不具合の修正**: native の Sheet（snapPoints）をハンドルで引くと、指より何倍も動いて（67pt 引いて 170〜370pt など）意図しない段へ行く・閉じることがあり、速く弾いても速さが 0 として扱われていました。ハンドルを独立して掴めるようにした v2.7.0（#583）以降のすべての版（v2.24.0 を含む）に該当します。今後はハンドルを掴んでいる間は指を動かした量だけ動き、弾いた速さも残ります。本文から引いたときの動きは変わりません（#984）。
- SwipeRow（Web・native）を速く払って開閉でき、端を越えると粘り、開いた行を掴んでも跳ばなくなりました（native で開いた行を掴むと閉じた位置へ跳ぶ不具合の修正）。Web は閉じた行の `style.transform` が空になり、アクションのボタンが `min-w-[72px] flex-1` になります（開いた幅は同じ）。Toast（Web・native）は入ってきた向きへ払って消せ、消えるときも入ってきた向きへ帰ります。Web では消えたカードが退場の間（約 0.4 秒）`data-state="closed"`・`inert` で残ります。触覚の差し込み口 `HapticsProvider` / `configureHaptics` / `useHaptic` / `triggerHaptic`（Web・native 同じ形）を追加し、Web の `Button` の `haptic` が `"selection"` / `"success"` / `"error"` を受け取れるようになりました（#975）。
- Button・Chip（Web）と native の Chip に、折り返しの口 `wrap`（既定 `false`）を追加しました。付けない呼び出しの class・見た目は変わりません。CollapsibleChipField は、狭い幅でチップ群を次の行へ回し、長い選択肢名もチップの中で折り返します（幅が足りるときは従来どおり 1 行）（#980）。
- native の Chip（`wrap`）と `Button variant="glass"` が、文字を大きくして複数行になっても角丸が円・楕円にならず、文字が縁の外へはみ出さなくなりました。標準の文字サイズの 1 行では見た目・寸法は変わりません（#982）。
- DS 側の検査: 契約（`contracts/components.json`）の props 欄と型の照合を `npm run check` で `--strict` にし、契約にあるが型に無い名前（stale）が 1 件でもあれば CI が落ちるようにしました。渡し方を誤ると壊れる props 80 件を契約に足しました（#974）。部品のコードは変わりません。
- 追加だけのもの（利用側の作業なし）: 見本に当たる検証用 story 37 件を Storybook に再び表示し、ErrorBoundary の story を足しました（#976）。実機確認アプリ（`examples/native-device-review`）に Chip の `wrap`・ガラスの面の欄と、起動引数で欄へ飛ぶ口・離したときの判断と指の動きを表示する `-debugSheet 1` を足しました（#981 / #983 / #984）。Web の tree-shaking で、Toast を使わない import に通知の表示一式が残らなくなりました（Button だけを import したとき gzip 12,412B → 9,983B、#975）。
- 確認の状況: 受付が iOS シミュレーター（2026-12-17、iPhone 17 Pro・iOS 26.5、#984 の head 85e5e79 の Release ビルド、`-debugSheet 1`）で確かめました。0.9 の段からハンドルを 67pt（10 点に分けて）・151pt・259pt 引いて止めて離す → それぞれ 0.9・0.9・0.5（シートの移動量＝指の移動量、掴みは 1 回）。0.5 から 108pt 引いて止める → 0.5（閉じない）。0.5 から上へ 36pt を素早く弾く → 0.9、0.9 から下へ弾く → 0.5、0.5 から下へ弾く → 閉じる。0.9 からさらに上へ 99pt 引く → シートは 37pt だけ動き（端の粘り）、離すと 0.9。文字最大の Chip（`wrap`）・glass のボタンは角丸の四角に収まる。**シミュレーターで確認済み・実機未確認**です。実機での確認（`contracts/native-device-verification.json` の `sheet-gesture`・`motion-transparency-settings`）はまだです。シミュレーターでも未確認: 動いている途中を掴む操作、動きを減らす設定、本文（中身）から引く操作。本文から引く操作は、中身が一番上でも ScrollView が指を取りシートが動きません。以前からの挙動で、このリリースでは直していません。

導入時は [2.25.0の注意](./MIGRATION.md#v2250-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。

## v2.24.0（2026-12-17）

2.23.1以降に、native の ThemeProvider へブランド色の 10 段を渡す口と、Web / native の読み上げ・キーボード操作・見た目の不具合修正（約 100 件）をまとめたminorリリース。次の点は既定の挙動・見た目・読み上げ・型が変わります。

- Toast の文言を、通知より先に置いた画面に出ない読み上げ領域から読み上げます。カードの `role="alert"` と入れ物の `aria-live` はなくなりました。アプリのテストで `getByRole("alert")` で caution の Toast を探す箇所は外れ、`getByText("保存しました")` は 2 件見つかって失敗します（#967）。
- ResponsiveDialog は開いている間、形（Dialog / Sheet）を変えず、閉じている間だけ画面幅に追従します（Web・native、#945 / #967）。
- QuantitySelector の最大・最小、SimplePagination の先頭・末尾のボタンは native `disabled` でなく `aria-disabled="true"` になり、フォーカスが落ちません。`button:disabled` で装飾していた箇所は `[aria-disabled="true"]` も対象にしてください（#963）。
- Alert の成功・お知らせが `role="status"` になり、読み上げを割り込ませません（`live` で変更可、#954）。PresenceIndicator がオンライン / オフラインを読み上げます（#944）。FormField / RhfFormField の `required`、CheckboxField の説明、DateRangePicker の期間、TimePicker の選択中、AppHeader の現在地などが読み上げに伝わります（#909 / #925 / #914 / #886 / #887 / #936）。
- ダークの状態色（情報・成功・警告・エラー）の地を半透明にし、ダークの `Text-Caution` を一段明るくしました。ライトは変わりません（#951）。入力欄はブラウザの自動入力で背景色が変わらず、スマホ幅では文字が 16px 未満になりません（#952）。CheckboxGroup / RadioGroup のエラーで未選択の枠が赤くなり、Alert のアイコンの縦位置を 1 行目にそろえました（#953）。
- DataTable に端の影のための外枠が入りました。親の中での配置のクラスは `className` でなく新しい `frameClassName` に書きます（#958）。CountdownTimer / CountdownHero の最初の描画は「--」で、マウント後に残り時間を出します（#958）。
- SearchPanel の入力欄の Enter で `onSearch` を呼びます（`submitOnEnter={false}` で外せる）。MultiSelect の絞り込みが表記ゆれに当たります（#952）。Chip を × で消した後、フォーカスが次の Chip へ移ります（#954）。メニューから開いたダイアログを閉じた後・FilterPill のクリア後・画像の削除後のフォーカスの落ち先、フォームの中のボタンがフォームを送信する不具合（SocialLoginButton・ChartControls・ErrorState・Toast）なども直しました（#905 / #913 / #915 / #923 / #924 / #930）。
- 押したときの反応をそろえました。ボタン・チップ・カードなどが押した瞬間（100ms）に大きさに応じて 0.94 / 0.97 / 0.98 に沈み、離すと戻ります（共通クラス `ksk-press-strong` / `-medium` / `-weak`）。ガラスのボタンの行き過ぎて戻る動きはやめました。Popover・Select・DropdownMenu・Tooltip・HoverCard は押した側（トリガーに近い側）から開きます。native の Button・IconButton・Card・MediaActionCluster も同じ縮み率です。`active:scale-*` の直書きは新しい lint P056（warning）が指摘します（#970）。
- 押せる範囲を 44px に広げる書き方を共通クラス `ksk-tap-target` / `ksk-tap-target-y` に集約しました。見た目と押せる範囲は変わりません（#959）。
- 配布する型（`.d.ts`）の相対 import に拡張子を付け、`moduleResolution` が `node16` / `nodenext` の利用者でも型が解決されます。これまで `any` だった箇所に型が付くため、型エラーが新しく出ることがあります（#868）。
- 日付部品の hydration: サーバーとブラウザで時刻帯が違うと、DatePicker / DateTimePicker に絶対時刻の Date オブジェクトを渡す使い方と、Calendar・MonthCalendar・AgendaList で `today` を渡さない使い方は食い違います。既知の例外として検査に期限付きで登録しました（#956 / #958）。
- native: `ThemeProvider` に `brandRamp`（50〜900）・`brandRampDark`・`customTheme` と `createBrandTheme` を追加しました。渡さない既存の呼び出しは変わりません（#866 / #867）。動きの時間・イージングと重なり順のトークン（`scales.motion` / `scales.zIndex`）を追加し、直書きを置き換えました。値は変わりません（#964）。Dialog・Sheet・Popover の中身に iOS の読み上げが届かない不具合、Toast の表示が読み上げに伝わらない不具合のほか、多くの部品のボタンの役割・状態・読み上げ名を直しました（#873 / #890 / #892 / #896 / #940 ほか）。
- 型と文字: Chip / ChipSelector / FilterChip に選択中の見た目 `selectedAppearance`（`"primary"` 既定 / `"subtle"`、#869）、`typo-*` をブラウザの文字サイズ設定に連動させる公開変数 `--Product-Type-Unit`（既定 `1px` で見た目は変わらない、#871）を追加しました。
- 追加: `useBfcacheRestore`・`useUnsavedChangesGuard`・`useDragScroll` と DataTable の `dragScroll`（#963）、`useDynamicListFocus`・Accordion の `invalid`・MenuDrawer の `closeAbove`・FileUpload の `imageDimensions`（#957）、DocumentPage の `landmark`（#943）、ばね・指の速度・着地の予測・端の抵抗の関数とばねのトークン（#969）、`npx ksk-ds doctor` と lint P055（#961）。lint P053・P032・P008・P029・P012 の誤検知を直しました（#946〜#950）。
- DS 側の検査: props の名前の揺れの検査（#960）、契約の props 欄と型の照合（`lint:contract-props`。既定は警告のみ、`--strict` で失敗、#966）、読みやすさの保証の台帳（#961）、story の無い部品の検査と検証用 story の Storybook のサイドバーからの非表示（#971）、配布物サイズの予算をリリースのたびに全項目実測から置き直す決まり（このリリースから）。

導入時は [2.24.0の注意](./MIGRATION.md#v2240-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。

## v2.23.0（2026-11-01）

2.22.0以降に、カード型のラジオ選択行の追加と、Web / native の操作・読み上げ・見た目の不具合修正をまとめたminorリリース。次の点は既定の挙動・見た目が変わります。

- DataTable の行クリックが、セル内の操作・編集できるセルでは呼ばれなくなり、編集できるセルはキーボードで操作できます（#837）。DatePicker 系は選択中の日の再押下で値が消えず、消す手段は `clearable` です（#847）。
- Dialog / Sheet のフォーカスの戻り先、日本語入力の変換中の Esc、ConfirmDialog の処理中の Esc、重ねた CoachMarkOverlay の操作で下が閉じる不具合を直しました（#849 / #850 / #851）。Sheet のスワイプ・キーボード補正（#844）、SwipeRow・AdminShell・Progress・Toast の自動消去の一時停止（#839）、チップ・タグ入力・FormSection（#836）、OrderSummary・週表示カレンダー・Select の一覧の高さ（#841）なども直っています。
- Combobox が別名・表記ゆれでも絞り込め、Enter で選べ、選んだ値が読み上げ名に入ります（#783）。`toast()` は `<Toaster>` のある画面で body に置き場を作りません（#771）。
- ダークの情報・警告・淡いブランド面の上の文字を一段明るくし、AA 4.5:1 以上にしました（#830）。
- native: Sheet / Dialog を開いている間の Toast が前面に出ます（`ToastOutlet`、#820）。数値入力・複数選択・Slider・Sheet のキーボード回避・ボタンやタブの読み上げ・Web ビルドの選択状態の読み上げなどを直しました（#834 / #835 / #838 / #843 / #848）。
- preset が開閉アニメの CSS を作り、react-hook-form / react-day-picker を dist に同梱しなくなりました（#846）。`ksk-ds lint` が複数行タグ・`--changed`・存在しないパスで黙って「違反なし」にならなくなりました（#842）。
- 追加: カード型のラジオ選択行（#782）。

導入時は [2.23.0の注意](./MIGRATION.md#v2230-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。

## v2.22.0（2026-10-27）

2.21.0以降に、フォーカスリングを全テーマでWCAG 1.4.11（非テキスト3:1）以上にし、KskLabelsProvider の対象をほぼ全部品に広げたminorリリース。次の点は既定の見た目・読み上げが変わります。

- フォーカスリングをライトは不透明な Brand-600 にしました（旧: Brand-400 の半透明）。塗りつぶしのボタン等には面から2pxのすき間が入り、エラー中の入力欄は不透明な Caution のリングになります。写真・ガラスの上の操作子は白と濃色の二重リングになり、glass 系 Button で出ていなかったリングが出るようになります（#772 / #773）。consumer の半透明のフォーカスリングは新しい lint P054 が警告します。
- `KskLabelsProvider locale="en"` の配下で、約80部品の既定文言・読み上げ名が英語になります。Provider を置いていないアプリ、`locale="ja"` のアプリの文言は変わりません（#770 / #775 / #778 / #779）。
- native の RadioGroup がグループとして読まれ、各行は `checked` で状態を伝えます。native の glass Button が `containerStyle` / `pressedContainerStyle` を読むようになります（#774 / #777）。
- 追加のみ: `npx ksk-ds theme`（ブランド色からテーマを生成）、`npx ksk-ds report-ignores`（consumer の lint 回避理由の横断集計）、DS 側 CI の配布物サイズ予算（#767 / #768 / #769）。

導入時は [2.22.0の注意](./MIGRATION.md#v2220-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。

## v2.21.0（2026-10-19）

2.20.0以降に、SettingsListRow の右側に選択肢の並び（ChipSelector・PillToggle など）を置く行を、追加の指定なしで項目名どおりに読ませるminorリリース。追加のみですが、`{...control}` と別名の `aria-label` を併用していた行は読み上げ名が変わります。

- SettingsListRow の関数 `rightSlot` が受け取る属性に、title の `<label>` を指す `aria-labelledby` を追加します。これまで title と同じ文字を `aria-label` に重ねていた行は、重ねを外せます（#763）。
- `{...control}` と title と違う文字の `aria-label` を併用していた行は、`aria-labelledby` が優先されて title で読まれます。別名で読ませたい場合は `{...control}` の後ろに `aria-labelledby={undefined}` を書いて打ち消します。`${controlId}-label` / `${controlId}-description` は DS が使う id です。
- SettingsListRow に `controlLayout`（既定 `"inline"`。`"stacked"` で title・description の下に行幅いっぱいで置く）、ChipSelector と PillToggle に `disabled` を追加します。
- native の SettingsListRow・ChipSelector・PillToggle は対象外です。

導入時は [2.21.0の注意](./MIGRATION.md#v2210-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。

## v2.20.0（2026-10-19）

2.19.0以降に、SettingsListRow の項目名・説明を右の操作部品（Switch など）と結べるようにしたminorリリース。追加のみで、指定しない行の見た目・読み上げ・動きは変わりません。

- SettingsListRow に `controlId` と、`rightSlot` に関数（`{ id, "aria-describedby" }` を受け取る。型 `SettingsListRowControlProps`）を渡す書き方を追加します。結ぶと title が右の操作部品の `<label>`（押すと切り替わる）、description がその説明になり、読み上げの重複がなくなります（#759）。
- interactive / onClick の行（行全体が button）では結ばれません。native の SettingsListRow は対象外です。
- `rightSlot` の型が `ReactNode | (control) => ReactNode` に広がります。この型を取り出して自前で描画している consumer は型エラーになりえます。

導入時は [2.20.0の注意](./MIGRATION.md#v2200-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。

## v2.19.0（2026-10-19）

2.18.0以降に、consumer の上書きを減らす読み上げ・当たり判定の調整と、native の Sheet などが Web で約0.8秒止まってから出る不具合の修正をまとめたminorリリース。次の点は既定の見た目・読み上げ・動きが変わります。

- FormField `as="group"` の中で名前を省いた QuickActionGrid 単一選択（`role="radiogroup"`）は、その FormField のラベルで読まれます（#751）。
- KebabMenu のトリガーは見た目32pxのまま押せる範囲が44pxに広がり、読み上げ名の既定が KskLabels の `menu` になります。DetailSheetHeader の trailing の間隔は4pxから8pxに広がります（#752）。
- react-native-web で動かしたとき、native の Sheet（全方向・snap mode）とそれを中で使う部品（スマホ幅の ResponsiveDialog・Select・MultiSelect・Combobox・DatePicker・TimePicker・DropdownFilter・BottomSheetForm・MenuDrawer・ReviewOverlay）、overlay の Celebration のカードが、約0.8秒止まってから一気に出ていたのを直します。開いた直後から入口アニメーションで出ます。iOS / Android の開き方は変わりません（#753）。
- matchMedia の無い環境（jsdom など）で、native の useReduceMotion を使う部品が unmount 時に落ちていたのを直します（#757）。

主な追加は KskLabels の `menu`（型では optional。#752）です。

導入時は [2.19.0の注意](./MIGRATION.md#v2190-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。

## v2.18.0（2026-10-18）

2.17.0以降に、FieldSet の見出し下の間隔と StarRating の読み上げ名を整えたminorリリース。次の2点は既定の見た目・読み上げが変わります。

- `gap` を省いた FieldSet でも、FieldLegend の下に子の間隔と同じ24px（`mb-6`）が付きます。見出しの直下を詰めたい画面は `<FieldLegend className="mb-0">`、子の間隔ごと詰めるなら `gap="sm"` / `gap="md"` を指定します（#747）。
- FormField `as="group"` の中で名前を省いた入力用の StarRating は、「評価」ではなくその FormField のラベルで読まれるようになります。見た目は変わりません。native の StarRating は対象外です（#746）。

主な追加は次のとおりです。
- StarRating に `aria-label` / `aria-labelledby`、KskLabels に `ratingGroup` / `ratingValue` / `ratingStar`（型では optional。#746）。
- contracts の StarRating `sizes` に実装済みの `xl` を追加（#748）。

導入時は [2.18.0の注意](./MIGRATION.md#v2180-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。consumerへの取り込みとアプリ配布は別工程で、今回のDS公開準備には含めません。

## v2.17.0（2026-10-18）

2.16.0以降に、consumer側の上書きをなくすためのAPIを4件追加したminorリリース。追加のみのAPIが中心です。次の3点は既定の読み上げ・見た目が変わります。

- Banner の読み上げが variant で変わります。`info` / `success` は `role="status"`（読み上げの区切りで伝える）になり、`warning` / `caution` は従来どおり `role="alert"` です。割り込ませたい画面は `live="assertive"`、静的な説明は `live="off"` を指定します（#740）。
- 閉じるボタン・trailing だけの `DetailSheetHeader` は、下線と下余白を出さなくなります。従来の下線が要る画面は `bordered` を指定します（#742）。
- FormField `as="group"` の中の ChipSelector 単一選択（radiogroup）は、`aria-label` / `aria-labelledby` を省くとラベルを `aria-labelledby` で結ぶようになり、読み上げ名が付きます。見た目は変わりません（#741）。

主な追加は次のとおりです。
- Banner に `live`（#740）。
- PillToggle に `aria-label` / `aria-labelledby`・`semantics="radio"`・`name`（#741）。
- DetailSheetHeader に `bordered`（#742）。
- MonthCalendarHeader に `trailing`（#743）。

導入時は [2.17.0の注意](./MIGRATION.md#v2170-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。consumerへの取り込みとアプリ配布は別工程で、今回のDS公開準備には含めません。

## v2.16.0（2026-10-18）

2.15.0以降に、NavigationBarの文字付きの戻るの切れを直し、consumer側の上書きをなくすためのAPIを5件追加したminorリリース。追加のみのAPIが中心です。次の1点は既定の見た目が変わります。

- FieldGroup `variant="rows"` の余白が、直下の FormField 以外の行（Switch の行・Banner 等）にも上下12pxで付きます。手書きの `py-3` は外せます。`my-*` は足し算になるので外します（#733）。

主な変更は次のとおりです。
- NavigationBar `leftLabelVisible` が、title ありで左・中央・右の3列になり、375pxでも「戻る」と長めのタイトルが見えるようにしました。文字幅の上限は176pxです。title なしは左ラベルが残り幅で省略され、右の要素を押し出しません（#732）。
- FormField `as="group"` の中の ChipSelector が、名前を指定しなくても警告を出さないようにしました（#734）。
- Banner に `onDismiss` / `dismissLabel`（#735）。
- MonthCalendarHeader に `live`（#736）。
- AdminShell に `overlay`。シェル内の Sheet / Dialog の暗転が下に隠れません（#737）。

導入時は [2.16.0の注意](./MIGRATION.md#v2160-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。consumerへの取り込みとアプリ配布は別工程で、今回のDS公開準備には含めません。

## v2.15.0（2026-10-17）

2.14.0以降に、consumer側の上書きをなくすためのAPIを10件追加したminorリリース。追加のみのAPIが中心です。次の2点は既定の挙動・見た目が変わります。

- シート / ダイアログの中の `DetailSheetHeader` の文字列 title を、そのシート / ダイアログの名前として描くようにしました。従来どおりにするには `overlayTitle={false}` を指定します（#727）。
- `leading` を渡さない `DetailSheetHeader` は左の空き列を作らず、題名が12px左へ寄ります（#729）。

主な追加は次のとおりです。
- FormFieldに `as="group"`、FieldGroupに `variant="rows"`（#720）。
- 月カレンダーの見出し `MonthCalendarHeader` と開閉ボタン `MonthCalendarExpandToggle`。開閉ボタンの読み上げ名は1つで、状態は `aria-expanded` が伝えます（#721）。
- DetailSheetHeader / DialogHeaderに `onClose` / `closeLabel`（#722）。
- DS部品の既定文言のロケールを切り替える `KskLabelsProvider`（#723）。
- AdminShellに `safeAreaTop`（#724）。
- Chipの色アニメーションをホバー端末のみにし、Android Chromeのちらつきを抑えました（#725）。
- 下部ナビの選択面のぼかしを調整できるようにしました（#726）。
- composition.json の admin 節を実装に合わせました（#728）。
- NavigationBarに文字付きの戻る `leftLabelVisible`（#729）。

導入時は [2.15.0の注意](./MIGRATION.md#v2150-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。consumerへの取り込みとアプリ配布は別工程で、今回のDS公開準備には含めません。

## v2.14.0（2026-10-17）

2.13.0以降に、consumer側の上書きをなくすためのAPIを7件追加したminorリリース。追加のみのAPIが中心です。

- Container / ChipFilterBarに `gutter="fluid"`（`--Container-Gutter-Fluid`）を追加しました（#711）。
- FormFieldに `orientation="horizontal"` / `labelWidth` / `labelAlign`、Input / Textareaに `targetSize="comfortable"`（44px）を追加しました（#712）。
- Dialogに `centerFrom` / `height="fill"` / `size="2xl"` と `DialogHeader variant="bar"` を追加しました（#713）。
- FieldLegendに `size="sm"`、FieldSetに `gap` を追加しました（#714）。
- MobileAppShellに `viewport="fixed"` / `safeAreaTop` / `safeAreaBottom` / `bottomPadding="native-tab-bar"` を追加しました（#715）。
- MonthCalendarの予定に `accentColor` を追加しました（#716）。
- CollapsibleChipFieldの見出しを、フォームの項目名と同じ14px太字・Highにそろえました。従来の見た目は `labelSize="sm"` で指定できます。label も icon も無い行は先頭の空きが無くなります（#717）。

導入時は [2.14.0の注意](./MIGRATION.md#v2140-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。consumerへの取り込みとアプリ配布は別工程で、今回のDS公開準備には含めません。

## v2.13.0（2026-10-17）

2.12.0以降に、consumer側の上書きをなくすためのAPI・部品を追加し、追加APIの不具合を直したminorリリース。次の2点は既定の挙動が変わります。

- 下部ナビ・FABの `keyboardBehavior="hide"` が、タッチ専用端末で入力欄にフォーカスした時点でも隠れるようになりました。従来どおりにするには `keyboardBehavior="stay"` を指定します（#700）。
- キーボード表示中の下側Sheetの高さ上限から、上端のsafe-areaを引くようにしました。従来どおりにするには `safeArea={false}` を指定します（#706）。

主な追加は次のとおりです。
- 下部ナビのタブ高さとラベル位置を、consumer側のCSS変数で調整できるようにしました（#699）。
- Screenに `safeAreaTop` / `height` / `desktopLayout="card"` / `landmark="none"`（#701）。
- KanbanColumnに `accentColor`、新部品 `SelectableTile`（#702・#703）。
- MonthCalendarに `view="week"`、新部品 `AgendaList`（#704）。
- AdminShellに `mobileDrawer`（#705）。
- Nativeに、OSの視差効果を減らす設定と取得状態を返す `useReduceMotion`（#698・#708）。
- 追加APIの高さ・日付・入力フォーカス処理の修正と、`hideOnInputFocus` の追加（#709）。

導入時は [2.13.0の注意](./MIGRATION.md#v2130-の導入注意) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。consumerへの取り込みとアプリ配布は別工程で、今回のDS公開準備には含めません。

## v2.12.0（2026-10-17）

2.11.0以降に、consumer側の見た目の上書きをなくすためのAPI・部品を22件追加したminorリリース。追加のみで、propsを渡さなければ従来と同じ表示です。

- 新部品を7つ追加しました。`EmojiIcon`（#676）、`AddTile`（#678）、`MonthCalendar` / `KanbanColumn`（#679）、`CodeDisplay`（#686）、`FeatureComparisonTable`（#687）、`Highlight`（#692）です。
- Input / Textareaに枠なしでその場編集できる `variant="inline"` / `"inline-title"` を追加しました（#675）。
- Cardに `selected` / `elevation`、StatCardに `elevation`、Avatarに `size` を追加しました（#677・#688・#689）。
- SidebarNavに `tone="inverse"`、AdminShellに `sidebarTone` を追加し、暗色サイドバーにできるようにしました（#680）。
- MobileTabBarに `keyboardBehavior` / `bottomOffsetExtra`、MobileAppShellに `bottomPaddingExtra`、nativeの上端safe-area用の `--Safe-Area-Inset-Top` を追加しました（#681・#682）。
- Bannerに `density="compact"` / `layout="bar"`、IconBadgeに `tone`、SettingsSectionに `icon`、SettingsListRowに `showChevron` を追加しました（#683・#684・#690）。
- ShareButtonsに `message` / `layout="block"` / `labels` とLINEのhover・押下・前景トークンを追加しました（#685）。
- Toastの位置変数と `<Toaster position>`、`--Surface-Highlight` / `--Text-on-Highlight` トークン、TagInputのid / name / aria-*の内部input転送を追加しました（#691・#692・#693）。
- DS部品のスクロールバー非表示を既存の `scrollbar-hide` に統一しました（#694）。
- inline系Alertが `title` / `description` / `icon` propを描画するようにしました（#695）。

導入時は [2.12.0の注意](./MIGRATION.md#v2120) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。consumerへの取り込みとアプリ配布は別工程で、今回のDS公開準備には含めません。

## v2.11.0（2026-10-16）

2.10.0以降に、consumer側の見た目の上書きをなくすためのAPIを9件追加したminorリリース。追加のみで、propsを渡さなければ従来と同じ表示です。

- Buttonに `ghost-neutral` / `ghost-destructive` / `ghost-success` を追加しました（#664・#671）。hover面はAAを満たす色です。
- Cardに `onClick` / `href` / `disabled` を追加し、全面の押せる面にできるようにしました（#665）。
- ChipSelectorに `aria-label` / `aria-labelledby` / `aria-describedby` / `id`、ChipFilterBarに `gutter` / `contentClassName` を追加しました（#666・#667）。
- ListItemにスロット用の `leftSlotClassName` / `rightSlotClassName` / `rightSlotWidth`、ActionTileに `media` / `mediaPosition` / `mediaSize`、CountdownHeroに `onClick` / `href` / `aria-label` / `disabled` を追加しました（#668・#670・#672）。
- コード / OTP入力の新部品 `CodeInput` を追加しました（#669）。貼り付けで全桁入力、`one-time-code`、桁ごとの読み上げ名に対応します。

導入時は [2.11.0の注意](./MIGRATION.md#v2110) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。consumerへの取り込みとアプリ配布は別工程で、今回のDS公開準備には含めません。

## v2.10.0（2026-10-16）

2.9.0以降の未公開13コミットをまとめたminorリリース。既存APIの削除はなく、操作部品の見た目とフォーカスの既定動作を改善しています。

- Buttonの処理中表示、`useConfirm`、Dialog/Sheetの幅指定、ルーターLinkへの差し替えなど、既存コードと併用できるAPIを追加しました（#638・#642）。
- 入力・選択部品の枠、オフのSwitch、Sliderの溝を通常light/darkでも背景との3:1以上へ改善しました。区切り線など非操作要素の色は維持します（#636・#645・#662）。
- キーボード操作、確認ダイアログの初期フォーカスと復帰、Shadow DOM内のフォーカス検出、選択行hover、Chipのdark hover、成功Alertの色を修正しました（#640・#662）。
- Portal/Toastの描画先、NumberInputの入力属性、ErrorBoundaryのresetKeys、NavigationBarの操作属性、データ表のラベル指定などconsumer APIの不足を補いました（#662）。
- リポジトリをcloneした開発環境向けのMCP正本参照（DSのnpm配布物には含めない）、未定義CSS変数・形の上書き・グローバルCSSの検査を追加し、実測レイアウト修正、WebKit検証、画像比較、AI向けルールの配布検査を強化しました（#635・#637・#639・#641・#643・#644）。
- consumer更新ツールは依存指定の完全固定・`^`・`~`を維持します。公開通知台帳への修正PR登録も含みます（#633・#634）。

導入時は [2.10.0の注意](./MIGRATION.md#v2100) を確認してください。npm公開・タグ・GitHub Releaseはversion変更のmainマージ後に `publish.yml` が実行します。consumerへの取り込みとアプリ配布は別工程で、今回のDS公開準備には含めません。独立したMCPサーバーパッケージのnpm公開も今回の対象外です。

## 通常リリースサイクル

| 種類 | 頻度 | 曜日 |
|---|---|---|
| patch | 必要時 | 制限なし |
| minor | 隔週目安 | 制限なし |
| major | 四半期 | 月初の月曜 |

## 何が破壊的変更か

利用側（consumer）のコードを**変えずに版だけ上げたとき、ビルド・型検査・見た目・読み上げ・動きのどれかが壊れる**変更を破壊的変更と呼ぶ。2.0 以降、破壊的変更は **major でだけ**入れる（v1.34.0 のパッケージ名変更を minor で出した例は 1.x 時代の経緯で、前例にしない）。判断に迷ったら、下の表で「壊れる側」に倒して major にするか、minor のまま出せる条件（次節）をすべて満たすかを確かめる。

判定の単位は、消費側が実際に触れる面。内部実装（非公開のファイル・内部だけのクラス名・`data-slot` を除く内部 DOM）は対象外。

| 面 | 破壊的（major） | 破壊的ではない（minor / patch） |
|---|---|---|
| **配布物の入口**（`package.json#exports` の各エントリ。`.` / `./class-names` / `./native` / `./native/ui` / `./preset` / `./preset-core` / `./safelist` / `./tokens/*` / `./themes/*` / `./glass` / `./eslint/*` など、`bin` の `ksk-ds`） | エントリの削除・パス変更・解決先の種類の変更。`bin` のコマンド名・サブコマンド・終了コード（0 / 非 0）の意味の変更。`peerDependencies` の要件を狭める（React・Tailwind・TypeScript・react-native の最低版を上げるなど。2.0.0 の実例） | エントリの追加。peer 要件を広げる。新しいサブコマンドや新しい検査の追加（既存の終了コードは変えない） |
| **公開 export**（`src/index.ts` と native の export） | export の削除・改名・別物への差し替え。既存の使い方が型エラーになる型の変更（必須 prop の追加、union を狭める、戻り値の型を変える） | 新しい export・新しい部品。optional な prop の追加。バグ修正（仕様どおりに直す） |
| **部品の props** | prop の削除・改名・意味の変更。必須化。値の取りうる範囲を狭める | optional な prop・variant・size の追加。型を広げる（ただし型を取り出して自前で描画している利用側は型エラーになりうるので、MIGRATION.md の導入注意に書く。2.20.0 の `rightSlot` の例） |
| **CSS のクラス名**（利用側が直接書く `typo-*` / `glass-*` / `scrollbar-hide` など、preset が出すユーティリティ） | 削除・改名・見た目の役割を別物にする | 追加。値の微調整（下の「要確認の変更」の条件を満たすもの） |
| **CSS 変数 / トークンの役割名**（`--Surface-*` / `--Text-*` / `--Border-*` / `--Brand-*` / `--Focus-*` / `--Z-*` / `--Motion-*` / `--Control-*` / `--Product-*` ほか。上書きしてよい公開変数は `contracts/product-theme-overrides.json` が正本） | 削除・改名・「何に使うトークンか」の役割の変更（たとえば Surface 用を文字色に使い回す）。公開変数（上書き許可リスト）の削除・意味の変更。Primitive 層の名前の変更 | トークンの追加。値の調整（コントラストを AA に寄せる等。下の「要確認の変更」の条件を満たすもの） |
| **CSS のレイヤー**（DS の規則の大半は `@layer base`・`@layer utilities` と Tailwind の `@theme`・`@utility` の中。layer の外にあるのは、変数の宣言（`:root` / `.dark` / `[data-contrast]`）、`.text-on-media` などの限られたクラス、強制配色の保険など。利用側の layer 無しの CSS は layer 内の DS に勝つ前提で、P053 が検査している） | 利用側が layer 無しで書いた既存の上書きが**負けるようになる**変更（DS の規則を layer の外へ出す・詳細度を上げた layer 外の規則を足す）。DS の規則を別の layer へ移す・layer の順序を変える。`@import` の順序への依存を足す | layer 内での規則の追加。layer 外でも、既存の利用側の上書きを負かさない追加（変数の追加、新しいクラス、`:where()` で詳細度 0 にして条件つき（`forced-colors: active` など）で当てる保険の規則） |
| **テーマ**（`./themes/default・blue・orange・green・violet・cobalt` の CSS、`Primitive-Brand-50〜900` の 10 行、ダークの `.dark` クラス、`data-contrast="more"` などの切り替え属性） | テーマファイルの削除・改名。Brand の段数や名前を変える。`.dark` / `data-*` の切り替え方式や属性名・属性値の変更 | テーマの追加。既存テーマの色味の微調整（AA の維持・改善を含む。要確認の変更の条件を満たす場合） |
| **利用側が掴む DOM の印**（`data-slot` の値、`role`、`aria-*` の構造、テストで使われるラベル文言） | 値の削除・改名・別要素への付け替え | 追加。読み上げ名の改善（要確認の変更の条件を満たす場合） |
| **機械可読の契約**（`contracts/*.json`、`tokens.json`、lint のルール ID（P0xx）、`KskLabels` のキー） | キー・ルール ID の削除・改名・番号の振り直し（`ksk-lint-ignore P0xx` の書き方を壊す）。`KskLabels` の既存キーの削除・改名 | キー・ルールの追加（`KskLabels` は optional で）。ルールの誤検知の修正 |

### 要確認の変更（minor で出してよい条件つきの変更）

既定の見た目・読み上げ・動き・寸法が変わるが、API は壊れない変更。2.x では毎回の minor に含まれてきた（例: 2.15.0 の DetailSheetHeader、2.22.0 のフォーカスリング。過去の版には、この条件を後から整理したものも含む。今後はこの条件で判断する）。**次の 3 つをすべて満たすときだけ** minor にする。1 つでも欠けたら major。

1. **従来の挙動に戻す手段がある**（prop・CSS 変数・`variant` など。「従来どおりにするには `○○` を指定」と書ける）。戻す手段が作れない変更は破壊的変更。
2. **RELEASE.md の該当版の冒頭**に「既定の挙動・見た目が変わる点」として書き、**MIGRATION.md の「導入注意」**に、変わる前後・戻す方法・利用側で確認する画面を書く。
3. アクセシビリティの基準を満たす方向（AA コントラスト・読み上げの改善・44px の押せる範囲など）か、不具合の修正である。見た目の好みの変更だけを minor に混ぜない。

### 破壊的変更を入れるときの必須事項

- `scripts/codemod/` に移行スクリプトを添える（機械的に直せないものは MIGRATION.md に rename テーブルと before / after）。
- リリースノートに `### Breaking Changes` を立てる（下の「リリースノート書き方」）。
- 次節の「非推奨にしてから消す」を経ていない破壊的変更は、原則入れない。

## 非推奨にしてから消すまで

公開 API（上の表の面）を**いきなり消さない**。まず非推奨にして、利用側が移る時間を取ってから、major で消す。

1. **非推奨にする**（minor か patch で出せる）:
   - 実装に `@deprecated` JSDoc（移行先を書く）を付ける。
   - `contracts/deprecations.json` に登録する（`since` に非推奨にする版、`removeIn` に削除予定の major、`replacement` に移行先）。`node scripts/check-deprecations.mjs`（`npm run check` に含まれる）が台帳と JSDoc の食い違いを検出する。
   - `MIGRATION.md` の「非推奨 API 一覧」は台帳から `npm run generate:migration-doc` で再生成する（手で編集しない）。
   - 非推奨にしたリリースの RELEASE.md に書く。
2. **猶予**: 削除は、非推奨にした版**より後の major** でだけ行う（`removeIn`）。非推奨にしたリリースと同じリリース、minor、patch では消さない。実例: 2.0.0 で非推奨にした `ChipSelector.multiple` の削除は 3.0.0。1.x で非推奨にした prop も 2.0.0 では消さず、3.0.0 まで持ち越した。
3. **消す条件**: 利用側の残件が 0 になっていること。`npx ksk-ds check-migration ./src` を全 consumer で回して残件 0 を確かめる（`contracts/deprecations.json` の `policy` と同じ）。残っているうちは `removeIn` を次の major へ延ばす。
4. **消すとき**: `removeIn` の major で、codemod と MIGRATION.md の rename テーブルを添えて消し、台帳から該当エントリを外す。
5. **消す前の予告が効く経路**: 利用側の ESLint（`ksk-design-system/eslint/deprecated`）と `check-migration` が残件を数える。major の準備期間（次節の T-1w）にこの ESLint ルールを `"error"` に上げる。

非推奨の予告を待てない緊急の理由（安全・法務・重大な読み上げ不具合の修正で、旧 API が使えること自体が害になる等）があるときは、独断で major の外に出さず、けいすけさんの判断を取る。版そのものに問題があって使わせたくない場合は、API の非推奨ではなく、公開済みの版に付ける npm の deprecate（`.github/workflows/deprecate.yml`。手動実行。[PUBLISHING.md](./PUBLISHING.md) の「公開済みの版を非推奨にする」。**認証が通るかは未検証で、通らない見込みがある**。初回の注意を同節で確認すること）を使う。

## メジャーリリースの段取り

メジャー (`vX → vX+1`) は破壊変更を含むため、最低 4 週間前から計画する:

```
T-4w  破壊変更内容の確定 → MIGRATION.md 草案作成
T-3w  scripts/codemod/vX-to-vY.mjs を実装、利用側で dry-run 検証
T-2w  RC 版を 1〜2 の消費リポへ先行配布、動作確認
T-1w  feedback 反映、ESLint 旧 API ルールを "error" に昇格
T-0   全消費リポへ配布 (update-consumers.sh)、リリースノート公開、社内告知
T+1w  旧 API が x.0.0 で消えていること・全 consumer の残件が 0 であること（check-migration）を確認
```

旧 API の削除そのものは x.0.0（T-0）で行う。patch で既存 API を消すことは、上の「何が破壊的変更か」の定義上できない（x.0.0 に上げた利用側が x.0.1 で壊れるため）。

## version bump の自動同期（issue #259）

`npm version <level>` を実行すると npm の `"version"` ライフサイクルで
`scripts/sync-version.mjs` が自動発火し、以下を同期する:

- `contracts/components.json` の `meta.version` を新バージョンに更新
- `contracts/token-hex-cache.json` の再生成

この lifecycle は `--no-git-tag-version` を付けても変わらず発火する
（`--no-git-tag-version` が省略するのは git のコミット・タグ作成だけ）。
`npm version` を使わない手動 bump（release PR で `package.json` の version を
直接書き換える方式など）の場合は、コミット前に単体実行すること:

```bash
node scripts/sync-version.mjs
```

変更があったファイルは自動で `git add` される（コミットは自分で行う）。

**タグ・GitHub Release の作成は必ず publish.yml に任せ、ローカルでは作らない
（issue #269 レビュー指摘）。** `npm version` の既定動作（ローカルタグ作成 +
コミット）をそのまま使って `git push --tags` すると、publish.yml（CI）より
先にタグが公開リポジトリに届いてしまい、publish.yml がタグ既存と判定して
GitHub Release の作成をスキップしてしまう。そのため:

- ローカルでは `npm version <level> --no-git-tag-version` を使う（タグ・コミットなし）
- `sync-version.mjs` が git add した変更 + `package.json` を自分でコミット
- `git push origin main`（`--tags` は付けない）
- タグ・GitHub Release は push 後に publish.yml が作成する

`scripts/release.sh` はこのフローをすでに組み込み済み。

## ホットフィックス手順

本番障害が発生したら:

1. main で直接修正（or hotfix ブランチ）
2. `npm version patch --no-git-tag-version`（`sync-version.mjs` が自動で追従・git add まで実行）
3. `git add package.json package-lock.json` して修正コミットにまとめる
   （`npm version` は `--no-git-tag-version` でも `package-lock.json` を更新するため、
   ステージし忘れると `npm ci` が古い依存スナップショットを使ってしまう）
4. `git push origin main`（`--tags` は付けない）→ `.github/workflows/publish.yml` の
   Trusted Publishing が npm publish・タグ・GitHub Release 作成を自動実行
5. 公開を確認: `npm view ksk-design-system@<version> version` →
   `bash scripts/update-consumers.sh <version> <影響リポ...>`
6. 影響範囲・原因・修正内容を「ホットフィックス履歴」に記録
7. ポストモーテムを Issue / wiki に書く

ローカルから `npm publish` を直接叩く経路は廃止した（publish.yml への一本化。
下記参照）。

## ホットフィックス履歴

| 日付 | バージョン | 内容 | 影響 |
|---|---|---|---|
| 2026-05-30 | v1.21.2 | Sheet (`side="bottom"` / `swipeToClose` / `bottom-glass`) が仮想キーボード表示時にシート上端を画面外へ出さないよう `visualViewport` 監視で修正（PR #12） | モバイルの入力付きボトムシートでタイトル/ドラッグハンドルが隠れる不具合を解消 |
| 2026-06-13 | v1.31.1 | `.glass-specular > *` が**絶対配置の子要素**の `position`/`z-index` を踏み潰す問題を `:not(.absolute):not(.fixed):not(.sticky)` 除外で修正 | glass 面に重ねた絶対配置オーバーレイ（閉じる × 等）が consumer 側の `absolute`/`z-*` を奪われ角からはみ出す不具合を解消 |
| 2026-07-27 | v1.48.2 | native Button `elevation="raised"` の押下で `borderBottomWidth` を 0 にし `marginBottom` で補填していたため、`minHeight` で高さが決まるボタンでは行が 4px 伸びて周囲の UI 全体が下にずれる問題を修正。exam-kit の PrimaryButton と同じ「下辺の太さは維持し押下時は色だけ透明」方式に統一 | 3D ボタンを押すたびに画面がガタつく不具合を解消。押下前後でレイアウト寸法が完全に不変になった |
| 2026-07-27 | v1.48.1 | native の Modal 系オーバーレイ（Sheet plain/snap・Celebration overlay・emoji bounce）で、Modal 表示前に入口アニメーションを開始すると要素が不可視位置に残る問題を onShow 起点＋二重 fallback で修正（#250）。併せて snap sheet の gesture 状態バグ 3 件（アニメ中の再ドラッグでパネルが飛ぶ／再オープン時に下スワイプが効かない／`dismissible`・`onClose` が初回 render のまま固定）を修正 | iOS 実機で「透明なオーバーレイだけが残り操作不能」になる進行不能バグを解消。#249 で snap sheet のみ対処した同一原因が plain sheet と Celebration に残っていた |

新しいホットフィックスがあれば追記する。

## リリースノート書き方

GitHub Releases にコピペできるテンプレ:

```md
## v1.16.0 (2026-MM-DD)

### Features
- Button: `inverse` / `ghost-inverse` バリアント追加（暗背景上の CTA 用）
- Button: `hero` サイズ追加（hero / final-CTA 専用ピル型）
- Checkbox: `label` / `description` / `count` props でポリモーフィック化

### Fixes
- ...

### Docs
- ...

### Migration
- 破壊変更なし。npm package version の更新 PR（update-consumers.sh が自動作成）をマージするだけで OK。
```

破壊変更がある場合は必ず:

```md
### Breaking Changes
- `OldComponent` を削除。`NewComponent` を使ってください。<!-- docs-drift-ignore: OldComponent NewComponent -->
  自動移行: `npx ksk-design-system codemod vX-to-vY ./src`
- 詳細: [MIGRATION.md](./MIGRATION.md)
```

## 関連

- [PUBLISHING.md](./PUBLISHING.md) — 実際の手順
- [MIGRATION.md](./MIGRATION.md) — メジャー毎の移行ガイド
- [scripts/codemod/README.md](./scripts/codemod/README.md) — codemod 雛形と使い方
- [UPDATING.md](./UPDATING.md) — 消費側（DS を npm 依存に持つプロジェクト）向けのアップデート手順
