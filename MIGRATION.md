# Migration Guide — `ksk-design-system`

メジャーバージョン間の移行ガイド。
patch / minor は原則破壊変更なし、自動アップグレード可（例外: **v1.34.0 で npm パッケージ名を変更**。import の置換が必要。下記参照）。

## 未リリース（次回のまとめリリース）の導入注意

- **挙動の変更: Web の Sheet（snapPoints）を、中身から引いても動くようにした（Web）**: iOS 標準のシート・native の Sheet と同じ決まりです。中身が一番上までスクロールされているとき、中身から下へ引くとシートが指に付いて下がります（離したときの段の決め方・弾く速さ・閉じる決まりはつまみと同じ）。一番上の段でない段で中身が一番上なら、中身から上へ引くと先にシートが広がり、中身はスクロールしません。一番上の段での上向き・中身がスクロールの途中・横に動かす指は、これまでどおり中身のものです。一番上の段に着いた後、同じ指のままでは中身はスクロールせず（端の抵抗で粘る）、指を離した次の指から中身がスクロールします。マウス・ペンでシートを中身から引いた直後の、シートの中の click は 1 回捨てます（押せる部品の上から引いても押下にならない。次に押すか 0.3 秒で外れ、タップなら押せる。タッチは動かした指に click が出ないので何もしない）。入力欄・Slider・`data-no-swipe`・マウスで文字の上から始めたドラッグは、`swipeToClose`（#787）と同じく中身の部品のものです。中のスクロール領域に `overscroll-behavior-y: none` を付けました（一番上で下へ引いたとき、iOS のバウンスが先に指を取らないように）。**影響**: 低い段で中身をスクロールして読ませていた画面では、先に一番上の段まで広げる操作が要ります。中身から引かせたくない領域は `data-no-swipe` を付けると、これまでどおりつまみだけで動きます（新しい prop は足していません）。中のスクロール領域の下端・上端のバウンスは出なくなります。導入時の作業は不要です。
- **挙動の変更: native の Sheet（snapPoints）を、中身から引いても動くようにした（native）**: iOS 標準のシートと同じく、一番上の段で中身が一番上までスクロールされているとき（指を置いた時点で 1pt 以内）に中身から下へ引くと、シートが指に付いて動きます。これまでは、ネイティブのスクロール（一番上ではバウンス）が先に始まると中身だけが引っ張られ、シートは動きませんでした（v2.25.0 以前からの動き）。上へ引く・スクロールの途中から始める・横に動かすと、これまでどおり中身がスクロールします。下の段では、中身から上下に引くとシートが動きます（横向きの動きは中身に任せるようにしました）。中身が収まっていてスクロールしないときは、一番上の段でも上へ引くと端の抵抗で少し伸びます。シートが指を持っている間は中身のスクロールを止めます（中身の ScrollView の `scrollEnabled` を一時的に false にする）。iOS では中身のネイティブのスクロールが始まると JS に指が届かなくなるため、中身が一番上から下へ引かれたとき（バウンス）は、そのバウンスの量からシートを動かし、中身のバウンスは打ち消します（中身の ScrollView は `Animated.ScrollView` になり、`children` は 1 枚の `Animated.View` で包まれます）。**影響**: 下の段で中身から上へ引いてシートを広げる動きは、iOS ではネイティブのスクロールが先に始まると中身のスクロールになります。Android は中身がバウンスしないため、中身から下へ引いてもシートは動かないことがあります。導入時の作業は不要です。
- **挙動の変更: native の Sheet（snapPoints）で、中身がスクロールした状態から下へ引くと、中身が一番上に着いた後、同じ指のままシートが下がるようにした（native・iOS）**: iOS 標準のシートと同じ動きです。これまでは、指を置いた時点で中身が少しでもスクロールしていると、中身が一番上を越えて引っ張られる（バウンス）だけで、シートは動きませんでした（一度指を離して置き直す必要がありました）。一番上に着く前に止めて離したとき・指を離した後の慣性で一番上を越えたときは、これまでどおりシートは動きません。中身を上へ引いてスクロールする動きは変わりません。**影響**: 長い中身を下へ戻しながら勢い余って引きすぎると、シートが下がります（止めて離せば元の段へ戻り、真ん中より下まで引くか速く弾くと下の段へ移ります。iOS 標準と同じ）。Android は中身がバウンスしないため変わりません。導入時の作業は不要です。
- **挙動の変更: native の Sheet（snapPoints）で、低い段のときに中身から上へ引くと、先にシートが広がるようにした（native・iOS）**: iOS 標準のシート（UISheetPresentationController の prefersScrollingExpandsWhenScrolledToEdge、既定 true）と同じ決まりです。一番上の段でない段で、中身が一番上までスクロールされて止まっている間は、中身の ScrollView のスクロールを止めます（`scrollEnabled` を false にする）。中身から上へ引くとシートが指に付いて広がり、一番上の段まで広げた後、次の指から中身がスクロールします（同じ指のままでは中身はスクロールせず、一番上の段より上は端の抵抗で粘ります）。下へ引く・弾く・横に動かす・中身のボタンのタップは、これまでどおりです（ボタンは 6pt 以上動かすと押下が取り消され、シートが動きます）。中身がスクロールの途中のとき・画面の読み上げ（VoiceOver）が有効なとき・キーボードで作業領域が縮んでいるとき・Android では止めません。**影響**: 低い段で中身をスクロールして読ませていた画面では、先に一番上の段まで広げる操作が要ります。呼び出し側で元の動きに戻す設定はありません。導入時の作業は不要です。
- **挙動の変更: native の Sheet（snapPoints）で、中身の入力欄から引いてシートを動かした指でフォーカスが入らないようにした（native・iOS）**: iOS の TextInput はシートの掴みを手放さないので、入力欄の上から引いたときはシートに届いた指の位置で動かしています。これまでは、引いた後に入力欄の近くで離すと入力欄にフォーカスが入りました（iOS 標準のシートでは入りません）。シートを動かしたその指で入ったフォーカスだけを外します（入力欄のタップ・触れた時点でフォーカスがあった入力欄は変わりません）。中身のボタンの上から引いたときにシートが掴むかの判断も、指の位置で測るようにしました（押下が取り消される経路に入りやすくする直しで、見た目の動きは同じです）。導入時の作業は不要です。
- **挙動の変更: native の Sheet（snapPoints）で、中身の文字・余白から引いた指も、押せる部品の上からと同じ経路でシートが掴むようにした（native・iOS）**: RN の Modal は、触れた時点で中身の誰も指を取らないとき（onPress の無い文字・余白）に自分で指を取るため、その後の指の動きがシートの本体に問い合わされず、シートは本体に届いた指の位置で動く別の経路（保険）で動いていました。シートの本体が、触れた時点の問い合わせを Modal へ泡立たせないようにしました（誰も指を持たないので、その後の指の動きがシートの本体と中身の部品に問い合わされます）。シートが 6pt で掴み、中身がスクロールを始めれば中身の ScrollView が取ります。一番上の段で文字の上から下へ引いたときも、中身のバウンスではなくシートが直接掴みます（押せる部品の上からと同じ。離したときの段の決め方は同じです）。中身の中の、指を動かしたときに取る部品（横スワイプの行など）も、文字の上から始めた指で問い合わせを受けるようになります。Android はこれまでどおりです。導入時の作業は不要です。
- **挙動の変更: native の Sheet（snapPoints）で、入力欄の上から引いてシート・中身のバウンス・中身のスクロールを動かした指で、入力欄にフォーカスが入らないようにした（native・iOS）**: これまでは保険の経路で動かした指だけが対象で、一番上の段で入力欄から少し下へ引いてバウンスでシートを動かし、近くで離すとフォーカスが入ったままでした。遊び幅（6pt）を越えて何かを動かした指で入ったフォーカスは外します（触れた時点で別の入力欄にフォーカスがあれば、そちらへ戻します）。入力欄のタップ・動かさなかった指はこれまでどおりフォーカスが入ります。押下そのものは入力欄の中で決まるので取り消せず、入ったフォーカスを外します（キーボードが一瞬出かかることがあります）。導入時の作業は不要です。
- **挙動の変更: FileUpload（Web）が、ドロップされたファイルも `accept` で検査するようにした（issue #994）**: これまでは `accept` を「ファイルを選択」のダイアログに渡すだけで、ドロップされたファイルは種類に関係なく受け付けていました（ブラウザはドロップを `accept` で絞りません）。ドロップされたファイルに `accept` に合わないものが 1 つでもあれば、`maxSize` 超過と同じく 1 つも受け付けずにエラーを出します。拡張子（`.png`）は大文字小文字を区別せずファイル名の末尾、`image/*` は種類の前半、`image/png` は種類そのもの（`;charset=...` などは外す）と比べ、`*/*` はすべて受け付けます。種類が空のファイル（OS が判別できないもの）は拡張子の指定とだけ比べます。「ファイルを選択」のダイアログで選んだファイルは、これまでどおりブラウザの絞り込みに任せ、部品では検査しません。文言は KskLabels の新しいキー `fileUploadInvalidType`（ja「この種類のファイルは選べません」/ en "This file type isn't allowed"）か、新しい prop `invalidTypeLabel` で差し替えられます。あわせて、単一選択（`multiple` なし）に複数ドロップしたとき、使われない 2 つ目以降で全体を拒否しないようにしました（検査は先頭の 1 つだけ）。**影響**: `accept` の指定と実際に受け付けたいファイルがずれていた画面では、ドロップが弾かれるようになります（例: `accept="image/*"` に、OS が種類を返さない HEIC をドロップする。拡張子も足して `accept="image/*,.heic"` にすると通ります）。KskLabels を全キー指定で上書きしている場合は `fileUploadInvalidType` の訳を足してください（省略時は既定文言）。
- **不具合の修正: CountdownTimer（Web・時/分/秒の表示）が、一度「受付終了」になった後に先の `targetDate` を渡し直すと、カウントに戻るようにした（issue #995）**: これまでは終了の状態が戻らず、読み込み前の仮の日時から本当の期限へ切り替える画面や、終わったセールから次の回の期限へ切り替える画面で、時間が残っていても「受付終了」のままでした（ページを開き直すまで直らない）。期限が変わった描画のうちに残り時間と終了かどうかを決め直します。新しい期限が来ると、これまでどおり `onEnd` がもう一度呼ばれます。`granularity="day"` と native 版は以前から問題ありません。導入時の作業は不要です。
- **不具合の修正: native の Sheet（snapPoints）を、iOS の読み上げ（VoiceOver）で使いやすくした（native・iOS）（issue #999）**: 段の無い Sheet（#892 で対応済み）と同じ形にそろえました。シートの後ろの暗い背景が、名前も役割も無い要素として VoiceOver のスワイプ移動の順番に入り、何も読まれない場所で止まっていたのを、読み上げの対象から外しました（目で見て使うときの「背景を押すと閉じる」はこれまでどおりで、`dismissible={false}` なら閉じません）。また、VoiceOver の「戻る」ジェスチャ（2 本指で Z を描く）で `onClose` が呼ばれるようにしました。本文・footer のどこにフォーカスがあっても届き、Android の戻るボタンと同じく `dismissible` に関係なく呼ばれます。導入時の作業は不要です（`onClose` で閉じる約束は Android の戻るボタンと同じです）。
- **不具合の修正: native の Sheet（snapPoints）の `footer` が、閉じる途中・入場のときにパネルと一緒に動くようにした（native）（issue #1001）**: これまでは下へ払って閉じると、パネルだけが下がって footer は不透明のまま画面の下に残り、閉じ終わった時点で一瞬で消えていました（開くときも、footer が最初から画面の下に出ていて、パネルがその裏から上がってきました）。今後は、パネルが一番下の段より下にあるとき（入場・閉じる途中・閉じられないシートを一番下の段より下へ引いて粘ったとき）だけ、footer がパネルと同じだけ下がります。段の間の移動と一番上の段より上の端の抵抗では、これまでどおり footer は画面の下端に固定です。視差効果を減らす設定の入場フェードでも、footer はパネルと一緒に薄い所から出ます。導入時の作業は不要です。
- **不具合の修正: FileUpload（Web）に、ファイルを含まないもの（選択した文字・リンク・アドレスバーの URL）をドロップしても、選んであったファイルが消えないようにした（issue #1000）**: これまでは単一選択のとき、選んであったファイルが何の知らせも無く一覧から消え、`onUpload([])` が呼ばれていました（複数選択では一覧は残りますが、同じ一覧で `onUpload` が呼び直されていました。`imageDimensions` を渡していても同じ）。受け取ったファイルが 0 件のドロップでは、一覧・出ているエラー・`onUpload` を何も変えません。ファイルのドロップと「ファイルを選択」の動きは変わりません。導入時の作業は不要です。
- **不具合の修正: Sheet・Dialog・AlertDialog（Web）を開いている間に出した Toast を押せるようにした（issue #1005）**: これまでは通知が一番手前に見えているのに、「×」や `action`（「再試行」「元に戻す」など）を押すと指が通知を素通りし、その下にあるシートのボタン（購入ボタンなど）が押されたり、背景を押した扱いで Dialog・Sheet が閉じて入力中の内容が消えたりしていました（払って消す操作もできませんでした）。今後は通知のカードだけが押せ、通知を押しても下のモーダル・ポップオーバー・メニューは閉じません。通知の入れ物の隙間（カードの間・カードの横の余り）は押せないままにして、下の画面を塞がないようにしました。閉じる途中の通知（「×」を押した直後など）の所を続けて押しても、指は通知の所で止まり、下の画面には届きません（「×」の二度タップ・ダブルクリックで下のボタンが押されたり、モーダルが閉じたりしない。閉じ終わった後は下の画面を押せます）（issue #1012）。キーボードでは、モーダルのフォーカスの閉じ込めのため、これまでどおり Tab で通知の `action` には届きません（モーダルの上で出す通知では、`action` にしかない操作を作らないでください）。導入時の作業は不要です。
- **不具合の修正: 下から出る Sheet・KeyboardAwareSheetFooter・BottomTabBar・MobileFloatingActionButton・MobileAppShell（Web）が、ピンチで拡大しただけで「キーボードが出た」と判断しないようにした（issue #1006）**: これまでは Android の Chrome などで、入力欄に触らずに指で画面を拡大すると、下のシートが上へ跳ね上がって低く縮み、拡大したまま画面を動かすたびに上下に動いていました。`KeyboardAwareSheetFooter behavior="hide"` のフッター（「保存」など）は消えて押せず、BottomTabBar（`keyboardBehavior="hide"` / `"lift"`）・MobileFloatingActionButton は隠れる・動く、MobileAppShell（`viewport="fixed"`）は高さが縮んでいました。拡大している間（`visualViewport.scale` が 1 より大きい間）は、拡大の倍率を打ち消した高さでキーボードの有無を決めます。拡大したまま入力欄にフォーカスしてキーボードが出たときは、これまでどおり見えている所の下端まで持ち上がり、拡大したまま画面を動かしても「キーボードあり」のままです（フッターが途中で現れません）。拡大していないときの動きは 1px も変わりません。導入時の作業は不要です。
- **不具合の修正: NumberInput（Web）の数の欄が、`format` の文字列や長い数を切らずに出すようにし、単位を数の右に出す任意の `unit` を足した（issue #1010）**: これまでは数の欄の幅が `size="sm"` で 32px・`md` で 40px に固定で、`format` で単位を付けた「0.5か月」「10.5年」や、通貨の「¥1,000」（`md`）、打った長い数（「123456」）が欄からはみ出して切れていました。今後は欄が中身に合わせて広がります（最小幅は従来の 32px / 40px）。`format` なし・短い数の見た目と寸法は変わりません（広がるかは桁数でなく文字の幅で決まります。DS 既定の書体で、文字の幅が最小幅より 2px 以上狭いもの。sm で「123」「12.5」「-12」程度まで）。最小幅にちょうど収まっていた数（sm の「1234」・md の「1000」など）は、Safari（WebKit）では末尾にカーソルがあると文字が 1〜2px 横にずれていたので、カーソルの分の余白（2px）を足して約 1px 広がります。長い表示のときだけ、欄と「＋」のボタンの位置が右へ広がります（フォーカスで表示が数だけに変わっても縮まないので、「＋」は動きません）。単位（「か月」「年」「個」など）は `format` に混ぜず、新しい `unit`（例: `unit="か月"`）に渡すと、数の右・「＋」の左に出て、欄の値は数だけのまま、読み上げにも伝わります（欄の `aria-describedby` の先頭に単位が入り、呼び出し側・FormField の説明文とエラーはその後ろに残ります）。導入時の作業は不要です。`format` で単位を付けている画面は `unit` への置き換えを推奨します。欄の中の構造に頼るスタイル（`[&>input]` のような直下の子の指定）は効かなくなります（欄は `data-slot="number-input-field"` の中に入りました。`[&_input]` のような子孫の指定はそのまま効きます）。native 版の NumberInput は変わりません。
- **不具合の修正: Sheet（`swipeToClose`・snapPoints）・横ドロワー（`swipeToClose`）（Web）の中から開いた Select・DropdownMenu・Dialog などをマウスで操作しても、後ろのシートが動かないようにした（issue #1013）**: シートの中に書いた部品のうち、画面上はシートの外に描かれるもの（Select の一覧・メニュー・Dialog・シートの中に書いたシートなど）をマウスで操作すると、その操作で後ろのシートが動いていました。シートの中の Dialog の入力欄で文字をなぞって選ぶとシートが下がり（横ドロワーは横へずれ）、速くなぞるとシートごと閉じて入力中の文字が消えていました。また、Select・メニューを「押したまま項目まで動かして離す」と、シートが動いて項目が選ばれませんでした（段付きのシートでも同じ）。今後は、画面上シートの外に描かれた部品から届いたマウスの操作ではシートを動かしません。シートの中から引いて閉じる操作（文字の無い所・ハンドル・ボタンの上から引く）と、シートが動き出した後にマウスがシートの外へ出ても付いてくる動きは変わりません。指（タッチ）の操作は、もともと起きていなかったので変わりません。導入時の作業は不要です。
- **不具合の修正: native の `ActionTile` の見出し（文字列の `label`）を、1 行で「…」に省略せず折り返すようにした（native。issue #1016）**: これまでは見出しが必ず 1 行で、入りきらない分は末尾が「…」になっていました。衛生管理者アプリの模試の回を選ぶ画面では、iPhone の文字サイズを標準から 2 段上げただけで「第一種衛生管理者 オリジナル模試 …」となり、第何回かが画面から消えていました。今後は見出しを折り返して全文を出し、タイルの高さは中身に合わせて伸びます（PillToggle #861・タブバー #862 と同じ考え方）。標準の文字サイズで 1 行に収まる見出しは、文字・高さ・インジケータ（Radio・チェック・Spinner）の位置とも従来と同じです。折り返したときも、インジケータは見出しの塊の縦の中央に置きます。あわせて `QuickActionGrid` の中のタイルは、セルの高さいっぱいに伸びて同じ行のタイルの高さがそろうようにしました（1 枚だけ見出しが折り返しても行がでこぼこにならない。Web の QuickActionGrid と同じ見え方）。**影響**: `QuickActionGrid` で、同じ行に説明（`description`）のあるタイルと見出しだけのタイルを並べていると、見出しだけのタイルも同じ行の背の高いタイル（説明つきは最低 96）に合わせて伸びます（中身は縦の中央）。伸ばしたくないタイルは `style={{ flexGrow: 0 }}` で従来どおりにできます。グリッドの外（縦積み）のタイルは伸ばしません。`label` に ReactNode を渡している場合は従来どおり（consumer の描画のまま）。Web の ActionTile は変えていません（Web は文字の拡大がページ全体の拡大になり幅ごと縮むため）。導入時の作業は不要です。
- **不具合の修正: native で文字を大きくしても、`ActionTile` の説明（`description`）が `meta` に潰されず、`SettingsListRow` の見出し（文字列の `title`）が「…」で切れないようにした（native。issue #1019）**: これまでは ActionTile の下段（説明と右端の `meta`）が折り返さず、文字を大きくすると `meta` が行の幅を取り、説明が縦に細く潰れていました（資格アプリの「用語トレーニング」の 3 枚では、iPhone SE で iOS の文字サイズをアクセシビリティの 1 段目にすると説明が 1 文字ずつ縦に並び、「用語マッチング」は標準の文字でも説明が 2 行に潰れていました）。今後は、説明と `meta` が 1 行に並ばないときだけ `meta` を次の行の右端へ送り、説明は行の幅いっぱいで読めるようにします。説明と `meta` が 1 行に並ぶときの見た目・高さ（説明つきは最低 96）は従来と同じです。Web の ActionTile（#293）は「説明の最小幅 60%」で `meta` を送りますが、native はこれを採らず、説明の中身の幅で決めます（60% にすると、標準の文字で 1 行に収まっている短い説明と長めの `meta` まで `meta` が次の行へ落ちるため）。そのため、説明が 1 行に収まらない長さのときは、`meta` は説明の右ではなく次の行に出ます（Web は `meta` が行の 40% 以内なら説明の右）。SettingsListRow は文字列の `title` を 1 行に固定せず折り返します（ActionTile の見出し #1016・PillToggle #861 と同じ考え方）。右に「解除」などの操作がある行で、文字を大きくすると「見守り端末 1…」のようになり、どの項目の操作か分からなかったのを直します。1 行に収まる見出しの見た目・高さ（見出しだけ 56 など）は従来と同じです。ActionTile の `description` / `meta` に ReactNode を渡している場合も、1 行に並ばないときは `meta` が次の行に出ます（中身の描画は consumer のまま。Web も同じ）。SettingsListRow の `title` に ReactNode を渡している場合は従来どおりです。Web の SettingsListRow の見出しは従来どおり 1 行（truncate）です（Web は文字の拡大がページ全体の拡大になり幅ごと縮むため）。導入時の作業は不要です。SettingsListRow の見出しの省略を避けて行を自前で組んでいる画面は、SettingsListRow に戻せます。
- **不具合の修正: native の `Dialog`・`AlertDialog`・`ConfirmDialog` で、文字を大きくしても確認のボタンが画面の外に出ないようにした（native。issue #1024）**: これまでは中身が画面より高くなってもスクロールできず、下のボタンの並びも折り返しませんでした。iPhone の文字サイズを「さらに大きな文字」の上のほうにすると、資格アプリの模試の「提出しますか？」で「提出する」「まだ見直す」が画面の外に出て押せず（背景を押しても閉じない作りなので、iPhone ではアプリを終了するしかありませんでした）、もっと手前でも「まだ見直す」が左へはみ出して頭の文字が切れていました。今後は、center / top のパネルの高さを画面（外側の余白と safe-area の内側）までにし、超える分は見出し・説明・children がパネルの中でスクロールします。ボタン（`footer`）はスクロールの外に置き、常に見えます。OS の文字の倍率がアクセシビリティの大きさ（RN の fontScale が 1.4 超。iOS のアクセシビリティの文字・Android 14 の 1.5 以上）では、ボタンを縦に積んで全幅にします（「提出する」が上・「まだ見直す」が下。Web の DialogFooter と同じ順。iOS 自身のアラートもこの大きさでは縦に積みます）。標準の文字の範囲（〜1.353）では従来どおり右寄せの横並びで、狭い画面で 1 行に入りきらないときだけ折り返します。**標準の文字の見た目（パネル・見出し・説明・ボタンの位置と大きさ）は従来と同じです**。中身が収まっている間はスクロールを止めるので、中の図の拡大（指の操作）・中のリストのスクロールとも取り合いません。center の Dialog も `SafeAreaInsetsProvider` の inset を上下に同じ量（上下の大きい方）だけ空けます（中央の位置は変わらず、パネルが画面いっぱいになったときだけ効きます）。top は下の inset も空けます。`position="fullscreen"` は変えていません（children の `flex: 1` を活かすため。長い中身は children 側で ScrollView に入れてください）。**影響**: `footer` に複数の要素を並べて渡している Dialog は、アクセシビリティの大きさの文字では縦に積まれ、後ろの要素が上に来ます（`footer` を 1 つの View で包んで渡している画面は、その View が全幅になるだけで中の並びは変わりません）。center / top の children は縦の ScrollView の中になるので、children に FlatList / SectionList を直接置くと、開発ビルドで RN の「VirtualizedLists should never be nested inside plain ScrollViews」の警告が出ます（標準の文字でも。見た目と動きは変わりません。2026-12-25 時点で資格アプリ・pita-diy・PawCam に該当する画面はありません）。中のリストは高さを決めた ScrollView か `.map` で描き、長い一覧は Sheet を使ってください。children の中に縦の ScrollView を置いている画面は、Android で文字が大きく外側もスクロールする間だけ、中の ScrollView に `nestedScrollEnabled` が要ります。導入時の作業は不要です。
- **不具合の修正: native の `Alert` に、出たことを読み上げ（VoiceOver / TalkBack）に伝える `live` を足した（native。issue #1022）**: これまでは native の Alert は出ても読み上げに何も伝えず、使う側から指定を渡す口もありませんでした（Web の Alert は role="alert" / "status" で読みます）。そのため、使う側は画面ごとに自前で `AccessibilityInfo.announceForAccessibility` を書いて補っており、漏れた所（PawCam のホームの「操作を完了できませんでした」、pita-diy の買い物リストの共有の失敗・棚の編集を開けなかったとき）では、読み上げを使う人が失敗に気づけませんでした。今後は Web と同じ語彙の `live="assertive" | "polite" | "off"` を渡せます。`"assertive"`（失敗・注意）は今の読み上げを止めて、`"polite"`（成功・お知らせ）は今の読み上げの後に（この違いは iOS。Android はどちらも通常の読み上げ）、Alert が出たときと `title` / `description` の文が変わったときにその文を 1 回読みます（iOS / Android。react-native-web では `role="alert"` / `"status"`）。**既定（`live` を渡さない）は従来どおり読みません**（Web は variant から既定を決めますが、native は使う側の多くの画面が自前で読み上げているので、既定で読むと同じ文が 2 回読まれます）。見た目は変わりません。**使う側の取り込み（任意・推奨）**: 操作の結果として出す Alert に `live="assertive"`（成功は `"polite"`）を渡し、同じ文を自前で読ませている呼び出し（`announceForAccessibility` など）を外してください。画面を開いたときから出ている説明の Alert には渡さないでください。読むのは `title` と `description` の文だけで、`children` の中身は読みません。同じ文のまま出し直したときにもう一度読ませたいときは、Alert の `key` を変えて付け直してください。
- **不具合の修正: native の `NumberInput`（`QuantitySelector` も）の「−」「＋」が、読み上げで「ボタン」と名前・押せない状態を伝えるようにし、数の欄に名前を付ける `accessibilityLabel` を足した（native。issue #1021）**: これまでは「−」「＋」に役割・名前・状態が無く、VoiceOver / TalkBack では中の記号だけが読まれ、最小・最大に達して押せなくなっても伝わりませんでした。また数の欄に名前を付ける口が無く、PawCam の設定の「1時間あたりの上限」のように、何の数かが読み上げで分かりませんでした。今後は「−」「＋」が役割（ボタン）・名前（既定「減らす」「増やす」。Web の NumberInput と同じ語）・押せない状態を既定で持ちます。名前は Web と同じ `decrementLabel` / `incrementLabel` で変えられます。数の欄の名前は `accessibilityLabel`（例: `accessibilityLabel="1時間あたりの上限"`）で渡します（native の FormField はラベルを欄に結ばないので、Input と同じく渡してください。省略時は従来どおり名前を付けません）。見た目は変わりません。導入時の作業は不要です。NumberInput を FormField の中で使っている画面は、`accessibilityLabel` に FormField の `label` と同じ文を渡すことを推奨します。同じ画面に NumberInput が複数あるときは、`decrementLabel` / `incrementLabel` にも何の数かを入れると（例: 「上限を減らす」）、ボタンだけを聞いても区別できます。
- **不具合の修正: Dialog・Sheet・AlertDialog・ResponsiveDialog（Web）の中の入力欄に `autoFocus` があっても、閉じた後のフォーカスを開いたボタンへ戻すようにした（issue #1029）**: これまでは、Trigger を使わず `open` / `onOpenChange` を自前で持ち、ボタンから開く構成で、中の入力欄に React の `autoFocus` を付けていると、Esc・キャンセル・入力欄の Enter のどの閉じ方でも、閉じた後のフォーカスが開いたボタンへ戻らず、ページの先頭（body）に落ちていました（キーボードでは次の Tab でページの最初からたどり直し、読み上げソフトでは今どこにいるか分からなくなる）。今後は、`open` が閉から開に変わった時点でフォーカスがあった要素を控え、そこへ戻します。`autoFocus` の無い構成・Trigger で開く構成・開いたボタンが閉じるまでに消えた／無効になったとき（従来どおり戻さない）・使う側の `onCloseAutoFocus` で戻り先を決めているとき・`restoreFocusOnClose={false}` の動きは変わりません。見た目も変わりません。導入時の作業は不要です。
- **不具合の修正: Dialog・Sheet の中の DatePicker・DateField・DateTimePicker・DateRangePicker（Web）をキーボードで開いたとき、「前の月へ」ではなく日付にフォーカスが入るようにした（issue #1028）**: これまでは、画面に直接置いたときは選択中の日（無ければ今日）にフォーカスが入るのに、Dialog・Sheet の中ではカレンダーの先頭の「前の月へ」ボタンに入り、そのまま Enter を押すと日付を選ぶつもりが前の月へ移っていました（読み上げソフトでも「前の月へ ボタン」と読まれ、日付の格子へは Tab を 2 回押す必要がありました）。今後は、Dialog・Sheet の中でも、画面に直接置いたときと同じく選択中の日 → 今日 → 月の最初の選べる日の順で選んだ日にフォーカスが入ります。画面に直接置いたときの動き・Esc や日の選択で閉じたときに日付の欄へ戻る動き・マウスで日を選んだ後の動きは変わりません。見た目も変わりません。導入時の作業は不要です。
- **不具合の修正: native の `Dialog`（`AlertDialog`・`ConfirmDialog`・広い幅の `ResponsiveDialog` も）で、中の入力欄でキーボードが出ても確定ボタンが隠れないようにした（native・iOS。issue #1032）**: これまでは Dialog にキーボードを避ける仕組みが無く、画面の中央のダイアログの下の方（footer の「変える」「追加」など）がキーボードの裏に入っていました（ぴたDIY のプロジェクトの「名前を変える」は開くとすぐキーボードが出るため、iPhone SE の大きさでは「変える」の半分以上が隠れ、文字も読めませんでした。手引きの「Dialog の中の入力欄は Dialog が避ける」とも食い違っていました）。今後は iOS で、キーボードが出ると Modal の中身全体をキーボードの上の高さに縮めます（Sheet #791 と同じ `KeyboardAvoidingView` の padding）。`center` はキーボードを除いた高さの中で中央、`top` は上寄せのまま、`fullscreen` はパネルごと縮みます。収まらないときは見出し・説明・children がスクロールし（#1024 と同じ）、footer はキーボードの上に残ります。背景の暗い幕はキーボードの裏まで続きます。キーボードが出ていない間の位置・見た目は変わりません。Android は Sheet と同じく Modal の adjustResize に任せ、これまでどおり何もしません（edge-to-edge で画面が縮まない場合に隠れうる点は未確認で、#1035 で確かめます）。**導入時の作業**: Dialog の children や Dialog の外を自前の `KeyboardAvoidingView` で包んで避けていた場合は外してください（二重に避けます。調べた使う側〈資格アプリ・pita-diy・camera-app・aikoibito〉にはありません）。資格アプリの不備報告は、DS の Dialog にキーボードの回避が無いことを理由に自前の Modal で作っており、この修正後は DS の Dialog に寄せられます（寄せるかは使う側で判断）。
- **不具合の修正: native の `Combobox`・`Select` に、欄の名前を読み上げに渡す `accessibilityLabel` を足し、`Combobox` に選択画面の見出しを変える `title` を足した（native。issue #1033）**: これまでは開くボタンの読み上げ名が選んだ項目（未選択なら placeholder）だけで、VoiceOver / TalkBack では何の欄か分かりませんでした（ぴたDIY の「下に置く家具」は、家具を選ぶと「IKEA の○○（高さ 77cm）、ボタン」とだけ読まれていました）。native の FormField のラベルは中の欄と結び付かないため、使う側では直せませんでした。今後は `accessibilityLabel` に欄の名前を渡すと、開くボタンの名前がその名前になり、選んだ項目（未選択なら placeholder）は値として別に読まれます（iOS は「下に置く家具、IKEA ○○、ボタン」、Android の RN は名前と値を「, 」でつなぎます。DatePicker・MultiSelect の #426 と同じ名前の口です）。`Combobox` の選択画面の見出しは常に「選択」でしたが、`title` で変えられます（`Select` と同じ名前・既定「選択」）。どちらも渡さなければ従来どおりです。react-native-web（Expo web・Storybook）では、`accessibilityLabel` を渡したときは名前だけが読まれます（react-native-web は値の口を DOM に出さないため）。**導入時の作業**: 任意。FormField の中に Combobox・Select を置いている所では、FormField の `label` と同じ文言を `accessibilityLabel` に渡すと、読み上げで何の欄か伝わります。
- **不具合の修正: `ImageOverlayAction`（Web）の重なり順を、画像上の操作の段 `--Z-Raised`（10）に下げた（issue #1037）**: これまでは段がアプリの固定ヘッダーと同じ `--Z-Nav`（40）で、写真付きの一覧を貼り付くヘッダー（AppHeader など）・絞り込みの帯（ChipFilterBar・SubNav）の下へスクロールすると、お気に入りの ♥ などのボタンだけがヘッダー・帯の上に浮いて見え、そこを押すとお気に入りが切り替わりました（DESIGN.md の Layering 表では、画像上の操作は `--Z-Raised` と決めてありました）。写真・札・グラデーション（z を持たない要素）より上に出るのは変わらないので、カードの中の見た目は同じです。`MediaActionCluster` は全画面の動画の上で使う部品で、同じ段のまま変えていません。**導入時の作業**: 任意。重なりを避けるためにカードの親へ `isolate` を付けていた場合（pawly の物件カード・物件詳細の写真）は外せます。ボタンをカードの外の要素（z を持つ帯・札など）より前に出すつもりで使っていた場合は、呼び出し側の `className` で z を足してください（調べた使う側〈pawly・trip-todo〉にはありません）。
- **不具合の修正: `CoachMarkOverlay`（Web）が、`steps[].selector` に当たる要素のうち見えている要素を照らすようにした（issue #1040）**: これまでは `document.querySelector` で最初に当たった要素を照らしていたため、PC 用とスマホ用の同じボタンを CSS で出し分けている画面（`hidden lg:block` と `lg:hidden` など）では、DOM で先にある隠れた方（大きさ 0・左上）を選び、画面の左上の角に小さな明かりと吹き出しを出していました。見えているボタンは暗いままで、何を案内しているか分かりませんでした。今後は当たる要素のうち、見えている最初の要素（大きさがあり、`display: none`・`visibility: hidden` でないもの）を照らし、開いたまま幅が変わって出し分けが入れ替われば照らし直します。見えている要素が 1 つも無いとき（隠れた要素だけ・当たる要素なし）の動きは変えていません。**導入時の作業**: 任意。隠れた方を避けるために、見えている側の入れ物に絞った selector を幅ごとに組み立てていた場合（ninshin-todo の `data-coach-scope`）は、素直な selector に戻せます。
- **不具合の修正: native の `Slider` が、読み上げ（VoiceOver / TalkBack）に役割・今の値・増減の操作を伝えるようにし、名前を渡す `accessibilityLabel` などを足した（native。issue #1038）**: これまでは native の Slider は読み上げに「調整できる部品」であることも、今の値も伝えず、読み上げ中の上下スワイプで値を変えることもできませんでした（指のドラッグだけで動く作り）。名前を渡す口も無く、資格アプリは Slider を読み上げから隠して「−／＋」のボタンを並べて避けていました。今後は部品が既定で、役割「調整可能」（`accessibilityRole="adjustable"`。react-native-web では `role="slider"`）・値（`min` / `max` / 今の値。範囲の外の値は端に寄せる）・増減の操作（VoiceOver の上下スワイプ・TalkBack の音量キーなど。`step` ずつ動き、`min` / `max` で止まり、`disabled` のときは何もしない）・無効の状態を持ちます。何の値かの名前は `accessibilityLabel`（見出しを指すなら `accessibilityLabelledBy`）、操作の補足は `accessibilityHint`、単位付きで読ませたいときは `accessibilityValue` の `text`（例: `{ text: "3 ボルト" }`）で渡せます。見た目と指での操作は変わりません。react-native-web では値・名前・無効が `aria-*` で出ます（キーボードの矢印での操作はまだありません）。実機の VoiceOver / TalkBack では聞いて確かめていません。**導入時の作業**: 任意。Slider を読み上げから隠していた場合（資格アプリの NumericExperiment・OhmLawExperiment）は、隠す包みを外して `accessibilityLabel` を渡せます（「−／＋」のボタンは残してもよい）。
- **不具合の修正: native の `Slider` の既定の読み上げの値を、iPhone で今の値の数のまま読ませるようにした（native・iOS。issue #1052。上の #1038 の続き）**: #1038 で足した既定の読み上げの値は `min` / `max` / 今の値だけで、iPhone の React Native はこの形の値を「今の値 ÷（最大 − 最小）」の百分率で読みます（最小を引かない）。そのため最小が 0 でない Slider は値と関係ない割合を読み（100〜300 の 200 は「100%」、80〜99 の 90 は「474%」）、最小が 0 でも 0〜24 の 12 は「50%」と割合で読み、小数は切り捨てていました。今後は iOS だけ、呼び出し側が `accessibilityValue` の `text` を渡していないとき、部品が `text` に今の値（範囲の外の値は端に寄せた値。`accessibilityValue` の `now` を渡していればその値）を入れて、数のまま読ませます（200 は「200」、0.5 は「0.5」）。Android は変えません（`text` があると React Native が増減の後の値の通知を送らないため。値は `min` / `max` / 今の値で渡します）。react-native-web も変えません（`aria-valuenow` を読みます）。見た目と指での操作は変わりません。実機の VoiceOver / TalkBack では聞いて確かめていません。**導入時の作業**: 任意。単位を付けて読ませたいとき（例: 「200 平方メートル」）は、これまでどおり `accessibilityValue={{ text: … }}` を渡してください（渡した `text` が優先されます）。上の #1038 の案内で Slider を読み上げから隠す包みを外す場合も同じです。
- **不具合の修正: native の `Chip`（`ChipSelector`・`CollapsibleChipField`・`FilterChip` の中のチップも）で、文字を大きくしても文字がチップの面から上下にはみ出さないようにした（native。issue #1039）**: これまでは `wrap` を付けないチップの高さが 28 / 32 / 36 に固定で、iPhone のアクセシビリティの大きな文字（AX2 以上）にすると文字だけが大きくなって面からはみ出し、折り返して並べた ChipSelector では文字の下側が下の行のチップに隠れていました（ChipSelector・CollapsibleChipField には `wrap` を渡す口が無く、使う側では直せませんでした。資格アプリはオンボーディングの時間帯の選択をラジオボタンに替えて避けていました）。今後は `wrap` が無くても、今の高さ（28 / 32 / 36）を下限にして、1 行の文字がその高さを超えたときだけ面が文字の高さまで伸びます（`removable` の × も同じ高さに伸びます）。文字が今の高さに収まる大きさ（標準の文字の大きさ〜xxxLarge、md / lg は AX1 も）では、高さ・見た目・行の間は変わりません。横の折り返し（長い文言を親の幅に収める）は従来どおり `wrap` を付けたときだけです。押せる範囲（#1023）は変えていません。**導入時の作業**: 任意。大きな文字で切れるのを理由に Chip・ChipSelector を別の部品に替えていた場合（資格アプリのオンボーディング）は、戻せます。
- **不具合の修正: Dialog・Sheet・AlertDialog（Web）を閉じると同時に別のダイアログを開いたとき、閉じた側が新しいダイアログの外へフォーカスを持ち出さないようにした（issue #1044）**: これまでは、「次へ」で 1 つ目を閉じて 2 つ目を開く（`setAOpen(false); setBOpen(true)`）ような作りで、1 つ目の閉じる動きが終わったときに「開いたボタンへ戻す」処理が走り、フォーカスが開いたままの 2 つ目の外（1 つ目を開いたボタン）へ移っていました。2 つ目の入力欄に `autoFocus` があると、打った文字が 2 つ目に入らず、Tab も背面を巡っていました（1 つ目に `autoFocus` が無い構成では以前から、ある構成では #1029 の直しから起きていた）。開いたまま `DialogContent` の `key` を替えたときも同じでした。今後は、閉じた時点でフォーカスがほかの開いているモーダル（`aria-modal="true"` の `role="dialog"` / `role="alertdialog"`。DS の modal な Dialog・Sheet・AlertDialog・CoachMarkOverlay と、使う側が作った同じ形の層）の中にあり、戻り先がそのモーダルの外なら、フォーカスを動かしません（Radix の既定の戻し先へも戻しません）。重ねて開いた層を閉じたとき（戻り先が下の層の中）・ふつうに閉じたとき・`autoFocus` があるとき（#1029）の戻り方は変わりません。導入時の作業は不要です。
- **不具合の修正: native の `DatePicker`・`MultiSelect` に欄の名前（`accessibilityLabel`）を渡しても、選んだ日付・件数が読まれるようにし、`TimePicker` の開くボタンを「ボタン」として時刻で読ませるようにした（native。issue #1045 の一部）**: これまでは DatePicker・MultiSelect に `accessibilityLabel`（#426）を渡すと、名前が値を上書きし、VoiceOver / TalkBack では「受験日、ボタン」とだけ読まれて選んだ日付・件数が伝わりませんでした（#1033 の Combobox・Select と意味がずれていました）。今後は渡したときだけ、表示中の文字（選んだ日付・まとめ、未選択なら placeholder）を `accessibilityValue` で別に伝え、「受験日、2027/04/18、ボタン」のように読まれます。渡さなければ従来どおりです。TimePicker の開くボタンには役割も名前も無く、「09:00」と時計の絵文字がそのまま読まれ、ボタンとも伝わりませんでした。今後は DatePicker と同じく、ボタンとして表示中の時刻（未選択なら placeholder）で読まれます（絵文字は読みません）。見た目は変わりません。**影響**: 名前を渡していない画面は、TimePicker（DateTimePicker の中の時刻も同じ）の読み上げ（「09:00、ボタン」）だけが変わります。TimePicker・DateTimePicker に欄の名前を渡す口と、選ぶ画面の見出しの `title` はまだありません（#1045 の残り）。導入時の作業は不要です。
- **不具合の修正: `CategoryNav`（Web）が、選んだカテゴリを読み上げにも伝え、長い名前を切らずに出すようにした（issue #1042）**: これまでは `isSelected` を背景・枠・文字の色だけで示し、読み上げでは選択中か分かりませんでした。また名前は幅 56px・2 行で切っていたため、「カラーボックス・収納棚」のような名前は 3 行目が消えていました。**変わること**: リンクの項目（`href`）は `isSelected` のとき `aria-current="page"` を出します（BottomTabBar と同じ）。ボタンの項目（`href` なし）は、ボタンの項目のどれか 1 つにでも `isSelected` を渡した列では、すべてのボタンの項目に `aria-pressed` を出します（`isSelected` を省いた項目は `"false"`。選んだ項目にだけ `isSelected: true` を渡す書き方でも、同じ列で「押されたトグル」と「ただのボタン」が混ざって読まれないようにするため）。どのボタンの項目にも `isSelected` を渡さない列には、これまでどおり何も付けません（リンクの項目の `isSelected` は `aria-current` だけに使い、ボタンの `aria-pressed` には関わりません）。名前は 56px の幅のまま折り返し、行数では切りません（区切りの無い長い英単語も幅の中で折ります）。2 行に収まらない名前の項目は縦に伸びます（列の項目の高さは、これまでの 2 行の名前のときと同じく一番高い項目にそろいます）。1〜2 行の名前の見た目は変わりません。**足した口**: 項目ごとの読み上げ名 `ariaLabel`（例: `"かご、17 点"`。表示している名前を先頭に含める）と、列の名前 `aria-label` / `aria-labelledby`（渡すと列が `role="group"` になる。省略時は role なし）。**影響**: ボタンで選ぶ列に、選択と関係ない操作（「もっと見る」など）のボタンを混ぜていると、その項目も「押されていないトグル」と読まれます。そうした操作は列の外に置いてください。導入時の作業は不要です。

