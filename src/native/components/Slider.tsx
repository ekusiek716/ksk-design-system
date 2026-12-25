import React, { useState } from "react"
import {
  Platform,
  View,
  type AccessibilityActionEvent,
  type AccessibilityValue,
  type LayoutChangeEvent,
} from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { sliderRatio, sliderStepValue, sliderValueFromX } from "../slider-value"
import { webAriaFromState } from "../web-aria"

export interface SliderProps {
  value: number
  onChange?: (value: number) => void
  min?: number
  max?: number
  /** 指で動かすときの刻み。読み上げの増減（上下スワイプ）も 1 回でこの分だけ動く。 */
  step?: number
  disabled?: boolean
  /**
   * 何の値かの読み上げの名前（issue #1038。例: `"電圧"`）。native の FormField はラベルを部品に結ばないので、
   * 読み上げで何の値か伝えるには渡す（Input・NumberInput と同じ約束）。省略時は付けない。
   * 役割（調整可能）・今の値・増減の操作・無効の状態は部品が既定で持つ。
   */
  accessibilityLabel?: string
  /** 見出し要素の nativeID（Android の accessibilityLabelledBy・Web の `aria-labelledby` と対） */
  accessibilityLabelledBy?: string | string[]
  /** 操作の補足の読み上げ（例: `"上下にスワイプして 1 ボルトずつ変える"`）。省略時は付けない。 */
  accessibilityHint?: string
  /**
   * 読み上げの値。既定は `{ min, max, now: value }`（範囲の外の value は端に寄せる）。iOS だけ既定で
   * `text: String(now)` も足し、今の値を数のまま読ませる（issue #1052。iOS の RN は text の無い値を
   * 「now ÷ (max − min)」の百分率で読み、min が 0 でないと値と関係ない割合になるため）。
   * Android は text を足さない（text があると RN が増減の後の値の通知を送らない）。
   * 単位を付けて読ませたいときは `text` を渡す（例: `{ text: \`${value} ボルト\` }`）。渡した項目が既定より優先される。
   */
  accessibilityValue?: AccessibilityValue
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  disabled = false,
  accessibilityLabel,
  accessibilityLabelledBy,
  accessibilityHint,
  accessibilityValue,
}: SliderProps) {
  const { theme, scales } = useTheme()
  const [width, setWidth] = useState(0)

  // x は外側コンテナ左端からの距離。子 View を pointerEvents="none" にしているので
  // locationX は常にコンテナ基準になる（issue #817）。
  const updateFromX = (x: number) => {
    const next = sliderValueFromX({ x, width, min, max, step })
    if (next !== null) onChange?.(next)
  }

  const ratio = sliderRatio({ value, min, max })
  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width)
  }

  // 読み上げ（VoiceOver の上下スワイプ・TalkBack の音量キーなど）の増減（issue #1038）。
  // 刻み（step）ずつ動かし、min・max で止める。端で変わらないとき・disabled のときは onChange を呼ばない。
  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    if (disabled) return
    const { actionName } = e.nativeEvent
    if (actionName !== "increment" && actionName !== "decrement") return
    const next = sliderStepValue({ value, min, max, step, direction: actionName === "increment" ? 1 : -1 })
    if (next !== value) onChange?.(next)
  }
  // 読み上げの値。範囲の外の value は見た目のつまみと同じく端に寄せる。呼び出し側の指定を重ねる。
  const mergedValue: AccessibilityValue = {
    min,
    max,
    now: Math.max(min, Math.min(max, value)),
    ...accessibilityValue,
  }
  // iOS の RN は text の無い値を「now ÷ (max − min)」の百分率で読み（min を引かない）、min・max・now を
  // 整数に切り捨てて渡す。text に今の値を入れて数のまま読ませる（issue #1052）。
  // Android は text があると増減の後の値の通知を送らないので足さない。Web は aria-valuenow を読むので足さない。
  const resolvedValue: AccessibilityValue =
    Platform.OS === "ios" && mergedValue.text === undefined && typeof mergedValue.now === "number"
      ? { ...mergedValue, text: String(mergedValue.now) }
      : mergedValue

  // PanResponder を render 中に生成すると react-hooks/refs 違反になるため、
  // View の responder props を直接使う。毎 render 最新の props/width を
  // 参照するクロージャになるので stale closure も解消される。
  return (
    <View
      onLayout={onLayout}
      // 読み上げでは 1 つの「調整可能」な要素にする（issue #1038）。溝・塗り・つまみは中に含まれ、別に読まれない
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityLabelledBy={accessibilityLabelledBy}
      accessibilityHint={accessibilityHint}
      accessibilityValue={resolvedValue}
      accessibilityState={{ disabled }}
      // react-native-web は accessibilityValue・accessibilityState を aria-* に変換しないため併記する
      // （issue #808。adjustable は role="slider" に写る）。iOS / Android の RN は同じ値として読む
      {...webAriaFromState("adjustable", { disabled })}
      aria-valuemin={resolvedValue.min}
      aria-valuemax={resolvedValue.max}
      aria-valuenow={resolvedValue.now}
      aria-valuetext={resolvedValue.text}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={onAccessibilityAction}
      onStartShouldSetResponder={() => !disabled}
      onMoveShouldSetResponder={() => !disabled}
      onResponderGrant={(e) => updateFromX(e.nativeEvent.locationX)}
      onResponderMove={(e) => updateFromX(e.nativeEvent.locationX)}
      style={{
        height: 32,
        justifyContent: "center",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {/* 溝・塗り・つまみは pointerEvents="none"。子がタッチ対象になると locationX が
          その子の左端基準になり、つまみを押した瞬間に値が最小値付近へ飛ぶ（issue #817）。 */}
      <View
        pointerEvents="none"
        style={{
          height: 6,
          borderRadius: scales.borderRadius.full,
          backgroundColor: theme.surface.tertiary,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 0,
          height: 6,
          width: width * ratio,
          borderRadius: scales.borderRadius.full,
          backgroundColor: theme.brand.primary,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: width * ratio - 10,
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: theme.brand.primary,
          borderWidth: 2,
          borderColor: theme.surface.primary,
        }}
      />
    </View>
  )
}
