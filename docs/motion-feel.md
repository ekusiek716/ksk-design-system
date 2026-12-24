# さわり心地（押す・掴む・投げる）の原則

指で動かす部品（シート・SwipeRow・Toast・スライダー等）の動きの決まり。
計算の土台は `src/lib/motion/`（ばね・指の速度・着地の予測・端の抵抗）で、
Web は `ksk-design-system`、native は `ksk-design-system/native/ui` から同じ関数を使う。
値の正本は `src/styles/motion.css` の `--Motion-Spring-*` / `--Motion-Duration-Crossfade`。

> 出典: 考え方は公開スキル「apple-design」「gestures」「interrupt-ui」（emilkowalski/skills、MIT。Apple の WWDC 2018「Designing Fluid Interfaces」の要約と、途中で止める確かめ方）を参考にした。コードは写していない。

## 5 つの原則

| 動作 | 決まり | 使う関数 |
|---|---|---|
| **押す** | 押した瞬間（約 100ms 以内）に沈む。離したときに確定する。行き過ぎて弾ませない | （押下の共通クラス。別の回） |
| **掴む** | 遊び幅（数 px）を越えたら、指に 1:1 で付いてくる。付いてくる間はばねも transition も掛けない | `createVelocityTracker().add()` |
| **投げる** | 離した瞬間の指の速度を、そのままばねの初速にする。行き先は離した位置ではなく「勢いのまま止まる位置」に一番近い段 | `velocity()` → `pickSnapPoint()` → `createSpringAnimator({ velocity })` |
| **途中で掴み直す** | 動いている途中でも掴める。掴んだら、その瞬間の位置から指に付いてくる（目標の位置へ跳ばない）。離したら、その時の速度で続ける | `spring.set(position)` / `spring.retarget(to)` |
| **端で粘る** | 端を越えて引くと、越えた分ほど重くなる。壁のように止めない | `rubberBandClamp()` |

### ばねの使い分け

| 名前 | 減衰比 / 応答 | 使う場面 |
|---|---|---|
| `springPresets.standard`（`--Motion-Spring-Standard-*`） | 1 / 0.35 秒 | 既定。開く・閉じる・元の位置に戻す。行き過ぎない |
| `springPresets.momentum`（`--Motion-Spring-Momentum-*`） | 0.8 / 0.3 秒 | 指で投げた後の着地だけ。少し（約 1.5%）行き過ぎる |

- **勢いの無い動きを弾ませない。** メニュー・ダイアログ・ポップオーバーが開くだけの動きに
  momentum を使わない（行き過ぎは「投げた手応え」の表現で、投げていないのに弾むと不自然）。
- 応答（response）は「所要時間」ではない。止まるまでの時間は距離と初速で変わる。
- 値は Apple の実例（移動 1.0/0.4・シート 0.8/0.3）を基に、既存の Sheet の
  280〜320ms（`--Motion-Duration-Sheet-*`）と体感が近い 0.35 秒を standard にした。
- native は換算した値（`scales.motion.spring.standard.stiffness` / `damping` / `mass`）を
  `Animated.spring` に渡す。換算は stiffness = (2π/応答)²、damping = 4π × 減衰比 / 応答（質量 1）。

### 着地の予測と速度

- `pickSnapPoint(位置, 速度, 段の一覧, 減速率)` は、`位置 + (速度/1000) × r/(1−r)` に一番近い段を選ぶ。
  減速率 `decelerationRates.normal`（0.998）はスクロールと同じ。シートのように遠くへ飛ばしたくない面は
  `decelerationRates.fast`（0.99）を使う。
- 段の間が広いシートでは、予測だけだと短い弾き（36px を 0.07 秒、約 500px/秒 → 予測は約 50px 先）で
  次の段に届かない。`pickSnapPoint(..., { flickVelocity })` を渡すと、その速さ以上で離したときは
  少なくとも速度の向きの次の段へ進む。Sheet（Web・native）は `SNAP_FLICK_VELOCITY`（400px/秒）を使い、
  一番下の段より 16px 以上下で下へ弾いたら閉じる。
- `createVelocityTracker` は直近 100ms の点に直線を当てはめて速度を出す。最後の点から 40ms 以上たって
  離した（止めてから離した）ときは 0 を返す。縦と横は別々に記録する。
- 時刻は同じ時計で揃える（Web は `PointerEvent.timeStamp`、native は `nativeEvent.timestamp`）。
- native の Sheet は、JS が受け取った時刻（`performance.now()`）でも同時に測る。タッチの時刻の進みが
  受け取った時刻と 10 倍以上ずれたら（JS の詰まりによる数倍の揺れでは切り替えない）、タッチの時刻を信用せず受け取った時刻の
  速度を使う（`chooseReleaseVelocity`）。iOS シミュレーターへ外から送ったタッチで、タッチの時刻が実際の
  約 1/40 で進み、止めてから離しても速く投げたように扱われた（2026-12-17 の受付の実測）。

### 端の抵抗

- `rubberBand(越えた量, 面の大きさ, 係数 0.55)` = 越えた量 × d × c / (d + c × |越えた量|)。
  越えた直後は指の 0.55 倍で付いてきて、引くほど重くなり、面の大きさ d を超えない。
- `rubberBandClamp(生の位置, 最小, 最大, 面の大きさ)` は範囲の中ではそのまま返すので、
  掴んでいる間の位置計算にそのまま挟める。

## 動きを減らす設定（prefers-reduced-motion / 視差効果を減らす）

**作法: 位置・大きさの動き（スライド・拡大・ばね）は、短いフェードに置き換える。フェードまでは消さない。**

- フェードの尺は `--Motion-Duration-Crossfade`（150ms、native は `scales.motion.duration.crossfade`）。
  この 1 つだけは、動きを減らす設定でも 0.01ms に落とさない。不透明度の変化だけに使う。
- 指に 1:1 で付いてくる動きは、設定に関係なくそのまま（指が動かしているので、勝手な動きではない）。
  離した後の着地のばねは、設定が有効なら目標の位置へ置いてフェードで見せる。
- 弾み（momentum の行き過ぎ）は、設定が有効なら使わない。

### 今の一括制御（全 duration を 0.01ms）は変えない

`src/styles/motion.css` の末尾で、動きを減らす設定のときに `--Motion-Duration-*` を全部 0.01ms に
落としている（transitionend を待つ実装が止まらないよう 0 ではなく 0.01ms）。この回では **変えない**。

- 理由: 同じ duration トークンを、位置の動き（`transition-transform`・slide・scale）と
  フェードの両方が共有している（`src/components` の 26 ファイル、うち 20 か所前後が位置・大きさの動き）。
  トークンを 0.01ms 以外へ戻すと、利用側すべてでスライドや拡大まで復活し、
  動きを減らしたい人にかえって悪い。トークン 1 つの差し替えでは「動きだけ消してフェードは残す」を
  表せない。
