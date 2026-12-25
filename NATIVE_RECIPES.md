# KSK Design System Native Recipes

Native / Expo consumer は、新規 UI を作る前に `ksk-design-system/native/ui` の既存コンポーネントを確認してください。ローカル `ds/` に独自 wrapper を増やす前に、`src/native/COMPONENT_LOOKUP.md` とこのファイルの recipe を使います。

## Tailwind バージョンの前提

`tailwindcss` の peer 範囲は `^3.4.17 || ^4.1.0` です（issue #296）。

- **Web consumer**: `preset.css` が Tailwind v4 構文（`@import "tailwindcss"`）前提のため **v4 系が必須**。3 系はインストールできても preset が機能しません。
- **Expo / NativeWind consumer**: NativeWind のコンパイラ都合で `^3.4.x` に固定して構いません。`native/ui` entrypoint は Tailwind 4 の機能を要求しないため、この組み合わせが公式サポート範囲です。peer 範囲から 3 系を落とすと consumer の `npm install` が壊れるので、範囲は `__tests__/native-package-contract.test.ts` で契約として固定しています。

## Component lookup

RN 側の公開 export 一覧は `src/native/COMPONENT_LOOKUP.md` で確認できます。Web 側の `src/components/COMPONENT_LOOKUP.md` と同じく、consumer 実装前の DS-first チェックに使います。

```tsx
import { Button, Screen, PhotoHero } from "ksk-design-system/native/ui"
```

## 行全体を押せる単一選択（RadioGroup card）

`RadioGroup` の `variant="card"` は、淡い面・左のラベル・右端の丸印を持つ選択行です。
複数行ラベルも自然に折り返し、行全体が44pt以上の操作領域になります。
既定の `variant="default"` は従来の左側ラジオのままです。

```tsx
import { RadioGroup } from "ksk-design-system/native/ui"

<RadioGroup
  variant="card"
  accessibilityLabel="学習を続ける目標"
  value={goal}
  onChange={setGoal}
  options={[
    { value: "3", label: "3日" },
    { value: "7", label: "7日", description: "少しずつ習慣に" },
    { value: "14", label: "14日", disabled: true },
  ]}
/>
```

Webも `<RadioGroup variant="card" aria-label="...">` で使い、各 `RadioGroupItem` の
childrenをラベルにします。選択肢の内側に別のボタンやリンクは入れません。
これは見た目の追加で、保存・確定・画面遷移は呼び出し側が管理します。

## OS のモーション設定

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

## Expo Router / React Navigation bottom tabs

Expo Router の `<Tabs>` では `createExpoRouterTabBar` を渡します。アイコンは各 screen の `tabBarIcon` をそのまま使えるため、consumer 側で floating tab bar を組み直す必要はありません。

```tsx
import { Tabs } from "expo-router"
import { createExpoRouterTabBar } from "ksk-design-system/native/ui"

const tabBar = createExpoRouterTabBar({
  glass: true,
  floating: true,
  keyboardBehavior: "hide",
  hiddenRouteNames: ["modal"],
})

export default function Layout() {
  return (
    <Tabs tabBar={tabBar}>
      <Tabs.Screen name="index" options={{ title: "ホーム" }} />
      <Tabs.Screen name="settings" options={{ title: "設定" }} />
      <Tabs.Screen name="modal" options={{ href: null }} />
    </Tabs>
  )
}
```

個別画面で tab bar を隠す場合は `options={{ tabBarStyle: { display: "none" } }}` を使います。画面をルーティング対象から隠す場合は Expo Router の `href: null` を使います。

タブ名は iOS の標準のタブバーと同じく、OS の文字の大きさに上限（`maxFontSizeMultiplier` 1.35 ≒ iOS の「標準の最大」）を持ちます（issue #862）。アクセシビリティの大きさでは、長押しで iOS の拡大表示（Large Content Viewer）にタブ名が出ます。読み上げ名は全文のままです。タブ名を欠けさせないため、和文は 4 文字程度までにします。

React Navigation でも同じ factory を `tabBar` に渡せます。

```tsx
<Tab.Navigator tabBar={createExpoRouterTabBar({ glass: true, floating: true })}>
  {/* screens */}
</Tab.Navigator>
```

## iOS 26 Liquid Glass

`GlassView` は `expo-glass-effect` が使える iOS 26 環境では native Liquid Glass を使い、未導入または非対応環境では `expo-blur`、最後に tokenized surface へフォールバックします。

