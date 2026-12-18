import React, { useEffect, useRef, useState } from 'react'
import { Keyboard, Linking, Platform, Pressable, ScrollView, Settings, View, useWindowDimensions } from 'react-native'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { ThemeProvider, useTheme } from '../../src/native/theme/ThemeProvider'
import { SafeAreaInsetsProvider } from '../../src/native/theme/SafeAreaInsetsProvider'
import { Button } from '../../src/native/components/Button'
import { Input } from '../../src/native/components/Input'
import { Text } from '../../src/native/components/Text'
import { Stack } from '../../src/native/components/Stack'
import { Sheet } from '../../src/native/components/Sheet'
import { Chip } from '../../src/native/components/Chip'
import { GlassView } from '../../src/native/components/GlassView'
import { KeyboardAwareSheetFooter } from '../../src/native/components/KeyboardAwareSheetFooter'
import { enableSheetReleaseDebug, isDebugFlagOn, recordReviewPress, useReviewPresses } from './SheetReleaseDebug'

// 起動引数 -debugSheet 1（iOS）: シートを離したときの判断（速さ・予測した位置・選んだ段）を右上に出す。付けなければ何も変わらない
// 起動引数 -sheetModalTakesTouch 1（-debugSheet 1 と一緒に）: 文字・余白から触れた指を RN の Modal に取らせる（直す前の動き）。
// 直しの効き目を同じ .app で比べるため。付けなければ直した動き
// 起動引数 -sheetScrollY N（-debugSheet 1 と一緒に）: シートを開いたとき、中身を下へ N pt スクロールした状態にする
// （中身が一番上でない所から下へ引く動きを確かめるため。例: -sheetScrollY 3）。付けなければ一番上で開く
if (Platform.OS === 'ios' && isDebugFlagOn(Settings.get('debugSheet'))) {
  enableSheetReleaseDebug({
    modalTakesTouch: isDebugFlagOn(Settings.get('sheetModalTakesTouch')),
    contentOffsetOnOpen: Number(Settings.get('sheetScrollY') ?? 0),
  })
}

const LONG_JA = '過去問の演習で間違えた問題だけを、弱点の分野ごとにまとめて復習する'
const LONG_WORD = 'ThisIsAVeryLongUnbrokenLabelWithoutAnySpacesToCheckWrapping'

/** 明るい黄色と濃い色の縦縞を敷いた背景。ガラスが透けているか（縞がガラス越しに見えるか）を見分けるための土台 */
function GlassBackdrop({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme()
  // 縞の色は透け具合を見分けるための固定値（テーマ色に合わせない）
  const stripes = ['#FDE68A', '#E11D48', '#FDE68A', '#0EA5E9', '#FDE68A', '#111827', '#FDE68A', '#16A34A']
  return <View style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: theme.border['low-emphasis'] }}>
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, flexDirection: 'row' }}>
      {stripes.map((color, i) => <View key={i} style={{ flex: 1, backgroundColor: color }} />)}
    </View>
    <View style={{ padding: 16, gap: 16 }}>{children}</View>
  </View>
}

/**
 * 起動 URL で見たい欄へ飛ぶ（指の操作ができない simulator の確認用）:
 *   xcrun simctl openurl <UDID> "ksk-native-review://review?scrollTo=chip"   （chip / chipwrap / chipnowrap / glass / top）
 *   xcrun simctl openurl <UDID> "ksk-native-review://review?open=sheet"      （シートを開く）
 *   xcrun simctl openurl <UDID> "ksk-native-review://review?mode=dark"       （アプリ内の表示をライト/ダークにする）
 * URL は初回に iOS が「開きますか?」と確認する（タップが要る）。確認なしで渡すときは起動引数を使う（iOS のみ）:
 *   xcrun simctl launch <UDID> dev.ksk.designsystem.review -scrollTo glass -open sheet -mode dark
 * シートを離したときの判断を右上に出すときは -debugSheet 1 を足す（iOS のみ。値が要る: -debugSheet だけでは iOS が読まない）:
 *   xcrun simctl launch <UDID> dev.ksk.designsystem.review -open sheet -debugSheet 1
 */
function parseReviewUrl(url: string | null): { scrollTo?: string; open?: string; mode?: string } {
  if (!url) return {}
  const query = url.split('?')[1] ?? ''
  const out: Record<string, string> = {}
  for (const pair of query.split('&')) {
    const [k, v] = pair.split('=')
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v ?? '')
  }
  return out
}

