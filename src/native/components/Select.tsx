import React, { useState } from "react"
import { Pressable, ScrollView, Text as RNText, useWindowDimensions } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { useSafeAreaInsets } from "../theme/SafeAreaInsetsProvider"
import { resolveSheetListMaxHeight } from "../sheet-list-max-height"
import { resolveTypo } from "../typography"
import { webAriaFromState } from "../web-aria"
import { Sheet } from "./Sheet"
import { Separator } from "./Separator"

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps {
  options: SelectOption[]
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  disabled?: boolean
  title?: string
  /**
   * 開くボタンの読み上げ名＝この欄の名前（issue #1033。DatePicker / MultiSelect の #426 と同じ口）。
   * native の FormField のラベルは中の欄と結び付かないので、FormField に入れても名前は付かない。欄の名前はここへ渡す。
   * 渡すと、今の値（選んだ項目、未選択なら placeholder）は accessibilityValue で別に伝わる
   * （Android の RN は名前と値を「, 」でつなぐ）。未指定なら従来どおり、選んだ項目（未選択なら placeholder）だけが読まれる。
   */
  accessibilityLabel?: string
}

export function Select({
  options,
  value,
  onChange,
  placeholder = "選択",
  disabled = false,
  title = "選択",
  accessibilityLabel,
}: SelectProps) {
  const { theme, scales } = useTheme()
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === value)
  const { height: windowHeight } = useWindowDimensions()
  const listMaxHeight = resolveSheetListMaxHeight(windowHeight, useSafeAreaInsets())

  return (
    <>
      <Pressable
        onPress={() => !disabled && setOpen(true)}
        disabled={disabled}
        // DatePicker / MultiSelect のトリガ（#426）と同じく、ボタンとして表示中の文字で読ませる（「▾」は読ませない）。
        // 欄の名前を渡されたら名前で読ませ、表示中の文字は値として伝える（#1033）
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? (selected ? selected.label : placeholder)}
        accessibilityValue={
          accessibilityLabel !== undefined ? { text: selected ? selected.label : placeholder } : undefined
        }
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
            { color: selected ? theme.text["high-emphasis"] : theme.text["low-emphasis"] },
          ]}
        >
          {selected ? selected.label : placeholder}
        </RNText>
        <RNText style={[resolveTypo("label.sm"), { color: theme.text["low-emphasis"] }]}>▾</RNText>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} side="bottom" title={title}>
        {/*
          選択肢が多いとパネルが画面の上へはみ出し、見出しと先頭の選択肢を押せなかった（issue #816）。
          一覧に上限の高さを付けてパネル内でスクロールさせる。少ないときは内容の高さのまま。
        */}
        <ScrollView style={{ maxHeight: listMaxHeight }}>
          {options.map((o, i) => (
            <React.Fragment key={o.value}>
              <Pressable
                onPress={() => {
                  if (o.disabled) return
                  onChange?.(o.value)
                  setOpen(false)
                }}
                disabled={o.disabled}
                // どれが選択中かを「✓」の文字ではなく状態で伝える（MultiSelect の行 #799 と同じ考え方）
                accessibilityRole="radio"
                accessibilityLabel={o.label}
                accessibilityState={{ checked: value === o.value, disabled: !!o.disabled }}
                {...webAriaFromState("radio", { checked: value === o.value, disabled: !!o.disabled })}
                style={({ pressed }) => ({
                  paddingVertical: scales.spacing.scale[3],
                  paddingHorizontal: scales.spacing.scale[2],
                  backgroundColor: pressed ? theme.surface.secondary : "transparent",
                  opacity: o.disabled ? 0.4 : 1,
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                })}
              >
                <RNText style={[resolveTypo("body.md"), { color: theme.text["high-emphasis"] }]}>
                  {o.label}
                </RNText>
                {value === o.value && (
                  <RNText style={[resolveTypo("label.md"), { color: theme.text["accent-primary"] }]}>
                    ✓
                  </RNText>
                )}
              </Pressable>
              {i < options.length - 1 && <Separator />}
            </React.Fragment>
          ))}
        </ScrollView>
      </Sheet>
    </>
  )
}