## v2.25.0 の導入注意

以下はv2.25.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **挙動の変更: 下シートが下から出て下へ帰り、動いている途中でも指で掴める・弾いて閉じられるようになった（Web）（#972）**: これまで `side="bottom"` / `"bottom-glass"` / `"float"` / `"float-glass"` と snapPoints のシートは、瞬時に出て瞬時に消えていました。今後は、これらと swipeToClose の横ドロワーが、開くと下（横）からばね（`--Motion-Spring-Standard-*`）で入り、閉じると下（横）へ出ていきます（BottomSheetFrame・ResponsiveOverlayFrame・ResponsiveDialog のモバイル側も含む。上シートと swipeToClose でないドロワーは従来どおり）。開く途中・ドラッグを離して戻る途中・段を移る途中に掴むと、見えている位置から指に付いてきます。swipeToClose は短い距離でも速く弾けば閉じ、離したときの速さのまま消えます（横ドロワーで「離すと一度開いた位置へ跳ね戻ってから消える」のも直りました）。snap は離した位置ではなく勢いのまま止まる位置に一番近い段を選び、一番上の段より上へ引くと重くなって、離すと戻ります。背景の暗さはシートの位置（指の位置）に連動します。動きを減らす設定では、出入りは `--Motion-Duration-Crossfade`（150ms）のフェードになり、離した後の着地は動かさずに置きます。**影響**: (1) 閉じてから Content が DOM から外れるまで、出ていく動きの間（0.2〜0.4 秒ほど）待ちます。その間は `data-state="closed"` のまま残り、押せません（`pointer-events: none`）。開いた元へのフォーカスの戻りも出ていき終わってからです。実ブラウザのテスト（Playwright 等）で閉じた直後に `queryByRole("dialog")` が無いことを確かめている箇所は待つようにしてください（jsdom などレイアウトの無い環境では、従来どおり閉じた直後に外れます）。開いた直後のシートの位置を比べるテストは、止まるまで待ってください。`[data-state=closed]` で非表示にする CSS を足していると、出ていく動きが見えなくなります。(2) snap のドラッグ中、consumer の `setActiveSnapPoint` に途中の比率が届くのは従来どおりです。非制御版では Sheet 自身の段（`data-snap-active`）はドラッグ中は変わらず、離したときに決まります（指が動くたびに Sheet を描き直さないため）。6px 未満しか動かさずに離したときは途中の値を送りません。制御版で親が `activeSnapPoint` を変えない（段の変更を受け入れない）場合、これまではドラッグ中もシートが動きませんでしたが、今後はドラッグ中は指に付いて動き、離すと親の段へ戻ります。(3) swipeToClose の速度は直近 100ms の動きの当てはめで測り、指を止めてから（40ms 以上）離したときは弾き扱いしません。また、上（開く向き）へ速く弾いて離したときは、高さの 30% を超えて下げていても閉じません。(4) これらのシートの inline の `transform` / `opacity` は DS が直接書くので、`style` で渡した `transform` は効きません（swipeToClose・snap は従来も DS が上書き）。swipeToClose でない下シートは、止まると transform を外します。導入時の作業は通常不要です。
- **挙動の変更: Web の `Sheet`（`snapPoints`）が、指を離して掴んだときと違う段に落ち着いたとき `selection` の触覚を 1 回鳴らす（#978）**: 利用側が `HapticsProvider` / `configureHaptics` で触覚の関数を渡していれば、段の移動で鳴るようになります（渡していなければ Web の既定の `navigator.vibrate` が鳴る環境があります）。同じ段へ戻ったとき・外から段を変えたとき・閉じたときは鳴りません。止めたいときは `HapticsProvider onHaptic={null}`。あわせて、シートの外で離したときの一回きりの window リスナを、シートが外れたときにも外すようにしました（内部の整理）。
- **挙動の変更: native の Sheet を動いている途中でも掴める・弾いて段を選べる・端で粘るようにした（native）（#979）**: snapPoints のシートは、入場・段を移る途中でも掴むと見えている位置から指に付いてきます（閉じる途中は掴めません）。段は離した位置ではなく、離したときの速さで勢いのまま止まる位置に一番近い段を選びます（±20px / 40px の固定のしきい値はやめました）。下へ速く弾けば短い距離でも閉じ、離したときの速さのまま下へ出ていきます。着地は `scales.motion.spring` のばね（`Animated.spring`、投げたときは momentum）で、一番上の段より上・閉じられないときの一番下の段より下は、引くほど重くなって付いてきます（以前は 4px の壁）。別の段に落ち着いたときだけ `useHaptic()("selection")` の触覚が鳴ります（`HapticsProvider` / `configureHaptics` を渡したときだけ）。snapPoints の無いシート（ResponsiveDialog・DatePicker 等のスマホ幅）も入場をばね standard にしました。視差効果を減らす設定（iOS）／アニメーションを削除（Android）では、入場は位置を動かさず Crossfade（150ms）のフェード、離した後の着地は動かさずに置き、弾いて閉じるときはその場で閉じます。native の GlassView は「透明度を下げる」（iOS）が有効なとき、ぼかし・半透明をやめて不透明な面で描きます（`tintColor` / `backgroundFill` を渡した色付きのガラスは、その色を不透明にして使います）。**影響**: (1) 下スワイプで閉じたとき `onClose` が呼ばれるのは、閉じた位置に届いてから（約 0.2〜0.3 秒後。従来の 180ms と近い）。(2) ゆっくり引いて閉じるのに必要な距離は「一番下の段の半分より下」（Web と同じ）になり、従来（パネルの高さの 18%）より長くなりました。速く弾けば短くても閉じます。(3) 入場が止まるまで約 0.55 秒（従来は 180〜220ms で終わる曲線）。見た目はほぼ同じ時間で着きますが、テストで入場の終わりを待っている箇所は長めに待ってください。導入時の作業は通常不要です。
- **挙動の変更: Sheet（snapPoints）の指を離したときの判断（Web・native）（#983）**: 止めてから離すと一番近い段へ戻り、400px/秒以上で弾くと、着地の予測が届かなくても速度の向きの次の段へ進みます（これまでは短く弾くと予測が段の間を越えず、元の段へ戻っていました）。一番下の段より 16px 以上下で下へ弾くと閉じます（閉じられるシートのとき）。止めてから離して閉じるのは、一番下の段の半分より下で離したときだけです。native はタッチの時刻と JS が受け取った時刻の 2 つで速さを測り、掴んでから離すまでの長さが 10 倍以上ずれたときはタッチの時刻を使いません（シミュレーターで、止めてから離しても弾いた扱いになっていたため）。公開の motion の関数 `pickSnapPoint` に省略可能な第 5 引数 `{ flickVelocity }` を足しました（省略時は従来どおり）。導入時の作業は不要です。
- **不具合の修正: native の Sheet（snapPoints）のハンドルを引くと、指より大きく動いていたのを直した（native）（#984）**: ハンドルは本文の中にあるため、ハンドルを動かすたびに本文も掴もうとし、そのたびにシートの起点が今の位置へ進んでいました。シートは「指が動くたびの、掴んだ所からの移動量」の合計だけ動き（67pt 引いて 170〜370pt 動くなど）、速く弾いても速さが 0 として扱われていました（v2.7.0 でハンドルを独立して掴めるようにして以来。v2.24.0 も同じ）。今後はハンドルを掴んでいる間は本文で掴み直さず、指を動かした量だけ動き、弾いた速さも残ります。本文から引いたときの動きは変わりません。導入時の作業は不要です。
- **挙動の変更: Toast を払って消せるようにし、消えるときは入ってきた向きへ帰るようにした（Web・native）（#975）**: Web は下へ、native（ToastProvider。上から出る）は上へ払うと消えます（短く速く払っても消え、ゆっくり動かして止めてから離すとばねで戻る）。閉じるボタン・時間切れ・`toast.dismiss` で消えるときも、入ってきた向きへ帰りながら薄くなります。動きを減らす設定のときは位置を動かさずフェードで出し入れします。native の入場の 180ms の直書きはトークン（`scales.motion.duration.base`・ばね standard）にしました。**影響（Web）**: 消えたトーストのカードは退場の動きの間（約 0.4 秒）DOM に残り、`data-state="closed"`・`inert` になります（読み上げ領域の文言はすぐ外れます）。アプリ側のテストで「消した直後にカードが無い」ことを確かめている箇所は、`[data-slot="toast"][data-state="open"]` を数えるか、外れるまで待ってください（レイアウトの無い jsdom ではこれまでどおりすぐ外れます）。カードに `touch-action: pan-x` が付きます。
- **挙動の変更: SwipeRow を速く払って開閉でき、開いた行を掴んでも跳ばないようにした（Web・native）（#975）**: 離した瞬間の速度から止まる位置を予測して開閉を決め、その速度を初速にしたばねで落ち着きます。端を越えて引くと粘ります（Web は開く側のアクションの帯が伸び、native は一番左のアクションの色で隙間を埋めます）。native で開いた行を掴むと閉じた位置へ跳んでいた不具合を直しました。**影響（Web）**: 閉じた行本体の `style.transform` は `translateX(0px)` ではなく空になり、`transition-transform` のクラスは付かなくなりました（動きは requestAnimationFrame のばね）。アクションのボタンは `w-[72px]` から `min-w-[72px] flex-1` になりました（開いた幅は同じ 72px × 個数）。行の位置を `style.transform` で確かめるテストは、着地を待ってから読んでください。
- **機能追加: 触覚の差し込み口 `HapticsProvider` / `configureHaptics` / `useHaptic` / `triggerHaptic`（Web・native 同じ形）（#975）**: expo-haptics・Capacitor Haptics などの関数を渡すと、SwipeRow の開閉・Toast を払って消したとき・Web の `Button` の `haptic` で鳴ります。渡さなければ従来どおり（Web は `navigator.vibrate`、native は何もしない）。DS の依存は増えません。`Button` の `haptic` は `"selection"` / `"success"` / `"error"` を受け取れるようになりました（追加のみ）。接続例は [触覚の差し込み口](https://github.com/ekusiek716/ksk-design-system/blob/main/docs/haptics.md)。
- **機能追加: `Button` / `Chip` に折り返しの口 `wrap`（opt-in・Web。native は `Chip` のみ）（#980）**: ブラウザの文字サイズ設定を上げる（`--Product-Type-Unit` で文字が root に追随させる）と、1 行固定・高さ固定の Button / Chip は長い文言が窓から出て横スクロールになります。`<Button wrap>` / `<Chip wrap>` を付けると、ラベルが折り返し（Button は中央揃え・Chip は左揃え）、高さは内容に合わせて伸び（最低の高さは size ごとの今の高さ。xs / sm の押せる範囲 44px も同じ）、親の幅を超えません。1 行に収まるときは付けても寸法も見た目も同じで、付けない呼び出しの class・見た目は 1 文字も変わりません（`buttonVariants` / `chipVariants` の出力も同じ）。server の `buttonVariants({ wrap: true })` も同じ結果です。icon 系の size・`size="tile"`・`unstyled` では寸法は変わりません。native の `Button` は `minHeight` で伸びる作りで高さ固定が無いため `wrap` は足していません（native の `Chip` は高さ固定だったので同名の `wrap` を足しました）。**利用側の回避を外せます**（DS のこのリリースを取り込んだあと）: className で足していた折り返しの class（例: ぴたDIY `apps/web/src/ui.tsx` の `WRAP_BUTTON_CLASS` = `h-auto min-h-[var(--Control-Height-Md)] max-w-full whitespace-normal py-2 text-center`・`WRAP_BUTTON_SM_CLASS`・`WRAP_CHIP_SM_CLASS` = `h-auto min-h-7 max-w-full whitespace-normal py-1 text-left`）は外して、`wrap`（と必要なら `size`）に置き換えられます。
- **挙動の変更（小さい）: `CollapsibleChipField` が、幅が足りないとき折り返す（Web）（#980）**: 外側を `flex-wrap` にし、チップ群に下限 `min(6rem, 100%)` を持たせ、内部のチップを `wrap` にしました。ラベル（`w-20` 固定）の横にチップ群が 6rem 確保できない幅（文字サイズ設定に追随する rem。例: root 100% でラベル 80px の横に残りが 96px 未満になる幅 = 約 192px 未満、root 200% なら約 384px 未満の枠）では、チップ群が次の行へ回り、長い選択肢名もチップの中で折り返します（従来は窓から出て横スクロール）。幅が足りるときは、ラベルとチップ群は従来どおり 1 行に並び、チップの高さ・寸法も同じです。**利用側の回避を外せます**: 折り返すために className で足していた `[&_[data-slot=collapsible-chip-field]]:flex-wrap`（例: ぴたDIY `apps/web/src/filters.tsx` の `SORT_WRAP_CLASS`）は不要になります。
- **挙動の変更（小さい）: native の `Chip`（`wrap`）と `Button variant="glass"` は、複数行になって背が高くなっても角丸が増えない（#982）**: 文字を大きくする設定で折り返すと、角丸 full（9999）が高さの半分に丸められて背と一緒に大きくなり、チップ全体が円・楕円になる / glass の Button の 2 行目の文字が丸い縁の外へはみ出していました（Web の `wrap` が角丸に上限を付けているのと同じ考え方）。角丸の上限を「1 行のときの高さの半分」（標準の文字サイズで Chip は size ごとに 14 / 16 / 18、glass は `minHeight`（既定 44）か `height` の半分）にしました。1 行の高さは、最低の高さと「文字 1 行（OS の文字サイズ設定 `fontScale` を含む）+ 縦の余白（Chip は 8 + 枠、glass は `containerStyle` の縦 padding）」の大きい方で、文字を大きくした 1 行はピルのままです。標準の文字サイズでは 1 行のとき react-native が角丸を高さの半分に丸めるのと同じ値なので見た目・寸法は変わらず、`wrap` なしの Chip と glass 以外の Button も変わりません。consumer が glass の `containerStyle.borderRadius` に数値を渡したときはそれを優先します。
- **DS 側の検査の変更（利用側の作業なし）（#974 / #976 / #981）**: 契約の props 欄と型の照合（`lint:contract-props`）を `npm run check` で `--strict` にし、契約にあるが型に無い名前（stale）が 1 件でもあれば失敗します。渡し方を誤ると壊れる props 80 件を `contracts/components.json` に足しました（#974）。見本に当たる検証用 story 37 件を Storybook に再び表示し、ErrorBoundary の story を足しました（#976）。実機確認アプリ `examples/native-device-review` に Chip の `wrap`・ガラスの面の欄と起動引数を足しました（#981。`-debugSheet 1` は #983 / #984）。部品のコードは変わりません。

