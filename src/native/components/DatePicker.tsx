import React, { useState } from "react"
import { Pressable, View, Text as RNText } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { Sheet } from "./Sheet"
import { Calendar } from "./Calendar"
import { Button } from "./Button"

export interface DatePickerProps {
  value?: Date
  onChange?: (date: Date) => void
  placeholder?: string
  minDate?: Date
  maxDate?: Date
  disabled?: boolean
  formatter?: (d: Date) => string
  /**
   * 開くボタンの読み上げ名＝この欄の名前（issue #426）。
   * native の FormField のラベルは中の欄と結び付かないので、FormField に入れても名前は付かない。欄の名前はここへ渡す。
   * 渡すと、今の値（選んだ日付、未選択なら placeholder）は accessibilityValue で別に伝わり、
   * 「受験日、2027/04/18、ボタン」のように読まれる（issue #1045。Combobox・Select の #1033 と同じ）。
   * 未指定なら従来どおり、選んだ日付（未選択なら placeholder）だけが読まれる。
   */
  accessibilityLabel?: string
  /** 選ぶ画面（Sheet）の見出し。既定「日付を選択」（Combobox の title と同じ。issue #1045） */
  title?: string
}

function defaultFormat(d: Date) {
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`
}

export function DatePicker({
  value,
  onChange,
  placeholder = "日付を選択",
  minDate,
  maxDate,
  disabled = false,
  formatter = defaultFormat,
  accessibilityLabel,
  title = "日付を選択",
}: DatePickerProps) {
  const { theme, scales } = useTheme()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Date | undefined>(value)
  const display = value ? formatter(value) : placeholder

  return (
    <>
      <Pressable
        onPress={() => {
          if (disabled) return
          setDraft(value)
          setOpen(true)
        }}
        disabled={disabled}
        accessibilityRole="button"
        // 欄の名前を渡されたら名前で読ませ、表示中の文字は値として伝える（#1045。渡さなければ表示中の文字で読ませる）
        accessibilityLabel={accessibilityLabel ?? display}
        accessibilityValue={accessibilityLabel !== undefined ? { text: display } : undefined}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: scales.touchTargets.textInput.min,
          paddingHorizontal: scales.spacing.scale[3],
          borderRadius: scales.borderRadius.md,
          borderWidth: 1,
          borderColor: theme.border["medium-emphasis"],
          backgroundColor: disabled ? theme.surface.disable : theme.surface.primary,
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <RNText
          style={[
            resolveTypo("body.md"),
            { color: value ? theme.text["high-emphasis"] : theme.text["low-emphasis"] },
          ]}
        >
          {display}
        </RNText>
        <RNText style={[resolveTypo("label.sm"), { color: theme.text["low-emphasis"] }]}>📅</RNText>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} side="bottom" title={title}>
        <Calendar value={draft} onChange={setDraft} minDate={minDate} maxDate={maxDate} />
        <View
          style={{
            flexDirection: "row",
            gap: scales.spacing.scale[2],
            marginTop: scales.spacing.scale[3],
          }}
        >
          <View style={{ flex: 1 }}>
            <Button variant="tertiary" onPress={() => setOpen(false)}>
              キャンセル
            </Button>
          </View>
          <View style={{ flex: 1 }}>
            <Button
              variant="primary"
              disabled={!draft}
              onPress={() => {
                if (draft) onChange?.(draft)
                setOpen(false)
              }}
            >
              決定
            </Button>
          </View>
        </View>
      </Sheet>
    </>
  )
}
