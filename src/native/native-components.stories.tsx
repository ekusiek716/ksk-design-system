import type { Meta, StoryObj } from "@storybook/react"
import * as React from "react"
import { expect, userEvent, within } from "storybook/test"
import { Text as RNText, View } from "react-native"
import { ThemeProvider, useTheme } from "./theme/ThemeProvider"
import { SafeAreaInsetsProvider } from "./theme/SafeAreaInsetsProvider"
import { AppHeader } from "./components/AppHeader"
import { Button } from "./components/Button"
import { Dialog } from "./components/Dialog"
import { Sheet } from "./components/Sheet"
import { Scrim } from "./components/Scrim"
import { ActionTile, QuickActionGrid } from "./components/QuickActionGrid"
import { CheckboxGroup } from "./components/CheckboxGroup"
import { Radio } from "./components/Radio"
import { ListItem } from "./components/ListItem"
import { RadioGroup } from "./components/RadioGroup"
import { StatusActionBadge } from "./components/StatusActionBadge"
import { CardHeader } from "./components/CardHeader"
import { Card } from "./components/Card"
import { GradientSurface } from "./components/GradientSurface"
import { ProgressRing } from "./components/ProgressRing"

/**
 * native コンポーネント（`src/native/**`）を react-native-web 経由でブラウザ描画する。
 * alias は `.storybook/main.ts` の viteFinal で Storybook 専用に効かせており、
 * ライブラリビルドには influence しない。
 *
 * **実機と同一ではない**: 余白・色・レイアウト・タップ領域の確認には使えるが、
 * Modal の出入り・ぼかし・影・ネイティブのジェスチャは差異が出る。そこは実機で見る。
 */
const meta: Meta = {
  title: "Native/Components",
  parameters: { layout: "padded" },
  decorators: [
    (Story) => (
      <ThemeProvider>
        {/* 実機の 375pt 幅を再現する。native の崩れは幅依存で出ることが多い */}
        <View style={{ width: 375, gap: 24 }}>
          <Story />
        </View>
      </ThemeProvider>
    ),
  ],
}
export default meta

type Story = StoryObj

/**
 * issue #309: 選択タイルは既定でラベル行の右端にチェックを出す（色だけで伝えない）。
 * `indicator` で差し替え可能、`loading` が最優先。
 */
export const ActionTileSelection: Story = {
  render: () => (
    <QuickActionGrid columns={2}>
      <ActionTile label="選択中" selected />
      <ActionTile label="未選択" />
      <ActionTile label="説明つき" description="下段に説明" selected />
      <ActionTile label="meta と併用" meta="要確認" selected />
      <ActionTile label="文字列 indicator" selected indicator="★" />
      <ActionTile label="読み込み中" selected loading />
    </QuickActionGrid>
  ),
}

/**
 * issue #315: 1 行ラベルの選択肢が並んだときの行間。
 * 行は touchTargets.buttonCTA.min（44）を満たしつつ、gap は scale[1]（4）まで詰める。
 * description が無い行は行内で中央揃えになる。
 */
export const ChoiceGroupSpacing: Story = {
  render: function Render() {
    const [values, setValues] = React.useState<string[]>([])
    const [radio, setRadio] = React.useState<string>("a")
    return (
      <View style={{ gap: 32 }}>
        <CheckboxGroup
          values={values}
          onChange={setValues}
          options={[
            { value: "a", label: "解説が間違っている・わかりにくい" },
            { value: "b", label: "問題文に誤りがある" },
            { value: "c", label: "選択肢に誤りがある" },
            { value: "d", label: "その他" },
          ]}
        />
        <RadioGroup
          accessibilityLabel="目的"
          value={radio}
          onChange={setRadio}
          options={[
            { value: "a", label: "昇進・資格手当につなげたい" },
            { value: "b", label: "転職・就職を有利にしたい" },
            { value: "c", label: "説明つき", description: "この行だけ頭揃えになる" },
          ]}
        />
      </View>
    )
  },
}

/**
 * issue #316: 非対話（`asStatus`）はタップ最小寸法を適用せず内容にフィットする。
 * compact の非対話は水平パディングを垂直と同値にして正円を保つ。
 */
