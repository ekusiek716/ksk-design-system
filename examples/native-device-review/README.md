# Native Device Review

React Native Webではなく、iOS/AndroidのReact NativeランタイムでDSの現在のソースを検証する小さなExpoアプリです。ストア配布・認証・外部通信・保存APIはありません。

## 起動

```sh
cd examples/native-device-review
npm ci
npm run check
npm run ios        # Xcode simulator / 接続端末
npm run android    # Android SDK + emulator / 接続端末
```

Expo Goを使用する場合は `npm start`。このアプリと同じSDKをサポートするExpo Goが必要です。`ios`/`android`は専用開発ビルドを作るためGoの版に依存しません。既存アプリとは異なるbundle IDを使用します。

iOS SimulatorでMetroがIPv6 localhostだけに待ち受け、`127.0.0.1`のbundle取得が失敗する場合は、`REACT_NATIVE_PACKAGER_HOSTNAME=127.0.0.1 npm run start -- --host lan`で起動し、Expo Goのホームから開き直してください。この指定は同じMacのSimulator用で、別端末からは接続できません。

指の操作ができない simulator では、URL で見たい欄へ飛べます（スキームは `ksk-native-review`）。`npm run ios` で作る専用ビルド（bundle ID `dev.ksk.designsystem.review`）だけが対象で、Expo Go では届きません。飛び先は見出しと説明文の下（枠・背景そのもの）です。文字を最大にすると説明文だけで画面が埋まるため、あえて枠の位置に合わせています。

```sh
xcrun simctl openurl <UDID> "ksk-native-review://review?scrollTo=chip"   # chip / glass / top
xcrun simctl openurl <UDID> "ksk-native-review://review?open=sheet"      # シートを開く
xcrun simctl openurl <UDID> "ksk-native-review://review?mode=dark"       # アプリ内の表示（light / dark）
```

URL を初めて開くとき iOS が「開きますか?」と確認します（タップが必要）。確認なしで渡すときは起動引数を使います（iOS のみ）。

```sh
xcrun simctl terminate <UDID> dev.ksk.designsystem.review
xcrun simctl launch <UDID> dev.ksk.designsystem.review -scrollTo glass -open sheet -mode dark
```

`npm run export:ios` / `npm run export:android` はJSをbundleするだけです。実OSの合格判定には使いません。

## 離したときの判断を表示する（`-debugSheet`）

シートを離したときに、Sheet が何を根拠にどの段を選んだかを、シートの右上に小さく出します。iOS のみ。付けないときは表示も動きも変わりません。

```sh
xcrun simctl launch <UDID> dev.ksk.designsystem.review -open sheet -debugSheet 1
```

- 値が要ります（`-debugSheet 1` / `-debugSheet YES`）。`-debugSheet` だけだと iOS が値として読まないため表示されません。
- 起動時に 1 回だけ読みます。付け外しはアプリを終了してから起動し直してください。
- 出る内容（最後に離した 1 回分）:
  - `速さ`: 判断に使った速さ（pt/秒、下向きが正。止めてから離したら 0）と、どちらの時計で測ったか。
  - `タッチ`: タッチに付いた時刻（`nativeEvent.timestamp`）で測った速さと、掴んでから離すまでの長さ（ms）。
  - `受取`: アプリが受け取った時刻で測った速さと長さ（ms）。ふだんは `タッチ` と `受取` の長さがほぼ同じで、`タッチ` を使います。10 倍以上ずれていたら、タッチの時刻を信用せず `受取` を使います（掴んでから離すまでが 30ms 未満のときは比べずに `タッチ` を使います）。
  - `予測`: 勢いのまま止まる位置（段と同じ目盛り。0.9 なら一番上の段）と、そのときのシートの上端の位置（pt）。
  - `弾き`: 約 400pt/秒以上で離したか（あり なら、予測が届かなくても次の段へ進む）。
  - `結果`: 掴んだ段 → 選んだ段（または `閉じる`）。
  - 指の動きの診断（最後に離した 1 回の指について。正しく動いているときの値を括弧に書く）:
    - `掴み N回・断られ N回・move N回`: Sheet の掴み（grant）の回数（1）、掴んだ直後に今の持ち主（スクロール中の本文など）に断られた回数（0）、指が動いて届いた回数（経由した点の数とほぼ同じ）。掴みが 2 以上なら、指を離さないうちに掴み直しが起きている（直す前の不具合の形）。
    - `g.dy`・`pageY差`: 離したときの PanResponder の移動量と、離した指の位置 − 掴んだ指の位置（どちらも指を動かした量と同じ。2 つがずれていたら、PanResponder の足し込みがおかしい）。
    - `最後の move prev → cur`: 最後に届いた move の、1 つ前の指の位置と今の指の位置（pt。prev が掴んだ位置のまま動かないなら、指の記録が更新されていない）。
    - `起点 掴んだ時・離した時`: 掴んだときのシートの位置（0 が一番上の段）。同じ値になる（違えば、途中で起点が進んだ＝掴み直し）。`未着` は動いている途中を掴んで、位置がまだ届いていない。
    - 正しく動いていれば、止めてから離したときの `予測` の上端 − 掴んだ段の上端 ＝ `g.dy` ＝ 指を動かした量。