```bash
npx expo install expo-glass-effect expo-blur
```

```tsx
import { GlassView } from "ksk-design-system/native/ui"

<GlassView
  nativeGlass
  fallback="blur"
  glassEffectStyle="regular"
  tint="system"
  intensity="regular"
  borderRadius={28}
  interactive
>
  {/* tab bar, composer, floating action surface */}
</GlassView>
```

`nativeGlass` を有効にしても Android / web / 非対応 iOS では自動で fallback します。feature check が必要な場合は `isNativeLiquidGlassAvailable()` を使います。

## Button loading and icon slots

Native `Button` は `loading`、`loadingLabel`、`leadingIcon`、`trailingIcon` を持ちます。loading 中は disabled 扱いになり、`ActivityIndicator` は `Text` に包まれません。

```tsx
<Button
  variant="primary"
  loading={saving}
  loadingLabel="保存中"
  leadingIcon={<SaveIcon />}
  onPress={save}
>
  保存する
</Button>
```

## Mobile app shell

`MobileAppShell` は header / main / bottom nav / global FAB / desktop sidebar の基本 geometry を DS 側に寄せる recipe です。consumer 側で main padding や fixed nav の重なりを毎回計算しません。

```tsx
import {
  BottomTabBar,
  MobileAppShell,
  MobileFloatingActionButton,
} from "ksk-design-system/native/ui"

<MobileAppShell
  header={<AppHeader title="Belle" />}
  bottomNav={<BottomTabBar items={items} glass />}
  fab={<MobileFloatingActionButton label="追加" onPress={openCreate} />}
>
  <HomeScreen />
</MobileAppShell>
```

native の下余白（`fab` / `bottomNav` から決まる `bottomPadding`）と `contentStyle` の padding は、本文の `ScrollView` の `contentContainerStyle` に入ります。最後の行は FAB や浮いたタブバーの上までスクロールできます。広告バナー分などの追加余白も `contentStyle={{ paddingBottom }}` で渡せます。

Web/PWA consumer は `ksk-design-system` の `MobileAppShell` と `BottomTabBar variant="pill"` / `MobileFloatingActionButton` を組み合わせます。`bottomNavMode="fixed"` では shell が fixed wrapper と safe-area padding を持ちます。既に fixed な nav を渡す場合は `bottomNavMode="external"` を指定します。

### 下端に固定するバーの safe-area（StickyActionBar / NavigationBar / BottomTabBar）

`StickyActionBar` と `NavigationBar`（`BottomTabBar` 経由を含む）は、`SafeAreaInsetsProvider` で下端 inset が渡されていれば、それを下余白に足します（issue #804）。Android の画面いっぱい表示（Expo SDK 53 以降の既定）では、渡さないとボタンやタブがシステムのナビゲーションバーに重なります。アプリのルートで実測値を流し込んでください。

```tsx
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context"
import { SafeAreaInsetsProvider, StickyActionBar, Button } from "ksk-design-system/native/ui"

function DsInsets({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets()
  return <SafeAreaInsetsProvider insets={insets}>{children}</SafeAreaInsetsProvider>
}

// 画面の最下部
<StickyActionBar>
  <Button>購入する</Button>
</StickyActionBar>
```

- 下余白は、inset が渡されていれば `StickyActionBar` が「16 + inset」、`NavigationBar` が「inset」です。渡されていなければ従来の決め打ち（`StickyActionBar` は iOS 32 / Android 16、`NavigationBar` は iOS 24 / Android 0）のままです。
- iOS で inset を渡すと、Face ID 機では従来より余白が大きくなります（例: `StickyActionBar` は 32 → 50）。
- 逆に、inset が 0 の端末（ホームボタンのある iPhone など）では従来より余白が小さくなります（`StickyActionBar` は 32 → 16、`NavigationBar` は 24 → 0）。
- 余白が変わるのは inset を流し込んだ画面だけではありません。ほかの部品（`AppHeader` など）のために `SafeAreaInsetsProvider` を既にルートで流しているアプリは、このバージョンに上げただけで上の 2 点のとおり見た目が変わります。上げたら下端のバーを実機で確認し、従来値に戻したい画面は `safeArea={false}` を渡してください。
- `SafeAreaView` の `edges` に `bottom` を含めている画面や、自前で下余白を足している画面では二重になります。どちらか片方に寄せ、バー側を使わないときは `safeArea={false}` を渡します（inset を無視して従来値）。