export const StatusBadgeSizing: Story = {
  render: () => (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <StatusActionBadge asStatus label="Lv.1" state="success" />
        <StatusActionBadge asStatus label="連続0日" state="idle" />
        {/* compact はラベルを隠すので、icon を渡さないとドットだけになり視覚的な意味が無くなる */}
        <StatusActionBadge
          asStatus
          compact
          label="同期済み"
          state="success"
          icon={<RNText style={{ fontSize: 10 }}>✔︎</RNText>}
        />
      </View>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <StatusActionBadge label="押せる（36pt 維持）" state="idle" onPress={() => {}} />
        <StatusActionBadge compact label="押せる compact" state="syncing" onPress={() => {}} />
      </View>
    </View>
  ),
}

/**
 * issue #330: tone="on-primary" は画像/グラデーション等の media 上に載せる場合の配色
 * （eyebrow/title = text.on-media、description = text.on-media-secondary）。
 * 既定 tone="default" は白背景カード想定の配色のまま。
 *
 * on-primary は「AA を満たす濃さの media」の上で使うこと。GradientSurface の
 * 既定 stops（Brand 400→500→600）では Brand-500 上の白系テキストが 4.5:1 に
 * 届かないため、ここでは brand.action → active.primary-button（Brand 700→800
 * 相当）の濃いグラデを明示している（白 6.7:1 / 0.8白 4.9:1 で AA 通過）。
 */
function CardHeaderToneDemo() {
  const { theme } = useTheme()
  return (
    <View style={{ gap: 16 }}>
      <View style={{ padding: 16 }}>
        <CardHeader
          eyebrow="今週のおすすめ"
          title="デフォルトの見出し"
          description="白背景カード上での配色（既定）"
        />
      </View>
      <GradientSurface
        stops={[
          { offset: 0, color: theme.brand.action },
          { offset: 1, color: theme.active["primary-button"] },
        ]}
        style={{ padding: 16, borderRadius: 12, minHeight: 120 }}
      >
        <CardHeader
          tone="on-primary"
          eyebrow="今週のおすすめ"
          title="グラデーション上の見出し"
          description="media 上でも視認できる配色"
        />
      </GradientSurface>
    </View>
  )
}

export const CardHeaderTone: Story = {
  render: () => <CardHeaderToneDemo />,
}

function CardHeaderTitleLeadingDemo() {
  return (
    <View style={{ padding: 16 }}>
      <CardHeader
        eyebrow="タスク"
        titleLeading={<RNText>✅</RNText>}
        title="完了したタスク"
        description="見出し先頭に装飾アイコンを添える例"
      />
    </View>
  )
}

export const CardHeaderTitleLeading: Story = {
  render: () => <CardHeaderTitleLeadingDemo />,
}

/**
 * issue #332: 角丸を "lg"(8px, 既定) / "xl"(12px) / "2xl"(16px) から選べる。
 * exam-kit は全13箇所で 16px（"2xl"）に上書きしていたため、この prop で置換できる。
 * 既定は後方互換のため "lg" のまま。
 */
export const CardRadius: Story = {
  render: () => (
    <View style={{ gap: 16 }}>
      <Card radius="lg">
        <RNText>radius="lg"（8px・既定）</RNText>
      </Card>
      <Card radius="xl">
        <RNText>radius="xl"（12px）</RNText>
      </Card>
      <Card radius="2xl">
        <RNText>radius="2xl"（16px）</RNText>
      </Card>
    </View>
  ),
}

/**
 * issue #351: safe-area inset は `SafeAreaInsetsProvider` で消費側が流し込む
 * （DS は react-native-safe-area-context に依存しない）。供給が無い場合は
 * 従来の決め打ち（iOS 48 / それ以外は通常余白）へフォールバックする。
 */
