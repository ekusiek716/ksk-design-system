import React from "react"
import { View, Text as RNText } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"
import { Avatar } from "./Avatar"
import { Badge } from "./Badge"

export interface PresenceIndicatorProps {
  /** 表示名。イニシャル（先頭1文字）が Avatar フォールバックに使われる */
  name: string
  /**
   * 名前の横に表示する補足テキスト（例: "編集中" "〇〇を閲覧中"）。
   * 渡したときは読み上げ名が「名前: 補足」になり、既定の状態の文言（オンライン / オフライン）より優先する。
   * オフラインを補足で示すときは、状態が分かる文言（例: "3日前にログイン"）にする
   */
  statusText?: string
  /** 指定時、右側に Badge（tone="success"）を表示する */
  badgeLabel?: string
  /**
   * 状態。ドットの色（true: success / false: 中立色）と、statusText が無いときの読み上げ名
   * （「名前: オンライン」/「名前: オフライン」）に使う。英語などの文言にしたいときは statusText で渡す。
   * @default true
   */
  online?: boolean
}

/** 状態の既定の文言（Web 版の KskLabels `presenceOnline` / `presenceOffline` の日本語の既定と同じ） */
const PRESENCE_ONLINE_LABEL = "オンライン"
const PRESENCE_OFFLINE_LABEL = "オフライン"

function getInitial(name: string): string {
  const trimmed = name.trim()
  return trimmed ? trimmed.slice(0, 1).toUpperCase() : "?"
}

/**
 * PresenceIndicator — web 版と同じ構成（Avatar + ステータスドット + statusText + Badge）の native 実装。
 */
export function PresenceIndicator({ name, statusText, badgeLabel, online = true }: PresenceIndicatorProps) {
  const { theme, scales } = useTheme()
  // 外枠を accessible でまとめると子の文字は読まれないので、表示している文字（名前・補足・バッジ）を
  // すべてラベルに入れる。まとめる前（子を 1 つずつ読んでいた頃）に読まれていたバッジを落とさない。
  // 状態は色だけで伝えない: statusText が無いときは「オンライン / オフライン」を入れる（画面には出さない）。
  const statusLabel = statusText || (online ? PRESENCE_ONLINE_LABEL : PRESENCE_OFFLINE_LABEL)
  const baseLabel = `${name}: ${statusLabel}`
  const accessibilityLabel = badgeLabel ? `${baseLabel}, ${badgeLabel}` : baseLabel

  return (
    // accessible で外枠を 1 つの読み上げ要素にまとめる。無いと iOS はラベルも役割も使わず中身を
    // 1 つずつ読み、Avatar のイニシャルと補足だけになって名前が読まれない（Web 版は外枠 1 つで読ませる）。
    // role="status" は react-native-web 向け。accessibilityRole="text" は Web で role に写らず、
    // role の無い div に aria-label だけが残る（StatusActionBadge と同じ。Web 版の role とも揃う）。
    <View
      accessible
      accessibilityRole="text"
      role="status"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: scales.spacing.scale[1],
        borderRadius: scales.borderRadius.full,
        borderWidth: 1,
        borderColor: theme.border["low-emphasis"],
        backgroundColor: theme.surface.primary,
        paddingVertical: scales.spacing.scale[1],
        paddingHorizontal: scales.spacing.scale[2],
      }}
    >
      <View>
        <Avatar fallback={getInitial(name)} size="sm" />
        <View
          style={{
            position: "absolute",
            right: -1,
            bottom: -1,
            width: 8,
            height: 8,
            borderRadius: 4,
            borderWidth: 1,
            borderColor: theme.surface.primary,
            backgroundColor: online ? theme.object.success : theme.object["low-emphasis"],
          }}
        />
      </View>
      {statusText ? (
        <RNText
          style={[resolveTypo("caption"), { color: theme.text["medium-emphasis"] }]}
          numberOfLines={1}
        >
          {statusText}
        </RNText>
      ) : null}
      {badgeLabel ? <Badge tone="success">{badgeLabel}</Badge> : null}
    </View>
  )
}
