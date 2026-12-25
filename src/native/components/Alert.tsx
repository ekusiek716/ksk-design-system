import React from "react"
import { AccessibilityInfo, View, Text as RNText } from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { resolveTypo } from "../typography"

export type AlertTone = "info" | "success" | "warning" | "caution"

export type AlertVariant = "inline-info" | "inline-warning" | "inline-caution"

/**
 * 読み上げの強さ（Web の Alert・Banner の `live` と同じ語彙。issue #1022）。
 * - "assertive": 今の読み上げを止めて割り込む（操作に失敗した・注意が要る）
 * - "polite": 今の読み上げが終わってから伝える（保存した・お知らせ）
 * - "off": 読まない（既定と同じ）
 */
export type AlertLive = "assertive" | "polite" | "off"

export interface AlertProps {
  /**
   * Borderless inline presentation, matching the Web Alert variants. Overrides tone.
   * tone だけを指定した場合も、対応する inline variant と同じ帯なし表示になる
   * （info→inline-info / warning→inline-warning / caution→inline-caution）。
   * 対応する inline variant が無い success は、同じ tone の色付き背景（帯なし・枠なし）で描く。
   */
  variant?: AlertVariant
  /**
   * tone だけ指定したときの見た目は、常に対応する inline variant と同一（左端の色帯・枠線は出ない）。
   * - info → inline-info と同じ Surface-Tertiary 背景 + High/Medium-Emphasis テキスト
   * - warning → inline-warning と同じ Surface-Warning 背景 + Text-Warning
   * - caution → inline-caution と同じ Surface-Caution 背景 + Text-Caution
   * - success → 対応する inline variant が無いため、Surface-Success 背景 + Text-Success（帯・枠なし）
   */
  tone?: AlertTone
  title?: string
  description?: string
  children?: React.ReactNode
  /**
   * 出たこと・文が変わったことを読み上げ（VoiceOver / TalkBack）に伝えるか（issue #1022）。
   * **既定は読まない**（従来どおり。Web の Alert は variant から既定を決めるが、native は使う側の多くの画面が
   * 自前で `AccessibilityInfo.announceForAccessibility` を呼んでいるため、既定で読むと同じ文が 2 回読まれる）。
   *
   * 操作の結果として出す Alert（保存・共有・送信に失敗した、など）には `"assertive"`（成功・お知らせは
   * `"polite"`）を渡す。画面を開いたときから出ている説明には渡さない。渡したら、同じ文を自前で読ませている
   * 呼び出しは外す（2 回読まれる）。
   * - iOS / Android: 描いたとき（出たとき）と、`title` / `description` の文が変わったときに、その文を 1 回読む。
   *   assertive は割り込み、polite は今の読み上げの後に順番待ちする（iOS。Android は通常の読み上げと同じ）。
   *   同じ文のまま出し直すときは `key` を変えて付け直す（文が変わらない間は読み直さない）
   * - react-native-web: `role="alert"`（assertive）/ `role="status"`（polite）。Web の Alert と同じ
   * - 読むのは `title` と `description` の文だけ。`children` の中身は読まない（読ませたい文は title / description に渡す）
   */
  live?: AlertLive
}

/** react-native-web が DOM へそのまま渡す role（iOS / Android では読み上げは announce が担う） */
const LIVE_ROLE = { assertive: "alert", polite: "status" } as const

/**
 * 文を 1 回読ませる。Toast の announceToast と同じく、queue のある iOS では polite を順番待ちにし、
 * それが無い環境（Android の古い RN・react-native-web）は通常版に倒す（react-native-web では何もしない）。
 */
function announceAlert(text: string, live: "assertive" | "polite") {
  if (typeof AccessibilityInfo.announceForAccessibilityWithOptions === "function") {
    AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: live === "polite" })
  } else {
    AccessibilityInfo.announceForAccessibility(text)
  }
}

export function Alert({ tone = "info", variant, title, description, children, live }: AlertProps) {
  const { theme, scales } = useTheme()
  const effectiveTone = variant ? variant.replace("inline-", "") as AlertTone : tone
  const palette = {
    info: { bg: theme.surface.info, fg: theme.text.info },
    success: { bg: theme.surface.success, fg: theme.text.success },
    warning: { bg: theme.surface.warning, fg: theme.text.warning },
    caution: { bg: theme.surface.caution, fg: theme.text.caution },
  }[effectiveTone]
  // info は Web の inline-info と同じ Surface-Tertiary 背景 + High/Medium-Emphasis テキストで描く。
  // success はこれに相当する inline variant が無いため、tone の色付き背景のまま帯・枠だけを外す。
  const isInfo = effectiveTone === "info"

  const activeLive = live === "assertive" || live === "polite" ? live : undefined
  const announcement = [title, description].filter(Boolean).join(" ")
  // 読んだ文を覚えておき、同じ文では読み直さない（StrictMode の effect の 2 回目・親の再描画で 2 回読まない）
  const announcedRef = React.useRef<string | null>(null)
  React.useEffect(() => {
    // 文が消えたら覚えた文も忘れる（出したまま文を消して、同じ文をもう一度出したときにも読む）
    if (!announcement) announcedRef.current = null
    if (!activeLive || !announcement) return
    if (announcedRef.current === announcement) return
    announcedRef.current = announcement
    announceAlert(announcement, activeLive)
  }, [activeLive, announcement])

  return (
    <View
      // live を渡したときだけ付ける（渡さないときの props は従来と同じ）
      {...(activeLive ? { role: LIVE_ROLE[activeLive] } : null)}
      style={{
        backgroundColor: isInfo ? theme.surface.tertiary : palette.bg,
        borderRadius: scales.borderRadius.sm,
        paddingHorizontal: scales.spacing.scale[3],
        paddingVertical: scales.spacing.scale[2],
        gap: scales.spacing.scale[1],
      }}
    >
      {title && (
        <RNText style={[resolveTypo("label.md"), { color: isInfo ? theme.text["high-emphasis"] : palette.fg }]}>{title}</RNText>
      )}
      {description && (
        <RNText style={[resolveTypo("body.sm"), { color: isInfo ? theme.text["medium-emphasis"] : palette.fg }]}>
          {description}
        </RNText>
      )}
      {children}
    </View>
  )
}