export const AppHeaderSafeArea: Story = {
  render: () => (
    <View style={{ gap: 16 }}>
      <RNText>inset 未供給（従来どおり）</RNText>
      <AppHeader title="未供給" subtitle="決め打ちにフォールバック" onBack={() => {}} />
      <RNText>inset 供給あり（top: 59 の実機想定）</RNText>
      <SafeAreaInsetsProvider insets={{ top: 59, bottom: 34 }}>
        <AppHeader title="供給あり" subtitle="実測 inset を使う" onBack={() => {}} />
      </SafeAreaInsetsProvider>
      <RNText>safeArea=false（回避しない）</RNText>
      <SafeAreaInsetsProvider insets={{ top: 59, bottom: 34 }}>
        <AppHeader title="オプトアウト" onBack={() => {}} safeArea={false} />
      </SafeAreaInsetsProvider>
    </View>
  ),
}

function DialogFullscreenDemo() {
  const [open, setOpen] = React.useState(false)
  return (
    <SafeAreaInsetsProvider insets={{ top: 59, bottom: 34, left: 0, right: 0 }}>
      <View style={{ gap: 16 }}>
        <Button onPress={() => setOpen(true)}>全画面ダイアログを開く</Button>
        <Dialog
          open={open}
          onClose={() => setOpen(false)}
          position="fullscreen"
          title="全画面ダイアログ"
          description="四辺の safe-area を避ける。既定の position は center のままなので既存の呼び出しは無変更。"
          footer={<Button onPress={() => setOpen(false)}>閉じる</Button>}
        />
      </View>
    </SafeAreaInsetsProvider>
  )
}

/** issue #351: web の `DialogContent position="fullscreen"` に対応する native プリセット。 */
export const DialogFullscreen: Story = {
  render: () => <DialogFullscreenDemo />,
}

function ModalHandoffDemo() {
  const { theme } = useTheme()
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [sheetOpen, setSheetOpen] = React.useState(false)
  const [log, setLog] = React.useState<string[]>([])
  // 閉じ終わったら開く次の窓（予約は 1 つ。キャンセルで閉じたときは何も開かない）
  const nextRef = React.useRef<(() => void) | null>(null)
  const push = (line: string) => setLog((lines) => [...lines.slice(-5), line])
  return (
    <View style={{ gap: 12 }}>
      <Button
        onPress={() => {
          // 開き直すときは「閉じ終わったら開く」予約を取り消す（閉じている途中で開き直すと、
          // onCloseComplete は OS が閉じ切る前に届き、開き直した確認の上に次の窓を出すことになる）
          nextRef.current = null
          setDialogOpen(true)
        }}
      >
        確認を開く
      </Button>
      <RNText style={{ color: theme.text["medium-emphasis"] }}>
        {log.length > 0 ? log.join("\n") : "知らせの記録（開くと、ここに開き終わり・閉じ終わりが出ます）"}
      </RNText>
      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="このカメラを追加しますか？"
        description="「追加して詳細へ」を押すと、この確認が閉じ終わってから詳細のシートを開きます。"
        footer={
          <>
            <Button variant="tertiary" onPress={() => setDialogOpen(false)}>
              キャンセル
            </Button>
            <Button
              onPress={() => {
                nextRef.current = () => setSheetOpen(true)
                setDialogOpen(false)
              }}
            >
              追加して詳細へ
            </Button>
          </>
        }
        onOpenComplete={({ shown }) => push(`確認: 開き終わった（shown=${shown}）`)}
        onCloseComplete={() => {
          push("確認: 閉じ終わった")
          const next = nextRef.current
          nextRef.current = null
          next?.()
        }}
      />
      <Sheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="カメラの詳細"
        onOpenComplete={({ shown }) => push(`詳細: 開き終わった（shown=${shown}）`)}
        onCloseComplete={() => push("詳細: 閉じ終わった")}
      >
        <Button onPress={() => setSheetOpen(false)}>閉じる</Button>
      </Sheet>
    </View>
  )
}

/**
 * issue #1094: 前の窓が閉じ終わってから次の窓を開く。iPhone / iPad は、前の窓（Sheet・Dialog）が閉じ切る前に
 * 次の窓を出すと断り、React Native の Modal は断られたことを知らせない。次の窓は、前の窓の `onCloseComplete`
 * から開く（`setTimeout` の決め打ちで待たない）。`onOpenComplete` の `shown` が `false` のときは、OS から
 * 出し終わりの知らせが来ないまま上限で開いた扱いにした（iOS が断ったときなど）。
 * ブラウザ（react-native-web）でも Modal の onShow / onDismiss で同じ順に届く。
 */
