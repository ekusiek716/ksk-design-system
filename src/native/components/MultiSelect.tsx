import React, { useMemo, useState } from "react"
import { Pressable, Text as RNText, View, FlatList } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { Sheet } from "./Sheet"
import { Input } from "./Input"
import { Checkbox } from "./Checkbox"
import { Button } from "./Button"

export interface MultiSelectOption {
  value: string
  label: string
}

export interface MultiSelectProps {
  options: MultiSelectOption[]
  values?: string[]
  onChange?: (values: string[]) => void
  placeholder?: string
  searchPlaceholder?: string
  disabled?: boolean
  /**
   * 開くボタンの読み上げ名＝この欄の名前（issue #426）。
   * native の FormField のラベルは中の欄と結び付かないので、FormField に入れても名前は付かない。欄の名前はここへ渡す。
   * 渡すと、今の値（表示中のまとめ。未選択なら placeholder、1 件ならその項目、2 件以上なら「n件選択中」）は
   * accessibilityValue で別に伝わる（issue #1045。Combobox・Select の #1033 と同じ）。
   * 未指定なら従来どおり、表示中のまとめだけが読まれる。
   */
  accessibilityLabel?: string
  /** 選ぶ画面（Sheet）の見出し。既定「複数選択」（Combobox の title と同じ。issue #1045） */
  title?: string
}

export function MultiSelect({
  options,
  values = [],
  onChange,
  placeholder = "選択してください",
  searchPlaceholder = "検索...",
  disabled = false,
  accessibilityLabel,
  title = "複数選択",
}: MultiSelectProps) {
  const { theme, scales } = useTheme()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [draft, setDraft] = useState<string[]>(values)

  const filtered = useMemo(() => {
    if (!query) return options
    const q = query.toLowerCase()
    return options.filter((o) => o.label.toLowerCase().includes(q))
  }, [options, query])

  const summary =
    values.length === 0
      ? placeholder
      : values.length === 1
      ? options.find((o) => o.value === values[0])?.label ?? placeholder
      : `${values.length}件選択中`

  return (
    <>
      <Pressable
        onPress={() => {
          if (disabled) return
          setDraft(values)
          setOpen(true)
        }}
        disabled={disabled}
        accessibilityRole="button"
        // 欄の名前を渡されたら名前で読ませ、表示中のまとめは値として伝える（#1045。渡さなければまとめで読ませる）
        accessibilityLabel={accessibilityLabel ?? summary}
        accessibilityValue={accessibilityLabel !== undefined ? { text: summary } : undefined}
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
            { color: values.length > 0 ? theme.text["high-emphasis"] : theme.text["low-emphasis"] },
          ]}
        >
          {summary}
        </RNText>
        <RNText style={[resolveTypo("label.sm"), { color: theme.text["low-emphasis"] }]}>▾</RNText>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} side="bottom" title={title}>
        <Input value={query} onChangeText={setQuery} placeholder={searchPlaceholder} />
        <View style={{ height: 320, marginTop: scales.spacing.scale[2] }}>
          <FlatList
            data={filtered}
            keyExtractor={(it) => it.value}
            // 検索中（キーボード表示中）の 1 回目のタップを、キーボードを閉じるだけに
            // 使わず行へ届ける（issue #815）。複数選択中はキーボードを残してよい。
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const checked = draft.includes(item.value)
              return (
                <Pressable
                  onPress={() => {
                    setDraft((d) =>
                      d.includes(item.value) ? d.filter((v) => v !== item.value) : [...d, item.value],
                    )
                  }}
                  // 行全体を 1 つの checkbox として読ませる（issue #799）
                  accessible
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={item.label}
                  // react-native-web 0.21 は accessibilityState を aria-* に変換しないため併記する
                  aria-checked={checked}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: scales.spacing.scale[2],
                    paddingVertical: scales.spacing.scale[3],
                  }}
                >
                  {/*
                    チェック枠は見た目だけの装飾にする（issue #799）。Checkbox 自身が Pressable のため、
                    そのまま入れ子にすると枠付近のタップを内側が取り、行の onPress が呼ばれなかった。
                    CheckboxField と同じく、タッチと支援技術の両方から外した包みに入れる。
                  */}
                  <View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    // react-native-web は上記2つを尊重しないため、web でも効く aria-hidden を併記する
                    aria-hidden
                  >
                    <Checkbox checked={checked} decorative />
                  </View>
                  <RNText style={[resolveTypo("body.md"), { color: theme.text["high-emphasis"], flex: 1 }]}>
                    {item.label}
                  </RNText>
                </Pressable>
              )
            }}
          />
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
                onChange?.(draft)
                setOpen(false)
              }}
            >
              適用
            </Button>
          </View>
        </View>
      </Sheet>
    </>
  )
}
