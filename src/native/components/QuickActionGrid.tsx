import { SemanticIcon } from "./SemanticIcon"
import React from "react"
import {
  Pressable,
  Text as RNText,
  View,
  type AccessibilityProps,
  type StyleProp,
  type ViewStyle,
} from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { Spinner } from "./Spinner"

export type ActionTileVariant = "neutral" | "selected" | "success" | "info" | "caution"

/**
 * タイル群の選択意味論（issue #318）。web と同じ語彙。
 * - `"single"`: 排他選択。grid が `accessibilityRole="radiogroup"`、タイルが `"radio"` + `accessibilityState.checked`
 * - `"multiple"`: 複数選択。タイルは `accessibilityRole="button"` + `accessibilityState.selected`
 *
 * 未指定は「選択の集合ではない（起動ボタン）」扱いで、従来どおり button + selected を出す。
 */
export type QuickActionGridSelectionMode = "single" | "multiple"

/** grid → tile へ選択意味論を渡す。grid 外の ActionTile は null を受ける（＝従来挙動）。 */
const QuickActionGridSelectionContext = React.createContext<QuickActionGridSelectionMode | null>(null)

/**
 * grid のセルの中かどうか（issue #1016）。セルの中のタイルだけ、セルの高さ（同じ行で
 * 一番背の高いタイル）いっぱいに伸ばして、同じ行のタイルの高さをそろえる。
 * 見出しが折り返すと 1 枚だけ背が高くなるため。Web の grid と同じ見え方。
 * grid の外（縦積み）のタイルは伸ばさない。
 */
const QuickActionGridCellContext = React.createContext(false)

/**
 * 開発ビルド判定。DS は node の型を持たないので globalThis 経由で参照する。
 * `proc` の存在を先に必須にする（ErrorBoundary と同じ形）。省略すると
 * process 自体が無い環境で undefined との比較が true になり、本番でも
 * 警告が出続ける。
 */
function isDev() {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  return Boolean(proc) && proc!.env?.NODE_ENV !== "production"
}

/**
 * `AccessibilityProps` を継承しているため `accessibilityLabel` /
 * `accessibilityHint` をそのまま渡せる（issue #298①）。label + meta を
 * 合成した読み上げラベル（例: 「模試2（要解放）」）を consumer 側で付けられる。
 */
/** ActionTile の media の置き場所（issue #670・Web と同じ語彙）。 */
export type ActionTileMediaPosition = "top" | "start" | "end"
/** ActionTile の media の大きさ（issue #670）。sm = 40 / md = 64 / lg = 128。 */
export type ActionTileMediaSize = "sm" | "md" | "lg"
const ACTION_TILE_MEDIA_SIZE: Record<ActionTileMediaSize, number> = { sm: 40, md: 64, lg: 128 }

export interface ActionTileProps extends AccessibilityProps {
  icon?: React.ReactNode
  emoji?: React.ReactNode
  label: React.ReactNode
  description?: React.ReactNode
  /** カード下段の右端に置く補足情報(例:「所要5分」「要解放」)。選択インジケータには使わない — `indicator` を使う。 */
  meta?: React.ReactNode
  /**
   * 選択状態などを示す小さな表示。**ラベル行の右端**(loading 時に Spinner が入る位置)に置かれる。
   * 省略時、選択状態なら DS 標準のチェックを表示する。表示自体を消したい場合の口は用意していない
   * (選択を色だけで伝えると WCAG 1.4.1 に反するため)。
   */
  indicator?: React.ReactNode
  selected?: boolean
  loading?: boolean
  disabled?: boolean
  variant?: ActionTileVariant
  /**
   * 選択意味論を明示する（issue #318）。通常は親 `QuickActionGrid` の `selectionMode` から
   * 受け取るので指定不要。指定した場合は親より優先される。
   */
  selectionMode?: QuickActionGridSelectionMode
  onPress?: () => void
  style?: StyleProp<ViewStyle>
  /**
   * 大きめの画像・イラスト・色見本のスロット（issue #670・Web と同じ）。装飾扱いで読み上げない。
   */
  media?: React.ReactNode
  /** media の置き場所。@default "top" */
  mediaPosition?: ActionTileMediaPosition
  /** media の枠の大きさ（sm = 40 / md = 64 / lg = 128）。@default "md" */
  mediaSize?: ActionTileMediaSize
}