## v2.24.0 の導入注意

以下はv2.24.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **型の修正: `moduleResolution` が `node16` / `nodenext` の利用者でも型が解決されるようにした（#860 / #868）**: 配布する `.d.ts` の相対 import に拡張子（`.js` / `/index.js`）を付けました。`node16` / `nodenext` の利用者で、名前付き export が `any` に落ちる・`ksk-design-system/native/ui` の `export *` が欠ける問題が直ります。`bundler` 解決の利用者は変わりません。**影響**: これまで `any` だった箇所に型が付くため、不正な `variant` を渡していた等の型エラーが新しく出ることがあります。
- **見た目の変更: ダークの状態色（情報・成功・警告・エラー）の地を半透明にした（#951）**: ダークの `Surface-Info` / `Surface-Success` / `Surface-Warning` / `Surface-Caution` を、不透明の 900 系（Caution は `#2d1414`）から各色の Primitive-400 の 14% に変えました（`-Subtle` は 400 の 20% のまま）。ダークの `Text-Caution` は Red-400 → Red-300 です。ライトは変わりません。写真やページの上に浮く面（Web の Toast・ProductCard のタグ、native の Toast・ProductCard のバッジ、LINE ログインの hover）は DS 側で `Surface-Primary` を下に敷いています。**利用側で状態色の地を写真や色の付いた面の上に直接置いている箇所は、ダークで下が透けるので `Surface-Primary` を下に敷いてください**（DESIGN.md に記載）。
- **見た目の変更: 入力欄の自動入力の背景とスマホ幅の文字の下限（#952）**: Input / Textarea で、ブラウザの自動入力（パスワード・住所など）の水色・黄色の背景を出さず地色（`Surface-Primary`）のままにします（フォーカスリングは消しません）。スマホ幅では `--Product-Type-Scale` を 1 未満にしていても入力欄の文字を 16px 未満にしません（iOS がフォーカス時に画面を拡大するのを防ぐ）。`text-*` で入力欄の文字を小さくしていても、スマホ幅ではこの下限が勝ちます。
- **挙動の変更: SearchPanel の入力欄の Enter で検索する・MultiSelect の絞り込みが表記ゆれに当たる（#952）**: SearchPanel の 1 行の入力欄で Enter を押すと `onSearch` を呼びます（既定 `submitOnEnter={true}`。日本語変換の確定・`preventDefault()` 済み・修飾キー付き・候補を開いている入力欄の Enter は除く）。**入力欄の `onKeyDown` や `<form onSubmit>` で Enter に検索を割り当てている画面は二重に検索するので、そちらを外すか `submitOnEnter={false}` にしてください。** MultiSelect の絞り込みは Combobox と同じ照合（全角半角・ひらがな/カタカナ・ヶ/ケ/が）になりました。
- **見た目の変更: CheckboxGroup / RadioGroup のエラーの枠・Alert のアイコンの縦位置（#953）**: グループがエラーのとき、未選択の選択肢の枠を `Border-Caution` にします（フォーカス中はフォーカスの輪郭を優先）。RadioGroup に `invalid` を追加しました（`aria-invalid` でも同じ。`FormControl` で包むと自動で効く）。Alert（prop ベース）のアイコンを 1 行目の文字と縦中央にそろえました（1.5〜2.5px 動きます）。強制カラー（Windows ハイコントラスト）では `outline-none` の要素でもフォーカスの輪郭が出ます。
- **DOM・見た目の変更: DataTable に端の影の外枠が入った・ImageUploader の削除ボタン（#958）**: DataTable は横スクロールで隠れた列がある側の端にだけ影を出すため、スクロール要素（`data-slot="data-table"`）の外に外枠（`data-slot="data-table-frame"`）が入りました。`className` / `ref` / その他の props は従来どおり内側のスクロール要素に付きます。**親の中での配置（`flex-1` / `self-*` / `order-*` / `col-span-*` / `hidden md:block` など）を `className` に書いていた箇所は、新しい `frameClassName` へ移してください**（縦スクロールの `max-h-*` / `overflow-y-auto` は `className` のまま）。ImageUploader は hover できない端末（タッチ）で削除ボタンを常に出します（44px・暗幕なし）。
- **表示の変更: CountdownTimer / CountdownHero の最初の描画は「--」（#958）**: サーバーとブラウザで時刻がずれて hydration が食い違うのを避けるため、最初の描画は「--」で、マウント後に残り時間を出します。利用側の対処は要りません。SSR の HTML や、effect を流さないテストで残り時間の文字を探していた箇所は、マウント後の表示で確かめてください。
- **既知の例外: 日付部品の hydration（#956 / #958）**: サーバー（UTC など）とブラウザ（Asia/Tokyo など）で時刻帯が違うと、次の既定の使い方は hydration が食い違います（DS の検査 `npm run test:consumer:web` に期限付きで登録）。DatePicker / DateTimePicker に絶対時刻の Date オブジェクト（`new Date(iso)`）を渡す → 壁時計の値から作る（`new Date(y, m, d, h, mi)`）か、DateField の `YYYY-MM-DD` 文字列を使う。Calendar・MonthCalendar・AgendaList で `today`（Calendar は `defaultMonth` も）を渡さない → サーバーで決めた日付を渡してください。
- **書き方の共通化: 押せる範囲を広げる共通クラス `ksk-tap-target` / `ksk-tap-target-y`（#959）**: 見た目は小さいまま透明な `::before` で押せる範囲だけ 44px にする書き方を、Button・Chip・pill・Dialog / DetailSheet の閉じるボタン・KebabMenu で共通クラスに置き換えました。見た目と押せる範囲は変わりません（旧の書き方との前後比較をブラウザのテストで固定）。`@layer components` に置くので、利用側の `before:*` / `absolute` は従来どおり勝ちます。preset を使わず tokens / product-theme 等を個別に読む構成でも product-theme から届きます。利用側の部品でも同じクラスを使えます。
- **追加: native の動きの時間・イージングと重なり順のトークン（#964）**: Web の `motion.css` / `z-index.css` を正本に、`scales.motion`（duration の ms・easing の 4 つ組）と `scales.zIndex` を native に出しました。native の MediaActionCluster の重なり順と絵文字のバウンスの時間をこれに置き換えています（値は変わりません）。
- **見た目・動きの変更: 押したときの反応をそろえた（Web・native、#970）**: 押下の縮み率・時間・曲線をトークン（`--Motion-Press-Scale-{Strong,Medium,Weak}` = 0.94 / 0.97 / 0.98、`--Motion-Duration-Press` = 100ms、`--Motion-Easing-Press`）にし、共通クラス `ksk-press-strong`（アイコンだけ・小さな丸ボタン）/ `ksk-press-medium`（ボタン・チップ・タイル・ガラスのボタン）/ `ksk-press-weak`（カード・バナー・統計カードなど大きい面）にそろえました。部品ごとにばらばらだった縮み率（0.96 / 0.98 など）と時間が変わり、ガラスのボタンの Slow + Bounce（行き過ぎて戻る）はやめました。動きを減らす設定では縮みません。native の Button（raised 以外）・IconButton・Card・MediaActionCluster も `scales.motion.pressScale` の同じ値で沈みます。Popover・Select・DropdownMenu・Tooltip・HoverCard の開く拡大の起点を、中心からトリガーに近い側に変えました。**利用側の作業**: `active:scale-95` のような押下の縮みの直書きは新しい lint P056（warning）が指摘するので、共通クラスへ置き換えてください（やむを得ない行は同じ行に `ksk-press-exception`）。共通クラスと同じ要素に Tailwind の `transition-*` / `duration-*` を重ねると縮みが即時になるので付けないでください。
- **追加: ばね・指の速度・着地の予測・端の抵抗の土台とばねのトークン（#969）**: `createSpringAnimator` / `stepSpring` / `springPresets` / `springToPhysics` / `isSpringAtRest` / `createVelocityTracker` / `projectMomentum` / `projectPosition` / `pickSnapPoint` / `decelerationRates` / `rubberBand` / `rubberBandClamp` / `RUBBER_BAND_CONSTANT` を `ksk-design-system` と `ksk-design-system/native/ui` から公開し、CSS 変数 `--Motion-Spring-{Standard,Momentum}-*` と `--Motion-Duration-Crossfade`、native の `scales.motion.spring` を追加しました。部品の見た目・動きは変わりません。使い方は `docs/motion-feel.md`。
- **追加: DocumentPage の `landmark`（#943）**: `landmark="none"` で外枠を `div` にし、自前の `<main>` を持つシェル（MarketingShell・AppShell・AdminShell・MobileAppShell など）の中で `main` が入れ子にならないようにできます。既定は従来どおり `"main"` です。
- **読み上げ・操作の変更: AppHeader の nav（#936 / #937 / #938 / #939）**: 現在地の項目に `aria-current="page"` が付き、`onClick` だけの項目もキーボードで押せます。AppHeader・Footer の render スロットに `aria-current`・`data-active`・`onClick` が渡ります。AppHeader 自身が `@container` なので、利用側で `@container` の div で包む必要はありません（包むと sticky が効かなくなります。以前の JSDoc の案内が誤りでした）。
- **lint の変更（`ksk-ds lint`）: P055 の追加と誤検知の修正（#946〜#950 / #961）**: DS にも利用側にも定義が無い CSS 変数の参照（`var()` や Tailwind の `bg-()` 記法）を P055（warning）で指摘します（`--tw-*` / `--radix-*` は対象外）。P053・P032・P008・P029・P012 の誤検知を直したので、これらの理由付きの lint 回避が要らなくなる箇所があります。導入を診断する `npx ksk-ds doctor`（版の組み合わせ・CSS の読み込み順・html の font-size・@layer など）を追加しました。
- **小さな挙動の変更（不具合修正。導入時の作業は不要）**: Tooltip が外側の `TooltipProvider` の表示の遅延に従い、遅延を設定したアプリではホバーしてすぐには出なくなります（#897）。`href` 付きの Chip、押せる行の SettingsListRow で、これまで捨てられていた `onClick` / `aria-*` / `data-*` / `ref` などが効きます（#876 / #906）。Web の ImageCarousel の自動送りは、ホバー中・フォーカス中・動きを減らす設定で止まります（#900）。中央表示の Dialog は中身が多いと画面内でスクロールし、末尾の操作に届きます（#880）。SocialLoginButton・ChartControls・ErrorState の再試行・Toast のボタンは、フォームの中に置いても押してフォームを送信しません（#905 / #915 / #923）。
- **DS 側の検査の追加（利用側の作業なし）**: props の名前の揺れの検査（`contracts/prop-vocabulary.json`、#960）、契約の props 欄と型の照合（`npm run lint:contract-props`。既定は警告のみで、`--strict` は古い記載が 1 件でもあれば失敗、#966）、読みやすさの保証の台帳（`contracts/a11y-guarantees.json`。MCP の `get_contract` でも配信、#961 / #962 / #965）、`npx ksk-ds init` のテンプレートに「DS の問題か利用側の問題かの切り分け」（#966）、RELEASE.md に破壊的変更の定義と非推奨の猶予（#955）。
- **機能追加: Chip / ChipSelector / FilterChip で選択中の見た目を選べるようにした（#858）**: `selectedAppearance?: "primary" | "subtle"` を追加（web・native とも）。既定は `"primary"` で、これまでどおり Brand 色の塗り + 白文字なので、渡さない既存の画面は変わりません。`"subtle"` は `Button variant="secondary-switch"`（native は `Button variant="secondary"`）と同じ淡いブランド面 + ブランド文字 + 枠で、primary ボタンと同じ画面に並ぶ絞り込みでも ctaHierarchy（目立つ塗りは主な操作 1 つだけ）を守れます。`className` の `!` 付き上書きや、`Button` を並べた独自のトグル（P033 の例外）で選択中の色を戻している箇所は、この prop に置き換えられます。Web で `subtle` を使うと、`ChipSelector`（単一選択）と `FilterChip` は選択・未選択とも outline の枠を持ち、`Chip` を直接使うときも未選択のうちから透明の枠を持つので、切り替えで幅が動きません（複数選択の `ChipSelector` は選択中だけ × が付くので幅が変わります。native は従来どおり選択中だけ枠 1px が付きます）。この変更だけでは `SubNav variant="chip"` の選択中の塗りは変わりません。
- **機能追加: native の `ThemeProvider` にブランド色（10 段）を渡せるようにした（#866）**: `brandRamp`（50〜900）、ダーク用の `brandRampDark`、解決済みテーマを渡す `customTheme`、それを作る `createBrandTheme(ramp, { base, brandDark })` を `ksk-design-system/native/ui` に追加しました。Brand から決まるライト・ダーク各 15 項目（`surface.accent-primary*`・`text/object/border.accent-primary`・`brand.*`・`hover/active.*-button`・`focus.high-emphasis`）だけを PC 版の `semantic.css` と同じ対応で差し替えます。`initialName` / `initialMode` の動きと、新しい props を渡さない既存の呼び出しは変わらないので、導入時の作業は不要です。アプリ側で `themes` に独自テーマを書き足していた回避（`themes.xxx = …`）は、リリース後に `brandRamp`（必要なら `brandRampDark`）へ置き換えて外せます。
- **機能追加: `typo-*` の文字をブラウザの文字サイズ設定に連動させる口を足した（#870）**: 公開変数 `--Product-Type-Unit`（既定 `1px`）を追加し、`typo-*` の font-size を `calc(<数> * var(--Product-Type-Unit, 1px) * var(--Product-Type-Scale, 1))` に書き換えました。既定のままなら計算値は従来と 1px も変わらないので、導入時の作業は不要です。ブラウザの「フォントサイズ」設定（root の font-size）で文字だけを大きくした利用者に文字を追随させたいアプリは、preset の後の CSS に `:root { --Product-Type-Unit: 0.0625rem; }` の 1 行を足します（root 16px では見た目が変わらず、root 200% で `typo-*` が 2 倍になります。行の高さ・字間・rem の余白・Control / Field の高さも同じ比率で伸びます）。html の font-size を `62.5%` 等に上書きしているアプリでは文字が縮むので有効にしないでください。React Native は対象外です（`Text` の `allowFontScaling` で OS の文字サイズ設定に元々追随しています）。
- **読み上げの変更: PresenceIndicator がオンライン / オフラインを読み上げるようにした（Web・native）**: これまでは状態をドットの色だけで示していました。`statusText` を渡していないときは、読み上げ名が「名前」から「名前: オンライン」/「名前: オフライン」に変わります（`online` の値に従う）。`statusText` を渡しているときは従来どおり「名前: 補足」で、文言は変わりません。Web の文言は KskLabels の新しいキー `presenceOnline` / `presenceOffline`（ja: オンライン / オフライン、en: Online / Offline。`KskLabels` では optional）で、`KskLabelsProvider` で差し替えられます。native は日本語の既定で、ほかの言語にするときは `statusText` で渡します。見た目（ドットの色・表示している文字）は変わりません。型 `ResolvedKskLabels` で自前の辞書を作っている場合は必須キーが 2 個増えます。アプリ側のテストで `getByRole("status", { name: "田中" })` のように名前の完全一致で探している箇所は、`statusText` を渡していないと外れるので、`name: "田中: オンライン"` か `name: /^田中/` にします。
- **読み上げの変更: Alert の成功・お知らせが読み上げを割り込ませなくなった（Web）**: これまで Alert は種類に関係なく `role="alert"`（今の読み上げを止めて割り込む）でした。既定を variant から決めます: `error` / `warning` / `inline-caution` / `inline-warning` は従来どおり `role="alert"`、`success` / `info` / `inline-info`（`variant` 未指定の info も）は `role="status"`（今の読み上げが終わってから伝える）に変わります。見た目・DOM の構造は変わりません。`live?: "assertive" | "polite" | "off"` を追加し（prop ベース・`AlertTitle` / `AlertDescription` を並べる書き方・inline のどれでも同じように効く。Banner の `live` と同じ語彙）、`live="assertive"` で成功・お知らせも割り込ませられ、`live="off"` で role を外せます。`role` を明示した呼び出しはそのまま優先されます。**影響**: 保存完了などを Alert で出し、読み上げ（スクリーンリーダー）やテストで `getByRole("alert")` を使っていた画面では、成功・お知らせの Alert が `status` になります。テストは `getByRole("status")` に直すか、割り込みが必要な通知に `live="assertive"` を付けてください。
- **機能追加（強制カラー）: Windows ハイコントラスト（forced-colors）で Switch のオン・Pagination の現在のページ・ProgressSteps の進み具合が分かるようにした（Web）**: 強制カラーでは背景色・枠色がシステム色に置き換わり、色だけで示していた状態が消えていました（実測: Switch はオンとオフが同じ見た目、Pagination は現在のページと他のページが同じ見た目、ProgressSteps は連結線が消え完了の丸の面も消えていた）。Switch のオンの溝を Highlight、つまみをオンは HighlightText・オフは CanvasText に、Pagination の現在のページを Highlight / HighlightText に、ProgressSteps の完了を Highlight の塗り・現在を Highlight の太い枠・これからを GrayText の細い枠・連結線を Highlight / GrayText にしました。通常表示は変わりません（`@media (forced-colors: active)` のときだけ）。Checkbox・RadioGroup（✓・● の有無で示す）と Breadcrumb（現在地は文字色と太さが違う）は実測で見分けられたため変更していません。
- **機能追加: Chip を × で消した後、フォーカスを次の Chip へ移す（Web）**: × にフォーカスがある状態で Chip が消えると、フォーカスが画面の先頭（body）へ落ちて、キーボード・スクリーンリーダーの利用者が現在地を失っていました。消えた後にフォーカスが失われていたら、同じ Chip が残るならその本体 → 次の Chip → 前の Chip（無効の Chip は飛ばす）→ 新しい prop `removeFocusFallback`（入力欄の ref、または要素を返す関数。最後の 1 個を消したとき用）へ移します。`onRemove` の中で自分でフォーカスを移している画面、マウスで押して × にフォーカスが無い場合、消費側が消さなかった場合は何もしません。同じ並びの Chip は親要素の中から探すので、Chip を並べる親には他の Chip を混ぜないでください（`<ul><li>` で 1 個ずつ包む並びは 1 段上まで見ます）。native の Chip は対象外です。
- **使い方の決まり: `target="_blank"` のリンクに「（新しいタブで開きます）」を付ける（`contracts/rules.json` の A013）**: DS にリンク専用の部品は無いため、部品の変更はありません。href を持つ部品（Button asChild・BreadcrumbLink・Chip href など）で新しいタブを開くときは、リンク内に `<span className="sr-only">（新しいタブで開きます）</span>` を足してください。
- **機能追加: ブラウザの戻るで「処理中」が固まらないフック `useBfcacheRestore`（Web）**: 決済画面など外のページへ移るボタンは、移る直前に `loading` にする。その後ブラウザの戻るで帰ると、ページが bfcache から JS の状態ごと復元され、ボタンが処理中のまま固まっていました。`useBfcacheRestore(() => setLeaving(false))` を足しました。`pageshow` の `persisted`（bfcache からの復元）のときだけ呼び、通常の表示（読み込み・リロード）では呼びません。インラインの関数を渡しても購読は張り直しません。使い方（外へ移るボタンのレシピ）は Button の JSDoc に書いています。既存の画面は変わりません。
- **機能追加: 未保存の変更がある画面からの離脱確認のフック `useUnsavedChangesGuard`（Web）**: 再読み込み・タブを閉じる・ブラウザの戻る・アプリ内リンクで、入力が消えるのを止める仕組みがありませんでした。`useUnsavedChangesGuard({ dirty })` は、`dirty` の間だけ `beforeunload` を張ります。ブラウザの戻る・アプリ内リンクはルーターごとに止め方が違うので、利用側が遷移を検知して `guard.requestLeave(proceed, cancel)` を呼びます（変更が無ければ `proceed` をすぐ呼ぶ）。確認中は `<ConfirmDialog {...guard.dialogProps} />` が「変更を破棄して移動 / 編集を続ける」を出します。文言は `KskLabelsProvider` の新しいキー `unsavedChangesTitle` / `unsavedChangesDescription` / `unsavedChangesLeave` / `unsavedChangesStay`（ja・en）です。React Router・Next.js のつなぎ方の例は `docs/unsaved-changes-guard.md`。既存の画面は変わりません。
- **機能追加: マウスのドラッグで横へ送る `useDragScroll` と `DataTable` の `dragScroll`（Web・opt-in・既定オフ）**: 幅をはみ出す表をマウスで送るには、スクロールバーかシフト＋ホイールしかありませんでした。`<DataTable dragScroll />`（または `useDragScroll(node)` を自前のスクロール要素に）で、ドラッグ送りが使えます。マウスだけ（タッチは端末のスクロールに任せる）/ 5px 未満の動きはクリック / ドラッグ直後の 1 回のクリックだけ無効（次の押下で必ず戻す）/ 入力欄・ボタン・リンクの上では始めない（個別に外すなら `data-no-drag-scroll`）/ portal 経由のイベントは無視。ドラッグ中の要素には `data-dragging="true"` が付きます。渡さない既存の表は変わりません。
- **不具合修正: QuantitySelector の最大・最小、SimplePagination の先頭・末尾でフォーカスが落ちないようにした（Web、#963）**: これまで端に着くと押していたボタンが native `disabled` になり、キーボードで押し続けた利用者のフォーカスが画面の先頭（body）へ落ちていました。端では `aria-disabled="true"` にして、押しても値・ページを変えません（フォーカスは残ります）。見た目は従来と同じ（半透明・ホバーなし）。`QuantitySelector` の `disabled` prop 全体の無効は native `disabled` のままです。端のボタンを `button:disabled` で選んで装飾していた consumer は、`[aria-disabled="true"]` も対象にしてください。
- **機能追加: 行を追加・削除できるリストのフォーカスと読み上げのフック `useDynamicListFocus`（Web）**: 入力行を消すと、× にフォーカスがあったまま行が DOM から外れてフォーカスが画面の先頭（body）へ落ち、何が消えたのかも伝わっていませんでした。`useDynamicListFocus({ keys, fallback })` を足しました。行の `<li>` に `ref={list.itemRef(id)}` を付け、追加・削除の state 更新と同じイベントハンドラの中で `list.focusAfterAdd(id)` / `list.focusAfterRemove(id, name)` を呼び、読み上げ用に `<div {...list.statusProps} />`（画面には出ない `sr-only`・常に描画する）を置きます。追加すると新しい行の最初の入力欄へ、削除すると直前の行 → `fallback`（追加ボタンの ref など）→ 直後の行へフォーカスを移し、「「○○」を削除しました」を読み上げます（非同期で消すときは、行が実際に消えてから）（文言は `KskLabelsProvider` の新しいキー `listItemRemoved` / `listItemRemovedUnnamed`。`KskLabels` では optional）。フォーカスが削除する行の外にあるときは動かしません。既存の部品の動きは変わらないので、導入時の作業は不要です。型 `ResolvedKskLabels` で自前の辞書を作っている場合は必須キーが 2 個増えます。
- **機能追加: Accordion に `invalid`（Web）**: 閉じたままの項目の中の入力がエラーになっても、送信して初めて気付けませんでした。`AccordionItem`（または `AccordionTrigger`）に `invalid` を渡すと、見出しに警告の印（Danger・`--Object-Caution`）と読み上げ用の「エラーあり」を出します。フォームの仕組みには依存しないので、react-hook-form の `errors` などから呼び出し側が真偽を渡します。項目を自動で開くことはしません。文言は `KskLabelsProvider` の新しいキー `accordionInvalid`（`AccordionTrigger` の `invalidLabel` でも差し替え。`KskLabels` では optional）。`invalid` を渡さない既存の呼び出しは、DOM・見た目とも変わりません。
- **機能追加: MenuDrawer に `closeAbove`（Web）**: 開いたまま画面を回したりウィンドウを広げたりすると、メニューのボタンが消えてもドロワーが開いたまま残り、見えないのに背景のスクロールとフォーカスを塞ぎ続けることがありました。`closeAbove="md"`（`"sm" | "md" | "lg" | "xl"` か px の数値）を渡すと、開いたままその幅以上になった時点で `onClose` を呼びます（開いた時点で既にその幅以上なら即閉じるので、PC 幅でも使うドロワーには付けないでください）。省略時は従来どおり幅を見ないので、既存の呼び出しは変わりません。
- **機能追加: FileUpload に `imageDimensions`・画像の寸法を検査する部品（Web）**: `accept` と `maxSize` だけで、小さすぎる・縦横比の違う画像を選んだ直後に弾けませんでした。`imageDimensions={{ minWidth, minHeight, aspectRatio: "16:9", aspectTolerance }}`（縦横比の許容誤差は既定 ±2%）を渡すと、選んだ直後に検査して、合わない画像は 1 枚も受け付けずにエラーを出します（画像として読めないファイルは専用の文言）。検査中は drop zone が `aria-busy` になり、画面に出ない `role="status"` で「画像を確認しています」を読み上げ、次の選択・アンマウント・受け付ける条件（`maxSize` / `maxFiles` / `multiple` / `disabled` / 寸法の規則）の変更で検査を中断し、検査のために作った objectURL は必ず解放します。文言は `KskLabelsProvider` の新しいキー `fileUploadImageUnreadable` / `fileUploadImageMinWidth` / `fileUploadImageMinHeight` / `fileUploadImageAspectRatio` / `fileUploadImageItemError`（複数選択のとき名前を添える）/ `fileUploadImageChecking`（`imageDimensionsLabel` でもエラー文は差し替え。`KskLabels` では optional）。検査の部分は `checkImageDimensions(file, rule, { signal })` / `readImageDimensions` / `validateImageDimensions` / `isAbortError` として、ほかの画像選択の部品からも使えます。`imageDimensions` を渡さない既存の呼び出しは同期のまま変わりません。
- **使い方の決まり: 入力欄が消えて「送信しました」の画面に切り替わるときは、見出しへフォーカスを移す（`contracts/rules.json` の A015）**: 部品の変更はありません。送信後・ステップの切り替え後に、押したボタンが DOM から消えてフォーカスが画面の先頭へ落ちないよう、新しい画面の見出し（`tabIndex={-1}`）へ切り替えた直後に 1 回だけ `focus()` してください。
- **挙動の変更: ResponsiveDialog は開いている間、形（Dialog / Sheet）を変えなくなった（Web・native）**: これまでは開いたまま画面を回す・iPad の Split View・ブラウザの幅の変更で境界をまたぐと、その場で Dialog と下からのシートが入れ替わり、中身が作り直されて制御していない入力欄の入力・スクロール位置が消えていました（Web で `open` を渡さない開き方では、入れ替わりでダイアログが閉じていました）。今後は開いた時点の形のまま見せ、閉じている間だけ幅に追従し、次に開いたときにその時点の幅で選び直します。SSR では hydration の直後に本当の幅で選び直してから固定します。開いたまま幅が変わり、そのまま閉じたときは、閉じた瞬間に今の幅の形へ切り替わるので退場のアニメーションは出ません。導入時の作業は不要です。**影響**: 開いたまま幅を変えて形が切り替わることを確かめていたテストは、閉じて開き直してから確かめてください。
- **読み上げの変更: Toast の読み上げを常設の読み上げ領域から行うようにした（Web）**: これまでは通知の入れ物が `aria-live="polite"` で、その中の caution（エラー）の通知だけが `role="alert"` を持つ入れ子で、二重に読まれることがありました。通知が出る前から画面に出ない polite / assertive の空の領域（`[data-slot="toast-live-polite"]` / `[data-slot="toast-live-assertive"]`）を置き、通知の文言（title・description・action の文言）をそこへ足します。caution だけ assertive（割り込む）、ほかは polite です。見た目のカードと入れ物（`role="region"` の「通知」）には `role` / `aria-live` を付けません。caution は割り込むので、読み上げの順は表示の順と一致しないことがあります。見た目は変わりません。**影響**: アプリ側のテストで `getByRole("alert")` により caution の Toast を探している箇所は外れます。また文言が読み上げ領域にも入るため、`getByText("保存しました")` は 2 件見つかって失敗します。見た目のカードは `within(screen.getByRole("region", { name: "通知" })).getByText(...)` か `getByText("保存しました", { selector: '[data-slot="toast"] p' })` で探し、読み上げを確かめるテストは読み上げ領域の中身を見てください。

