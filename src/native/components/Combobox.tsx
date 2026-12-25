import React, { useMemo, useState } from "react"
import { Pressable, Text as RNText, View, FlatList } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { webAriaFromState } from "../web-aria"
import { Sheet } from "./Sheet"
import { Input } from "./Input"

export interface ComboboxOption {
  value: string
  label: string
}

export interface ComboboxProps {
  options: ComboboxOption[]
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  disabled?: boolean
  /**
   * 開くボタンの読み上げ名＝この欄の名前（issue #1033。DatePicker / MultiSelect の #426 と同じ口）。
   * native の FormField のラベルは中の欄と結び付かないので、FormField に入れても名前は付かない。欄の名前はここへ渡す。
   * 渡すと、今の値（選んだ項目、未選択なら placeholder）は accessibilityValue で別に伝わり、
   * 「下に置く家具、IKEA ○○、ボタン」のように読まれる（Android の RN は名前と値を「, 」でつなぐ）。
   * 未指定なら従来どおり、選んだ項目（未選択なら placeholder）だけが読まれる。
   */
  accessibilityLabel?: string
  /** 選択画面（Sheet）の見出し。既定「選択」（Select の title と同じ。issue #1033） */
  title?: string
}

export function Combobox({
  options,
  value,
  onChange,
  placeholder = "選択してください",
  searchPlaceholder = "検索...",
  emptyMessage = "該当なし",
  disabled = false,
  accessibilityLabel,
  title = "選択",
}: ComboboxProps) {
  const { theme, scales } = useTheme()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const selected = options.find((o) => o.value === value)

  const filtered = useMemo(() => {
    if (!query) return options
    const q = query.toLowerCase()
    return options.filter((o) => o.label.toLowerCase().includes(q))
  }, [options, query])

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
        <Input value={query} onChangeText={setQuery} placeholder={searchPlaceholder} />
        {/* iOS でキーボードが出て Sheet が縮んだときは、リストが高さを譲って検索欄を
            キーボードの上に残す（#791。flexShrink の既定は 0） */}
        <View style={{ height: 360, flexShrink: 1, marginTop: scales.spacing.scale[2] }}>
          {filtered.length === 0 ? (
            <RNText
              style={[
                resolveTypo("body.md"),
                {
                  color: theme.text["low-emphasis"],
                  textAlign: "center",
                  paddingVertical: scales.spacing.scale[6],
                },
              ]}
            >
              {emptyMessage}
            </RNText>
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(it) => it.value}
              // 検索中（キーボード表示中）の 1 回目のタップを、キーボードを閉じるだけに
              // 使わず候補へ届ける（issue #815）。選択後は setOpen(false) でキーボードも閉じる。
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    onChange?.(item.value)
                    setQuery("")
                    setOpen(false)
                  }}
                  // どれが選択中かを「✓」の文字ではなく状態で伝える（MultiSelect の行 #799 と同じ考え方）
                  accessibilityRole="radio"
                  accessibilityLabel={item.label}
                  accessibilityState={{ checked: value === item.value }}
                  {...webAriaFromState("radio", { checked: value === item.value })}
                  style={({ pressed }) => ({
                    paddingVertical: scales.spacing.scale[3],
                    paddingHorizontal: scales.spacing.scale[2],
                    backgroundColor: pressed ? theme.surface.secondary : "transparent",
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                  })}
                >
                  <RNText style={[resolveTypo("body.md"), { color: theme.text["high-emphasis"] }]}>
                    {item.label}
                  </RNText>
                  {value === item.value && (
                    <RNText style={[resolveTypo("label.md"), { color: theme.text["accent-primary"] }]}>
                      ✓
                    </RNText>
                  )}
                </Pressable>
              )}
            />
          )}
        </View>
      </Sheet>
    </>
  )
}