export interface QuickActionGridProps {
  columns?: 2 | 3 | 4
  /**
   * タイルの間隔（行の間・列の間）。@default 12
   * 列の間はセルの右余白で取るため、`style` に `gap` / `columnGap` を渡さないこと
   * （列の幅が足りなくなり、columns より少ない列で折り返す）。
   */
  gap?: number
  /**
   * 配下 `ActionTile` の選択意味論（issue #318）。
   * - 未指定（既定）: 起動ボタンの集まり。従来どおり button + `accessibilityState.selected`
   * - `"single"`: radiogroup / radio + `accessibilityState.checked`
   * - `"multiple"`: button + selected（複数選択であることを明示的に選んだ状態）
   */
  selectionMode?: QuickActionGridSelectionMode
  children: React.ReactNode
  style?: StyleProp<ViewStyle>
}

/**
 * 選択インジケータの枠なし tick（web / native Checkbox と同じチェックマーク）。
 *
 * 文字の「✓」グリフは端末のフォントに形が依存するため、native Checkbox と同様に
 * 2 辺だけ残して回転した View で描く。外枠を持たず、タイルそのものを選択対象として示す。
 *
 * 装飾なので支援技術からは隠す（選択状態は accessibilityState の checked / selected
 * が伝える）。
 */
function CheckMark({ color, size = 16 }: { color: string; size?: number }) {
  return <SemanticIcon name="selected" color={color} size={size} />
}

function colorsForVariant(
  variant: ActionTileVariant,
  theme: ReturnType<typeof useTheme>["theme"],
) {
  switch (variant) {
    case "selected":
      return {
        borderColor: theme.brand.primary,
        backgroundColor: theme.surface["accent-primary-light"],
      }
    case "success":
      return { borderColor: theme.border.success, backgroundColor: theme.surface["success-subtle"] }
    case "info":
      return { borderColor: theme.border.info, backgroundColor: theme.surface["info-subtle"] }
    case "caution":
      return { borderColor: theme.border.caution, backgroundColor: theme.surface["caution-subtle"] }
    default:
      return { borderColor: theme.border["low-emphasis"], backgroundColor: theme.surface.primary }
  }
}