## v2.23.0 の導入注意

以下はv2.23.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **見た目の変更: ダークの情報・警告・淡いブランド面の上の文字を一段明るくした（#830）**: ダークで `Text-Info`（Blue-400 → 300）・`Text-Warning`（Orange-400 → 300）・`Text-Accent-Primary`（Brand-400 → 300）を変え、Banner / Toast / Tag / StatusActionBadge の info・warning、Badge subtle・Chip accent・SidebarNav の選択行などの文字が WCAG AA 4.5:1 以上になりました（旧 4.0〜4.07:1）。ライトの値と、ダークの `Brand-Primary`（塗り）は変えていません。淡いブランド面（`Brand-Ultra-Light` / `Surface-Accent-Primary-Light`）の上の文字は `Text-Accent-Primary` を使ってください（`Brand-Primary` はダークで 4.07:1 になります）。生成トークン（`src/tokens/native/`）も同じ値です。導入時の作業は不要です。
- **挙動の変更: Combobox の絞り込み・キーボード操作・読み上げ名（#783）**: 候補ごとの別名 `options[].keywords` と絞り込みの差し替え `filter` を追加し、既定の絞り込みは表記ゆれ（全角半角・ひらがな/カタカナ・漢字に挟まれた ヶ/ケ/が）でも当たるようになりました。検索欄で ArrowDown / ArrowUp と Enter で選べます。**トリガーの読み上げ名に選択中の値が入るようになり、`triggerLabel` は aria-label の置き換えではなく読み上げの補足になりました**（例: 「駅を選ぶ 渋谷」）。`triggerLabel` に選択値を足していた回避は外してください。Native の Combobox には `keywords` / `filter` は未移植です。
- **不具合修正: native の Toast が Sheet / Dialog の下に隠れていた（#820）**: DS の Sheet / Dialog / Popover などを開いている間は、その中に置いた出口（`ToastOutlet`）へ通知を描くようにしました。普段の画面の挙動は変わりません。**自前の RN `<Modal>` の上に通知を出したい画面は、その Modal の中身の最後に `<ToastOutlet active={open} />` を置いてください**。出口を使わず常に Provider 直下に描くなら `<ToastProvider presentation="inline">`。
- **不具合修正: `toast()` が `<Toaster>` のある画面でも body 直下に置き場を作っていた（#771）**: `<Toaster>` がマウントされている間は body に何も作らず、`<Toaster>` が無いときの仮の置き場もトーストが 0 件になれば片付けます。Shadow DOM の consumer でホストページに無装飾の通知・空の通知領域が残る問題が直ります。導入時の作業は不要です。