### Liquid Glass の FAB

写真・地図・リストの上に FAB を浮かせるときは `variant="glass"` を使います。`GlassView` にブランド色をほぼ不透明（light 95%）で敷いた Liquid Glass で、web の `Button variant="glass-accent"` と同じ質感です。塗り・縁・上辺ハイライトの色は `src/native/glass-accent-fill.ts` の純関数がテーマの `brand.primary` から導出するので、テーマを差し替えれば自動で追従します。

```tsx
<MobileFloatingActionButton label="追加" variant="glass" onPress={openCreate} />
```

- 既定は `variant="default"`（ブランド色のソリッド塗り）。既存画面の見た目は変わりません。
- 塗りを薄くしないでください。低透明度ティントにすると明るい背景で白前景（`text.on-inverse`）が読めなくなります。
- `glass` に外側の `shadow` を重ねないでください。glass 側が縁・ハイライトを内包しており、影が二重になります。
- 実際のぼかしは `GlassView` の 4-tier（iOS 26 Liquid Glass → expo-blur → RN Web の backdrop-filter → 半透明 surface）に従います。Android / optional peer 未導入でも塗りは成立します。

## Fullscreen screen / photo onboarding

`Screen` は header / internal scroll body / footer CTA の骨組みです。写真背景のオンボーディングや入口画面は `PhotoHero` の compound slots を使います。consumer 側で safe-area footer や写真上 typography を再実装しません。

```tsx
import { Button, PhotoHero, Screen } from "ksk-design-system/native/ui"

<Screen scroll={false} padding="none">
  <PhotoHero src={{ uri: heroUrl }} overlay="dark" align="bottom">
    <PhotoHero.Eyebrow>WELCOME</PhotoHero.Eyebrow>
    <PhotoHero.Title>今日の準備を始める</PhotoHero.Title>
    <PhotoHero.Body>写真の上でも読める DS typography と overlay をまとめて扱います。</PhotoHero.Body>
    <PhotoHero.Actions>
      <Button variant="glass" onPress={start}>始める</Button>
    </PhotoHero.Actions>
  </PhotoHero>
</Screen>
```

### 入力欄とソフトキーボード（Screen の scroll）

`Screen`（`scroll` 既定 true）は、入力中の欄をソフトキーボードと、その上に出る「完了」「次へ」の帯に
隠れない位置（帯を含むキーボードの上端から 24 上）まで本文を送ります。consumer 側で `KeyboardAvoidingView` で包んだり、
`onFocus` で `scrollTo` したりしないでください（二重に送られ、キーボードの上に空白が出ます）。

- iOS: 本文の ScrollView に `automaticallyAdjustKeyboardInsets` を付け、足りない分だけ追加で送ります。
- Android: edge-to-edge（RN 0.81+ / targetSdk 35+ で既定）ではキーボードで画面が縮まないため、
  本文とキーボードが重なる高さぶん本文の下の余白（`paddingBottom`。`contentContainerStyle` の値に足す）を広げて送ります。
  画面が縮む環境では足しません。
- キーボードが出たまま別の欄へ移ったとき（「次へ」・別の欄に触れる）も送り直します。
  指で本文を動かした後は、中身の高さが変わっても入力中の欄へ引き戻しません。
- 入力欄が `Sheet` / `Dialog` の中にあるとき（`Screen` の children の中に置いた場合も含む）は、
  そちらの部品がキーボードを避けます（Screen は送らず、余白も足しません）。
  - iOS の RN の ScrollView は、Modal の中の数字キーボードの欄に「完了」等の帯があると、
    キーボードが出ている間だけ後ろの Screen の本文をキーボードの高さぶん動かし、閉じると戻します（RN 本体の動き）。

アプリ側ですでにキーボードを避けている画面（画面全体を `KeyboardAvoidingView` で包んでいる等）だけ、
`avoidKeyboard={false}` で従来どおりにします。`scroll={false}` の画面は本文がスクロールしないため対象外です。

```tsx
<Screen>
  <FormField label="段数">
    <Input keyboardType="number-pad" inputAccessoryViewButtonLabel="完了" />
  </FormField>
</Screen>
```

## Media action cluster

動画・写真上の Like / Share / Save などの操作群は `MediaActionCluster` を使います。`position="fixed"` は RN では absolute と同等に扱い、`href` は `Linking.openURL` に委譲します。