- 代わりに: 部品ごとに、設定が有効なときだけ位置の動きを外し、`--Motion-Duration-Crossfade` の
  フェードに置き換える。指で動かす部品（シート・SwipeRow・Toast）の回で順に入れる。
- 利用側への影響: この回では無し（新しいトークンを足しただけで、既存トークンの値は同じ）。

native は `useReduceMotionState`（`src/native/components/use-reduce-motion.ts`）で設定を読む。
対応している部品: Sheet（snapPoints あり・なし）・SwipeRow・Toast・Celebration・CelebrationDialog・Skeleton・
絵文字の弾み（`use-emoji-bounce`）・押下の縮み（`use-press-scale`）。
Dialog・Popover・CoachMarkOverlay・ImageGallery は Modal の `animationType="fade"`（位置を動かさないフェード）なので、
設定が有効でもそのままでよい（作法の「フェードまでは消さない」に当たる）。

### 透明度を下げる設定（native の GlassView）

iOS の「透明度を下げる」が有効なときは、native の `GlassView` が中身の後ろに不透明な面を敷き（ぼかし・半透明を隠し）、上辺の光をやめ、
ガラスの明暗（tint）と同じ明暗の不透明な面（`surface.primary` / `surface.inverse`）で描く。
色付きのガラス（`tintColor` / `backgroundFill` を渡したもの。ブランド色のガラスの FAB 等）は、その色を不透明にして使う
（上の白い文字・アイコンを白い面に乗せない）。
利用側が `style` で背景を透明・半透明にしていても（BottomSheetFrame / KeyboardAwareSheetFooter の glass）不透明な面で上書きし、
不透明な色を明示していればその色を使う。
外側の部品（Liquid Glass / BlurView / View）は設定で入れ替えないので、切り替えても中身（入力中の値・スクロール位置・フォーカス）は作り直されない。
Web の `glass.css` の `prefers-reduced-transparency` と同じ考え方。設定の購読は
`src/native/components/use-reduce-transparency.ts`（全体で 1 つ）。Android・react-native-web には同じ設定が無いので従来どおり。

## 部品ごとの対応表（2026-12-17 時点）

○ = 対応、△ = 一部、× = 未対応、— = 該当しない。後の回で × を埋める。

| 部品 | 掴む（1:1） | 投げる（速度→ばね） | 着地の予測 | 途中で掴み直す | 端で粘る | 動きを減らす設定 |
|---|---|---|---|---|---|---|
| Web `Sheet`（`swipeToClose`・`snapPoints`・下シート） | ○ | ○ 弾いて閉じると、その速度のままばねで消える | ○ snap は勢いのまま止まる位置で段を選ぶ（減速 fast） | ○ 開く途中・戻る途中・段を移る途中に掴める（閉じる途中は掴めない） | ○ snap の一番上の段より上（閉じられないときは一番下の段より下）。swipeToClose の下シート・ドロワーは開いた位置で止める | ○ 出入りはフェード、着地は置くだけ |
| Web `SwipeRow` | ○ | ○ 離した速度を初速に momentum のばね | ○ `pickSnapPoint`（fast） | ○ 動いている途中・開いた行を掴んでも跳ばない | ○ 両端で粘る（開く側はアクションの帯が伸びる） | ○ 離した後はばねを使わず行き先へ置く |
| Web `Toast` | ○ 下（入ってきた向き）へ払う | ○ 戻りは初速つきのばね、消えるときは払った速度のまま下へ | ○ 予測位置が高さの半分を越えたら消す（fast） | ○ 戻る途中で掴める | ○ 上へは粘る | ○ 入場・退場を Crossfade のフェードに置き換える |
| Web `ImageGallery` のスワイプ | × 離した時の差分 40px だけで判定 | × | × | — | × | — |
| Web ドラッグ横送り（`useDragScroll`） | ○ | × 離すと止まる | × | — | — | — |
| native `Sheet`（snapPoints あり） | ○ | ○ `Animated.spring`（`scales.motion.spring`・初速 px/秒）。弾いて閉じると、その速度のまま下へ出ていく | ○ `pickSnapPoint`（fast）。予測が一番下の段の半分より下なら閉じる | ○ 入場・段を移る途中に掴める（閉じる途中は掴めない） | ○ 一番上の段より上（閉じられないときは一番下の段より下）。上限 120px、下に裾を伸ばす | ○ 入場はフェード、着地は置くだけ、弾いて閉じるとその場で閉じる |
| native `Sheet`（snapPoints なし） | — | — | — | — | — | ○ 入場はばね standard、設定が有効ならフェード |
| native `SwipeRow` | ○ | ○ `Animated.spring`（`scales.motion.spring`・初速 px/秒） | ○ `pickSnapPoint`（fast） | ○ 開いた行・動いている途中を掴んでも跳ばない | ○ 両端で粘る | ○ 離した後はばねを使わず行き先へ置く |
| native `Toast` | ○ 上（入ってきた向き）へ払う | ○ 戻り・退場とも初速つきのばね | ○ 予測位置が高さの半分を越えたら消す（fast） | ○ 入場・戻る途中で掴める | ○ 下へは粘る | ○ 位置の動きを止め、Crossfade のフェードで出し入れ |
| native `Slider` | ○ | — | — | — | — | — |

土台の回（#969）で入ったのは関数とトークンだけ。Web の Sheet は #972（下の節）、SwipeRow・Toast（Web・native）は #975、
native の Sheet は 0800 の回（下の「native の Sheet の動き」）で埋めた。
並び: Web のシート → SwipeRow・Toast・触覚 → native のシート。

Web の SwipeRow・Toast は `src/lib/use-spring-driver.ts`（requestAnimationFrame で 1 本のばねを動かし、
transform を要素へ直接書く）で動かす。消えた Toast を退場が終わるまで描き続けるのは `src/lib/use-presence-list.ts`。

## 触覚

動きが「決まった」瞬間に軽い触覚を出す（SwipeRow の開閉が変わった・Toast を払って消した・Sheet〔Web・native〕が
掴んだときと違う段に落ち着いた〔`selection`〕）。Sheet は閉じる操作では鳴らさない（Toast は払って消す操作が
「決まった」ことを知らせるが、Sheet の閉じるは snapPoints の無い下シートやドロワーにも共通の動きで、
段の移動だけを触覚の対象にそろえた）。
DS は触覚のライブラリに依存せず、利用側が `HapticsProvider` / `configureHaptics` で関数を渡す。
使い方と expo-haptics・Capacitor Haptics の接続例は [haptics.md](./haptics.md)。

## Web の Sheet の動き（2026-12-17）