/**
 * シートの中身の押せる部品（受付の確認用）。押すと数が増える。0.5 の段でこの上から引いたとき、押した数が増えないこと
 * （押下が取り消される）・タップでは増えることを見る。数は -debugSheet 1 の右上にも出る（押し始めの数も）。
 * 上は DS の Button、入力欄の間は RN の Pressable（DS の部品でない押せる部品の代表）
 */
function SheetTopPressButton() {
  const counts = useReviewPresses()
  return <Button
    variant="secondary"
    testID="review-sheet-press-top"
    onPressIn={() => recordReviewPress('top', 'pressIn')}
    onPress={() => recordReviewPress('top', 'press')}
  >{`上のボタン（押した数 ${counts.top.press}）`}</Button>
}

function SheetMiddlePressable() {
  const counts = useReviewPresses()
  const { theme, scales } = useTheme()
  return <Pressable
    accessibilityRole="button"
    testID="review-sheet-press-middle"
    onPressIn={() => recordReviewPress('middle', 'pressIn')}
    onPress={() => recordReviewPress('middle', 'press')}
    style={({ pressed }) => ({
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: scales.spacing.scale[4],
      borderRadius: scales.borderRadius.md,
      borderWidth: 1,
      borderColor: theme.border['medium-emphasis'],
      backgroundColor: pressed ? theme.surface.secondary : theme.surface.primary,
    })}
  >
    <Text>{`入力欄の間の部品（押した数 ${counts.middle.press}）`}</Text>
  </Pressable>
}