- **不具合修正（操作の変化）: DataTable の行クリックとセルのキーボード操作（#793 / #814）**: rows/columns API と `DataTableRow` の `onRowClick` が、セル内の Select の選択肢（Enter・タップ）、DatePicker などの Portal 先の操作、編集できるセル（`editCell` または `edit.trigger` が `manual` 以外の列。`createDataTableDateColumn` / `createDataTableChipColumn` / `createDataTableSelectColumn` を含む）のクリックでは**呼ばれなくなりました**。表示専用の `cell` 列と行の余白では従来どおり呼ばれます。編集できるセルの `td` は Tab 順に入り（`tabIndex=0`、フォーカスリング付き）、Enter で編集を始め、確定・Escape の後は同じ `td` にフォーカスが戻ります。セル内の `<button>` / `<a href>` は Enter で押せるようになりました。**`editCell` も `edit` も指定していない `cell` 列は、ダブルクリック・Enter で `isEditing` が true にならなくなりました**（これまでも既定の doubleClick で編集状態だけが変わっていた。`cell` の中で `isEditing` を見て編集 UI を出している列は、`edit: { trigger: "doubleClick" }` を明示してください）。編集できるセルを押して行の詳細を開く挙動に頼っていた画面は、行の余白・表示専用の列から開くか、`edit.trigger: "manual"` にしてセル内のボタンから `startEdit` を呼んでください。
- **見た目の変更: Select の一覧の高さが画面の使える高さまでに縮む（#826）**: `SelectContent`（既定の `position="popper"`）の高さの上限を、固定の 384px から「384px と画面の使える高さの小さいほう」にしました。広い画面の見た目は変わりません。横向きのスマホや画面中ほどの Select では一覧が低くなり、中でスクロールして全項目に届きます。`position="item-aligned"` は従来どおりです。導入時の作業は不要です。
- **見た目の変更: `OrderSummary` の `fixed` で、下余白に safe-area を足した（#832）**: 画面下に固定したとき、中身の下余白を `StickyActionBar` と同じ `max(0.75rem, env(safe-area-inset-bottom))` にしました。`viewport-fit=cover` の iPhone では注文ボタンがホームインジケータより上に出ます。inline（`fixed` なし）は変わりません。**`className` で下余白を足して safe-area を自前で避けていた場合は二重になるので外してください**。
- **挙動の変更: DatePicker / DateField / DateTimePicker で、選択中の日をもう一度押しても値が消えなくなった（#803）**: これまではカレンダーで塗られている日を押すと選択が外れ、`onChange(undefined)`（DateField は `onChange("")`、DateTimePicker は日付と時刻がまとめて消える）が呼ばれていました。今後は `onChange` を呼ばずにポップオーバーを閉じるだけです。表のセル編集の `DataTableDateCell` も同じです。値を消す手段が要る画面（任意項目など）は、新しい `clearable` を付けるとトリガーの右側にクリアボタンが出ます（読み上げ名は `clearLabel`、既定は KskLabelsProvider の `datePickerClear`＝「日付をクリア」）。**再押下を空にする操作として使っていた画面は `clearable` を付けてください**。DataTable の日付セル（`DataTableDateCell` と `createDataTableDateColumn`）も同じ挙動になるので、任意の日付を消せるセル・列には同じく `clearable` を付けてください。DateRangePicker は従来から再押下で範囲を外さないので変わりません。
- **不具合修正: MonthCalendar（`view="week"`）で日を選んだ後も、外から `month` を変えると週の帯が新しい月の中へ移る（#806）**: これまでは選択日があると、前後の月ボタンを押しても帯が選んだ週に固まり、見出しの月と日付が食い違っていました。新しい月の中の選択日 → 今日 → 1 日の週へ移ります。選択日そのものは変えません。導入時の作業は不要です。

## v2.22.0 の導入注意