export const ModalHandoffOnCloseComplete: Story = {
  name: "前の窓が閉じ終わってから次を開く",
  tags: ["interaction-demo"],
  render: () => <ModalHandoffDemo />,
  // 実ブラウザ（react-native-web の Modal のフェード）で、確認が閉じ終わってから詳細のシートが開くことを確かめる
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    // Modal は document.body 直下に描かれる（native の tsconfig は DOM の型を持たないので globalThis 越しに読む）
    const page = within((globalThis as unknown as { document: { body: HTMLElement } }).document.body)
    await userEvent.click(canvas.getByRole("button", { name: "確認を開く" }))
    await expect(await canvas.findByText(/確認: 開き終わった（shown=true）/)).toBeInTheDocument()
    await userEvent.click(await page.findByRole("button", { name: "追加して詳細へ" }))
    // 記録は 1 行ずつ（照合では改行が空白 1 つになる）。確認の閉じ終わりの後に詳細が開き終わった順
    await expect(await canvas.findByText(/確認: 閉じ終わった\s+詳細: 開き終わった（shown=true）/)).toBeInTheDocument()
    await userEvent.click(await page.findByRole("button", { name: "閉じる" }))
    await expect(await canvas.findByText(/詳細: 閉じ終わった/)).toBeInTheDocument()
  },
}

function ScrimDemo() {
  const [open, setOpen] = React.useState(true)
  return (
    <View style={{ height: 360, borderRadius: 12, overflow: "hidden" }}>
      <Card>
        <RNText>背面のコンテンツ（スクリムは Modal を作らないので、この親の中に重なる）</RNText>
        <Button onPress={() => setOpen(true)}>スクリムを出す</Button>
      </Card>
      {open && (
        <Scrim onPress={() => setOpen(false)} accessibilityLabel="閉じる">
          <Card>
            <RNText>パネルは押下面の兄弟として前面に置かれ、パネル上のタップは閉じない</RNText>
            <Button onPress={() => setOpen(false)}>閉じる</Button>
          </Card>
        </Scrim>
      )}
    </View>
  )
}

/**
 * issue #555: RN Modal を生成しない単体のスクリム。別の Modal の内側や
 * 画面内オーバーレイに重ねられる。濃さは Dialog と同じ overlay.dark。
 * root は素の View で、押下面（Pressable）と children は兄弟。パネル内の
 * ボタン・入力欄へ支援技術が個別にフォーカスできる。
 */
export const ScrimStandalone: Story = {
  render: () => <ScrimDemo />,
}

/**
 * issue #559: ProgressRing の `tone`（意味名の色指定）と `label`（中央スロット）。
 *
 * 消費側（exam-kit の「今回の結果」カード）は「正解数＝brand / 正答率＝success」の
 * 2 色を同じ画面に並べ、中央へ 2 行テキストやアイコンを置く必要があり、
 * この 2 つが無い間は react-native-svg で自前描画していた。
 */
export const ProgressRingToneAndLabel: Story = {
  render: () => (
    <NativeProgressRingShowcase />
  ),
}