export function ActionTile({
  icon,
  emoji,
  label,
  description,
  meta,
  indicator,
  selected = false,
  loading = false,
  disabled = false,
  variant = selected ? "selected" : "neutral",
  selectionMode,
  onPress,
  style,
  media,
  mediaPosition = "top",
  mediaSize = "md",
  accessibilityRole,
  accessibilityState,
  ...accessibilityProps
}: ActionTileProps) {
  const contextSelectionMode = React.useContext(QuickActionGridSelectionContext)
  const inGridCell = React.useContext(QuickActionGridCellContext)
  // 明示 prop > 親 grid > 未指定（従来挙動）
  const isRadio = (selectionMode ?? contextSelectionMode) === "single"
  const { theme, scales } = useTheme()
  const isDisabled = disabled || loading
  const isSelected = selected || variant === "selected"
  const hasIndicator = indicator !== undefined && indicator !== null && indicator !== false
  // 下段（description / meta）を描くかどうか。下の JSX の描画条件と必ず一致させる
  const hasBottomRow = Boolean(description || meta)
  const variantColors = colorsForVariant(variant, theme)
  const hasMedia = media !== undefined && media !== null && media !== false
  const mediaDimension = ACTION_TILE_MEDIA_SIZE[mediaSize]
  const mediaElement = hasMedia ? (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: mediaDimension,
        height: mediaDimension,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderRadius: scales.borderRadius.lg,
        flexShrink: 0,
      }}
    >
      {media}
    </View>
  ) : null
  const isMediaEnd = hasMedia && mediaPosition === "end"

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole={accessibilityRole ?? (isRadio ? "radio" : "button")}
      accessibilityState={{
        disabled: isDisabled,
        // radio は checked が選択状態の正本。selected を併記すると意味論が二重になるので出し分ける
        ...(isRadio ? { checked: isSelected } : { selected: isSelected }),
        busy: loading,
        ...accessibilityState,
      }}
      // react-native-web 0.21 は accessibilityState を aria-* に変換しない。
      aria-checked={isRadio ? (accessibilityState?.checked ?? isSelected) : undefined}
      aria-disabled={accessibilityState?.disabled ?? isDisabled}
      aria-busy={accessibilityState?.busy ?? loading}
      {...accessibilityProps}
      style={({ pressed }) => [
        {
          // 下段（description / meta）があるタイルだけ 96pt の下限を持つ。グリッドで
          // 情報量の違うタイルが並ぶときに高さを揃えるための下限なので、ラベルだけの
          // タイルには効かせない（効かせると中身に対して高さが余り間延びする）。
          // ラベルのみのときは上下 16pt のパディングで内容にフィットさせる。
          minHeight: hasBottomRow ? 96 : undefined,
          // grid のセルの中だけ、同じ行のタイルと高さをそろえる（issue #1016）
          ...(inGridCell ? { flexGrow: 1 } : null),
          borderWidth: 1,
          borderRadius: scales.borderRadius.xl,
          paddingHorizontal: scales.spacing.scale[3],
          paddingVertical: hasBottomRow ? scales.spacing.scale[3] : scales.spacing.scale[4],
          // ラベルと説明の間隔はこの gap トークンだけで決める
          gap: scales.spacing.scale[2],
          // space-between にすると下限ぶんラベルと説明が最大まで引き離され、gap が
          // 無視された見た目になる（issue #309 の原因2）
          justifyContent: "center",
          opacity: isDisabled ? 0.5 : 1,
          ...variantColors,
          backgroundColor: pressed ? theme.surface.secondary : variantColors.backgroundColor,
          // media="end" は文字列の列と画像を横に並べる（issue #670）
          ...(isMediaEnd ? { flexDirection: "row" as const, alignItems: "center" as const, gap: scales.spacing.scale[3] } : null),
        },
        style,
      ]}
    >
      {hasMedia && mediaPosition === "top" && (
        <View style={{ width: "100%", alignItems: "center" }}>{mediaElement}</View>
      )}
      <ActionTileBody isMediaEnd={isMediaEnd} gap={scales.spacing.scale[2]}>
      {/*
        alignItems: "center" — 1 行のラベルでインジケータを上端揃えにすると、ラベルの
        文字中心より数 px 高い位置に浮いて見える（web 側と同じ理由で揃える）。
        ラベルが折り返して複数行になったときも、インジケータ・Spinner はラベルの塊の
        縦の中央に置く（1 行のときの見た目を変えないため。issue #1016）。
      */}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: scales.spacing.scale[2] }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: scales.spacing.scale[2] }}>
          {hasMedia && mediaPosition === "start" && mediaElement}
          {emoji && <RNText style={resolveTypo("heading.md")}>{emoji}</RNText>}
          {icon}
          {typeof label === "string" ? (
            // 1 行に固定して「…」で省略しない（issue #1016）。文字を大きくすると、末尾の
            // 回・年度などの区別（例:「…模試 第1回」）が消えて選べなくなるため折り返す。
            // 1 行に収まるときの見た目・高さは従来と同じ。PillToggle（#861）と同じ考え方
            <RNText style={[resolveTypo("label.md"), { color: theme.text["high-emphasis"], flex: 1 }]}>
              {label}
            </RNText>
          ) : (
            label
          )}
        </View>
        {loading ? (
          <Spinner size="sm" />
        ) : hasIndicator ? (
          // 文字列だけでなく数値もラップする。View 直下の生テキストは RN 実機で落ちる（Chip.tsx と同じガード）
          typeof indicator === "string" || typeof indicator === "number" ? (
            <RNText style={[resolveTypo("label.md"), { color: theme.text["high-emphasis"] }]}>
              {indicator}
            </RNText>
          ) : (
            indicator
          )
        ) : isSelected ? (
          <CheckMark color={theme.text["accent-primary"]} />
        ) : null}
      </View>
      {hasBottomRow && (
        // 説明と meta が 1 行に並ばないときは meta を次の行（右端）へ送る（issue #1019）。以前は
        // 折り返さず、文字を大きくすると meta が行の幅を取り、説明が縦に細く潰れた（倍率 1.647 で
        // 1 文字ずつ）。説明は中身の幅（flexBasis: auto）で並べるので、1 行に並ぶときの見た目・
        // 高さは従来と同じ。Web（#293）の「説明の最小幅 60%」は採らない: 短い説明と長めの meta が
        // 標準の文字で 1 行に収まっていても meta が次の行へ落ちる（用語トレーニングの 3 枚で起きる）
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            columnGap: scales.spacing.scale[2],
            rowGap: scales.spacing.scale[1],
          }}
        >
          {typeof description === "string" ? (
            <RNText
              style={[
                resolveTypo("body.sm"),
                { color: theme.text["medium-emphasis"], flexGrow: 1, flexShrink: 1, flexBasis: "auto" },
              ]}
            >
              {description}
            </RNText>
          ) : (
            description
          )}
          {typeof meta === "string" ? (
            <RNText style={[resolveTypo("label.sm"), { color: theme.text["low-emphasis"], marginLeft: "auto" }]}>
              {meta}
            </RNText>
          ) : (
            meta && <View style={{ marginLeft: "auto" }}>{meta}</View>
          )}
        </View>
      )}
      </ActionTileBody>
      {isMediaEnd && mediaElement}
    </Pressable>
  )
}

