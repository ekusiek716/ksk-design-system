import React from "react"
import { View, type StyleProp, type ViewStyle } from "react-native"

import { useTheme } from "../theme/ThemeProvider"
import { DatePicker } from "./DatePicker"
import { TimePicker, type TimePickerProps, type TimeValue } from "./TimePicker"

export interface DateTimePickerProps {
  value?: Date
  onChange?: (value: Date | undefined) => void
  minuteStep?: TimePickerProps["minuteStep"]
  minDate?: Date
  maxDate?: Date
  disabled?: boolean
  style?: StyleProp<ViewStyle>
  /**
   * 日付側の開くボタンの読み上げ名＝日付の欄の名前（issue #1045。Web の dateTriggerLabel と同じ名前）。
   * 中の DatePicker の accessibilityLabel に渡る。渡すと、選んだ日付（未選択なら placeholder）は値として別に伝わり、
   * 「開始日、4月18日（日）、ボタン」のように読まれる。未指定なら従来どおり、選んだ日付（未選択なら placeholder）だけが読まれる。
   */
  dateTriggerLabel?: string
  /**
   * 時刻側の開くボタンの読み上げ名＝時刻の欄の名前（issue #1045。Web の timeTriggerLabel と同じ名前）。
   * 中の TimePicker の accessibilityLabel に渡る。渡すと「開始時刻、09:00、ボタン」のように読まれる。
   * 未指定なら従来どおり、選んだ時刻（未選択なら placeholder）だけが読まれる。
   */
  timeTriggerLabel?: string
}

function clamp(value: Date, minDate?: Date, maxDate?: Date) {
  if (minDate && value < minDate) return new Date(minDate)
  if (maxDate && value > maxDate) return new Date(maxDate)
  return value
}

export function DateTimePicker({
  value,
  onChange,
  // 既定はここで持たず TimePicker に委ねる（両方で持つと今回のように既定がズレる）
  minuteStep,
  minDate,
  maxDate,
  disabled = false,
  style,
  dateTriggerLabel,
  timeTriggerLabel,
}: DateTimePickerProps) {
  const { scales } = useTheme()
  const timeValue: TimeValue | undefined = value
    ? { hour: value.getHours(), minute: value.getMinutes() }
    : undefined

  return (
    <View style={[{ gap: scales.spacing.scale[2] }, style]}>
      <DatePicker
        value={value}
        onChange={(selected) => {
          const next = new Date(selected)
          next.setHours(
            value?.getHours() ?? 0,
            value?.getMinutes() ?? 0,
            value?.getSeconds() ?? 0,
            value?.getMilliseconds() ?? 0,
          )
          onChange?.(clamp(next, minDate, maxDate))
        }}
        minDate={minDate}
        maxDate={maxDate}
        formatter={(date) =>
          `${date.getMonth() + 1}月${date.getDate()}日（${["日", "月", "火", "水", "木", "金", "土"][date.getDay()]}）`
        }
        disabled={disabled}
        accessibilityLabel={dateTriggerLabel}
      />
      <TimePicker
        value={timeValue}
        onChange={(time) => {
          if (!value) return
          const next = new Date(value)
          next.setHours(
            time.hour,
            time.minute,
            value.getSeconds(),
            value.getMilliseconds(),
          )
          onChange?.(clamp(next, minDate, maxDate))
        }}
        minuteStep={minuteStep}
        disabled={disabled || !value}
        accessibilityLabel={timeTriggerLabel}
      />
    </View>
  )
}