function Review() {
  const scrollRef = useRef<ScrollView>(null)
  const sectionY = useRef<Record<string, number>>({})
  const pending = useRef<string | null>(null)
  const goTo = (name: string) => {
    const key = name === 'chip' ? 'chipwrap' : name
    const y = name === 'top' ? 0 : sectionY.current[key]
    if (y === undefined) { pending.current = name; return }
    pending.current = null
    scrollRef.current?.scrollTo({ y, animated: false })
  }
  const insets = useSafeAreaInsets()
  const { fontScale, width, height } = useWindowDimensions()
  const { theme, scales, mode, toggleMode } = useTheme()
  const [open, setOpen] = useState(false)
  const [values, setValues] = useState(['', '', '', '', '', ''])
  const [saved, setSaved] = useState(false)
  const space = scales.spacing.scale[4]
  const modeRef = useRef(mode)
  modeRef.current = mode
  const toggleRef = useRef(toggleMode)
  toggleRef.current = toggleMode
  useEffect(() => {
    const apply = (url: string | null) => {
      const { scrollTo, open: openTarget, mode: wantMode } = parseReviewUrl(url)
      if ((wantMode === 'dark' || wantMode === 'light') && wantMode !== modeRef.current) toggleRef.current()
      if (scrollTo) goTo(scrollTo)
      if (openTarget === 'sheet') { setSaved(false); setOpen(true) }
    }
    // 起動引数（-scrollTo / -open / -mode）は iOS が NSUserDefaults に入れるので Settings で読める
    const fromArgs = Platform.OS !== 'ios' ? '' : ['scrollTo', 'open', 'mode'].map(k => { const v = Settings.get(k); return typeof v === 'string' && v ? `${k}=${encodeURIComponent(v)}` : '' }).filter(Boolean).join('&')
    if (fromArgs) apply(`launch-args://review?${fromArgs}`)
    Linking.getInitialURL().then(apply, () => {})
    const sub = Linking.addEventListener('url', ({ url }) => apply(url))
    return () => sub.remove()
  }, [])
  const track = (name: string) => (e: { nativeEvent: { layout: { y: number } } }) => {
    sectionY.current[name] = e.nativeEvent.layout.y
    if (pending.current === name || (pending.current === 'chip' && name === 'chipwrap')) goTo(pending.current)
  }
  return <SafeAreaInsetsProvider insets={insets}>
    <View style={{ flex: 1, backgroundColor: theme.surface.primary, paddingTop: insets.top, paddingBottom: insets.bottom }}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: space, gap: space }}>
        <Text variant="heading.md" accessibilityRole="header">実OSの表示・操作確認</Text>
        <Text>この画面は検証用です。保存はこの画面内だけで、外部へ送信しません。</Text>
        <Text>OS: {Platform.OS} / {String(Platform.Version)}　画面: {Math.round(width)} × {Math.round(height)}　文字倍率: {fontScale.toFixed(2)}</Text>
        <Text>Safe area 上: {insets.top} / 下: {insets.bottom}</Text>
        <Button variant="secondary" onPress={toggleMode}>{mode === 'light' ? 'ダーク表示にする' : 'ライト表示にする'}</Button>
        <Text variant="heading.sm" accessibilityRole="header">文字拡大と折り返し</Text>
        <Text>端末のアクセシビリティ設定で文字を最大まで拡大してください。日本語の長い説明文が途中で欠けず、下の操作へスクロールできることを確認します。</Text>
        <Text variant="heading.sm" accessibilityRole="header">Chip の折り返し（wrap）</Text>
        <Text>文字を最大にしたとき、`wrap` ありは枠（点線）の中で折り返して高さが伸び、`wrap` なしは今までどおり 1 行のままです。</Text>
        <View onLayout={track('chipwrap')} style={{ gap: space }}>
        <Text>wrap あり</Text>
        <View testID="review-chip-wrap" style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: theme.border['medium-emphasis'], padding: 8, gap: 8, alignItems: 'flex-start' }}>
          <Chip wrap>{LONG_JA}</Chip>
          <Chip wrap variant="outline">{LONG_WORD}</Chip>
          <Chip wrap removable variant="accent" onRemove={() => {}}>{LONG_JA}</Chip>
          <Chip wrap selected>短い</Chip>
        </View>
        </View>
        <View onLayout={track('chipnowrap')} style={{ gap: space }}>
        <Text>wrap なし（従来どおり）</Text>
        <View testID="review-chip-nowrap" style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: theme.border['medium-emphasis'], padding: 8, gap: 8, alignItems: 'flex-start' }}>
          <Chip>{LONG_JA}</Chip>
          <Chip variant="outline">{LONG_WORD}</Chip>
          <Chip removable variant="accent" onRemove={() => {}}>{LONG_JA}</Chip>
          <Chip selected>短い</Chip>
        </View>
        </View>
        <Text variant="heading.sm" accessibilityRole="header">ガラスの面（透明度を下げる）</Text>
        <Text>「透明度を下げる」がオフでは背景（黄色と色の縦縞）が透けて見え、オンでは不透明になって背景が見えなくなります。ライト・ダークの両方で文字が読めることを確認します。</Text>
        <View onLayout={track('glass')}>
        <GlassBackdrop>
          <GlassView testID="review-glass-surface" style={{ padding: 12 }}>
            <Text>ガラスの面（GlassView）</Text>
          </GlassView>
          <Button variant="glass" onPress={() => {}}>ガラスのボタン</Button>
        </GlassBackdrop>
        </View>
        <Button onPress={() => { setSaved(false); setOpen(true) }}>入力とシートを確認する</Button>
        <Text accessibilityLiveRegion="polite">{saved ? '入力内容をこの画面内に保存しました。' : '未保存'}</Text>
        <Text>確認順: シートを開く → 最後の項目へ入力 → キーボードを閉じる → 上下にドラッグ → 閉じて再表示。</Text>
        <Text>VoiceOver / TalkBackでも、項目名と閉じる操作を確認してください。</Text>
      </ScrollView>
    </View>
    <Sheet open={open} onClose={() => setOpen(false)} title="申込内容" snapPoints={[0.5, 0.9]} initialSnap={0.9} safeArea footer={<KeyboardAwareSheetFooter behavior="fixed"><Stack gap={2} style={{ flex: 1 }}>
      <Button variant="secondary" onPress={() => Keyboard.dismiss()}>キーボードを閉じる</Button>
      <Button onPress={() => { Keyboard.dismiss(); setSaved(true); setOpen(false) }}>入力内容を保存する</Button>
      <Button variant="secondary" onPress={() => setOpen(false)}>シートを閉じる</Button>
    </Stack></KeyboardAwareSheetFooter>}>
        <Stack gap={4}>
          <Text>最初と最後の入力欄をタップし、ソフトキーボード表示中も入力欄と操作へ到達できるか確認してください。</Text>
          <SheetTopPressButton />
          {values.map((value, index) => <React.Fragment key={index}>
            <Stack gap={2}>
              <Text>項目 {index + 1}</Text>
              <Input accessibilityLabel={`項目 ${index + 1}`} value={value} onChangeText={next => setValues(current => current.map((item, i) => i === index ? next : item))} placeholder="入力してください" />
            </Stack>
            {index === 0 ? <SheetMiddlePressable /> : null}
          </React.Fragment>)}
        </Stack>
    </Sheet>
  </SafeAreaInsetsProvider>
}
export default function App() {
  return <SafeAreaProvider><ThemeProvider><Review /></ThemeProvider></SafeAreaProvider>
}