/** media="end" のときだけラベル行と下段を 1 本の列に包む。それ以外は従来どおりラッパー無し。 */
function ActionTileBody({ isMediaEnd, gap, children }: { isMediaEnd: boolean; gap: number; children: React.ReactNode }) {
  if (!isMediaEnd) return <>{children}</>
  return <View style={{ flex: 1, minWidth: 0, gap }}>{children}</View>
}

export function QuickActionGrid({
  columns = 3,
  gap = 12,
  selectionMode,
  children,
  style,
}: QuickActionGridProps) {
  if (isDev() && selectionMode === "single") {
    // ChipSelector の既定モード問題と同じ「静かな誤動作」を開発時に見えるようにする（issue #318）
    const selectedCount = React.Children.toArray(children).filter((child) => {
      if (!React.isValidElement<ActionTileProps>(child)) return false
      return child.props.selected === true || child.props.variant === "selected"
    }).length
    if (selectedCount > 1) {
      console.warn(
        `[ksk-ds] QuickActionGrid: selectionMode="single" は排他選択ですが、選択中の ActionTile が ${selectedCount} 個あります。selected を 1 つに絞るか selectionMode="multiple" を使ってください。`,
      )
    }
  }

  const grid = (
    <View
      accessibilityRole={selectionMode === "single" ? "radiogroup" : undefined}
      style={[
        {
          flexDirection: "row",
          flexWrap: "wrap",
          // 列の間はセルの paddingRight で取る。ここで列方向の gap も足すと、
          // 「100 / columns %」のセル columns 個 + 列の gap が 100% を超え、
          // 1 列少なく折り返す（columns=3 が 2 列になる）。行の間だけ gap を使う。
          rowGap: gap,
        },
        style,
      ]}
    >
      {/*
        セルは行の高さまで伸びる（flexWrap の行の既定 alignItems: stretch）。中のタイルは
        QuickActionGridCellContext を見てセルいっぱいに伸び、同じ行の高さがそろう（issue #1016）
      */}
      {React.Children.map(children, (child) => (
        <View style={{ width: `${100 / columns}%`, paddingRight: gap }}>
          <QuickActionGridCellContext.Provider value>{child}</QuickActionGridCellContext.Provider>
        </View>
      ))}
    </View>
  )

  // selectionMode 未指定でも必ず Provider を置いて null を流す。置かないと、
  // selectionMode="single" のグリッドの中に入れ子にした「ただの起動ボタンの
  // グリッド」が外側の文脈を引き継ぎ、勝手に radio ロールになる。
  return (
    <QuickActionGridSelectionContext.Provider value={selectionMode ?? null}>
      {grid}
    </QuickActionGridSelectionContext.Provider>
  )
}