```tsx
<View style={{ flex: 1 }}>
  <PhotoHero src={{ uri: mediaUrl }} overlay="medium">
    <MediaActionCluster
      anchor="bottom-right"
      items={[
        { label: "いいね", icon: <HeartIcon />, active: liked, onPress: toggleLike },
        { label: "シェア", icon: <ShareIcon />, onPress: share },
      ]}
    />
  </PhotoHero>
</View>
```

## Settings screens

設定画面は `SettingsSection` と `SettingsListRow` を使います。`Card + SectionHeader + ListItem` のローカル wrapper を consumer 側で複製しないでください。

```tsx
<SettingsSection title="通知" variant="card">
  <SettingsListRow title="プッシュ通知" rightSlot={<Switch value={enabled} />} />
  <SettingsListRow title="通知時間" description="毎日 9:00" rightSlot={<Badge>ON</Badge>} />
</SettingsSection>
```

### 数値の入力欄（NumberInput / QuantitySelector）と保存ボタン

`NumberInput` / `QuantitySelector` のキーボード入力は、欄からフォーカスが外れたときに
はじめて `onChange` で確定します（入力中は下書き。issue #786）。± ボタンは押すたびに確定します。

iOS の `number-pad` キーボードには送信キーが無く、`Screen`（`keyboardShouldPersistTaps="handled"`）の
中では「保存」ボタンやヘッダーの戻るボタンを押しても欄のフォーカスが外れません。
そのまま押すと、`onPress` の時点では打ちかけの値がまだ `onChange` に届いておらず、古い値で保存されます。
押し始め（`onPressIn`）で `Keyboard.dismiss()` を呼び、指を離す（`onPress`）までに確定させます。

```tsx
import { Keyboard } from "react-native"

<NumberInput value={minutes} onChange={setMinutes} min={1} max={60} />
<Button onPressIn={() => Keyboard.dismiss()} onPress={() => save(minutes)}>
  保存
</Button>
```

確定前に部品が外れた（画面を閉じた）ときは、外れる時点で打ちかけの値を確定して `onChange` を呼びます。
確定前に親が `value` を変えた（リセット等）ときは打ちかけの値を捨て、新しい `value` を表示します。

## Attachments

Web では `CompactFilePicker` / `ImageAttachmentPicker` が hidden file input、trigger、preview、remove affordance を持ちます。Native では DocumentPicker / ImagePicker の起動だけ consumer が渡し、trigger と preview は DS が持ちます。

`loadingLabel`（loading 中にボタンへ表示する文言）は web の既定が `"処理中"` なのに対し、native には既定値が無く、未指定時は native Button の spinner のみが表示されます（issue #539。web/native で意図的に非対称）。

```tsx
<ImageAttachmentPicker
  multiple
  images={images}
  onFilesChange={setFiles}
  onRemove={removeImage}
/>
```

## Bottom sheet frames

`BottomSheetFrame` は `SheetContent` の外枠 preset です。中身は `DetailSheetScaffold` と `KeyboardAwareSheetFooter` をそのまま組み合わせます。

```tsx
<Sheet open={open} onOpenChange={setOpen}>
  <BottomSheetFrame preset="mobile-form">
    <DetailSheetScaffold header={<DetailSheetHeader title="編集" />} footer={<KeyboardAwareSheetFooter />}>
      {/* fields */}
    </DetailSheetScaffold>
  </BottomSheetFrame>
</Sheet>
```

キーボード表示中はシート自身がキーボードの上へ持ち上がり（`data-keyboard-lifted`）、その中の `KeyboardAwareSheetFooter` は補正を重ねません（#788）。実機では「フッターの下端がシートの下端（キーボードのすぐ上）に付いたままで、本文や見出しの上へ浮かない」ことを確認します。シートの外（全画面ページの下端固定など）で使うフッターは従来どおりキーボード高さ分持ち上がります。

### native の `Sheet` に入力欄を置く

native の `Sheet`（`side="bottom"`）は、`snapPoints` の有無にかかわらず入力欄を置いてかまいません。iOS では Sheet 自身がキーボードを避けてパネルを持ち上げ、Android は Modal の adjustResize に任せます。`BottomSheetForm` / スマホ幅の `ResponsiveDialog` / `Combobox` もこの挙動を使います。キーボード分の余白は Sheet が一手に持つので、consumer 側で `KeyboardAvoidingView` や下余白を重ねないでください。キーボードでパネルが収まらないときはパネルが縮み、本文の `ScrollView`（`BottomSheetForm` の本文など）がスクロールして最後の項目とボタンに届きます。

