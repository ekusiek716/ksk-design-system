# 触覚（haptics）の差し込み口

DS の部品が「決まった」瞬間に軽い触覚を出すための口。Web（`ksk-design-system`）と native
（`ksk-design-system/native/ui`）で同じ形の API を出している。DS は触覚のライブラリに依存しない
（expo-haptics・Capacitor Haptics は利用側が入れて、関数を渡す）。

実装: `src/lib/haptics-core.tsx`（共通）・`src/lib/haptics.ts`（Web）・`src/native/components/Haptics.ts`（native）。

## API

| 名前 | 役割 |
|---|---|
| `<HapticsProvider onHaptic={fn}>` | 内側の DS 部品に触覚の関数を渡す。アプリの一番外側に 1 回置く。`onHaptic={null}` で内側の触覚を止める（既定の動きも止める）。省略すると外側の値を使う |
| `configureHaptics({ onHaptic })` | Provider が届かない場所（`toast()` が自動で作る通知の表示など）でも使う関数をアプリ全体で 1 回設定する。`undefined` で設定を外す。モジュール単位の値なので SSR で呼ばない |
| `useHaptic()` | 触覚を出す関数 `(kind) => void` を返す。利用側の部品から DS と同じ口で鳴らすときに使う |
| `triggerHaptic(kind)` | React の外から鳴らす（Provider は見ない） |
| `HapticKind` | `"selection" \| "light" \| "medium" \| "heavy" \| "success" \| "warning" \| "error"` |

使う順: `HapticsProvider` → `configureHaptics` → 既定の動き。既定の動きは
**Web は `navigator.vibrate`**（Android の Chrome 等。iPhone の Safari には vibrate が無いので鳴らない）、
**native は何もしない**（従来どおり）。利用側の関数が例外を投げても DS は握りつぶし、部品の操作は止めない。

## DS の部品が鳴らす場面

| 部品 | 場面 | 種類 |
|---|---|---|
| `SwipeRow`（Web・native） | 離したときに開閉が決まり、状態が変わった（開いた・閉じた） | `light` |
| `Toast`（Web・native） | 払って消した | `light` |
| `Button`（Web）の `haptic` | 押した | 渡した種類 |
| `Sheet`（Web・`snapPoints`） | 指を離した次のフレームで、掴んだときと**違う段**に決まった（親にも受け入れられた）。同じ段へ戻ったとき・外から段を変えたとき（`activeSnapPoint`・↑↓ キー）・閉じたときは鳴らさない | `selection` |
| `Sheet`（native・`snapPoints`） | 指を離して、掴んだときと**違う段**へ行くことが決まった瞬間。同じ段へ戻ったとき・タップ・閉じたときは鳴らさない | `selection` |

## 接続例

### Expo（expo-haptics）

```tsx
import * as Haptics from "expo-haptics"
import { HapticsProvider, type HapticKind } from "ksk-design-system/native/ui"

function onHaptic(kind: HapticKind) {
  switch (kind) {
    case "selection":
      void Haptics.selectionAsync()
      return
    case "light":
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      return
    case "medium":
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      return
    case "heavy":
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
      return
    case "success":
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      return
    case "warning":
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      return
    case "error":
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      return
  }
}

export function App() {
  return (
    <HapticsProvider onHaptic={onHaptic}>
      {/* ThemeProvider・ToastProvider など */}
    </HapticsProvider>
  )
}
```

### Capacitor（@capacitor/haptics。Web の DS を iOS / Android の殻で動かすとき）

```tsx
import { Capacitor } from "@capacitor/core"
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics"
import { configureHaptics, HapticsProvider, type HapticKind } from "ksk-design-system"

function onHaptic(kind: HapticKind) {
  switch (kind) {
    case "selection":
      void Haptics.selectionStart().then(() => Haptics.selectionChanged()).then(() => Haptics.selectionEnd())
      return
    case "light":
    case "medium":
    case "heavy":
      void Haptics.impact({
        style: kind === "light" ? ImpactStyle.Light : kind === "medium" ? ImpactStyle.Medium : ImpactStyle.Heavy,
      })
      return
    default:
      void Haptics.notification({
        type: kind === "success" ? NotificationType.Success : kind === "warning" ? NotificationType.Warning : NotificationType.Error,
      })
  }
}

// ブラウザで開いたときは渡さない（既定の navigator.vibrate に任せる）
const handler = Capacitor.isNativePlatform() ? onHaptic : undefined
// toast() が自動で作る通知の表示（React の Provider が届かない）にも効かせる
configureHaptics({ onHaptic: handler })

export function App({ children }: { children: React.ReactNode }) {
  return <HapticsProvider onHaptic={handler}>{children}</HapticsProvider>
}
```

いずれも DS の依存には入れない。種類の写し方（`selection` → 選択の刻み、`light`〜`heavy` → 当たりの強さ、
`success`〜`error` → 結果の通知）は iOS の UIFeedbackGenerator に合わせている。

## 注意

- 触覚は動きと同じ瞬間に出す（決まった瞬間）。動きの終わりを待ってから鳴らさない。
- 動きを減らす設定（prefers-reduced-motion / 視差効果を減らす）は触覚を止めない。触覚を止めたい
  ユーザー向けの設定を持つアプリは、その設定で `onHaptic={null}` を渡す。
- 同じ操作で何度も鳴らさない（DS は状態が変わったときだけ鳴らす）。