以下はv2.22.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **見た目の変更: フォーカスリングを不透明なブランド色にした（WCAG 1.4.11 対応）**: 旧実装はフォーカスリングが全テーマで非テキストコントラスト 3:1 を割っていました（ライトで白の上 1.34〜1.67:1、ダークで Gray-900 の上 2.43〜3.44:1）。トークン `--Focus-High-Emphasis` をライトは Brand-400 から Brand-600 に変え（ダークは Brand-400 のまま）、DS 内部のリングの `/50`（半透明）をすべて外しました。不透明なら Surface-Primary の上でライト 5.0〜7.1:1・ダーク 6.0〜10.2:1 です。あわせて、リングが面と同色になる塗りつぶし（Button の default / destructive / info / warning / success / accent、Checkbox・Switch・RadioGroup・選択中の Chip・FilterPill・Calendar の選択日）には、面から 2px 離す `focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--Surface-Primary)]` を足しました。リングの太さは変えていません。**導入時の作業は不要ですが、フォーカス表示の見た目が変わります**（ライトはリングが濃く、塗りのボタンはリングとの間に白いすき間が入ります）。`--Focus-High-Emphasis` を product theme で上書きしている consumer は、新しい割当（ライト 600 / ダーク 400）でも 3:1 を満たすか確認してください。consumer が自前のクラスに `ring-[var(--Focus-High-Emphasis)]/50` と書いている箇所は、新しい lint ルール **P054**（警告）が検出します。`/数字` を外してください（`npx ksk-ds lint src` で一覧できます）。`ksk-ds theme` のフォーカス検査も、ライト Brand-600 / 白・ダーク Brand-400 / Gray-900 の 3:1 を必須（error）にしました。トークン・生成物（`tokens.json` / `src/tokens/native/` / `contracts/token-hex-cache.json`）も同じ値になります。
- **見た目の変更（フォーカスリングの追加対応）**: エラー中（`aria-invalid`）の入力欄（Input / Textarea / Select / DatePicker / TimePicker / Combobox / MultiSelect）にフォーカスすると、これまでの薄い赤（20%、白の上 1.37:1）ではなく不透明な Caution-Base のリング（ライト 4.83:1 / ダーク 6.40:1）になります。Slider のつまみと CheckboxCard のフォーカスも不透明な Focus リングに変わりました（CheckboxCard・Slider は Surface-Primary のすき間つき）。`Button` の `variant="inverse"` / `"ghost-inverse"` は暗い面に置く前提で、フォーカスリングが Focus-High-Emphasis から `Object-on-Inverse`（SidebarNav inverse と同じ。対 Surface-Inverse 17.72:1）に変わります。明るい面や写真の上に置いている場合は、リングの見え方を確認してください。lint P054 は shadcn 既定の `ring-ring/50`・`ring-sidebar-ring/50`、v4 省略記法 `ring-(--Focus-High-Emphasis)/50`、フォールバック付き `ring-[var(--Focus-High-Emphasis,#…)]/50` も警告します。
- **不具合修正（見た目の変更）: ガラス素材（`.glass` 系）の操作子にフォーカスリングが出ていなかった**: `.glass` / `.glass-subtle` / `.glass-medium` / `.glass-strong` / `.glass-dark` / `.glass-clear` / `.glass-accent` は非レイヤー CSS で `box-shadow` を宣言しているため、レイヤー内の Tailwind `focus-visible:ring-*`（box-shadow で描く）に勝ち、`Button` の `glass` / `glass-inverse` / `glass-accent`（`NavigationBar` の glass・`MobileFloatingActionButton` の glass・`BottomTabBar` の中央アクションを含む）はキーボードフォーカスしても枠が一切出ていませんでした（実ブラウザで computed の box-shadow を取って確認）。glass.css が、操作子（`button` / `a` / `[role=button|tab|link]` / `summary`）が `:focus-visible` のときだけ **二重リング（内側 2px 白 + 外側 2px Gray-900。写真・ブラー面の上でも溶けない）** をガラスの影の手前に重ねるようにしました。ガラスの影は消えません。素材クラスを付けただけの非操作要素（シートの面・ヘッダー等）は対象外です。**導入時の作業は不要ですが、glass 系ボタンのフォーカス表示が新しく出ます**。リングを変えたいときは `--glass-focus-ring`（外側）/ `--glass-focus-ring-inset`（内側）を上書きします（公開変数として `contracts/product-theme-overrides.json` の `glassFocus` に追加済みで、P049 にはなりません。他の `--glass-*` は引き続き上書き禁止）。値は `box-shadow` の層リストで書き、消すなら `0 0 #0000` を宣言します。**`none` や空値は不可**です（層リストの一部として展開されるため宣言全体が無効になり、リングだけでなくガラスの影も消えます）。`BottomTabBar` の中央アクションは pill（`overflow:hidden`）の中で、かつ `.glass-specular` の `::before`（白のグラデーション）が要素自身の内側影を覆い、リングの暗い帯が白で持ち上がる（実測: Gray-900 が約 rgb(118) まで。下地が中間グレーのとき帯と下地の比が 1.8:1）ため、子の覆い要素（`data-slot="bottom-nav-center-action-focus-ring"`）に内側リングを描きます（実測で帯は Gray-900 のまま残ります）。非選択のタブは `opacity-60` で薄く、リングも一緒に薄くなっていた（白い下地で帯が約 rgb(150)、下地との比が約 1.2:1）ため、フォーカス中は不透明に戻します。計測前（`suppressPlatter` が false の間）の選択中タブは、面を兼ねる `[data-nav-platter]` が `box-shadow` を上書きするためリングが出ません（既存の例外。実際にフォーカスが当たる前に計測が終わるので実害は小さい）。`.glass*` の `box-shadow` を自前で上書きしている consumer は、先頭に `var(--ksk-glass-focus-ring, 0 0 #0000)` を置くとリングが消えません（内部変数。`BottomTabBar` の中央アクションの `--Nav-Center-Action-Shadow` は DS 側で対応済み）。 <!-- docs-drift-ignore: --Nav-Center-Action-Shadow -->
- **見た目の変更: 写真・ガラスの上に乗る操作子のフォーカスリングを、背景に依存しない二重リングにした**: 写真・動画・ブラー面の上では下地の色が分からず、単色の Focus リング（ライトは Brand-600）は下地と同系色になると溶けます。内側 2px 白 + 外側 2px 濃色（Gray-900）の二重リングにしました。任意の下地 c について、c と白の比と c と Gray-900 の比のうち大きい方は必ず 4.21:1 以上です（最悪は相対輝度 0.199 の中間グレー。`scripts/check-contrast.mjs` が輝度の全域と sRGB 格子で検査）。対象は `ImageOverlayAction`・`MediaActionCluster` の項目・`ImageGallery` の前後矢印・`ProductCard`（縦）のお気に入りボタン（外側リング）、`ImageGallery` の画像全面ボタン・`BottomTabBar` のタブ・`ProductCard`（横）のお気に入りボタン（親が `overflow:hidden` で外側リングが切られるため内側リング）、`BannerCarousel` の項目（横スクロール枠が縦方向も切り、画像が自身の内側影を隠すため、項目の `::after` に内側リング）です。`ImageGallery` の矢印・画像全面ボタン、`ProductCard` のお気に入りボタン、`BannerCarousel` の項目（a / button）は、これまでフォーカスリングが無かったので**新しく出ます**。`BannerCarousel` の項目は位置決めの基準（`relative`）になったため、画像（`absolute inset-0`）は項目の内側に収まります。あわせて、`MediaActionCluster` の active（選択中）の円に付けていた `ring-2 ring-[Border-Accent-Primary]` は `.glass` の `box-shadow` に負けて描かれていなかったので、glass.css の `--ksk-glass-focus-ring` を介して Border-Accent-Primary の 2px リングが**描かれるようになります**。色はライト / ダークで変えません。**導入時の作業は不要です**。DS 内部ではクラス文字列の定数 `OVERLAY_FOCUS_RING` / `OVERLAY_FOCUS_RING_INSET`（`src/lib/server-variants/overlay-focus-ring.ts`。公開 API ではありません）に共通化しています。自前の操作子を写真の上に置く consumer は、同じ見た目を `focus-visible:ring-2 focus-visible:ring-[var(--Primitive-Gray-900)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--Primitive-White)]` で書けます（`.glass` 系の面は上の項目のとおり glass.css が自動で描くので不要です）。
- **ネイティブへの影響**: DS のネイティブ部品（`src/native`）は `Focus-High-Emphasis` を参照していません。生成トークン（`src/tokens/native/`）の `focus.high-emphasis` の値だけが変わります。consumer のアプリ側でこの値を直接使っている箇所があれば、新しい値（ライト Brand-600）で見た目を確認してください。
- **文言の変化: `KskLabelsProvider locale="en"` の配下で、ほぼ全部品の既定文言が英語になる（#770 / #775）**: KskLabelsProvider の対象を、これまでの約 11 部品から約 80 部品（ファイル数）に広げました（Pagination / Spinner / Breadcrumb / Combobox / MultiSelect / NumberInput / ImageGallery / SyncStatusBadge / CountdownTimer / ShareButtons / ErrorState / ConfirmDialog / DataTable / FileUpload / Slider / PriceDisplay / RatingDisplay ほか、placeholder・CountdownTimer の単位・Calendar / DatePicker / DateTimePicker の月名・曜日・区切りを含む）。**Provider を置いていないアプリ、`locale="ja"` のアプリの文言は一字一句変わりません**。`locale="en"` の Provider を置いているアプリは、DS を上げた時点でこれらの部品の既定文言・読み上げ名が英語になります（部品に prop で文言を渡している箇所は不変）。テストで英語の Provider の中の部品を日本語の読み上げ名（例 `getByRole("button", { name: "前へ" })`）で探している場合は、英語の名前（`"Previous"`）で探してください。CountdownTimer の en は表示が `5d` / `1h` 形式、読み上げが `Time left 1 hour(s) 5 minute(s) 30 second(s)` になります。Calendar 系は Provider の locale に従いますが、`locale` prop を直接渡していればそちらが勝ちます。AgendaList / MonthCalendar / MonthCalendarHeader（月の見出し）は自身の `locale` prop が優先で、Provider の locale と異なる `locale` を渡したときは Provider の labels を使わずその言語の既定文言になります（下の「日付の語順」の項目）。例外として、ErrorBoundary / CookieConsent は `labels` prop、`toast()` が自動で出す viewport とプリセット通知（React の外で描画）は `configureToast({ toastLabels, messages })` で切り替えます（Provider は届きません）。ChartControls の見出しの幅指定が `w-10` から `min-w-10` に変わりました（英語の見出しがはみ出さないため。日本語では従来どおり 40px）。
- **文言の変化: MonthCalendarHeader の「今日へ」・前後の月ボタンと MonthCalendarExpandToggle の読み上げ名が `locale` prop に従う**: これまで `MonthCalendarHeader locale="en"` は月の見出しだけが英語になり、ボタンは Provider（無ければ日本語）のままでした。ボタンも見出しと同じ規則（部品に渡した `todayLabel` / `prevLabel` / `nextLabel` / `label` > `locale` prop が Provider の locale と異なるときはその言語の既定（Provider の labels は使わない）> Provider の labels > Provider の locale の既定 > 日本語）で解決します。MonthCalendarExpandToggle に `locale?: "ja" | "en"` を追加しました。**変わる構成**: Provider 無し + `locale="en"`（ボタンが日本語 → 英語。見出しは元から英語）/ Provider `locale="en"` + `locale="ja"`（英語 → 日本語）/ `labels` だけの Provider（locale 未指定は ja 扱い）または Provider `locale="ja"` + `labels` の差し替え + `locale="en"`（差し替えが無視され、英語の既定）。**変わらない構成**: `locale` 未指定、Provider 無し、`locale` が Provider と同じ（`labels` の差し替えもそのまま効く）。`locale` を渡している画面でテストが「今日へ」「前の月」「次の月」「月全体を表示」の日本語の名前でボタンを探している場合は、英語の名前（Today / Previous month / Next month / Show full month）に直すか、`todayLabel` 等の文言 prop を明示してください。
- 追加のみ（Provider 無しの既定は不変）: KskLabels のキー約 175 個（型 `KskLabels` ではすべて optional なので、既存の完全な翻訳オブジェクトはそのまま型チェックを通ります。全キー解決済みの型 `ResolvedKskLabels` で自前の辞書を作っている場合は、必須キーが増えます。#746 / #752 と同じ前例）、`BreadcrumbEllipsis` の `label`、`configureToast` の `messages`（型 `ToastPresetMessages`）。日本語のみのアプリでは英語の辞書が tree-shaking で落ちるよう ja / en を別定数にしています（それでも部品 1 つの import あたり gzip 約 +2.6KB）。
- **ネイティブ RadioGroup がグループとして読まれる（#765）**: native の `RadioGroup` に `accessibilityLabel` / `accessibilityLabelledBy` を追加し、外側の要素を常に `accessibilityRole="radiogroup"` にしました（見た目は不変）。各行は `radio` として `checked` / `unchecked` で読まれるようになりました（`accessibilityState` を `selected` から `checked` に変更。`Radio`・`ChipSelector` の単一選択と同じ形）。読み上げの状態表現が selected 系から checked 系に変わります（実際の読み方は OS・読み上げ機能に依存し、実機では未確認）。`accessibilityState.selected` を前提にした自前のテストがあれば `checked` に直してください。名前を渡していないと、開発ビルドだけ `console.warn` が出ます（本番ビルドでは出ません）。欄の見出しを `accessibilityLabel` で渡してください。
- **ネイティブ Button `variant="glass"` が `containerStyle` / `pressedContainerStyle` を読む（#754）**: これまで glass だけ `containerStyle` / `pressedContainerStyle` が無視されていました。丸い小さな glass ボタン（`containerStyle={{ width: 40, height: 40, borderRadius: 999 }}` 等）が作れます。44 未満の寸法では押せる範囲を `hitSlop` で 44 まで自動で補います（自前の `hitSlop` が優先）。**これまで効かないまま `containerStyle` を glass Button に渡していた箇所は、渡した指定どおりの見た目に変わります**。`containerStyle` を渡していない glass Button の見た目は不変です。`padding: 0` だけでは既定の左右余白（20）は消えないので、消すときは `paddingHorizontal` も指定してください。
- 追加のみ（CLI・CI）: `npx ksk-ds theme <hex>`（ブランド色 1 色から Brand ランプを生成し WCAG コントラストを検査。#769）、`npx ksk-ds report-ignores <dir...>`（consumer の理由付き lint 回避を横断集計。#767）。DS 側の CI に配布物サイズと tree-shaking の予算検査（`npm run lint:bundle-size`、#768）を追加しました。consumer 側の作業は不要です。
- 追加のみ（Provider 無し・`locale` prop 無し / `ja` / `en` の表示と読み上げは不変）: 日付の語順・曜日名・月名・件数の文を KskLabels で差し替えられるようにしました（MonthCalendar / MonthCalendarHeader の月の見出し / AgendaList / DatePicker・DateRangePicker の曜日の書式トークン EEE・EEEE）。追加キー: `calendarDayLabel`（`{month}月{day}日（{weekday}）` / `{weekday}, {monthShort} {day}`）・`calendarMonthTitle`・`calendarDayToday`・`calendarDayEvents`・`calendarEventsSeparator`・`calendarMore`・`agendaEmptyDay`、曜日名・月名は半角カンマ区切りの `calendarWeekdaysShort` / `calendarWeekdaysLong`（7 個）・`calendarMonthsLong` / `calendarMonthsShort`（12 個。個数が合わないと日本語の既定で補う）。**文言の優先順位**: 部品に渡した prop（`emptyDayLabel` / `moreLabel` / `aria-label` / `title`）> `locale` prop が Provider の locale と異なるときはその言語の既定（Provider の labels は使わない）> Provider の labels > Provider の locale の既定 > 日本語。日本語の差し替え文言が英語指定の部品に混ざりません。`locale` prop だけ渡す使い方（Provider 無し）も従来どおりです。MonthCalendarHeader の前後・今日へボタンと MonthCalendarExpandToggle の読み上げ名は、直後の項目のとおり `locale` prop に従うようになりました。型 `ResolvedKskLabels` で自前の辞書を作っている場合は必須キーが 11 個増えます（`KskLabels` ではすべて optional）。

## v2.13.0 の導入注意

以下はv2.13.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **下部ナビ・FABの入力中表示（#700）**: `MobileTabBar` / `MobileFloatingActionButton` は既定の `keyboardBehavior="hide"` での非表示条件が増えます。`BottomTabBar` の既定stayは維持し、hideを明示した場合だけ同じ検知を使います。viewportの縮小に加え、タッチ主体の端末でテキスト入力にフォーカスした時点でも非表示になります。pointer/hover能力では物理キーボード接続を判別できないため、この先行非表示が不要なら `hideOnInputFocus={false}` でviewport検知だけにできます。従来どおり表示位置を変えたくない画面は `keyboardBehavior="stay"` を明示してください。
- **下側Sheetの入力時高さ（#706）**: `safeArea={true}`（既定）の通常bottom Sheetは、キーボード表示時に上端のsafe-areaも差し引き、ステータスバー・ノッチへの侵入を避けます。独自の全画面配置でこの補正が不要なら `safeArea={false}` を指定してください。snap Sheetは今回の高さ変更の対象外です。
- **画面・分類・配置編集（#701–#703）**: Screenへ上端safe-area、svh/fill、768px以上の中央カード、landmark省略を追加します。fillの中央カードは親の高さを尊重します。KanbanColumnの分類色指定と、選択・ドラッグ・矢印移動用SelectableTileも追加します。これらの追加APIは任意指定です。
- **予定のモバイル表示（#704）**: MonthCalendarへ週表示、予定一覧AgendaListを追加します。週表示は選択日を優先し、月外の初期選択日や内部の月またぎ移動でも表示週・月見出しを揃えます。既定の月表示は維持します。
- **管理画面のモバイルナビ（#705）**: AdminShellへ任意のモバイルドロワーを追加します。リンク選択時の自動closeは `closeMobileDrawerOnNavigate={true}` の明示指定で有効にし、既定falseでは既存の挙動を維持します。（#795 以降）自動closeは next/link・React Router のリンク部品のようにクリックで `preventDefault` する SPA リンクでも働きます。修飾キー付きのクリック・`target="_blank"` のリンクでは閉じません。
  - **挙動の変更**: これまでは項目の onClick で `preventDefault` するとドロワーが閉じませんでしたが、#795 以降は閉じます。`<a href="#">` をボタン代わりにしている項目や、未保存の変更があるとき遷移を取り消すナビゲーションガードでドロワーを開いたままにしたい場合は、その項目（または囲む要素）に `data-keep-mobile-drawer` 属性を付けてください。遷移を取り消したときだけ開いたままにしたい場合は、`closeMobileDrawerOnNavigate` を使わず `mobileDrawerOpen` / `onMobileDrawerOpenChange` で開閉を制御してください。

## v2.14.0 の導入注意

以下はv2.14.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **余白・項目行・ダイアログ・アプリ枠・予定の色（#711–#716）**: Container / ChipFilterBar の `gutter="fluid"`（`--Container-Gutter-Fluid`）、FormField の `orientation="horizontal"`・Input / Textarea の `targetSize="comfortable"`、Dialog の `centerFrom`・`height="fill"`・`size="2xl"`・`DialogHeader variant="bar"`、FieldSet の `gap`・FieldLegend の `size="sm"`、MobileAppShell の `viewport="fixed"`・`safeAreaTop`・`safeAreaBottom`・`bottomPadding="native-tab-bar"`（`--Native-Tab-Bar-Height`。ネイティブ側が書く任意フック <!-- docs-drift-ignore: --Native-Tab-Bar-Height -->）、MonthCalendar / AgendaList の予定の `accentColor` を追加します。すべて任意指定で、既定の見た目は変わりません。
- **CollapsibleChipField の見出し（#717）**: `label` の既定の見た目が `typo-label-sm` + `Text-Medium-Emphasis`（12px）から、フォームの項目名と同じ `typo-label-md` + `Text-High-Emphasis`（14px 太字）に変わります（同じ詳細シートの `<Label>` / `FormField` と大きさをそろえるため）。従来の見た目が要る画面は `labelSize="sm"` を指定してください。展開中の選択肢のまとまりは見える見出しと `aria-labelledby` で結ばれます（`ariaLabel` を指定した場合は従来どおり `aria-label`）。`label` も `icon` も渡さない行は、先頭の 24px の空きが無くなります。native の CollapsibleChipField は変わりません。

## v2.21.0 の導入注意

以下はv2.21.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **SettingsListRow の右の選択肢の並びを項目名で読ませる（#763・追加。ただし `{...control}` と別名の aria-label を併用している行は読み上げ名が変わる）**: 関数の `rightSlot` が受け取る属性（型 `SettingsListRowControlProps`）に `"aria-labelledby"`（title の `<label>` の id。`controlId` を渡した行は `${controlId}-label`）が加わります。`${controlId}-label` / `${controlId}-description` は DS が使う id なので、画面の他の要素に同じ id を付けないでください。`<label>` は ChipSelector 単一選択・PillToggle `semantics="radio"`・QuickActionGrid 単一選択・StarRating の選択肢の並び（`role="radiogroup"` の div）を名付けられないため、これまでは title と同じ文字を `aria-label` に重ねる必要がありました。`rightSlot={(control) => <ChipSelector {...control} selectionMode="single" … />}`、id / aria-describedby を受け取らない部品は `rightSlot={(control) => <PillToggle aria-labelledby={control["aria-labelledby"]} semantics="radio" … />}` と書けば title が読み上げ名になるので、重ねていた `aria-label` は外せます。Switch 等を `{...control}` で渡している行は `aria-labelledby` も付きますが、label と同じ title を指すので読み上げ名は変わりません。ただし `{...control}` と一緒に title と違う文字の `aria-label` を付けている部品は、`aria-labelledby` が優先されて title で読まれるようになります。別の名前で読ませたい場合は `aria-labelledby={undefined}` を後ろに書いて打ち消してください（`{...control}` より後ろに書いた `aria-labelledby` が優先されます）。見た目、interactive / onClick の行（`{}` で呼ばれる）、関数が null を返した行の扱いは変わりません。あわせて、SettingsListRow に `controlLayout`（既定 `"inline"` = 従来どおり右端。`"stacked"` で title・description の下に行幅いっぱいで置く）、ChipSelector と PillToggle に `disabled`（すべての選択肢を押せなくする）を追加します。右端は縮まないので、ChipSelector の 4 択以上や長いラベルの並びは `controlLayout="stacked"` にしてください。行の `disabled` は関数に `disabled: true` で渡るので、ChipSelector は `{...control}` で、PillToggle は `disabled={control.disabled}` で行と一緒に止まります（これまで行だけ薄くなり、選択肢は押せていました）。native の SettingsListRow・ChipSelector・PillToggle は対象外です（RN に `htmlFor` 相当が無いため）。

## v2.20.0 の導入注意

以下はv2.20.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **SettingsListRow の項目名・説明と右の操作部品の結び付け（#759・追加のみ）**: SettingsListRow の `controlId` と、`rightSlot` に関数（`{ id, "aria-describedby" }` を受け取る。型 `SettingsListRowControlProps`）を渡す書き方（#759）。指定すると title が右の操作部品の `<label>`（押すと切り替わる）、description がその説明になります。指定しない行の DOM・見た目は変わりません。`<Switch aria-label="通知" />` のように title と同じ文字を重ねていた行は、`rightSlot={(control) => <Switch {...control} />}` に書き換えると読み上げの重複が無くなります（行に `disabled` を付けると関数に `disabled: true` も渡ります）。`controlId` を使って rightSlot に要素を渡すときは、操作部品に `id={controlId}` と（description があれば）`aria-describedby={`${controlId}-description`}` を自分で付けてください（id が見つからないと開発ビルドで警告します）。interactive / onClick の行（行全体が button）では結ばれず、関数は `{}` で呼ばれます。関数が null を返した行、要素が条件で null / false になった行も結ばれません。title にリンク等の操作要素を入れる行では使わないでください。 型 `SettingsListRowProps["rightSlot"]` が `ReactNode | (control) => ReactNode` に広がるため、この型を取り出して自前で `{rightSlot}` と描画している consumer は型エラーになりえます（DS 部品に渡すだけの使い方は影響なし）。native の SettingsListRow は対象外です（RN に `htmlFor` 相当が無いため）。

## v2.19.0 の導入注意