### native の `Dialog` に入力欄を置く

native の `Dialog`（`AlertDialog` / `ConfirmDialog` / 広い幅の `ResponsiveDialog` も同じ）は、中に入力欄を置いてかまいません（#1032）。iOS では、キーボードが出ると Dialog 自身が Modal の中身全体をキーボードの上の高さに縮めます。`center` はキーボードを除いた高さの中で中央に、`top` は上寄せのまま、`fullscreen` はパネルごと縮みます。キーボードでパネルが収まらないときは、見出し・説明・children がスクロールし、footer（確定ボタン）はキーボードの上に残ります。キーボードが出ていない間の位置・見た目は変わりません。キーボードの分は Dialog が一手に持つので、consumer 側で children や Dialog の外を `KeyboardAvoidingView` で包んだり、下余白を重ねたりしないでください。Android は Sheet と同じく Modal の adjustResize に任せます。

### Sheet / Dialog の上で通知を出す（Toast）

`<ToastProvider>` をアプリのルートに 1 つ置けば、Sheet / Dialog / Popover を開いたまま `toast.caution("保存に失敗しました", { action: { label: "再試行", onPress: retry } })` を呼んでも、通知はそれらの前面に出て「再試行」も押せます（#820）。DS の Modal 系（Sheet / Dialog / AlertDialog / ConfirmDialog / Popover / BottomSheetForm / ResponsiveDialog / CoachMarkOverlay / CelebrationDialog / Celebration の overlay / ImageGallery のビューア）は、自分の RN `Modal` の中身の最前面に通知の出口 `ToastOutlet` を置いていて、Provider は一番最後に開いた出口にだけ通知を描きます。開いている出口が無ければ、従来どおり画面の中に描きます。

- 通知用の Modal は追加しません（iOS の RN は、Sheet を出している画面の上にもう 1 枚の Modal を重ねられないため）。
- 出口は `pointerEvents="box-none"` なので、通知以外の場所のタッチは下の Sheet にそのまま届きます。Android の戻るボタンも、これまでどおり Sheet / Dialog を閉じます。
- 通知の表示中に Sheet が開閉したら、通知は消えずに描き先だけ移ります（表示時間と `action` は途切れません）。

自前で RN の `Modal` を描いている場合は、その中身の最後に `ToastOutlet` を置くと、開いている間の通知がその Modal の前面に出ます。

```tsx
import { ToastOutlet } from "ksk-design-system/native/ui"

<Modal visible={open} transparent onRequestClose={close}>
  <View>{/* パネルの中身 */}</View>
  <ToastOutlet active={open} />
</Modal>
```

Sheet の上に通知を重ねたくない場合は `<ToastProvider presentation="inline">` で出口を使わない従来の描き方にできます（Modal を開いている間は通知がその下に隠れます）。react-native-web でも同じ仕組みで動き、Modal を追加しないので下の入力欄のフォーカスを奪いません。

## Search field + candidate list

検索欄の下に候補の一覧を置く部品（`Combobox` / `MultiSelect` と同じ形）を作るときは、一覧の `FlatList` / `ScrollView` に `keyboardShouldPersistTaps="handled"` を付けます。未指定だと、ソフトキーボード表示中の最初のタップはキーボードを閉じるだけに使われ、候補が 2 回押さないと選べません（issue #815）。

```tsx
<Input value={query} onChangeText={setQuery} />
<FlatList data={filtered} keyboardShouldPersistTaps="handled" renderItem={renderCandidate} />
```

## Caption / attribution text

出典・著作権表示など、控えめな注釈は `Text` の `variant="caption-strong"` を使います（11px・font-semibold 相当）。`text-[11px] font-semibold leading-4 text-hint` のようなマジックナンバーをローカルに書きません。色は未指定なら自動で hint 相当（`text.low-emphasis`）になります。

```tsx
import { Text } from "ksk-design-system/native/ui"

{citationOf(question) && (
  <Text variant="caption-strong" style={{ marginTop: 12 }}>
    {citationOf(question)}
  </Text>
)}
```

通常の注釈（強調不要）には既存の `variant="caption"`（11px・通常ウェイト）を使います。

## Masked / teaser progress bars

