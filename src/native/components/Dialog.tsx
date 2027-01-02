import React from "react"
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  View,
  Pressable,
  ScrollView,
  Text as RNText,
  useWindowDimensions,
} from "react-native"
import { useTheme } from "../theme/ThemeProvider"
import { useSafeAreaInsets } from "../theme/SafeAreaInsetsProvider"
import { resolveFullscreenDialogPadding, resolveInsetEdge } from "../safe-area"
import {
  resolveCenterDialogVerticalInset,
  shouldScrollDialogBody,
  shouldStackDialogFooter,
} from "../dialog-layout"
import { resolveTypo } from "../typography"
import { useModalTransitionEvents, MODAL_SHOW_FALLBACK_DELAY, type ModalTransitionProps } from "../modal-transition-events"
import { ToastOutlet } from "./Toast"
import { useReduceMotionState } from "./use-reduce-motion"

export type DialogPosition = "center" | "top" | "fullscreen"

/**
 * 開き終わった・閉じ終わったの口 `onOpenComplete` / `onCloseComplete`（issue #1094）は ModalTransitionProps から。
 * Dialog は RN の Modal のフェード（animationType="fade"）で出入りする。
 */
export interface DialogProps extends ModalTransitionProps {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  footer?: React.ReactNode
  children?: React.ReactNode
  /**
   * 背景のタップで閉じるか。Android の戻るボタン（Modal の onRequestClose）と
   * VoiceOver の「戻る」ジェスチャは対象外で、常に onClose を呼ぶ。
   */
  dismissOnBackdrop?: boolean
  /**
   * パネルの配置。既定 "center"（従来の挙動）。
   * - "center": 画面中央のカード
   * - "top": 上寄せのカード（キーボードで隠れやすい入力用）
   * - "fullscreen": 全画面（ウィザード／エディタ等）。角丸を持たず四辺の
   *   safe-area を避ける。web の `DialogContent position="fullscreen"` に対応。
   */
  position?: DialogPosition
  /**
   * safe-area（ノッチ・ステータスバー・ホームインジケータ）の回避を
   * 有効にするか。既定 true。実測 inset は `SafeAreaInsetsProvider` から供給する
   * （未供給なら回避量 0＝従来どおりの見た目）。
   * 効果があるのは `position="top"` / `"fullscreen"` と、文字が大きくて画面の高さいっぱいになった
   * `"center"`（上下に同じ量を空けるので、中央の位置は変わらない。issue #1024）。
   */
  safeArea?: boolean
}