以下はv2.19.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **QuickActionGrid 単一選択の読み上げ名（#751・既定の読み上げの変更）**: FormField `as="group"` の中で `aria-label` / `aria-labelledby` を省いた `selectionMode="single"`（`role="radiogroup"`）は、その FormField のラベルで読まれるようになります（ChipSelector 単一選択・PillToggle `semantics="radio"`・StarRating と同じ）。見た目は変わりません。`selectionMode` 未指定 / `"multiple"`、`role` を上書きした場合、明示した `aria-label` / `aria-labelledby` は従来どおりです。group の中に `aria-label` を手で付けていた場合は外せます。
- **KebabMenu のトリガー（#752）**: 見た目の大きさ（32px）は変わらず、押せる範囲（透明な `before`）が 44px に広がります（周りのレイアウトは動きません）。隣の要素と 6px 未満で接している場合は、その隙間ぶん押せる範囲が重なるので、近すぎる配置は間を空けてください。読み上げ名の既定は KskLabels の `menu` になり、`KskLabelsProvider locale="en"` の配下では「メニュー」ではなく「Menu」と読まれます（Provider 無し・`locale="ja"` は従来どおり「メニュー」、`menuLabel` を渡した呼び出しは不変）。テストで英語の Provider の中の KebabMenu を `getByRole("button", { name: "メニュー" })` で探している場合は「Menu」で探してください。
- **DetailSheetHeader の trailing の間隔（#752・既定の見た目の変更）**: trailing の要素どうし・閉じるボタンとの間隔が 4px（`gap-1`）から 8px（`gap-2`）に広がります。KebabMenu（当たり判定が左右 6px はみ出す）と閉じるボタン（2px）の当たり判定が重なり、境目のタップが閉じるボタンに取られていたためです。trailing の要素が 1 つで閉じるボタンも無いヘッダーの見た目は変わりません。
- **native の Sheet / ResponsiveDialog / Celebration の Web での開き方（#753・Web の開き方の修正）**: react-native-web で動かしたとき、native の Sheet（全方向・snap mode）と、それを中で使う部品（スマホ幅の ResponsiveDialog・Select・MultiSelect・Combobox・DatePicker・TimePicker・DropdownFilter・BottomSheetForm・MenuDrawer・ReviewOverlay）、overlay の Celebration のカードが、開いてから約 0.8 秒画面外（カードは不可視）に止まり、最後に一気に出ていたのを直します。開いた直後から入口アニメーション（Sheet 220ms・snap の Sheet 180ms・カード 160ms）で出ます。iOS / Android の開き方（Modal の表示完了を待ってから動かす）は変わりません。API は変わりません。Web の E2E テストで「出るまで約 0.8 秒待つ」前提の固定待ちを入れていた場合は短くできます。
- **native の useReduceMotion を使う部品の unmount（#757・テスト環境の不具合の修正）**: matchMedia の無い環境（jsdom など）で react-native-web を使うと、Celebration など「視差効果を減らす」設定を読む native 部品が unmount 時に `Cannot read properties of undefined (reading 'remove')` で落ちていたのを直します。公開フックの `useReduceMotion` を直接使う場合も同じです。実際のブラウザ・iOS / Android の挙動は変わりません。テストでこの例外を避けるためだけに matchMedia を足していた場合は外せます。ただし matchMedia が無いと react-native-web は「視差効果を減らす」をオンとして扱うので、アニメーションが動く前提のテストでは `matches: false` を返す matchMedia を残してください。
- 追加のみ: KskLabels の `menu`（型 `KskLabels` では optional なので、既存の完全な翻訳オブジェクトはそのまま型チェックを通る。#752）。

## v2.18.0 の導入注意

以下はv2.18.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **FieldSet の見出しの下の間隔（#747・既定の見た目の変更）**: `gap` を省いた FieldSet でも、FieldLegend の下に子の間隔と同じ 24px（`mb-6`）が付きます（これまでは `gap` 指定時だけで、省くと見出しの直下が 0px でした）。見出しの下に `mb-*` / `pb-*` や空の要素を手で足していた場合は外してください。従来どおり見出しの直下を詰めたい画面は `<FieldLegend className="mb-0">` を指定してください（見出しの余白は詳細度 0 なので className が勝ちます）。子の間隔ごと詰めるなら `gap="sm"`（8px）/ `gap="md"`（16px）。FieldSet の className の `gap-*` では見出しの下は変わらないので、間隔は `gap` で指定してください。
- **StarRating の読み上げ名（#746・既定の読み上げの変更）**: FormField `as="group"` の中で `label` / `aria-label` / `aria-labelledby` を省いた入力用の StarRating は、「評価」ではなくその FormField のラベルで読まれるようになります（radiogroup をラベルに `aria-labelledby` で結ぶ。ChipSelector 単一選択・PillToggle `semantics="radio"` と同じ）。見た目は変わりません。テストで `getByRole("radiogroup", { name: "評価" })` により group 内の StarRating を探している場合は、FormField のラベルで探してください。表示専用（`onChange` なし）は従来どおり値の要約（「4/5点」）で読まれます。native の StarRating は今回の対象外です（読み上げ文言・FormField との結び付けは変わりません）。
- 追加のみ（Provider 無しの既定は不変）: StarRating の `aria-label` / `aria-labelledby`、KskLabels の `ratingGroup` / `ratingValue` / `ratingStar`（StarRating の既定文言。`{value}` / `{max}` を値に置き換える。`KskLabelsProvider locale="en"` で英語になる。型 `KskLabels` では optional なので、既存の完全な翻訳オブジェクトはそのまま型チェックを通る。全キー解決済みの型は `ResolvedKskLabels`。#746）。contracts の StarRating `sizes` に実装済みの `xl` を追加（#748）。

## v2.17.0 の導入注意

以下はv2.17.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **Banner の読み上げ（#740・既定の読み上げの変更）**: これまで variant に関係なく `role="alert"`（今の読み上げに割り込む）でしたが、`info` / `success` は `role="status"`（読み上げの区切りで伝える）に変わります。`warning` / `caution` は従来どおり `role="alert"` です。見た目は変わりません。info / success でも割り込ませたい画面は `live="assertive"`、画面を開いたときから出ている静的な説明は `live="off"`（role なし）を指定してください。`role` を明示している呼び出しは従来どおりそちらが優先です。テストで `getByRole("alert")` により info / success の Banner を探している場合は `getByRole("status")` に直してください。
- **DetailSheetHeader の閉じるだけの形（#742・既定の見た目の変更）**: title / titleEditor / description / leading / children のどれも渡さない（閉じるボタン・trailing だけの）ヘッダーは、下線と下余白（`border-b pb-4`）を出さなくなります。className で `border-0 pb-0` 等を上書きしていた場合は外せます。従来の下線が要る画面は `bordered` を指定してください。
- **FormField `as="group"` 内の ChipSelector 単一選択の名前（#741・既定の読み上げの変更）**: #734 では内側の radiogroup に名前を結ばない方針でしたが、radiogroup は WAI-ARIA 1.2 で名前が必須で外側の group の名前は継承されないため、`aria-label` / `aria-labelledby` を省いた単一選択はラベルを `aria-labelledby` で結ぶように変わります（PillToggle `semantics="radio"` も同じ）。複数選択は従来どおり結びません。明示した指定は優先されます。見た目は変わりません。
- 追加のみ（既定の見た目・読み上げは不変）: PillToggle の `aria-label` / `aria-labelledby`・`semantics="radio"`（フォームの値選び向け。FormField `as="group"` の中では radiogroup をそのラベルで名付ける。#741）、MonthCalendarHeader の `trailing`（#743）。

## v2.16.0 の導入注意

以下はv2.16.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **FieldGroup `variant="rows"` の余白が FormField 以外の行にも付く（#733・既定の見た目の変更）**: 直下の FormField 以外（Switch の行・ImageAttachmentPicker・Banner 等）にも上下 12px（`py-3`）が付きます。これらに `py-3` を手で書いていた場合は同じ値なので外せます。`my-*` のマージンは足し算になるので外してください。CollapsibleChipField は対象外（従来どおり）。
- **NavigationBar `leftLabelVisible` の文字幅の上限（#732）**: title ありのときの左の文字幅の上限が 176px になります（title なしは上限なし）。
- 追加のみ（既定の見た目は不変）: FormField `as="group"` 内の ChipSelector が名前なしの警告を出さない（外側の group が名前を持つ。#734）、Banner の `onDismiss` / `dismissLabel`（#735）、MonthCalendarHeader の `live`（#736）、AdminShell の `overlay`（背景の inert は重ねる側で付ける。#737）。

## v2.15.0 の導入注意

以下はv2.15.0の導入注意です。consumerへの展開・アプリ配布は別工程で、次回のまとめ展開で反映します。

- **DetailSheetHeader の文字列 title がシート / ダイアログの名前になる（#727・既定動作の変更）**: Sheet / Dialog（ResponsiveOverlayFrame・BottomSheetFrame・SideDrawerFrame 経由を含む）の中で `DetailSheetHeader title="…"` に文字列を渡すと、その見出しを SheetTitle / DialogTitle（Radix の Title）として描き、シート / ダイアログの読み上げ名（`aria-labelledby`）にします。見た目（`typo-heading-lg`）は変わりません。`data-slot` が `sheet-title` / `dialog-title` になり、`autoFocus="title"` の対象にもなります。**同じシートに sr-only の `SheetTitle` / `DialogTitle` を別に置いている場合は消してください**（残すと id が重複します。開発ビルドで console.error）。従来どおり別の Title で名前を付けたい画面は `overlayTitle={false}` を指定してください。オーバーレイの外・AlertDialog の中・`titleEditor` や ReactNode の `title` は変わりません。
- **DetailSheetHeader の leading が空のときの題名の位置（#729）**: `leading` を渡さない（null / undefined / false）見出しは左の列を描かなくなり、題名が 12px 左へ寄ってヘッダーの左の余白（20px）にそろいます（従来は幅 0 の列と 12px の間隔が残っていました）。`[data-slot="detail-sheet-header-leading"]` もその場合は出ません。
- **MonthCalendarExpandToggle の読み上げ名（#721）**: 読み上げ名（label）は開閉で変わらず 1 つです。開いているかどうかは `aria-expanded` が伝えます。開閉で文言を切り替えていた独自ボタンから置き換える場合は、label を 1 つにしてください。

<!-- deprecations:start（自動生成・手で編集しない） -->

## 非推奨 API 一覧

正本は [`contracts/deprecations.json`](./contracts/deprecations.json)。この節はそこから生成しています。

消費側での残存件数は次のコマンドで数えられます（read-only・残件があれば exit 1）:

```bash
npx ksk-ds check-migration ./src
```

| API | 使われ方 | 移行先 | 非推奨にした版 | 削除予定 |
| --- | --- | --- | --- | --- |
| `ListItem.interactive` | `<ListItem interactive>` | href または onClick を ListItem 自体へ渡す | 1.46.0 | v3.0.0 |
| `ChipSelector.multiple` | `<ChipSelector multiple>` | selectionMode（multiple={false} は selectionMode="single"、multiple は selectionMode="multiple"） | 2.0.0 | v3.0.0 |
| `PillToggle.onValueChange` | `<PillToggle onValueChange>` | onChange | 1.49.0 | v3.0.0 |
| `ProductCard.deliveryLabel` | `<ProductCard deliveryLabel>` | なし（v1.30.0 以降は描画されないため、渡している箇所は削除する） | 1.30.1 | v3.0.0 |
| `Progress.tone` | `<Progress tone>` | variant | 1.40.1 | v3.0.0 |
| `ProgressRing.thickness` | `<ProgressRing thickness>` | strokeWidth（Web の同名 prop と語彙を揃えた。値の意味・既定値 6 は同じ） | 2.0.0 | v3.0.0 |

各エントリの補足:

- **ListItem.interactive**（issue #207） — 外側の Link / button でラップする既存コードの視覚互換用に残している。 実装: src/components/patterns/list-item.tsx
- **ChipSelector.multiple**（issue #352） — 既定が true（複数選択）で「渡し忘れると静かに壊れる側」に倒れているため新規実装では使わない。 実装: src/components/patterns/chip-selector.tsx / src/native/components/ChipSelector.tsx
- **PillToggle.onValueChange**（issue #264） — 後方互換エイリアス。onChange を併せて渡した場合は onChange が優先される。 実装: src/components/ui/pill-toggle.tsx
- **ProductCard.deliveryLabel** — 既存 consumer の型互換のためだけに残している no-op prop。 実装: src/components/patterns/commerce/product-card.tsx
- **Progress.tone** — React Native 版のみ。既存 RN consumer 向けの互換。 実装: src/native/components/Progress.tsx
- **ProgressRing.thickness**（issue #495） — Native だけが持っていた別名。同じ「線の太さ」を Web は strokeWidth と呼んでいたため、両方を触る実装者が読み替えを強いられていた。両方渡された場合は strokeWidth を優先する。 実装: src/native/components/ProgressRing.tsx

削除は「全消費リポで `check-migration` の残件が 0」を条件に、`削除予定` のメジャーリリースで行います。

<!-- deprecations:end -->

---

## v2.12.0

追加のみで、APIの削除・改名はありません。propsを渡さなければ従来と同じ表示です。次の3点は取り込み時に確認してください。

- ShareButtonsのLINEの塗りボタンは、文字が黒になります。白だと#06C755上で約2.2:1となりAAに届かないためです。
- IconBadgeのsuccess / warningは、アイコン色がText-*に変わります。非テキストの3:1を満たすためで、見た目が少し濃くなります。
- inline系のAlertが `title` / `description` / `icon` propを描画するようになりました。以前は空の枠になっていたため、該当箇所の表示を確認してください。

---

## v2.11.0

追加のみで、APIの削除・改名はありません。propsを渡さなければ従来と同じ表示です。次の2点は取り込み時に確認してください。

- Cardに `onClick` を渡していた場合、Card全体が押せる面（button）になります。従来のdiv向けハンドラもそのまま型が通ります。`href` / `disabled` も使えます。
- 名前の無いChipSelector（単一選択）、押せるCard、CodeInputは、開発ビルドで1回 `console.warn` を出します。`aria-label` / `aria-labelledby` を渡すか、CardはCardTitle / CardDescriptionで名前を付けてください。

---

## v2.10.0

APIの削除・改名はありません。次の表示・操作の既定値変更は、取り込み時に利用画面で確認してください。