未課金ユーザー向けのティザー表示など、実データを見せたくない進捗バーは `Progress` の `masked` を使います。`masked=true` の間はバー幅・色ともに `value`/`autoColor` を無視し固定表示になるため、幅から実データを逆算されません。

```tsx
import { Progress, Text } from "ksk-design-system/native/ui"

<Text variant="body.sm">{masked ? "🔒 ??%" : `${accuracy}%（${correct}/${answered}）`}</Text>
<Progress value={accuracy} masked={masked} />
```

Web 版 `Progress`（`ksk-design-system` の `Progress`）にも同じ `masked` prop があります。

## Static document viewer (privacy policy / terms)

プライバシーポリシー・利用規約などの静的文書画面は `DocumentScreen` + `Prose` を使います。見出し・本文・最終更新日・戻るヘッダのタイポとスペーシングは DS 側で一元管理されるため、consumer は `sections` の原稿データだけ持てば済みます。

```tsx
import { DocumentScreen, Prose } from "ksk-design-system/native/ui"

const POLICY_SECTIONS = [
  { title: "個人情報の取得", body: ["本アプリは以下の情報を取得します。", "…"] },
  { title: "個人情報の利用目的", body: ["取得した情報は次の目的で利用します。"] },
]

<DocumentScreen title="プライバシーポリシー" lastUpdated="2026年7月7日" onBack={() => navigation.goBack()}>
  <Prose sections={POLICY_SECTIONS} />
</DocumentScreen>
```

## Tappable icon buttons

押せる円形/角丸アイコンは `IconButton` を使います。`IconBadge` は装飾専用（非タップ）なので、ヘッダの設定ギア・カード右上の閉じる・一覧行のアクションを `Button` + `containerStyle` で自作しないでください。Web 側の相当物は `<Button size="icon">` です。

`accessibilityLabel` は必須（型で強制）。視覚サイズが 44pt 未満の `size="sm"` でも、実タップ領域は `hitSlop` で 44pt 以上が確保されます。`icon` に関数を渡すと variant/tone/size から解決済みの色とサイズを受け取れるため、consumer 側で色をハードコードしません。

```tsx
import { IconButton } from "ksk-design-system/native/ui"

// ヘッダの設定ギア（薄いサーフェス背景）
<IconButton
  accessibilityLabel="設定"
  variant="tertiary"
  size="sm"
  icon={({ color, size }) => <SettingIcon color={color} size={size} />}
  onPress={() => navigation.navigate("Settings")}
/>

// カード右上の閉じる（地の上、背景なし）
<IconButton
  accessibilityLabel={`${offer.title}の提案を閉じる`}
  variant="ghost"
  icon={({ color, size }) => <CloseIcon color={color} size={size} />}
  onPress={dismiss}
/>
```

`variant` は `ghost`（既定・背景なし）/ `tertiary`（薄いサーフェス背景）/ `outline`（境界線）/ `primary`（ブランド色の塗り）で、名前は `Button` の variant 語彙に揃えています。`tone` は `neutral` / `accent` / `caution`（`primary` では無視）、`shape` は `circle`（既定）/ `square` です。

### 写真・地図の上の丸い glass 補助ボタン

`IconButton` に glass の種類はありません。シートや写真の上で Liquid Glass の丸いアイコンボタン（ブックマーク・報告など）を置くときは、`Button variant="glass"` に `containerStyle` で寸法と角丸を渡します。padding 系は内側のぼかし面、width / height / margin は外側、`borderRadius` は両方に反映されるので、丸くしてもぼかしが四角くはみ出しません。`height` だけ渡すと既定の最小高さ 44 は外れ、44 未満の数値の width / height / minWidth / minHeight には `hitSlop` が自動で足されて実タップ領域は 44 以上に保たれます（`minHeight: 32` なら上下に 6 ずつ）。余白を消すときは `padding: 0` だけでは既定の左右余白 20 が残るので、`paddingHorizontal` も指定します。

```tsx
<Button
  variant="glass"
  accessibilityLabel="ブックマーク"
  containerStyle={{ width: 40, height: 40, paddingHorizontal: 0, borderRadius: 20 }}
  onPress={toggleBookmark}
  leadingIcon={<BookmarkIcon size={20} />}
/>
```

文字つきの小さい補助ボタンは `containerStyle={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 999 }}` で作れます（押下中の見た目は `pressedContainerStyle`）。

## Controlled disclosure (Collapsible / Accordion)

