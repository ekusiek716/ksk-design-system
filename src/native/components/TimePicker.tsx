import React, { useState } from "react"
import { Pressable, View, Text as RNText, ScrollView } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { Sheet } from "./Sheet"
import { Button } from "./Button"

export interface TimeValue {
  hour: number
  minute: number
}

export interface TimePickerProps {
  value?: TimeValue
  onChange?: (time: TimeValue) => void
  placeholder?: string
  minuteStep?: 1 | 5 | 10 | 15 | 30
  disabled?: boolean
  /**
   * 開くボタンの読み上げ名＝この欄の名前（issue #1045。DatePicker・Combobox・Select と同じ口。Web の triggerLabel に相当）。
   * native の FormField のラベルは中の欄と結び付かないので、FormField に入れても名前は付かない。欄の名前はここへ渡す。
   * 渡すと、今の値（選んだ時刻、未選択なら placeholder）は accessibilityValue で別に伝わり、
   * 「開始時刻、09:00、ボタン」のように読まれる。
   * 未指定なら従来どおり、選んだ時刻（未選択なら placeholder）だけが読まれる。
   */
  accessibilityLabel?: string
  /** 選ぶ画面（Sheet）の見出し。既定「時刻を選択」（Combobox の title と同じ。issue #1045） */
  title?: string
}

function pad(n: number) {
  return n.toString().padStart(2, "0")
}

export function TimePicker({
  value,
  onChange,
  placeholder = "時刻を選択",
  // web 実装と既定を揃える（1 分刻み）。5 分刻みが要るときは呼び出し側で指定する
  minuteStep = 1,
  disabled = false,
  accessibilityLabel,
  title = "時刻を選択",
}: TimePickerProps) {
  const { theme, scales } = useTheme()
  const [open, setOpen] = useState(false)
  const [hour, setHour] = useState<number>(value?.hour ?? 9)
  const [minute, setMinute] = useState<number>(value?.minute ?? 0)

  const hours = Array.from({ length: 24 }, (_, i) => i)
  const minutes = Array.from({ length: 60 / minuteStep }, (_, i) => i * minuteStep)
  const display = value ? `${pad(value.hour)}:${pad(value.minute)}` : placeholder

  return (
    <>
      <Pressable
        onPress={() => {
          if (disabled) return
          setHour(value?.hour ?? 9)
          setMinute(value?.minute ?? 0)
          setOpen(true)
        }}
        disabled={disabled}
        // DatePicker・Combobox の開くボタンと同じく、ボタンとして表示中の文字で読ませる（「🕐」は読ませない。issue #1045）。
        // 欄の名前を渡されたら名前で読ませ、表示中の文字は値として伝える
        accessibilityRole="button"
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
        <RNText style={[resolveTypo("label.sm"), { color: theme.text["low-emphasis"] }]}>🕐</RNText>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} side="bottom" title={title}>
        <View style={{ flexDirection: "row", height: 220, gap: scales.spacing.scale[3] }}>
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            {hours.map((h) => (
              <Pressable
                key={h}
                onPress={() => setHour(h)}
                style={{
                  paddingVertical: scales.spacing.scale[2],
                  alignItems: "center",
                  backgroundColor: hour === h ? theme.surface["accent-primary-light"] : "transparent",
                  borderRadius: scales.borderRadius.sm,
                }}
              >
                <RNText
                  style={[
                    resolveTypo("body.lg"),
                    {
                      color: hour === h ? theme.text["accent-primary"] : theme.text["high-emphasis"],
                      fontWeight: hour === h ? "700" : "400",
                    },
                  ]}
                >
                  {pad(h)}
                </RNText>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
            {minutes.map((m) => (
              <Pressable
                key={m}
                onPress={() => setMinute(m)}
                style={{
                  paddingVertical: scales.spacing.scale[2],
                  alignItems: "center",
                  backgroundColor: minute === m ? theme.surface["accent-primary-light"] : "transparent",
                  borderRadius: scales.borderRadius.sm,
                }}
              >
                <RNText
                  style={[
                    resolveTypo("body.lg"),
                    {
                      color: minute === m ? theme.text["accent-primary"] : theme.text["high-emphasis"],
                      fontWeight: minute === m ? "700" : "400",
                    },
                  ]}
                >
                  {pad(m)}
                </RNText>
              </Pressable>
            ))}
          </ScrollView>
        </View>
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
              onPress={() => {
                onChange?.({ hour, minute })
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