`src/lib/sheet-motion.ts` の `createSheetMotion`（駆動部）と `useSheetMotion`（React とのつなぎ）が、
下シート（`bottom` / `bottom-glass` / `float` / `float-glass`）・snap・swipeToClose の下シートとドロワーの
出入り・ドラッグ後の着地・段の移動を 1 本のばねで動かす。上シート・swipeToClose でないドロワーは
従来どおり CSS の keyframe。

- **表示は自前で管理する（Radix の Presence に任せない）**。Radix は閉じるとき CSS の keyframe の
  終わり（animationend）しか待たない。keyframe は 1 本の決まった曲線で、指の速度を初速にできず、
  動いている途中の位置から始められない（途中で掴むと computed の行列を読み、inline の transform より
  強い animation を外す細工が要る。横ドロワーは実際に「離すと 0 へ跳ね戻ってから keyframe で消える」
  不具合を持っていた）。そこで Portal に `forceMount` を渡し、閉じたあとも「出ていく動きが終わるまで」
  Content を描き、終わったら外す。位置と速度を 1 か所で持つので、開く途中で閉じる・閉じる途中で
  開き直す・掴む・投げるが、どれも今の位置と速度から続く。
- **指が動いても React は描き直さない**。transform・背景の暗さ・（snap の）中のスクロール領域の高さは
  要素に直接書く。snap の途中の比率は consumer の `setActiveSnapPoint` にだけ従来どおり知らせ、
  Sheet 自身の段（`data-snap-active`）は離したときに決まる。
- **親が受け入れなかったら戻す**: 制御版で親が閉じない・段を変えないときは、離した次のフレームで親の値の
  位置へばねで戻る（swipeToClose は先に開いた位置へ戻し始め、親が閉じたら出ていく向きへ切り替える）。
- **動いている途中を掴んだ回**は、開く向きへ押しても指に付いてくる（下シートはハンドルか、指の下に
  スクロールする領域が無いときだけ）。止まっているシートは従来どおり閉じる向きのドラッグだけを受ける。
- **閉じる判定**: swipeToClose は従来どおり「高さ（幅）の 30% を超えた」か「0.5px/ms を超える速さで弾いた」。
  ただし開く向きへ 0.5px/ms を超えて弾いて離したら閉じない。
  速度は `createVelocityTracker`（止めてから離したら 0）。snap は「勢いのまま止まる位置」が一番下の段の
  半分より下なら閉じる。
- **ばねの使い分け**: 開く・戻る・段を外から変える・閉じるは standard。snap を投げて段へ着地するときだけ
  momentum（指を止めてから離したときは standard）。閉じるときは閉じた位置の 1 割先を目標にして、
  画面の外へ出た所で終える（ばねの漸近する尾を待たない）。rAF が止まる環境でも 1.2 秒で閉じきる。
- **開いた位置より先**: 下端・横の端に貼り付いた面（swipeToClose の下シート・ドロワー・下シート）は、
  開いた位置より開く向きへは行かない（隙間が見えるため。ばねが行き過ぎてもそこで止める）。
  snap は下に同じ地の「裾」を伸ばしてあるので、一番上の段より上へ引ける（端の抵抗は 120px で頭打ち）。
- **レイアウトの無い環境**（jsdom・`display:none` の中）では動かさずに置き、閉じたら同じ描画のうちに外す
  （テストは従来どおり閉じた直後に Content が無い）。
- **確認**: `__tests__/browser/sheet-interruptible.test.tsx`（実ブラウザで掴み直し・投げ・端の抵抗・
  背景の暗さ・描き直し無し・動きを減らす設定）、`__tests__/sheet-motion.test.ts`（駆動部）、
  `__tests__/sheet-snap-momentum.test.tsx`（段の選び方）。

### snap を中身から引く（Web・2026-12-18）

native の Sheet（#988 / #989）と同じく、iOS 標準のシート（`UISheetPresentationController` の
`prefersScrollingExpandsWhenScrolledToEdge`）の決まりで、中身（本文）から始めた指でもシートを動かす。

- **判定**（`decideSnapBodyGesture`）: 6px の遊び幅を越えてから決める。横向きが勝つ指は中身のもの。
  中身が一番上なら下向きはシート。一番上の段でない段では、中身が一番上なら上向きもシート（先に広がる）。
  一番上の段での上向き・中身がスクロールの途中の指は中身のスクロール。中身が収まっていてスクロールしない
  ときは、一番上の段でも上向きはシート（端の抵抗）。
- **「中身が一番上」**は指を置いた時点で決める。押した所から中のスクロール領域までの縦スクロール
  （入れ子のリストを含む）がすべて一番上のとき。慣性で動いている途中は一番上ではない。
- **掴む所**: 向きが決まった点を起点にして指に 1:1（遊び幅の分だけ跳ばない）。動いている途中のシートは、
  決まった時点でその場で止めて指に渡す。一番上の段へ移る途中は「一番上の段に止まっている」と見なさない
  （上向きの指でも掴める）。掴んだ後の動き・離したときの段・速度・閉じる決まり・触覚は、
  つまみと同じ `startDrag` / `moveDrag` / `releaseDrag` を通す。どちらが指を持っているかは 1 つに決める
  （二重に動かさない）。
- **一番上の段に着いた瞬間**: 同じ指のままでは中身はスクロールしない（一番上の段より上は端の抵抗で粘る）。
  離した次の指から中身がスクロールする。native と同じで、ブラウザも preventDefault した指のスクロールを
  途中から始め直せない。
- **タッチ**: 中のスクロール領域に非 passive の `touchmove` を付け、シートが受け取ると決めた指だけ
  `preventDefault` する（pointer だけだと、pan-y の中身ではブラウザがスクロールとして指を取り、
  pointercancel で途切れる。swipeToClose と同じ作り）。`touch-action` は変えない（スクロールの途中の
  下の段でも中身をスクロールできるようにするため）。中のスクロール領域は `overscroll-behavior-y: none`
  （一番上で下へ引いたとき、iOS のバウンスが遊び幅より先に指を取ると preventDefault が効かないため）。
  マウス・ペンは pointer で受け、同じタッチの pointer イベントは無視する。
- **中身の部品**: マウス・ペンでシートを中身から引いた直後の、シートの中の click は 1 回だけ捨てる
  （押せる部品の上から引いても押下にしない。次に押すか 0.3 秒で外す）。タッチは動かした指に click が
  出ない（タップと認識されない）ので何もしない。タップは押せる。DOM 上で中のスクロール領域の外
  （中身から開いた Select の一覧など Portal の中）から始めたマウスの操作は受けない。中身から押した後、まだ向きが決まらないうちに Portal の中へ動いたマウスの操作も受けない（#1013。Select・メニューを押したまま項目まで動かして離す選び方。swipeToClose の下シート・横ドロワーも同じ）。#787 の除外（入力欄・Slider・`data-no-swipe`・
  マウスで文字の上から始めたドラッグ）は swipeToClose と同じ。中身から引かせたくない領域は
  `data-no-swipe` を付ける（呼び出し側で全体を戻す prop は足していない。native にも無い）。