/**
 * ### 文字の大きさ・画面の高さ（issue #1024）
 * center / top のパネルは画面の高さ（上下の余白・safe-area を除く）を上限にし、超える分は
 * 見出し・説明・children をスクロールさせる。footer はスクロールの外に置き、常に見える。
 * 中身が収まっている間はスクロールを止めておくので、標準の文字の見た目・操作は従来どおり。
 * footer は、OS の文字の倍率がアクセシビリティの大きさ（RN の fontScale が 1.4 超。iOS の
 * アクセシビリティの文字・Android 14 の 1.5 以上）では縦に積み、全幅にする（後ろの子が上。
 * Web の DialogFooter の flex-col-reverse と同じ順）。標準の文字の範囲では横に並べたまま、
 * 1 行に入りきらないときだけ折り返す。
 * fullscreen は従来どおり（中身をスクロールで包まない。children の `flex: 1` を活かすため。
 * 長い中身は children 側で ScrollView に入れる）。
 *
 * center / top の children は縦の ScrollView の中になる。
 * - children に FlatList / SectionList を直接置くと、開発ビルドで RN の「VirtualizedLists should never be
 *   nested inside plain ScrollViews」の警告が出る（標準の文字でも）。中のリストは高さ（maxHeight）を決めた
 *   ScrollView か `.map` で描く。長い一覧は Dialog でなく Sheet を使う
 * - children の中に縦の ScrollView を置くとき、Android は文字が大きくて外側もスクロールする間、中の
 *   ScrollView に `nestedScrollEnabled` が要る（標準の文字では外側のスクロールを止めているので要らない）
 *
 * ### キーボード（issue #1032）
 * iOS は、中の入力欄でキーボードが出ると、Modal の中身全体をキーボードの上の高さに縮める（KeyboardAvoidingView の
 * padding）。center はキーボードを除いた高さの中で中央、top は上寄せのまま。パネルが収まらないときは上の
 * 「文字の大きさ・画面の高さ」と同じく見出し・説明・children がスクロールし、footer はキーボードの上に残る。
 * fullscreen はパネルごと縮む（children の `flex: 1` の領域が縮む）。キーボードが出ていない間の位置・見た目は従来どおり。
 * キーボードの分は Dialog が一手に持つので、children や Dialog の外を KeyboardAvoidingView で包んだり、
 * 下の余白を足したりしない（二重に避ける）。
 * Android は Sheet（#791）と同じく Modal の adjustResize に任せ、Dialog は何もしない。
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  footer,
  children,
  dismissOnBackdrop = true,
  position = "center",
  safeArea = true,
  onOpenComplete,
  onCloseComplete,
}: DialogProps) {
  const { theme, scales, mode } = useTheme()
  // 開き終わった（OS が出し終わった）・閉じ終わった（OS が消し終わった）の知らせ（issue #1094）。
  // 視差効果を減らす設定は Android の目安の時間（フェード 200ms）を 0 にするためだけに読む
  const { reduceMotion } = useReduceMotionState()
  const transition = useModalTransitionEvents({
    open,
    onOpenComplete,
    onCloseComplete,
    animationType: "fade",
    reduceMotion,
    openFallbackDelay: MODAL_SHOW_FALLBACK_DELAY,
  })
  const insets = useSafeAreaInsets()
  const { fontScale } = useWindowDimensions()
  const isFullscreen = position === "fullscreen"
  const fullscreenPadding = resolveFullscreenDialogPadding(
    scales.spacing.scale[5],
    insets,
    safeArea,
  )
  const stackFooter = shouldStackDialogFooter(fontScale)
  // 中身が枠に収まらないときだけスクロールを有効にする（収まっている間は従来どおり、中のジェスチャと取り合わない）
  const [bodyViewport, setBodyViewport] = React.useState(0)
  const [bodyContent, setBodyContent] = React.useState(0)
  const bodyScrollable = shouldScrollDialogBody(bodyViewport, bodyContent)
  const gap = scales.spacing.scale[3]
  const outerPadding = scales.spacing.scale[4]

  const body = (
    <>
      {title && (
        <RNText style={[resolveTypo("heading.lg"), { color: theme.text["high-emphasis"] }]}>
          {title}
        </RNText>
      )}
      {description && (
        <RNText style={[resolveTypo("body.md"), { color: theme.text["medium-emphasis"] }]}>
          {description}
        </RNText>
      )}
      {children}
    </>
  )
  const hasBody = Boolean(title) || Boolean(description) || React.Children.toArray(children).length > 0

  return (
    <Modal
      visible={open}
      transparent={!isFullscreen}
      animationType="fade"
      onShow={transition.handleShow}
      onDismiss={transition.handleDismiss}
      onRequestClose={onClose}
    >
      {/*
        キーボードを避ける唯一の持ち主（issue #1032）。iOS の RN の Modal はキーボードを上に重ねるだけなので、
        Modal の中身全体を包み、キーボードの高さぶん下を空ける（この包みは Modal の左上に置くので、包みの位置と
        キーボードの位置は同じ座標で比べられ、keyboardVerticalOffset は要らない）。
        Android は Sheet（#791）と同じく Modal の adjustResize に任せる（enabled=false で、ただの View と同じ）。
        背景の色（暗い幕・fullscreen の面）は包みの側に持たせる。キーボードの裏（空けた分）まで色が続き、
        半透明のキーボード越しに暗くない画面が透けない。キーボードが出ていない間は空ける量が 0 で、従来と同じ見た目。
      */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        enabled={Platform.OS === "ios"}
        style={{ flex: 1, backgroundColor: isFullscreen ? theme.surface.primary : theme.overlay.dark }}
      >
        {/*
          包みの Pressable 2 つ（背景をタップで閉じる・中のタップを止める）は accessible={false}。
          RN の Pressable は省略時 accessible=true で、iOS はそれを isAccessibilityElement にし、
          中の子を VoiceOver から見せない（Dialog 全体が 1 つの要素になり、フッターのボタンや
          入力欄に届かない。Popover #890 と同じ）。
          読み上げ中に閉じる操作は VoiceOver の「戻る」ジェスチャ（onAccessibilityEscape）で残す。
          Android の戻る（Modal の onRequestClose）と同じく常に onClose を呼ぶ
          （dismissOnBackdrop は背景タップだけに効く）。
        */}
        <Pressable
          onPress={() => dismissOnBackdrop && !isFullscreen && onClose()}
          accessible={false}
          onAccessibilityEscape={onClose}
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: position === "top" ? "flex-start" : "center",
            ...(isFullscreen
              ? { padding: 0 }
              : {
                  padding: outerPadding,
                  // "top" は画面上端寄せなので、ステータスバー分を余白に足す。下はホームインジケータ分
                  // （パネルが画面の下まで伸びたときだけ効く。issue #1024）
                  ...(position === "top"
                    ? {
                        paddingTop: outerPadding + resolveInsetEdge(insets, "top", safeArea),
                        paddingBottom: outerPadding + resolveInsetEdge(insets, "bottom", safeArea),
                      }
                    : {
                        // center は上下に同じ量を足して中央の位置を変えない（issue #1024）
                        paddingVertical:
                          outerPadding + resolveCenterDialogVerticalInset(insets, safeArea),
                      }),
                }),
          }}
        >
          <Pressable
            onPress={() => {}}
            accessible={false}
            style={{
              width: "100%",
              // Dark primary matches the scrim over a primary screen; lift floating panels (#529).
              backgroundColor: !isFullscreen && mode === "dark" ? theme.surface.secondary : theme.surface.primary,
              gap,
              ...(isFullscreen
                ? { flex: 1, borderRadius: 0, ...fullscreenPadding }
                : {
                    maxWidth: 480,
                    borderRadius: scales.borderRadius["2xl"],
                    padding: scales.spacing.scale[5],
                    // 画面の高さ（外側の余白の内側）を超えるときは縮み、中のスクロールに任せる（issue #1024）
                    flexShrink: 1,
                  }),
            }}
          >
            {isFullscreen
              ? body
              : hasBody && (
                  <ScrollView
                    // 中身の高さで並べ（flexGrow: 0）、画面に入りきらないときだけ縮む。footer は外に置く
                    style={{ flexGrow: 0, flexShrink: 1 }}
                    contentContainerStyle={{ gap }}
                    scrollEnabled={bodyScrollable}
                    showsVerticalScrollIndicator={bodyScrollable}
                    alwaysBounceVertical={false}
                    // キーボードが出ている間のタップを、包む前と同じく中身へそのまま届ける（"handled" だと、見出し・
                    // 説明など押せない所を押したときに ScrollView がキーボードを閉じる）
                    keyboardShouldPersistTaps="always"
                    onLayout={(e) => setBodyViewport(e.nativeEvent.layout.height)}
                    onContentSizeChange={(_w, h) => setBodyContent(h)}
                  >
                    {body}
                  </ScrollView>
                )}
            {footer && (
              <View
                style={
                  stackFooter
                    ? // アクセシビリティの大きさの文字: 縦に積んで全幅（後ろの子が上。Web の flex-col-reverse と同じ）
                      { flexDirection: "column-reverse", alignItems: "stretch", gap: scales.spacing.scale[2] }
                    : // 標準の文字の範囲: 従来どおり右寄せの横並び。入りきらないときだけ折り返す（左へはみ出さない）
                      { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: scales.spacing.scale[2] }
                }
              >
                {footer}
              </View>
            )}
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
      {/* 開いている間の通知をこの Modal の最前面に描く（issue #820） */}
      <ToastOutlet active={open} />
    </Modal>
  )
}