function NativeProgressRingShowcase() {
  const { theme } = useTheme()
  const caption = { fontSize: 14, fontWeight: "700" as const, color: theme.text["medium-emphasis"] }
  const figure = { fontSize: 28, fontWeight: "800" as const, color: theme.text["high-emphasis"] }
  return (
    <View style={{ gap: 24 }}>
      {/* 色違い 2 連 + 中央 2 行テキスト（exam-kit の 2 連ドーナツ相当） */}
      <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
        <ProgressRing
          value={8}
          max={10}
          size={132}
          strokeWidth={10}
          tone="accent"
          lineCap="round"
          label={
            <View style={{ alignItems: "center" }}>
              <RNText style={caption}>正解数</RNText>
              <RNText style={figure}>8/10</RNText>
            </View>
          }
        />
        <ProgressRing
          value={80}
          size={132}
          strokeWidth={10}
          tone="success"
          lineCap="round"
          // 周りのカードが説明文を読み上げるので、リング自体は読み上げから外す
          // （issue #564: 既定は "progressbar" + 値。accessible={false} で役割・値ごと外れる）
          accessible={false}
          label={
            <View style={{ alignItems: "center" }}>
              <RNText style={caption}>正答率</RNText>
              <RNText style={figure}>80%</RNText>
            </View>
          }
        />
      </View>
      {/* 中央にアイコン（単連版のトロフィー相当）。文字列 label は既定と同じ体裁で包まれる */}
      <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
        <ProgressRing value={80} size={104} strokeWidth={10} label={<RNText style={figure}>🏆</RNText>} />
        <ProgressRing value={40} size={64} tone="caution" />
        <ProgressRing value={60} size={64} tone="warning" />
        <ProgressRing value={90} size={64} tone="info" label="A+" />
        {/* DS theme に無い色（consumer の brand palette / 学習体験の correct 緑）は colors で注入する */}
        {/* colors.center は react-native-svg が無い環境のフォールバック描画でのみ効く（面の色に合わせる） */}
        <ProgressRing
          value={80}
          size={64}
          lineCap="round"
          colors={{ fill: "#58CC02", track: "#E5E5E5", center: "#F7F7F7" }}
        />
        {/* 0% は lineCap="round" でも点が出ない */}
        <ProgressRing value={0} size={64} lineCap="round" tone="success" />
        {/* 既定（tone / label 未指定）は従来どおり brand 色 + パーセント表示 */}
        {/* 読み上げは既定で「進捗 / progressbar / 72（0〜100）」。中央の "72%" は二重に読まれない（#564） */}
        <ProgressRing value={72} size={64} />
      </View>
      {/* issue #564: 読み上げ名の既定は文字列 label。記号だけの label には名前を明示する */}
      <View style={{ flexDirection: "row", gap: 16, alignItems: "center" }}>
        <ProgressRing value={100} size={64} tone="success" label="✓" accessibilityLabel="アップロード進捗 完了" />
        <ProgressRing value={8} max={10} size={64} accessibilityLabel="正解数" />
      </View>
    </View>
  )
}

/** #571: 単体と親に意味を委ねた装飾の両方を確認する。 */
export const StandaloneRadio: Story = {
  render: function Render() {
    const [selected, setSelected] = React.useState(false)
    return (
      <View style={{ gap: 24 }}>
        <Radio selected={selected} onChange={setSelected} accessibilityLabel="単体の選択肢" />
        <Radio selected disabled accessibilityLabel="選択済み・無効" />
        <QuickActionGrid columns={2}>
          <ActionTile label="選択済み" selected selectionMode="single" indicator={<Radio selected decorative />} />
          <ActionTile label="未選択" selectionMode="single" indicator={<Radio decorative />} />
        </QuickActionGrid>
      </View>
    )
  },
}

/** #572 / #573: tone は文字列の typography を保持し、線は行の密度に追随する。 */
export const ListItemTonesAndDividers: Story = {
  render: () => (
    <View>
      <ListItem title="標準の行" description="区切り線なし（既定）" />
      <ListItem title="出典・参考資料" description="アクセントの文字列" titleTone="accent" divider="inset" />
      <ListItem title="コンパクトな行" description="説明は注意色" descriptionTone="caution" density="compact" divider="inset" />
      <ListItem title="全幅の区切り線" align="center" divider="full" />
      <ListItem title="下段スロット付き" divider="inset" footerSlot={<ProgressRing value={60} />} />
    </View>
  ),
}


/** card variant: 行全体を選ぶ、右端ラジオ付きの選択行。 */
export const RadioCardRows: Story = {
  render: function Render() {
    const [value, setValue] = React.useState("three")
    return (
      <RadioGroup
        variant="card"
        accessibilityLabel="学習を続ける目標"
        value={value}
        onChange={setValue}
        options={[
          { value: "three", label: "3日" },
          { value: "seven", label: "7日", description: "少しずつ習慣にしたい方へ" },
          { value: "fourteen", label: "毎日の予定に合わせて、無理なく14日間続ける" },
          { value: "disabled", label: "選択できない目標", disabled: true },
        ]}
      />
    )
  },
}