- **既知の制限**: タッチの取り合い（preventDefault が間に合うか）は chromium の本物のタッチでしか
  確かめていない。iOS Safari・Android Chrome の実機は未確認。ペン（Windows 等）は pointer だけで受けるので、
  中身がスクロールできる所ではブラウザのスクロールに取られて途切れることがある。consumer が中身の中に
  自分で作ったスクロール領域（入れ子のリスト）のバウンスは止めない。
- **読み上げ・キーボード**: 変えていない（↑/↓ で段を移す・フォーカスは従来どおり）。動きを減らす設定は
  つまみと同じ（着地は置くだけ）。
- **確認**: `__tests__/sheet-snap-body-pull.test.tsx`（判定・タッチとマウスの経路・除外・ボタン）、
  `__tests__/browser/sheet-interruptible.test.tsx` の「中身から引く」（chromium の本物のタッチで
  ブラウザのスクロールとの取り合い）、Storybook の `SnapBodyPullMouse`（chromium / WebKit の play）。

## native の Sheet の動き（2026-12-17）

`src/native/components/Sheet.tsx`（RN の `Animated` と `PanResponder` だけ。reanimated・gesture-handler は使わない）と、
判定の純ロジック `src/native/sheet-snap-gesture.ts`。Web の Sheet と同じ決まりで動かす。

- **位置は 1 本の `Animated.Value`（translateY、native driver）**。指が動いても React は描き直さない
  （`setValue` だけ）。背景の暗さはこの値の interpolate で、指の位置に連動する。
- **途中で掴む**: 入場・段の移動の途中にハンドル（触れた時点）か本文（遊び幅 6px を越えた時点）で掴むと、
  `stopAnimation` で受け取った見えている位置から指に付いてくる。native driver の値は非同期でしか読めないので、
  届くまでは動かさない（止めた位置のまま）。遊び幅の分は指の移動から引き、掴んだ瞬間に跳ばない。
  動かさずに離したら続きをする。入場の途中で掴んだときは入場を「完了」として扱い、#248 の保険で
  最終位置へ跳ばさない。閉じる途中は掴めない（閉じ通知の後で開き直す経路を作らない）。
- **ハンドルは本文の中**: ハンドルの PanResponder は本文の Animated.View の中にあり、ハンドルを動かすたびに RN は
  祖先の本文にも onMoveShouldSetResponder を聞く。本文が true を返すと、ハンドルに手放すかを聞く「前に」本文の
  grant が実行される（ResponderEventPlugin）。共有の grant が掴みを作り直すと、起点が今の位置へ進み、シートが
  「各点での掴んだ所からの指の移動量」の合計だけ動く（2026-12-17 に受付がシミュレーターで実測）。Sheet の
  PanResponder が指を持っている間（掴んだ位置が届かず保険で戻した後も含む）は本文で掴み直さない。grant の後に
  断られた（onPanResponderReject）掴みは取り消し、その指の間は本文で掴もうとしない。`__tests__/native-sheet-nested-responder.test.tsx`
  が RN と同じ順番の responder で固定する。