- タッチの時刻の進みがおかしい入力（例: シミュレーターへ外から送ったタッチ）だと、`タッチ` の長さが `受取` よりずっと短く出ます。そのときの結果は `受取` で決まります。

## 確認項目

1. ノッチ付き端末で上下のsafe area値が0でないこと、回転後に追従することを確認。
2. シートを開き、最初と最後の項目に日本語入力。ソフトキーボードを表示したまま対象欄と保存ボタンへ到達できるか確認。iOS SimulatorではI/Oメニューの「Toggle Software Keyboard」で表示できます。
3. シートを0.5と0.9の高さへドラッグ。本文スクロールと競合しないこと、閉じて再表示を5回繰り返して見えないModalが操作を塞がないことを確認。
4. OSのアクセシビリティ設定で文字を最大に拡大。ラベル・説明・ボタンが欠けず、操作へ到達できることを確認。アプリ内の文字倍率表示で設定反映を確認。
   - 「Chip の折り返し（wrap）」の欄: `wrap` ありの Chip（長い日本語・区切りの無い長い 1 語・× 付き）が点線の枠の中で折り返し、高さが伸びて、× も同じ高さになること。`wrap` なしは今までどおり 1 行で、枠からはみ出してよい（従来の挙動）。
5. ライト/ダーク両方で文字・入力境界・押せる面を確認。
6. VoiceOver / TalkBackを有効にし、項目名、Modal内の移動、閉じる操作を確認。
7. シートの掴み直し・投げ・端の粘り（`sheet-gesture`）。
   - 開いた直後（入ってくる途中）と、段を移る途中に掴む → その場で止まり、指から離れずに付いてくる（跳ばない）。動かさずに離すと続きをする。
   - 30px ほどを素早く弾く（約 400pt/秒以上）→ 次の段へ行く（一番下の段から 16pt 以上下へなら閉じる）。同じ距離をゆっくり動かして止めてから離す → 元の段へ戻る。
   - ゆっくり動かして止めてから離す → 一番近い段へ戻る（0.9 から 67pt なら 0.9、260pt なら 0.5）。シートは指を動かした量だけ動く（経由する点が多くても増えない）。閉じるのは、止めてから離した位置が一番下の段の半分より下（0.5 と 0.9 の段なら、シートの上端が画面の高さの 75% より下。iPhone 17 Pro で約 656pt）のときだけ。
   - 判断の中身を見るときは `-debugSheet 1` を付けて起動する（下の「離したときの判断を表示する」）。
   - 一番上の段より上へ引く → 少しずつ重くなって付いてくる。パネルの下に隙間が見えない。離すと戻る。
   - 触覚の確認は、App.tsx を `HapticsProvider`（expo-haptics の `selectionAsync` を渡す）で包んで行う。段が変わったときだけ軽く鳴り、同じ段に戻ったとき・閉じたときは鳴らない。
   - カクつきの測り方: iOS は Dev Menu の「Perf Monitor」で、ドラッグ中と着地中の UI / JS の FPS が 60（ProMotion 端末は 120）付近から大きく落ちないこと。Android は開発者オプションの「HWUI レンダリングのプロファイル」（バーで表示）で、ドラッグ中のバーが緑の線（16ms）をほぼ超えないこと。録画（画面収録）をコマ送りして、離した瞬間に位置が飛ばないことも見る。
8. 動きを減らす・透明度を下げる（`motion-transparency-settings`）。
   - iOS「設定 > アクセシビリティ > 動作 > 視差効果を減らす」/ Android「ユーザー補助 > アニメーションを削除」をオンにして、シート（snapPoints あり・なし）を開く → 下から滑らずにその場でフェードして出る。弾いて段を変える → ばねで動かずに置かれる。下へ弾いて閉じる → その場で閉じる。指で引いている間は従来どおり付いてくる。
   - iOS「設定 > アクセシビリティ > 画面表示とテキストサイズ > 透明度を下げる」をオンにして、ガラスの面（タブバー・ガラスのボタン等）が不透明になり、ライト／ダークの両方で文字が読めること。
   - 「ガラスの面」の欄: オフでは黄色と色の縦縞が GlassView とガラスのボタンの後ろに透けて見え、オンでは透けずに不透明な面になること。

## 記録

`contracts/native-device-verification.json` の `observations` に、実際に操作した項目だけを追記します。

```json
{
  "checkId": "keyboard",
  "components": ["Input", "Sheet"],
  "platform": "ios",
  "os": "実際のOS版",
  "device": "実際の機種と実機/simulatorの別",
  "revision": "検証したgit SHA",
  "checkedAt": "ISO日時",
  "status": "passed または failed",
  "evidence": "スクリーンショット/録画/操作ログのパス",
  "notes": "実施した操作と結果"
}
```

未確認は記録を作らず、対応表に「未検証」と表示します。OS更新・DS変更後は過去の合格を現在の保証としません。`node scripts/generate-native-support.mjs` で対応表を再生成します。

## 配布物との違い

このアプリはリポジトリの `src/native` を直接参照するため、未公開の修正を実OSで確認できます。npm配布物のexport・依存解決の検証は別の `npm run test:consumer:native` が担当します。このアプリの成功だけで公開パッケージの取り込み完了とはしません。