- Webの操作枠は `--Border-Control`、Switchオフ地は `--Surface-Switch-Off` / `--Surface-Switch-Off-Hover`、Slider溝は `--Surface-Slider-Track` を通常表示から宣言します。従来の `--Border-Medium-Emphasis` / `--Surface-Quaternary` 等の上書きでは操作部品を変更しません。独自テーマは専用ロールを上書きし、背景との3:1を再検証してください。非操作区切りは従来どおりです。Native部品本体の既存枠色を一括変更するリリースではありません。
- AlertDialogは既定でCancelにフォーカスし、閉じると開く前の要素へ戻ります。画面独自の移動が必要なら `onOpenAutoFocus` / `onCloseAutoFocus` で `preventDefault()`、自動復帰の無効化は `restoreFocusOnClose={false}` を使ってください。
- DataTableRowのhover背景は操作可能な行だけに付き、選択行の背景はhover中も維持します。Chipのhover背景とAlert成功枠も変更されます。
- Shadow DOMの対応範囲とRadix由来の制約は [利用上の注意](https://github.com/ekusiek716/ksk-design-system/blob/main/docs/shadow-dom.md) を参照してください。ToastをShadow内に描画するときはProvider配下にToasterを明示してください。
- CLIのP052/P053検査は部品の形の上書き・`@layer`外のグローバルCSSを新たに検出します。既存コードで検出された場合は正本ルールと例外の理由を確認してください。

---

## v2.0.0

**破壊変更は peerDependencies の要件変更 1 点のみ。** 識別子 / prop の削除・rename は
無いので、コードの書き換えも codemod も要りません。

| 項目 | v1 系 | v2.0.0 |
|---|---|---|
| `react` / `react-dom` | `^18.0.0 \|\| ^19.0.0` | `^19.0.0` |
| `react-native` | `>=0.74.0` | `>=0.78.0` |

- **React 19 / RN 0.78 以上を使っている場合: 対応不要**。`npm install ksk-design-system@2`
  で上げるだけで、API は v1.70 系＋今回の機能追加のまま
- **React 18 のまま使いたい場合**: `ksk-design-system@^1` に固定してください。
  v1 系に React 19 専用化は入っていません

major にした理由は、`^1.x` を指定している React 18 利用者が自動で拾うと
インストールが失敗しうるため（実装は元から React 19 の ref-as-prop 前提で、
React 18 では `ref` が無言で無視されていた）。詳細は下の
「peerDependencies の要件変更」節と issue #502 を参照。

なお v1 系で非推奨にした prop（`ListItem.interactive` ほか 5 件）は
**v2.0.0 では削除していません**。削除は「全消費リポで `check-migration` の
残件が 0」を条件に v3.0.0 で行います。

## v2 系内の追加（参考）

### v2.7.0 — CSS の入口 `preset-core` / `safelist` を追加（追加のみ・破壊的変更なし）

`ksk-design-system/preset` から DS 部品用の safelist（`src/styles/source-safelist.css`）だけを
除いた `ksk-design-system/preset-core` と、safelist 単体の `ksk-design-system/safelist` を
exports に足した。

- **既存 consumer: 対応不要**。`preset` は `preset-core` + `safelist` を読み込む形に組み替えたが、
  生成される CSS は従来と同じ
- DS 部品を 1 つも使わない consumer は `preset` を `preset-core` に置き換えると、
  部品用の utility（safelist 約 1,150 クラス分）が出力から消える。部品を使うルートが 1 つでもある
  ビルドでは `preset` のままにする（詳細は README の「DS 部品を使わない consumer は `preset-core`」節）
- DS 本体の CSS を編集するときは、トークン・base layer 等は `src/preset-core.css` に書く
  （`src/preset.css` は 2 つを読み込むだけの入口）

## v3.0 (未リリース)

破壊変更を入れる際にはここに以下を書く:
1. 削除した識別子 / prop の一覧（rename テーブル）
2. before / after コード例
3. 自動移行コマンド: `npx ksk-design-system codemod <name> ./src`（`<name>` は
   そのリリースで追加した `scripts/codemod/<name>.mjs`。利用できる名前は
   `npx ksk-design-system codemod` で一覧できる）
4. 手動対応が必要な項目（codemod では拾えないケース）

---

## peerDependencies の要件変更（インストールに影響）

### peerDependencies を React 19 のみに狭める（issue #502）

**インストール要件が変わります。** `peerDependencies` を実装の実態に合わせました:

| 依存 | 変更前 | 変更後 |
|---|---|---|
| `react` | `^18.0.0 \|\| ^19.0.0` | `^19.0.0` |
| `react-dom` | `^18.0.0 \|\| ^19.0.0` | `^19.0.0` |
| `react-native` | `>=0.74.0` | `>=0.78.0` |

理由: `Input` / `Textarea` / `Dialog` / `QuickActionGrid` などは React 19 の
ref-as-prop（関数コンポーネントが `ref` を通常の prop として受け取る仕様）で書かれており、
`forwardRef` を一切使っていません。React 18 でこれらに `ref` を渡すと
`Function components cannot be given refs` の警告が出て `ref` は呼ばれません。
つまり `^18.0.0` の宣言は**もともと実態と合っていませんでした**。今回は嘘の互換宣言を消す
だけで、React 19 の利用者にとってのコード変更はありません。

`react-native` を `>=0.78.0` にしたのは、React 19 を同梱する最初の RN が 0.78 のため
（0.74〜0.77 は React 18 系で、`react: ^19.0.0` と両立しません）。

**移行手順**

- React 19 / RN 0.78 以上を使っている場合: **対応不要**（DS を上げるだけ）
- React 18 のまま使いたい場合: `ksk-design-system@^1` に固定するか、React 19 へ上げてください。
  DS 側に React 18 互換の実装を残す予定はありません

なお `examples/native-sandbox`（リポジトリ内の開発用サンドボックス。npm 配布物には含まれず、
DS を npm から install もしません）は react-native-web 0.19 の都合で React 18 のままです。
消費側の要件には影響しません。


**リリース種別**: **v2.0.0（major）で公開**。ランタイム API は変わらず React 19 利用者には
無影響だが、`^1.x` を指定している React 18 / RN 0.74〜0.77 の利用者が自動で拾うと
install に失敗しうるため、SemVer どおり major に倒した。

---

## v1 系内の minor 変更（参考）

### v1.70.0 — `ResponsiveOverlayFrame` に `preset="plain"` を追加（issue #486）

`side="bottom"` の経路は必ず `BottomSheetFrame` の preset を通るため、
`sm:`（640px 以上）でフロートカード化し、内側 padding も落ちる（`p-0`）。
「タブレット幅でも全幅の下部シートのままでよい」面——素の
`<SheetContent side="bottom">` で組んである確認シート等——には強すぎて、
移行すると 640〜1023px の見た目が変わってしまう。

`preset="plain"` はその橋渡し。モバイルは素の `<SheetContent side="bottom">`
そのまま（全幅・下端固定・`p-6`・`max-h-[90dvh]`）で、デスクトップだけ
中央モーダル（32rem × `min(90dvh, 46rem)`）になる。

**before**

```tsx
<Sheet open={open} onOpenChange={setOpen}>
  <SheetContent side="bottom" className="max-w-md mx-auto pb-8">
    …
  </SheetContent>
</Sheet>
```

**after**

```tsx
<ResponsiveDialog open={open} onOpenChange={setOpen} breakpoint="lg">
  <ResponsiveOverlayFrame preset="plain" className="max-w-md mx-auto pb-8">
    …
  </ResponsiveOverlayFrame>
</ResponsiveDialog>
```

注意点:

- `preset="plain"` では `padding`（既定 `true` = `p-6`）が使える。他の preset は
  preset 自身が余白を持つため `padding` は型エラーになる。
- デスクトップの角丸は `--Radius-Modal`（1.5rem）。消費側 CSS で 1rem 等に
  していた場合は `desktopClassName` で明示する。
- 高さは `min(90dvh, 46rem)`。モバイルの `max-h-[90dvh]` を引き継いだ値で、
  縦 866px 以上の画面では 46rem が効く。
- 幅の 32rem は `sm:`（640px 以上）で効く。`breakpoint` を 640px 未満に解決する
  設定では DialogContent 既定の `max-w-[calc(100%_-_3rem)]` が残る。
  `breakpoint="md"` / `"lg"` 運用なら影響しない。
- `desktopPosition` は `"center"` / `"top"` のみ。`"fullscreen"` は plain の
  幅指定と噛み合わないため型で禁止している。

### v1.69.0 — `ResponsiveOverlayFrame` が float / float-glass シートを受けられるようになった（issue #479）

#472 で入った `ResponsiveOverlayFrame` は内部で `BottomSheetFrame`（`side="bottom"` 固定）を
使うため、左右・下に余白を持つカード型のシート（`side="float"` / `"float-glass"`）を
受けられなかった。消費側はその形のシートだけ、デスクトップ中央モーダル化の
global CSS（`!important`）を残す必要があった。

`side` prop を足したので、float 系も同じ 1 つの API で切り替えられる。

**before**（`Sheet` + `SheetContent side="float"` + 消費側 global CSS）

```tsx
<Sheet open={open} onOpenChange={setOpen}>
  <SheetContent side="float" className="w-full max-w-md mx-auto p-6">
    …
  </SheetContent>
</Sheet>
```

```css
/* 消費側 global CSS — 削除する */
@media (min-width: 1024px) {
  [data-slot="sheet-content"][data-side="float"]:not([data-snap-active]) {
    left: 50% !important; top: 50% !important;
    transform: translate(-50%, -50%) !important;
    width: min(32rem, calc(100vw - 4rem)) !important;
    max-height: min(85vh, 46rem) !important;
    border-radius: var(--Radius-Modal) !important;
  }
}
```

**after**

```tsx
<ResponsiveDialog open={open} onOpenChange={setOpen} breakpoint="lg">
  <ResponsiveOverlayFrame side="float" className="max-w-md">
    …
  </ResponsiveOverlayFrame>
</ResponsiveDialog>
```

注意点:

- `side` ごとに効く prop が違い、**効かない組み合わせは型エラーになる**（黙って無視されない）。
  - `side="bottom"`（既定）: `preset` / `surface` / `desktopPosition` が使える。`padding` は不可
    （preset が余白を持つため）。
  - `side="float"` / `"float-glass"`: `padding`（既定 `true` = `p-6`）が使える。
    `preset` / `surface` / `desktopPosition` は不可。
- `"float-glass"` の素材は `side` 自身が決める（`glass` + `glass-specular`）。
  `surface="glass"`（`glass-strong`）とは別物で、二重に重ねると glass.css の記述順でしか
  勝敗が決まらないため型で禁止している。
- デスクトップの寸法は幅 `32rem`（`sm:max-w-lg`）× 高さ `min(85dvh, 46rem)`。上の global CSS が
  当てていた値と実質同じだが、厳密には次の差がある:
  - 高さの単位が `dvh`（DS）と `vh`（旧 CSS）で、アドレスバーが伸縮する環境では一致しない。
  - 幅の上限は `sm:`（640px 以上）で効く。`breakpoint` を 640px 未満に解決する設定
    （`product-theme` で小さい値を入れた場合）では DialogContent 既定の
    `max-w-[calc(100%_-_3rem)]` が残る。`breakpoint="md"` / `"lg"` 運用なら差は出ない。
- デスクトップでは overlay（背景の暗転）がガラスにならない（`glassOverlay` はシート固有の
  prop なので落ちる）。面だけガラス、背景は通常の暗転になる。
- snap point 付きのシートは #472 と同じくシートのまま。ただし DS の snap は
  `side="bottom"` 専用なので、`snapPoints` と float 系の併用は snap もデスクトップ変換も
  効かない「何も起きない」組み合わせになる。どちらかに寄せること。

### v1.67.0 — `ResponsiveOverlayFrame` 追加（`BottomSheetFrame` + 消費側デスクトップ CSS からの移行 / issue #472）

`BottomSheetFrame` はモバイルの preset（`mobile-full` / `mobile-page` /
`mobile-form`）を持つ一方でデスクトップでは中央モーダルにならず、消費側は
global CSS で `position` / `transform` / `width` / `max-height` / `radius` を
`!important` 上書きしてシートをデスクトップモーダルへ変換していた
（belle-todo で 25 箇所 + 変換ルール1本）。この上書きは DS 内部の `data-slot` /
`data-side` / class 名の substring に依存するため、Sheet の内部変更で静かに壊れる。

`ResponsiveOverlayFrame` は同じ preset をモバイルで保ったまま、デスクトップでは
`DialogContent`（中央モーダル）として描画する。上書き用の CSS は不要になる。

**before**（`Sheet` + `BottomSheetFrame` + 消費側 global CSS）

```tsx
<Sheet open={open} onOpenChange={setOpen}>
  <BottomSheetFrame preset="mobile-form">
    <DetailSheetScaffold header={…} footer={<KeyboardAwareSheetFooter>…</KeyboardAwareSheetFooter>}>
      …
    </DetailSheetScaffold>
  </BottomSheetFrame>
</Sheet>
```

```css
/* 消費側 global CSS — 削除する */
@media (min-width: 768px) {
  [data-slot="sheet-content"][data-side="bottom"]:not([data-snap]) {
    position: fixed !important;
    left: 50% !important;
    top: 50% !important;
    transform: translate(-50%, -50%) !important;
    width: min(32rem, calc(100% - 3rem)) !important;
    max-height: 85dvh !important;
    border-radius: var(--Radius-Modal) !important;
  }
}
```

**after**

```tsx
<ResponsiveDialog open={open} onOpenChange={setOpen} breakpoint="md">
  <ResponsiveOverlayFrame preset="mobile-form" description="タスクを編集します">
    <DetailSheetScaffold header={…} footer={<ResponsiveOverlayFooter>…</ResponsiveOverlayFooter>}>
      …
    </DetailSheetScaffold>
  </ResponsiveOverlayFrame>
</ResponsiveDialog>
```

移行の手順:

1. `<Sheet>` を `<ResponsiveDialog>` に、`<BottomSheetFrame>` を
   `<ResponsiveOverlayFrame>` に置き換える（`preset` / `surface` はそのまま）。
2. `<KeyboardAwareSheetFooter>` を `<ResponsiveOverlayFooter>` に置き換える
   （モバイルでは従来どおりソフトキーボードに追従し、デスクトップでは静的フッタになる）。
3. 消費側 global CSS のデスクトップ変換ルールを削除する。
4. 切り替え境界が 768px でよければ指定不要。変えたい場合は
   `breakpoint="lg"` などを指定するか、`breakpoint="product-theme"` にして
   `:root { --Overlay-Desktop-Breakpoint: 1024px }` を product theme 側に置く。
5. `<Sheet snapPoints={…}>` の snap シートは**変換しない**。`ResponsiveDialog` に
   `snapPoints` を渡した場合は境界を越えてもシートのまま描画される。

`description` / `autoFocus` / `restoreFocusOnClose` / `closeOnEsc` /
`bodyScrollLock` / `zIndex` は両分岐へそのまま渡る。`container` /
`overlayClassName` / `glassOverlay` / `swipeToClose` はシート固有なので
デスクトップでは無視される。

既存の `BottomSheetFrame` / `ResponsiveDialogContent` は非推奨ではない
（モバイル専用面・preset 不要の面では引き続きそのまま使う）。

### v1.62.0 — `typescript` が必須依存から optional peer dependency になった（issue #409）

CLI の1ルール（P046）のためだけに typescript（24MB）が全 consumer の
node_modules に入っていたのを解消した。install サイズが減り、`ksk-ds lint` の
起動も速くなる（実測 655ms → 407ms）。

- **通常の TypeScript プロジェクト**: 自前で typescript を持っているので影響なし
- **typescript を持たないプロジェクト**: P046（card-child-spacing）だけが
  「typescript が無いため skip」の1行案内つきでスキップされる。他の全ルールは動く
- DS の typescript に transitive 依存していた場合のみ、自分の devDependencies に
  typescript を追加すること


### v1.62.0 — `ksk-ds lint` の severity 語彙が `warn` → `warning` に統一（要確認）

`--format json` の `results[].severity` と text 出力の severity 表記が、これまで
`"warn"` と `"warning"` で不統一だった（contract の `contracts/rules.json` は
`"warning"`、CLI 出力は `"warn"`）。**CLI 出力側を `"warning"` に揃えた**（issue #406）。

CI で JSON をフィルタしている場合は置き換えが必要:

```bash
# before
jq '[.results[] | select(.severity == "warn")] | length'
# after
jq '[.results[] | select(.severity == "warning")] | length'
```

text 出力の要約行も `0 error / 3 warn` → `0 error / 3 warning` に変わる。

あわせて `ksk-ds lint` に次を追加した:

- `--strict` … warning があれば exit 1
- `--max-warnings N` … warning が N 件を超えたら exit 1
- **未知のオプションはエラー終了**（従来は黙って捨てられ、CI に書いた
  `--strict` が無言で効かないまま緑になっていた）

### v1.62.0 — `ksk-ds lint` の escape がルール単位・行単位で書けるようになった

ファイル全体・全ルールを無期限に外す `// ksk-ds-allow-custom-ui: 理由` は
後方互換で残るが**非推奨**。新規はルール単位を使う（issue #405）:

```tsx
// ksk-ds-lint-ignore P008 -- ブランドロゴの規定色のため     ← 直下 2 行以内に効く
// ksk-ds-lint-ignore-file P008 -- ブランド定数ファイル      ← そのファイル全体・P008 のみ
```

理由は **5 文字以上が必須**。空虚な理由は `ESCAPE001` / `ESCAPE002` として報告され、
ignore は効かない。あわせて escape マーカーは**文字列リテラルの中では発火しなくなった**
（ドキュメント URL に `ksk-ds-allow-custom-ui` が含まれるだけで lint 全体が黙って
無効化されていた）。既に short な理由を書いていたファイルは lint が復活するので、
理由を書き足すか違反を直すこと。

### v1.62.0 — 自動生成物と DS 自身のトークン CSS を lint 対象外にした

- 先頭 12 行に自動生成マーカー（`AUTO-GENERATED` / `DO NOT EDIT` / `自動生成` 等）を
  持つファイルは全ルールを skip する（issue #408）。直す先は生成物ではなく生成元。
- P049（product theme の無許可上書き）は、DS 自身 / ベンダリングされた DS の
  トークン定義 CSS を対象外にする（issue #407）。`vendor/ksk-design-system/**` のように
  DS を再梱包しているリポで P049 が大量に出ていたのが解消する。

### v1.62.0 — `Footer` の `paymentIcons` 既定値が空になった（挙動変更）

`Footer` は `paymentIcons` を省略すると `["VISA", "Master", "JCB", "AmEx", "PayPay", "LINE Pay"]`
の決済バッジを既定で描画していた。EC 以外のプロダクトでも「取り扱っていない決済手段」が
出てしまうため、**既定値を `[]`（非表示）に変更**した。

従来の表示を維持したい場合は明示的に渡す:

```tsx
<Footer
  paymentIcons={["VISA", "Master", "JCB", "AmEx", "PayPay", "LINE Pay"]}
  copyright="© 2026 KSK Inc."
/>
```

`paymentIcons` を明示的に渡していた箇所は影響なし。

### v1.60.0 — `postinstall` による AI ルールファイル自動設置を廃止（要確認）

これまで `npm install ksk-design-system` の `postinstall` フックが、消費側の
プロジェクトルートに `CLAUDE.md` / `AGENTS.md`（`node_modules` 内の DS ルールを指す
薄いポインタ）を自動設置していた。**この自動設置を廃止し、明示コマンドに一本化した。**

```bash
npx ksk-ds init          # 設置（既存ファイルはスキップ）
npx ksk-ds init --force  # 既存ファイルを最新テンプレートで上書き
```

**既に設置済みの消費リポは対応不要。** 元々 `postinstall` は既存ファイルを上書きしない
仕様だったため、設置済みのプロジェクトでは実質 no-op だった。影響を受けるのは
**新規に DS を導入するプロジェクトの初回だけ**で、`npm install` の後に上記を 1 回実行する。

廃止の理由は、install 時にプロジェクトルートへ AI エージェント向け指示ファイルを書き込む
挙動が、サプライチェーン検査で「同意なき AI エージェント制御面の設置」として Critical 判定
されるため。LPM Firewall が 1.49.2 / 1.51.1 をこの理由でブロック判定しており、
`postinstall` を持つ限りバージョンを上げても判定が引き継がれる。あわせて
`INIT_CWD` 参照も削除し、書き込み先はコマンドを実行したディレクトリに固定した。

### v1.49.0 — PillToggle の onChange/onValueChange 統一（破壊変更なし）

`PillToggle` のみ他コンポーネント（Switch 等の native 系を除く）と異なり `onValueChange`
を主 API として案内していたため、`onChange` に統一した（issue #264⑥）。
`onValueChange` は非推奨エイリアスとして両対応するため、**既存コードの書き換えは不要**。

```tsx
// Before（引き続き動作するが非推奨）
<PillToggle options={options} value={value} onValueChange={setValue} />

// After（推奨）
<PillToggle options={options} value={value} onChange={setValue} />
```

`onChange` と `onValueChange` を両方渡した場合は `onChange` が優先される。
`onValueChange` は将来のメジャーバージョンで削除予定。

### v1.49.0 — Tailwind 4.1 以上が必要（要確認）

preset に DS 内部ユーティリティの safelist（`src/styles/source-safelist.css`・自動生成）を同梱した（issue #258）。
これにより、消費側の `@source ".../ksk-design-system/dist"` の設定漏れやパスずれで
DS 内部クラスの CSS が生成されず消費側でだけ壊れる問題（#132/#134/#138/#143）が構造的に解消する。

safelist は **Tailwind 4.1 で導入された `@source inline()`** を使うため、
peerDependencies を `tailwindcss@^4.0.0` → `^4.1.0` に引き上げた。
API の破壊変更はないが、Tailwind 4.0.x のままだと preset の読み込みに失敗する:

```bash
# DS を上げる前に Tailwind を先に上げる
npm install -D tailwindcss@^4.1
```

`@source` の記述は引き続き推奨（消費側自身のコードは消費側の走査対象のため）。

### v1.34.0 — パッケージ名変更（要対応）＋ RN/Expo 対応

**npm パッケージ名を `@ksk/design-system` → `ksk-design-system` に変更**（npm スコープ除去・OSS 公開準備）。機能面の破壊はないが、**import の一括置換が必要**:

- TS/JS: `from "@ksk/design-system"` → `from "ksk-design-system"`
- CSS: `@import "@ksk/design-system/preset"` → `@import "ksk-design-system/preset"`（`/themes/*` も同様）
- 依存名: package.json の `@ksk/design-system` → `ksk-design-system`（vendoring の tgz 差し替え時）

消費リポでの一括置換例:

```bash
git grep -lz '@ksk/design-system' -- src \
  | xargs -0 sed -i '' 's#@ksk/design-system#ksk-design-system#g'
```

あわせて追加（いずれも破壊変更なし）:

- **RN/Expo 対応**: `ksk-design-system/native`（解決済みトークン）と `ksk-design-system/native/ui`（RN コンポーネント）を新設
- **CheckboxField** コンポーネント追加
- 角丸トークンに `md`(6px) / `xl`(12px) を許可セットへ追加

### v1.16.0 (予定)

新機能追加のみ・破壊変更なし:

- **Button** に `inverse` / `ghost-inverse` バリアント追加
- **Button** に `hero` サイズ追加
- **Checkbox** に `label` / `description` / `count` props 追加（polymorphic 化）
- **Alert** に prop ベース API 追加（`title` / `description` / `icon` / `action`）
- **Chip** に `soldOut` / `count` / `href` 状態追加
- **Storybook** で autodocs グローバル化、guidelines.mdx 追加
- **scripts/check-deps.sh** で ui → patterns 階層の逆依存を CI でブロック
- **Vitest** 最小導入 + backwards-compat スイート
- 全コンポーネントに `data-slot` / `data-variant` / `data-size` を徹底
- **preset.css**: Tailwind v4 の `currentColor` 既定対策として、border-color / outline-color のベースレイヤ保険を追加。`@import "ksk-design-system/preset"` するだけで有効。破壊変更なし — 明示色を持つ枠線は不変で、色未指定の枠線のフォールバックのみ `--border` / `--ring` に固定される（消費側で枠線が黒ずむ不具合を防止）

何もしなくても既存コードはそのまま動く。

### v1.15.x

過去の minor / patch 履歴は GitHub Releases を参照。

---

## 移行作業の進め方

### Step 1. Codemod を dry-run

```bash
npx ksk-design-system codemod vX-to-vY ./src --dry
```

書き換え対象ファイル一覧が表示される。

### Step 2. 実際に適用

```bash
npx ksk-design-system codemod vX-to-vY ./src
git diff
```

`git diff` で意図通りか確認。

### Step 3. ESLint で残骸チェック

`eslint.config.js` に:

```js
import kskDeprecated from "ksk-design-system/eslint/deprecated"

export default [
  {
    plugins: { "ksk-deprecated": kskDeprecated },
    rules: { "ksk-deprecated/no-deprecated": "error" },
  },
]
```

これで codemod が拾えなかった旧 API の使用を検出できる。

### Step 3.5. 非推奨 API の残存を数える

```bash
npx ksk-ds check-migration ./src
```

`contracts/deprecations.json` の非推奨 API が何件残っているかを、識別子別・ファイル別に出す
（read-only・残件があれば exit 1 なので CI にも置ける）。

### Step 4. 動作確認

```bash
npm run test
npm run build
```

それから本番デプロイへ。

## 関連

- [UPDATING.md](./UPDATING.md) — 消費側（DS を npm 依存に持つプロジェクト）向けのアップデート手順（バージョンの読み方・PR 作業手順）