- **中身（本文の ScrollView）から引く**（iOS 標準の UISheetPresentationController に合わせる）: 判定は
  `shouldCaptureDrag`。一番上の段では、指を置いた時点で中身が一番上（`SCROLL_TOP_EPSILON` = 1pt 以内。バウンス中の
  負の値も含む）のときの下向きだけシートが受け取る。上向き・スクロールの途中から始めた指・横向き（|dx| >= |dy|）は
  中身に任せる。下の段では縦の動きを上下とも受け取る（先にシートを広げる）。中身が収まっていてスクロールしない
  （`contentFitsViewport`）ときは一番上の段でも上下とも受け取る（上へは端の抵抗で少し伸びる）。
  - **実機の順番（確認済み・受付の iOS シミュレーターでの実測、2026-12-17 23:03〜23:06、PR #988 の ffc5e1b）**:
    中身から下へ引くと、ネイティブのスクロール（一番上ならバウンス）が始まり、本文の PanResponder には grant も
    reject も一度も来なかった（`-debugSheet` の表示が更新されない）。6.7pt ずつの move でも掴まれないので、JS には
    6pt 以上の move が届く前に指が切れている、と見ている（**仮説**: UIScrollView の pan が始まると JS のタッチが
    touchCancel で取り消される。RN のソースでは、RCTSurfaceTouchHandler（`React/Fabric/RCTSurfaceTouchHandler.mm`
    380〜408 行）は子孫の gesture recognizer には止められない作りで、取り消しの経路は RN の中に見えない。
    UIScrollView の `touchesShouldCancelInContentView`（`RCTScrollViewComponentView.mm` 730〜735 行）は、祖先が
    JS の responder のときだけ NO を返す。確かめ方: 下の `-debugSheet` の「中身の指」の行で `cancel 1`・`move 0` か）。
  - **バウンスでシートを動かす（指が切れても動く経路）**: 中身の ScrollView 自身のネイティブのイベントを使う。
    `onScrollBeginDrag` で中身が一番上（`canStartBouncePull`）なら、そのドラッグの間 `onScroll` の負の
    `contentOffset.y`（バウンス）の量から指の量を推定してシートを動かす（`estimateFingerFromBounce`。UIScrollView の
    抵抗の式 `(1 - 1 / (x * c / d + 1)) * d`、c = 0.55 の逆。**仮説**: 係数は iOS の実装を読めないので、実機の
    `-debugSheet` の「指の量」と実際の指の量で確かめる）。中身のバウンスは同じ量だけ上へ打ち消す（`contentCounterY`。
    native driver の `Animated.event` で contentOffset.y を受け取るので、JS の遅れで中身が揺れない）。離したら
    （`onScrollEndDrag`）つまみと同じ決まりで段を決め、バウンスが戻りきるまで打ち消しを続ける。
    - JS に指が届き続けているとき（`onTouchMove` が来る）は、推定ではなく指の位置で動かす。起点はネイティブのドラッグが
      始まった時点の指の位置（スクロールの遊び幅の分は数えない。跳ばない）。途中で切れたら、最後の量から推定で続ける。
    - 推定の量は、前にシートへ渡した量と半分ずつならしてから渡す（`smoothBouncePull`、割合 0.5）。ScrollView がバウンスを
      「画面に対する指の量」で決めていれば、数フレームで指に追いつく（1:1）。「シートと一緒に動く自分の位置からの指の量」で
      決めていれば、シートを動かすとバウンスが減るので、ならさずに渡すと毎フレーム指と 0 を行き来する。ならすと指の約半分で
      すぐ落ち着き、揺れない（**仮説**: どちらの測り方かは確かめていない。`-debugSheet` の `指の量` と `g.dy` で見分ける）。
      差分で積み上げる案（今の位置 + 推定）は、前者の測り方だとシートが止まらず流れていくので採らない。離す時点で、ならしの
      遅れを最後の推定まで取り戻す（止めてから離せば、どちらの測り方でも落ち着き先と同じ値）。
    - 上向き（中身が上へスクロールしている間）は、これまでどおり中身のもの。
    - **中身が一番上でない所から始まったドラッグ（2026-12-18）**: iOS 標準のシートは、中身がスクロールした状態から下へ引くと、
      中身が一番上まで戻った後、同じ指のままシートが下がる。受付の実測（#992 の main.jsbundle、0.9 の段で中身が約 2pt
      スクロールした状態から説明文の上で下へ 67pt）では、シートは動かず、中身が一番上を越えて −25 ほど引っ張られて戻った
      （**確認済み**: 受付の `-debugSheet`。#992 で悪くなったものではなく、`-sheetModalTakesTouch 1` でも同じ）。
      本文の responder はこの指を掴まない（掴むかは指を置いた時点の中身の位置で決める。`touchStartScrollTopRef`）ので、
      指は中身のネイティブのスクロールが持ち、バウンスの経路はドラッグの始まりで一番上でなかったので動かなかった。
      - 直し: ドラッグの始まりで一番上でなくても、位置以外の決まり（`canHandOffBouncePull`）を満たせば待ち（armed）にし、
        ドラッグの途中の `onScroll` で中身が一番上（1pt 以内）に着いたら、そこから先のバウンスでシートを動かす
        （一番上から始まったドラッグと同じ処理。打ち消しもその時点から掛ける）。シートへ渡すのは一番上を越えた分だけ
        （中身を一番上へ戻すのに使った指の量は入らない）。JS に指が届いているときは、一番上に着く指の位置
        （`fingerYAtScrollTop`: 中身はスクロールの範囲では指に 1:1 で付くので、今の指の位置 + 残りの位置）を起点にする。
        届いていなければ、これまでどおりバウンスの量から推定する（推定はもともと一番上からの量）。
      - 一番上から始めたドラッグで中身が上へスクロールした後、また一番上へ戻った場合も同じく待ちに戻り、同じ指のまま
        シートが下がる（これまでは、そのドラッグではシートは動かなかった）。
      - 一番上に着く前に止めて離した・指を離した後の慣性で一番上を越えた、ではシートは動かない（ドラッグの途中だけ）。
      - 選ばなかった案: 中身が一番上に着いた時点で本文の responder が指を引き継ぐ。RN の ScrollView は responder になって
        からスクロールを見ると手放さない（`Libraries/Components/ScrollView/ScrollView.js` 1404〜1406 行の
        `_handleResponderTerminationRequest`・1145〜1146 行）ので本文の grant は断られる。さらに、ネイティブの pan を
        途中で止めるには `scrollEnabled` を切るしかなく、受付の実測ではネイティブのスクロールが始まった後に JS へ指が
        届かないことがある（12-17 の実測）ので、届く前提の引き継ぎは働かない場面が残る。バウンスの経路は実機で動いている
        仕組みをそのまま使える。
      - 中身の contentOffset.y はネイティブでは負になる（UIScrollView のバウンスは止めていない）が、シートを動かしている間は
        同じ量だけ上へ打ち消すので、画面の上では中身は下へずれない（一番上から始めた指と同じ）。`bounces` を切る案は、
        負の位置の `onScroll` が来なくなり、JS に指が届かないときにシートを動かす手がかりが無くなるので採らない。
      下へ引いた後に始めの所より上へ戻して中身がスクロールしてから離したら、弾きにせず元の段へ戻す。
    - 下の段でも、一番上から下へ引けばシートが動く。下の段で中身から上へ引いてシートを広げる動きは、この経路では
      扱えない（中身が普通にスクロールする）ので、下の「低い段で中身のスクロールを止める」で扱う。
    - Android の ScrollView はバウンスしない（contentOffset.y が負にならない）ので、この経路は働かない。
    - 確認は `__tests__/native-sheet-nested-responder.test.tsx` の「実機の順番」の節（触れる → 少し動く →
      ネイティブのドラッグが始まり、JS の指は touchCancel で切れる、の順番を再現）。
  - **低い段で中身のスクロールを止める（2026-12-18）**: iOS 標準のシートは `prefersScrollingExpandsWhenScrolledToEdge`
    （既定 true）で、一番上の段でないときに中身を上へスクロールしようとすると、先にシートが大きい段へ広がる。
    受付の実測（#988 の d5e2d2d、2026-12-18 の依頼に記載）では、0.5 の段で中身から上へ引くと中身がスクロールし、
    シートは広がらなかった。0.9 の段で下へ引いたときの記録は `中身の指 … cancel 0`・「指の位置」の経路・
    `掴み 1・断られ 0`（バウンスの経路の掴みだけ）で、JS の `onTouchMove` は届き続けていたのに本文の responder の
    grant は来ていない（**確認済み**: 受付の `-debugSheet` の表示）。grant が来ない理由は確かめていない（**仮説**:
    ネイティブのスクロールが先に始まり、本文が掴む前にバウンスの経路が指を持った。確かめ方: 中身のスクロールを止めた
    この版で `掴んだ所` が `6pt の move` になるか、`JS の指の位置（grant なし）` になるか）。
    - 一番上の段でない段で、中身が一番上（1pt 以内）に止まっている間は、中身の `scrollEnabled` を false にする
      （`shouldLockContentScroll`）。ネイティブのスクロールが始まらないので、中身から引いた指は本文の PanResponder が
      遊び幅 6pt を越えた所で掴み（下の段は上下とも受け取る `shouldCaptureDrag`）、つまみと同じ共有の処理で動かす。
      RN の ScrollView は onScroll でしか responder を取りにこない（`Libraries/Components/ScrollView/ScrollView.js` の
      `_handleScrollShouldSetResponder`。onMoveShouldSetResponder は持たない）ので、スクロールが止まっていれば本文が
      取れる（**確認済み**: RN 0.86 のソース。`scrollEnabled` は `RCTScrollViewComponentView.mm` 354 行で
      UIScrollView の `scrollEnabled` にそのまま渡り、pan を止める）。
    - 中身のボタンのタップ: 本文は遊び幅を越えるまで掴まないので、タップはボタンのもの。越えたら RN がボタンに手放すかを
      聞き（Pressable は手放す）、ボタンの押下は取り消される。
    - 決め直すのは、段が決まったとき（`moveTo`・入場）と、中身の位置が変わったときだけ（指が動く間は描き直さない）。
      中身のネイティブのドラッグ・慣性の途中は決め直さない（途中で `scrollEnabled` を切って動きを断ち切らない）。
      ゆっくり離したドラッグ（`onScrollEndDrag` の速さが `LOCK_SETTLE_VELOCITY` = 0.05pt/ms 未満）はその場で、
      速く離したら `onMomentumScrollEnd` で（慣性が始まらなければ 150ms 後に）決め直す。0.9 から中身のバウンスで
      0.5 へ下ろしたときは、バウンスが戻りきって一番上に止まってから止める。
    - **一番上の段に着いた後、同じ指では中身をスクロールしない**（端の抵抗で粘る）。離すと一番上の段へ戻り、
      中身のスクロールを戻すので、次の指から中身がスクロールする。iOS 標準は同じ指のまま中身のスクロールへ続く。
      選ばなかった案: 一番上の段に着いた後の指の量を JS から `scrollTo` で中身へ渡す（同じ指で続けられるが、慣性が無く
      離した瞬間に止まり、JS の遅れで中身が指に遅れる。ネイティブのスクロールとは手触りが違うので採らない）。
    - 中身がスクロールの途中（一番上の段でスクロールしてから、つまみで下の段へ下ろした等）のときは止めない。その指は
      中身のもの（上へ引くと中身がスクロールする）。一番上まで戻って止まったら止める。
    - 止めないとき: Android（確かめていないので今までどおり）・画面の読み上げ中（3 本指のスクロール等で中身を読める
      ように。`AccessibilityInfo.isScreenReaderEnabled` で読み上げが無いと確かめられるまでは止めない）・キーボードで
      作業領域が縮んでいる間（中身をスクロールして入力欄を出す）。
    - 保険（grant が来ないとき）: 止めた後も本文の grant が来ない場合に備え、本文に届いた指（`onTouch*`）が
      `shouldCaptureDrag` を満たした所で、その指の位置で動かす（`-debugSheet` の `掴んだ所` が
      `JS の指の位置（grant なし）`）。入力欄など指を手放さない部品に断られた指も同じ（#988 の「JS に指が届き続けるとき」
      と同じ扱い）。RN は responder の問い合わせ・grant を `onTouch*` より先に回す（`ReactFabric-prod.js` 1167〜1170 行の
      eventPluginOrder）ので、同じタッチで本文が掴んだら保険は動かさない。この経路ではボタンの押下は取り消せない
      （responder の受け渡しが起きないため。本文の掴みを断った部品にも、指を離したときに release が届く。Pressable なら
      指が押した所から十分離れていれば押下にならないが、近くで離すと押下が成立しうる）。
      - **受付の実測（2026-12-18、#989 の main.jsbundle）**: 低い段のすべての経路で `掴んだ所` は `JS の指の位置（grant なし）`
        だった（**確認済み**: 受付の `-debugSheet` の表示）。ただし、離したときの記録は保険の経路の掴みで作り直されるので、
        その前に本文が grant されて今の持ち主に断られていても `掴み 1・断られ 0` と出る（**確認済み**: `sheet-release-debug.ts`
        の `abandon` が記録を閉じ、保険の `grant` が新しい記録を作る）。「grant が一度も来なかった」は確かめられていない。
      - **grant が来ない理由の候補（仮説。確かめ方は `-debugSheet` の 4 行・`examples/native-device-review/README.md`）**:
        (1) responder の仕組みが本文まで問い合わせていない（`本文への問い合わせ` が 0。JS だけでは直せない）、
        (2) 問い合わせは届くが本文が掴まないと答えた（`最後の答え いいえ（理由）`。gestureState が move を取りこぼして
        `答えの材料` の指の量と gestureState がずれる等）、(3) 本文は掴んだが今の持ち主に断られた（`本文の grant 1・断られ 1`）。
        RN 0.86 のソース（`ReactFabric-prod.js` の ResponderEventPlugin、`PanResponder.js`、`ScrollView.js`）を読んだ範囲では、
        中身の文字の上から引いた指で (1)〜(3) のどれが起きるかは決めきれなかった。
      - **判断の指の量を保険と同じにする（2026-12-18）**: 本文が move で掴むかは、保険の経路と同じ「触れた所からの指の位置」
        （touchHistory の触れた所と今の位置。読めなければ保険の経路が覚えた触れた所）で決める。gestureState.dy は capture の
        たびに足し込む量で、move を取りこぼすと実際の指よりずれる。同じ量で決めれば、本文に問い合わせが届く限り、保険と同じ
        move で本文が掴み、中身のボタンには RN が手放すかを聞くので押下は取り消される（Pressable は手放す）。判断を指の位置で
        決めて gestureState が数えていないまま掴んだときは、grant の直後に同じタッチの move が届き、g.dy に掴む前の量が
        入っているので、そこを起点に置き直す（掴んだ瞬間に遊び幅の分だけ跳ばない）。前の指の印（断られた・スクロールした）は
        `onTouchStart` でも消す（capture が届かないと古い印で判断が止まる）。
      - **入力欄**: iOS の TextInput は本文の掴みを断る（`rejectResponderTermination` の既定 true）ので、入力欄から引いた指は
        保険の経路で動く。離した所が入力欄の近くだと TextInput の押下（`TextInput.js` の onPress）でフォーカスが入るので、
        保険の経路で動かした指で入ったフォーカスは外す（触れた時点でその入力欄にフォーカスがあればそのまま、別の入力欄に
        あればそちらへ戻す。タップ・指の取り消しでは何もしない）。
      - **受付の実測（2026-12-18、#991 の main.jsbundle）**: 0.5 の段で上のボタンの上から引くと本来の経路
        （`本文への問い合わせ 触れた時 1・move 1`・`本文の grant 1`）、説明文（文字）の上から引くと保険の経路
        （`触れた時 1・move 0（capture 0）`・`本文の grant 0`。`中身の指 move 22` は届いていた）。(1) だった（**確認済み**:
        受付の `-debugSheet` の表示）。
      - **(1) の理由（確認済み: RN 0.86 のソース）**: RN の `Modal`（`RCTModalHostView`）は触れた時点の問い合わせに必ず true を
        返す（`Libraries/Modal/Modal.js` 347 行の `onStartShouldSetResponder`・367〜369 行の `_shouldSetResponder`。「Modal の外へ
        指を泡立たせない」ため）。触れた時点の問い合わせは触れた所から外側へ順に聞く（`ReactFabric-prod.js` 663〜672 行の
        `traverseTwoPhase$1`、817〜842 行で最初に true を返した部品が responder）。onPress の無い文字（`Text.js` 152〜160 行。
        responder を取らない）・余白・本文（`onStartShouldSetPanResponder` は false）は取らないので、外側の Modal が responder に
        なる。その後の move の問い合わせは、responder と触れた所の共通の祖先から外側にしか聞かない（同 770〜812 行。共通の祖先が
        responder 自身なら、それも飛ばす `accumulateTwoPhaseDispatchesSingleSkipTarget`）。共通の祖先は Modal なので、Modal の
        内側の本文には capture も bubble も届かない（`move 0（capture 0）`）。`onTouch*` は responder と関係なく触れた所から泡立つ
        （ReactNativeBridgeEventPlugin）ので本文に届く。押せる部品（Pressable・DS の Button）・入力欄は触れた時点で自分が
        responder になるので、共通の祖先はその部品で、本文は問い合わせを受けて掴める（`move 1`）。
        Modal が responder でも iOS のスクロールが止まらないのは、Modal の中身が Modal 自身（`RCTModalHostViewComponentView`）の
        下ではなく、別の view controller の view の下に描かれるため（**仮説**: ScrollView の祖先の view をたどる
        `_shouldDisableScrollInteraction`（`RCTScrollViewComponentView.mm` 566〜582 行）に Modal が入らない。確かめ方は 0.9 の段で
        文字の上から上へ引いて中身がスクロールすること。受付の #991 の実測で中身はスクロールしていた）。
      - **0.9 の段で経路が分かれていた理由**: 文字の上から下へ引くと、上と同じく本文に問い合わせが来ないので、中身のネイティブの
        バウンス（#988 のバウンスの経路）で動く。入力欄の間の部品（Pressable）の上からは、部品が responder なので本文が 6pt で
        掴み（本来の経路）、中身のスクロールを止める（本文が掴んでいる間の `scrollEnabled=false`。#988）。
      - **直し（2026-12-18、iOS）**: 本文の触れた時点の問い合わせ（bubble の `onStartShouldSetPanResponder`）で、問い合わせの
        泡立ちを止める（`stopPropagation`）。ResponderEventPlugin は問い合わせの部品を順に回す間 `isPropagationStopped` を見て、
        止まったら次の部品に聞かず、誰も responder にしない（`ReactFabric-prod.js` 820〜841 行）。bubble は内側から外側へ聞く
        ので、中身の部品（押せる部品・入力欄）・中身の ScrollView（キーボード表示中のタップでキーボードを閉じる
        `_handleStartShouldSetResponder`、`ScrollView.js` 1444〜1461 行）・つまみが取った指では、本文のここは呼ばれない。
        誰も取らなかった指だけ、Modal の手前で止まる。誰も responder でなければ、move の問い合わせは触れた所から外側へ聞き直される
        （同 770〜812 行の `else JSCompiler_temp = targetInst`）ので本文に届き、押せる部品の上からと同じく本文が 6pt で掴む。
        中身がスクロールを始めれば ScrollView が取る（`onScrollShouldSetResponder`）。Android は今までどおり（止めない）。
        - 選ばなかった案: 中身の ScrollView の中に「触れた時点で取って、頼まれたら手放す」受け皿の View を置く（最初の実装。
          独立レビューで差し戻し）。受け皿が JS の responder になると、受け皿の内側にある ScrollView（中身の中の横スクロールの部品）
          から見て祖先が JS の responder になり、iOS の ScrollView はスクロールを始めない（`RCTScrollViewComponentView.mm` 566〜582 行の
          `_shouldDisableScrollInteraction` を 730〜735 行の `touchesShouldCancelInContentView` が使う。`setIsJSResponder` は
          `blockNativeResponder` に関係なく立つ。`RCTMountingManager.mm` 274〜283 行）。止める方法は誰も JS の responder にしないので、
          どの ScrollView にも関わらない。
        - 0.9 の段の下向き（#988）の決まりは変えていない（一番上から始まった下向きの指はシートが受け取る）。経路だけが、文字の
          上からも押せる部品の上からと同じ `6pt の move` になる。バウンスの経路は、ネイティブのスクロールが先に始まって JS に
          指が届かなくなったときと、入力欄など手放さない部品が指を持っているときの経路として残す。
        - 中身の中の、move で指を取る部品（横スワイプの行など。触れた時点では取らない）も、文字の上から始めた指で問い合わせを
          受けるようになる（Modal が持っていたときは聞かれなかった）。
      - **引いた・スクロールした指で入ったフォーカス（2026-12-18）**: 保険の経路だけでなく、本文・つまみの掴み・中身の
        バウンスでシートを動かした指、中身をスクロールした指も対象にする（遊び幅 6pt を越えて動かした指だけ。タップ・動かさなかった
        指ではフォーカスは入る）。一番上の段で入力欄から少し下へ引くと、入力欄が指を持ったまま中身のバウンスの経路でシートが動き、
        指が入力欄の押下の範囲（Pressability の既定: 下 30pt・上と横 20pt）の中で離れるので押下になり、フォーカスが入っていた。
        押下は TextInput の中（Pressability）で決まり、外から取り消す公開の口が無いので、入ったフォーカスを外すだけ（focus と
        blur の命令が同じ処理の中で続けて出る。キーボードが一瞬出かかるかは受付の確認待ち）。離した後に遅れて入るフォーカス
        （ネイティブのフォーカス）は見張って `-debugSheet` に出すだけで、外さない（遅れて入った正当なフォーカスを外さないため）。
        中身のスクロールは、指で中身を引いている間（`onScrollBeginDrag`〜`onScrollEndDrag`）のものだけ数える（キーボードの出入りで
        入力欄を見せるスクロールなどは数えない）。
      - 残る制限: Pressable の `cancelable={false}` のように手放さない押せる部品から引いたときは、保険の経路で動き、近くで離すと
        押下が成立しうる（JS からは取り消せない）。footer（本文の外に重ねている）の文字・余白から触れた指は、今までどおり Modal が
        持つ（footer から引いてもシートは動かない。今までと同じ）。Modal の手前で止める直しは RN の内部の動き（問い合わせのループの
        `isPropagationStopped`）に頼るので、RN の版を上げたら `__tests__/native-sheet-rn-responder-assumptions.test.ts` で確かめる。追うのは最初の指だけ（identifier で見分ける）で、まだ動かしていないうちに 2 本目の指が
      触れたらその指は追わない。中身の慣性の終わり（`onMomentumScrollEnd`）は指で止めたときに来ないことがあるので、
      次のドラッグの始まりと、中身に触れた時点でも慣性の印を消す。段の組み（`snapPoints`）が後から変わったときも決め直す。
    - 選ばなかった案: 中身の上向きのスクロール（正の contentOffset.y）を打ち消してシートへ渡す（#988 のバウンスの打ち消しと
      同じ考え方）。中身のスクロールできる量（中身の高さ − 見えている高さ）しか指を追えず、短い中身では広げきれない。
      シートが動くと ScrollView の測る指の量が変わる（#988 の測り方の仮説と同じ不確かさ）。呼び出し側で今の動き
      （低い段でも中身がスクロールする）に戻す設定は足していない（iOS 標準と同じ決まりを既定にした。足すと Web 版との
      props の差の台帳と契約の更新が要るので、要るアプリが出たら足す）。
    - 確認は `__tests__/native-sheet-nested-responder.test.tsx` の「低い段で中身から上へ引くと、先にシートが広がる」の節。
  - **遊び幅より先にネイティブのスクロールが始まる（JS に指が届き続ける場合）**: iOS の ScrollView は 6pt より前にスクロール（一番上ならバウンス）を
    始めることがある。その onScroll で ScrollView が responder になると、スクロールを見た ScrollView は手放さない
    （RN の ScrollView の `_handleResponderTerminationRequest`）ので、本文は後から断られ、中身だけが動いていた
    （v2.25.0 以前からの動き）。本文は `onScrollShouldSetResponderCapture` で、ScrollView より先に同じ決まりで掴む
    （縦の移動は `SCROLL_CAPTURE_MIN_DY` = 1pt から）。本文が responder の間は、RN は本文の祖先にしか聞かないので
    ScrollView に取り返されない（ReactFabric の ResponderEventPlugin。responder と対象の共通の祖先から聞く）。
  - **中身のスクロールを止める**: Fabric の ScrollView は、祖先が JS の responder でもネイティブのスクロールを止めない
    （`_shouldDisableScrollInteraction` は `touchesShouldCancelInContentView` にしか使われない。旧 Paper は pan を
    止めていた）。本文が掴んでいる間は `scrollEnabled={false}` にして、シートと中身が二重に動かないようにする
    （描き直しは掴んだ・離したときだけ）。
  - 離したときの段の決め方（速さ・位置）はハンドルと同じ。中身のスクロールで掴んだときは、その時点から指に 1:1 で
    付いてくる。掴む前の指の移動（数 pt）はシートに反映しない（跳ばないため。move で掴むときの遊び幅 6pt と同じ扱い）。
    掴んでから 6pt 未満で離したらタップ扱い（元の段のまま）。scroll の `nativeEvent.timestamp` は秒なので、掴んだ時刻は
    touchHistory のタッチの時刻を使う。
  - 一番上から始めた指でも、その指の間に中身が上へスクロールしたら（一番上より先へ動いたら）、一番上へ戻って
    バウンスしても本文は掴もうとしない（スクロールを見た ScrollView に断られるだけなので、掴む・止める・戻すを起こさない）。
  - **動かない場合**: 触れた時点で指を取り、手放さない部品の上から始めた指。iOS の TextInput は
    `rejectResponderTermination` の既定が true で、本文の掴みを断る。`-debugSheet 1` では「動かず（断られた）」と出る。
  - 確認は `__tests__/native-sheet-nested-responder.test.tsx`（RN と同じ順番の responder に、ScrollView のスクロールと
    手放さない部品を足して再現）と `__tests__/native-sheet-snap-gesture.test.ts`（判定）。
