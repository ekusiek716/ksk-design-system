# さわり心地（押す・掴む・投げる）の原則

指で動かす部品（シート・SwipeRow・Toast・スライダー等）の動きの決まり。
計算の土台は `src/lib/motion/`（ばね・指の速度・着地の予測・端の抵抗）で、
Web は `ksk-design-system`、native は `ksk-design-system/native/ui` から同じ関数を使う。
値の正本は `src/styles/motion.css` の `--Motion-Spring-*` / `--Motion-Duration-Crossfade`。

> 出典: 考え方は公開スキル「apple-design」「gestures」（emilkowalski/skills、MIT。Apple の WWDC 2018「Designing Fluid Interfaces」の要約）を参考にした。コードは写していない。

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
- `createVelocityTracker` は直近 100ms の点に直線を当てはめて速度を出す。最後の点から 40ms 以上たって
  離した（止めてから離した）ときは 0 を返す。縦と横は別々に記録する。
- 時刻は同じ時計で揃える（Web は `PointerEvent.timeStamp`、native は `nativeEvent.timestamp`）。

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
今は Celebration・CelebrationDialog・Skeleton と絵文字の弾み（`use-emoji-bounce`）だけが対応している。

## 部品ごとの対応表（2026-12-17 時点）

○ = 対応、△ = 一部、× = 未対応、— = 該当しない。後の回で × を埋める。

| 部品 | 掴む（1:1） | 投げる（速度→ばね） | 着地の予測 | 途中で掴み直す | 端で粘る | 動きを減らす設定 |
|---|---|---|---|---|---|---|
| Web `Sheet`（`swipeToClose`・`snapPoints`） | ○ | △ 速度は閉じる判定だけ（`computeFlickVelocity`） | × 位置が一番近い段 | × 戻る途中で掴むと目標の位置から再開して跳ぶ | × 端で止まる | △ 一括制御でフェードまで消える |
| Web `SwipeRow` | ○ | ○ 離した速度を初速に momentum のばね | ○ `pickSnapPoint`（fast） | ○ 動いている途中・開いた行を掴んでも跳ばない | ○ 両端で粘る（開く側はアクションの帯が伸びる） | ○ 離した後はばねを使わず行き先へ置く |
| Web `Toast` | ○ 下（入ってきた向き）へ払う | ○ 戻りは初速つきのばね、消えるときは払った速度のまま下へ | ○ 予測位置が高さの半分を越えたら消す（fast） | ○ 戻る途中で掴める | ○ 上へは粘る | ○ 入場・退場を Crossfade のフェードに置き換える |
| Web `ImageGallery` のスワイプ | × 離した時の差分 40px だけで判定 | × | × | — | × | — |
| Web ドラッグ横送り（`useDragScroll`） | ○ | × 離すと止まる | × | — | — | — |
| native `Sheet` | ○ | × `Animated.timing` | × ±20/40px の固定しきい値 | × アニメ中は掴めない | × `RUBBER_MAX`=4px で実質壁 | × |
| native `SwipeRow` | ○ | ○ `Animated.spring`（`scales.motion.spring`・初速 px/秒） | ○ `pickSnapPoint`（fast） | ○ 開いた行・動いている途中を掴んでも跳ばない | ○ 両端で粘る | ○ 離した後はばねを使わず行き先へ置く |
| native `Toast` | ○ 上（入ってきた向き）へ払う | ○ 戻り・退場とも初速つきのばね | ○ 予測位置が高さの半分を越えたら消す（fast） | ○ 入場・戻る途中で掴める | ○ 下へは粘る | ○ 位置の動きを止め、Crossfade のフェードで出し入れ |
| native `Slider` | ○ | — | — | — | — | — |

土台の回で入ったのは関数とトークンだけ。SwipeRow・Toast（Web・native）は 0700 の回で埋めた。
並び: Web のシート → SwipeRow・Toast・触覚 → native のシート。

Web の SwipeRow・Toast は `src/lib/use-spring-driver.ts`（requestAnimationFrame で 1 本のばねを動かし、
transform を要素へ直接書く）で動かす。消えた Toast を退場が終わるまで描き続けるのは `src/lib/use-presence-list.ts`。

## 触覚

動きが「決まった」瞬間に軽い触覚を出す（SwipeRow の開閉が変わった・Toast を払って消した）。
DS は触覚のライブラリに依存せず、利用側が `HapticsProvider` / `configureHaptics` で関数を渡す。
使い方と expo-haptics・Capacitor Haptics の接続例は [haptics.md](./haptics.md)。

## 確認のしかた（実装する回で）

- 「途中で掴む」: 閉じる・戻るアニメの途中で掴み、面が指の位置から付いてくる（跳ばない）。
- 「投げる」: 短い距離を素早く弾いて、次の段へ行く。ゆっくり離すと元の段に戻る。
- 「端で粘る」: 端を越えて引くと、少しずつ重くなりながら付いてくる。離すと戻る。
- 「動きを減らす設定」: OS の設定を有効にして、スライドがフェードに置き換わり、フェードは見える。
- 計算は `__tests__/motion-spring.test.ts`（初速・途中の目標変更・減衰比 1 未満と 1・端の抵抗の単調性）。