`Collapsible` と `Accordion` は制御・非制御の両対応です。外部 state（他セクションとの排他、解答表示との連動、アナリティクス送信）と同期したいときは `open` / `openKeys` を渡します。渡している間は内部 state を無視するため、二重管理になりません。

トグル右端の `trailing` スロットは開閉状態を受け取る関数も渡せるので、「表示する / 閉じる」のラベル切り替えを consumer 側で自作しなくて済みます。

```tsx
import { Accordion, Collapsible } from "ksk-design-system/native/ui"

const [open, setOpen] = useState(false)

<Collapsible
  title="他の選択肢はなぜ違う？"
  open={open}
  onOpenChange={setOpen}
  trailing={(isOpen) => (isOpen ? "閉じる" : "表示する")}
>
  <Text variant="body.md">{otherWrongChoices.map((c) => c.whyWrong).join("\n")}</Text>
</Collapsible>

<Accordion
  type="multiple"
  openKeys={openSections}
  onOpenChange={setOpenSections}
  items={[
    { key: "field", title: "分野別の正答率", content: <Text variant="body.md">分野別の内訳</Text>, trailing: (o) => (o ? "閉じる" : "表示する") },
  ]}
/>
```

`defaultOpen` / `defaultOpenKeys` だけを渡した場合は従来どおり非制御で動きます。

## Composed accessibility labels

`ListItem` / `ActionTile` / `EmptyState` / `ErrorState` は `AccessibilityProps` を継承しているため、`accessibilityLabel` / `accessibilityHint` をそのまま渡せます。「タイトル＋状態」を合成した読み上げラベル（例: 「模試2（要解放）」）を付けたいときに使います。

```tsx
<ListItem
  title="模試2"
  description="未受験"
  accessibilityLabel="模試2（要解放）"
  accessibilityHint="タップで解放画面へ移動します"
  onPress={openPaywall}
/>
```

`EmptyState` / `ErrorState` では、ラベル指定時に icon / title / description だけが1要素にまとまり、`action` のボタンは個別にフォーカスできる位置に残ります。

## Japanese calendars

`Calendar` は日本のカレンダー慣習に必要な表現を prop で持ちます。曜日の色分け（日=赤 / 土=青）は既存の見た目を変えないよう opt-in（`weekendTone`）です。

```tsx
import { Calendar } from "ksk-design-system/native/ui"

<Calendar
  value={examDate}
  onChange={setExamDate}
  weekendTone           // 日=赤 / 土=青
  todayEmphasis="dot"   // "ring"（既定）| "dot" | "none"
  disablePast           // 今日より前を選択不可（minDate と併用時は遅い方が効く）
  dayAccessibilityLabel={(day) =>
    `${day.date.getFullYear()}年${day.date.getMonth() + 1}月${day.date.getDate()}日を受験日に設定`
  }
/>
```

セルの見た目を丸ごと差し替えたい場合は `renderDay` を使います。`renderDay` は `{ date, weekday, selected, today, disabled, tone }` を受け取ります（タップ・読み上げ・選択不可制御は DS 側が持ったままです）。月移動ボタンは `minDate` / `maxDate` / `disablePast` の範囲外へは自動で disabled になります。

### ブランド色を注入する（ThemeProvider を使わない consumer 向け）

`ThemeProvider` を使わず、アプリごとのブランドトークンを props で流し込む設計（exam-kit 系が app/theme/brand.ts から各コンポーネントへ色を渡している方式）では、`colors` で日セルの色だけを差し替えられます。指定しなかったキーは DS theme の既定色に落ちるので、既存の呼び出しは見た目が変わりません。

```tsx
<Calendar
  value={examDate}
  onChange={setExamDate}
  weekendTone
  colors={{
    selected: brand.primary,        // 選択セルの背景
    selectedText: brand.onPrimary,  // 選択セルの文字
    today: brand.accent,            // today リング / ドット
    sunday: brand.caution,          // weekendTone=true のときだけ効く
    saturday: brand.primary,
  }}
/>
```

`colors` で足りない見た目（角丸・枠線の太さ・影など）は `dayStyle` で器ごと差し替えます。DS の既定 style の**後ろに**合成されるので確実に勝ちます。

```tsx
<Calendar
  dayStyle={(day) => (day.selected ? { borderRadius: 8, borderWidth: 2, borderColor: brand.primary } : null)}
/>
```

`renderDay` がセルの「中身」、`dayStyle` がセルの「器」です。色だけなら `colors` で足ります。