- **投げる・着地の予測**: 速度は `createVelocityTracker`（`nativeEvent.timestamp`、px/秒）。行き先は
  `pickSnapPoint`（減速 fast・`flickVelocity` 400px/秒）。予測が一番下の段の半分を下回ったか、一番下の段より
  下で下へ弾いたら閉じる（dismissible のときだけ）。タッチの時刻が受け取った時刻と食い違うときは受け取った時刻の
  速度を使う（`chooseReleaseVelocity`）。実機確認アプリの `-debugSheet 1` で判断の中身を表示できる。
  投げたら momentum、止めてから離したら standard のばねで、初速を `Animated.spring` の `velocity`（px/秒）に渡す。
- **閉じる**: 閉じた位置の 1 割先を目標にしたばねで、閉じた位置に届いた所で終えて `onClose`
  （ばねの漸近する尾を待たない）。親が閉じなかったら掴んだ時点の段へ戻す（#797）。
- **端で粘る**: `rubberBandClamp`（d = 120px。Web と同じ）。越えた位置で掴み直したら
  `rubberBandClampInverse` で抵抗を掛ける前の位置を起点にする。パネルの下に同じ地の「裾」を伸ばし、
  上へ引いた・行き過ぎたときに下の隙間を見せない。
- **触覚**: 掴んだ時点の段と別の段へ行くことが決まった瞬間に `useHaptic()("selection")`。閉じるときは鳴らさない。
- **動きを減らす設定**: 入場は位置を動かさず Crossfade（150ms）で不透明度を上げる（背景の暗さも一緒に）。
  離した後は段へ置くだけ、弾いて閉じるとその場で閉じる（ほかの閉じ方と同じく Modal が消える）。指に 1:1 はそのまま。
  入場・段の移動の途中で設定が有効になった（初回の取得が onShow より遅れた・開いている間に変えた）ときは、
  動いているばねを止めて行き先に置く（snapPoints の無い Sheet も同じ）。
- **#588 との関係**: snapPoints の無いシートは、入場（ばね／フェード）が終わったら animated 値に頼らず
  固定値（translate 0・不透明度 1）で描く（#588 の対策をそのまま残し、フェードにも同じ扱いを足した）。
  snapPoints のシートは以前から animated の transform で動いている（段の移動に必要）。視差効果を減らす設定の
  入場フェードだけは、終わったら固定の不透明度 1 に切り替える。
- **確認**: `__tests__/native-sheet-snap-motion.test.tsx`（react-native-web の実物の Animated で、途中の掴み直し・投げ・
  端の抵抗・閉じる・触覚・動きを減らす設定）、`__tests__/native-sheet-plain-motion.test.tsx`、
  `__tests__/native-sheet-snap-gesture.test.ts`（判定の純ロジック）。実機の確認項目は
  `examples/native-device-review/README.md` の 7・8 と `contracts/native-device-verification.json`。

## 確認のしかた（実装する回で）

- 「途中で掴む」: 閉じる・戻るアニメの途中で掴み、面が指の位置から付いてくる（跳ばない）。
- 「投げる」: 短い距離を素早く弾いて、次の段へ行く。ゆっくり離すと元の段に戻る。
- 「端で粘る」: 端を越えて引くと、少しずつ重くなりながら付いてくる。離すと戻る。
- 「動きを減らす設定」: OS の設定を有効にして、スライドがフェードに置き換わり、フェードは見える。
- 計算は `__tests__/motion-spring.test.ts`（初速・途中の目標変更・減衰比 1 未満と 1・端の抵抗の単調性）。
