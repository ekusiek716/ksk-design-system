import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { prepareChipRemoveFocus, type ChipRemoveFocusFallback } from "../../lib/chip-remove-focus"
import { formatKskLabel, useKskLabels } from "../ui/ksk-labels"

const baseChipVariants = cva(
  // #725: 色のアニメーションはマウス操作の端末（hover:hover かつ pointer:fine）だけ。Android の一部端末は
  // タッチでも hover:hover を報告し、selected の切り替えで Brand ⇄ Surface の色が補間されてちらつくため。
  // タップのハイライトは本体だけでなく中の要素（件数バッジ等）も透明にする。
  // justify-center をベースに含める：tile サイズ等の固定幅で text が左寄せになる問題を防ぐ。
  // padding 付きサイズ (sm/md/lg) でも flex の justify-center は副作用なし。
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer touch-manipulation [-webkit-tap-highlight-color:transparent] [&_*]:[-webkit-tap-highlight-color:transparent] [@media(hover:hover)_and_(pointer:fine)]:transition-colors typo-label-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--Focus-High-Emphasis)]",
  {
    variants: {
      variant: {
        filled: "bg-[var(--Surface-Secondary)] text-[var(--Text-High-Emphasis)] hover:bg-[var(--Surface-Tertiary)] disabled:text-[var(--Text-Disable)] disabled:hover:bg-[var(--Surface-Secondary)]",
        accent: "bg-[var(--Surface-Accent-Primary-Light)] text-[var(--Text-Accent-Primary)] hover:bg-[var(--Hover-Secondary-Button)] disabled:bg-[var(--Surface-Secondary)] disabled:text-[var(--Text-Disable)] disabled:hover:bg-[var(--Surface-Secondary)]",
        outline: "border border-[var(--Border-Control,var(--Border-Medium-Emphasis))] text-[var(--Text-High-Emphasis)] hover:bg-[var(--Surface-Secondary)] disabled:text-[var(--Text-Disable)]",
      },
      // Chip は常にインタラクティブ（button / a）なので、44px のタッチターゲットを
      // 縦横とも満たす必要がある。縦横で手法を変えているのは意図的:
      //
      // - 縦: 透明な before 擬似要素で 44px に広げ、**同じ高さぶんの縦 margin で
      //   場所も予約する**（my-2/my-1.5/my-1 で margin box をちょうど 44px にする）。
      //   height(28/32/36px)は触らないので見た目のピルは変わらないが、
      //   flex-wrap で折り返したときに隣の行の当たり判定と重ならない。
      //   margin を付けずに擬似要素だけ広げると、`flex-wrap gap-2` の md チップは
      //   行間 40px に対し当たり判定 44px となり 4px 重なって誤タップになる。
      //   横 margin は付けない（付けるとチップ同士の見た目の間隔まで広がるため）。
      //   擬似要素の実体は共通クラス `ksk-tap-target-y`（src/styles/tap-target.css）。
      // - 横: 擬似要素ではなく本体に min-w-11 を効かせる。横は gap-2(8px) しか
      //   間隔が無く、擬似要素で広げると隣のチップの当たり判定と重なって
      //   誤タップになる（WCAG 2.5.8 のターゲット非重複にも反する）。
      //   本体を広げれば隣は押し出されるだけなので重ならない。
      //   ラベルが長いチップでは min-w は効かないので実質「1〜3 文字のチップだけ
      //   少し横に広がる」挙動になる。
      //
      // tile(48px) は縦横とも 44px を超えているので両方とも不要。
      //
      // ⚠️ 置き場所の制約: 擬似要素はチップの外側へはみ出すため、**親が 44px 以上の
      // 高さを持っていないとクリップされて当たり判定が元に戻る**。特に
      // `overflow-x-auto` の横スクロール行は要注意で、CSS 仕様上 overflow-y も
      // auto に落ちる（visible にできない）ため確実にクリップされる。
      // 横スクロール行に置くときは行側に `min-h-11 items-center` を付けること
      // （ChipFilterBar / TabsList はそうしている）。
      size: {
        // my-* は「44px - 本体の高さ」の半分。20+12*2 / 28+8*2 / 32+6*2 / 36+4*2 = いずれも 44px。
        // xs は本文行の中に混ぜる極小ピル（h-5 = 20px）。見た目は小さいが、
        // 当たり判定は sm/md/lg と同じく縦 44px（before 擬似要素 + my-3）・横 44px（min-w-11）を維持する。
        xs: "h-5 my-3 min-w-11 px-2 typo-label-xs ksk-tap-target-y",
        // sm/md/lg に tile のような shrink-0 は不要。min-width は flex-shrink の
        // 下限として効くので、min-w-11 だけで 44px は割られない。tile が #280 で
        // shrink-0 を必要としたのは size-12 が width であって min-width ではないため。
        sm: "h-7 my-2 min-w-11 px-2.5 typo-label-xs ksk-tap-target-y",
        md: "h-8 my-1.5 min-w-11 px-3 typo-label-sm ksk-tap-target-y",
        lg: "h-9 my-1 min-w-11 px-4 typo-label-sm ksk-tap-target-y",
        // shrink-0: flex row 内で min-content 幅まで潰れて 48px タッチターゲットが崩れるのを防ぐ
        tile: "size-12 shrink-0 typo-body-md",
      },
      shape: {
        // ピル角丸は product theme の --Chip-Radius を参照する（issue #364 追補）。
        // Button の --Control-Radius とは独立させてある: プロダクトによっては
        // ボタンを角ばらせつつチップだけピルのまま、という組み合わせがあり得るため。
        // 高さ・横 padding は Control 変数へ配線しない — sm/md/lg の各 my-*（縦の
        // margin）は「44px - 本体高さ」ちょうどで手計算されており、height を
        // 変数化すると当たり判定が再計算されず、タッチターゲットの math が壊れる。
        pill: "rounded-[var(--Chip-Radius)]",
        // pill と square の中間。カード内のタイル型チップなど、
        // 完全な角丸ピルでは幼く、rounded-sm(4px) では硬すぎる場面向け。
        rounded: "rounded-lg",
        square: "rounded-sm",
      },
      // wrap — 長い文言を折り返して窓に収める（opt-in。既定は従来どおり 1 行・高さ固定）。
      // 共通部分だけここに置き、高さ・縦 padding は下の compoundVariants（size ごと）が持つ。
      // 高さ固定の `h-*` と `whitespace-nowrap` は chipVariants が wrap のときに取り除く（WRAP_REPLACED）。
      wrap: {
        // overflow-wrap:anywhere: 区切りの無い長い 1 語（識別子・ファイル名・URL）も折る。break-word では
        // 最小幅（min-content）が縮まず、flex の中身が親の幅を超えたままになる（Codex の指摘 P2）。
        true: "max-w-full whitespace-normal [overflow-wrap:anywhere] text-left",
      },
    },
    compoundVariants: [
      // wrap: 内容に合わせて伸び、1 行に収まるときは今の高さ（h-* だった値）が下限になる。
      // 縦の margin（my-*）と before 擬似要素の 44px は変えないので、押せる範囲の計算（上の size の注釈）はそのまま。
      // tile は正方形の固定寸法なので高さ・幅は変えない（折り返し可・max-w-full の class だけが付く）。
      { wrap: true, size: "xs", className: "h-auto min-h-5 py-0.5" },
      { wrap: true, size: "sm", className: "h-auto min-h-7 py-1" },
      { wrap: true, size: "md", className: "h-auto min-h-8 py-1" },
      { wrap: true, size: "lg", className: "h-auto min-h-9 py-1.5" },
    ],
    defaultVariants: {
      variant: "filled",
      size: "md",
      shape: "pill",
    },
  }
)

/** wrap のとき出力から取り除く class（置き換え先は wrap の compoundVariants の `h-auto min-h-*`）。完全一致で比べる */
const WRAP_REPLACED = new Set(["whitespace-nowrap", "h-5", "h-7", "h-8", "h-9"])

/**
 * wrap のとき別の class に差し替える class（位置は変えない）。`--Chip-Radius` は既定で 9999px（ピル）。
 * 折り返して背が高くなると両端が大きな半円になり、3 行以上で文字が曲線にかかる。上限（1.125rem = lg の高さ
 * 36px の半分）を付けると、1 行のときはブラウザが角丸を高さの半分に収めるので見た目は同じまま。
 */
const WRAP_SWAPPED = new Map([
  ["rounded-[var(--Chip-Radius)]", "rounded-[min(var(--Chip-Radius),1.125rem)]"],
])

type ChipVariantsInput = Parameters<typeof baseChipVariants>[0]

/**
 * Chip の className を作る。`wrap` を渡さない（または false）ときは cva の出力をそのまま返す
 * （class の文字列も並びも従来と同じ）。`wrap: true` のときだけ、置き換えられる class を外してから
 * `className` を足す（twMerge に頼らず、生のまま使う consumer でも h-8 と h-auto が並ばない）。
 */
function chipVariants(props?: ChipVariantsInput): string {
  if (!props?.wrap) return baseChipVariants(props)
  const { className, class: classAlias, ...rest } = props
  const own = baseChipVariants(rest)
    .split(" ")
    .filter((token) => token !== "" && !WRAP_REPLACED.has(token))
    .map((token) => WRAP_SWAPPED.get(token) ?? token)
  return [...own, className, classAlias].filter(Boolean).join(" ")
}

/** `<a>` には意味が無い、または別の意味になる `<button>` 専用の属性。リンクで描くときは付けない */
const BUTTON_ONLY_PROPS = [
  "type",
  "name",
  "value",
  "form",
  "formAction",
  "formEncType",
  "formMethod",
  "formNoValidate",
  "formTarget",
  "popoverTarget",
  "popoverTargetAction",
] as const satisfies readonly (keyof React.ComponentProps<"button">)[]

type ButtonOnlyProp = (typeof BUTTON_ONLY_PROPS)[number]

/**
 * `href` 付きで `<a>` として描くときに渡す props。
 * 呼び出し側の `onClick`・`aria-*`・`data-*`・`ref` などはそのまま渡し、`<button>` 専用の属性だけ外す。
 */
function toAnchorProps(props: React.ComponentProps<"button">): React.ComponentProps<"a"> {
  const rest: Partial<Record<ButtonOnlyProp, unknown>> = { ...props }
  for (const key of BUTTON_ONLY_PROPS) delete rest[key]
  // 型は <button> 用のままだが、実行時にイベントの currentTarget や ref が指すのは <a> になる。
  // 要素の型が噛み合わないので、ここで 1 回だけ読み替える。
  return rest as React.ComponentProps<"a">
}

/** 選択中の見た目（issue #858）。`Chip` の `selectedAppearance` を参照 */
type ChipSelectedAppearance = "primary" | "subtle"

interface ChipProps
  extends Omit<React.ComponentProps<"button">, "children">,
    VariantProps<typeof chipVariants> {
  /** リンクとして使う場合の URL。指定時は `<a>` でレンダリング */
  href?: string
  /**
   * 選択状態。true で `selectedAppearance` の見た目へ強調する（既定は Brand 色の塗り + 白文字）。
   * 画面に primary ボタンがあるときの絞り込みは `selectedAppearance="subtle"` にする
   * （ctaHierarchy: 目立つ塗りは主な操作 1 つだけ）。
   */
  selected?: boolean
  /**
   * 選択中の見た目（issue #858）。
   * - `"primary"`（既定）: Brand 色の塗り + 白文字。`Button variant="default"` と同じ面。主な操作に近い選択（サイズ・色の選択タイル等）向け
   * - `"subtle"`: 淡いブランド面 + ブランド文字 + 枠。`Button variant="secondary-switch"` と同じ面・文字・枠。
   *   primary ボタンと同じ画面に並ぶ絞り込み・トグル（contracts/composition.json の ctaHierarchy の secondary-switch）向け
   *
   * `selected` が false / 未指定のときは見た目に影響しない。
   *
   * @default "primary"
   */
  selectedAppearance?: ChipSelectedAppearance
  /**
   * 長い文言を折り返して窓（親の幅）に収める（opt-in・既定 false。Button の `wrap` と同じ名前・意味）。
   *
   * 既定の Chip は 1 行固定（`whitespace-nowrap`）で高さも固定なので、ブラウザの文字サイズ設定を
   * 上げたり幅の狭い画面に置いたりすると、長いラベルが窓から出て横スクロールになる。
   * **文字を大きくする設定に対応する画面**の、ラベルが長くなりうる Chip（検索条件・絞り込みの選択肢など）に付ける。
   *
   * true のとき: ラベルが折り返し（左揃え）、高さは内容に合わせて伸び、最低の高さは size ごとの今の高さのまま。
   * `max-w-full` で親の幅を超えない。1 行に収まるときは見た目も寸法も `wrap` 無しと同じ。縦 44px の押せる範囲も変わらない。
   * `removable` のときは × も本体と同じ高さに伸びる。`size="tile"`（正方形の固定寸法）では寸法は変わらない。
   *
   * 付けないと既定どおり 1 行固定のまま（既存の画面の見た目は変わらない）。
   */
  wrap?: boolean
  /** 売り切れ状態（斜線オーバーレイ + disabled） */
  soldOut?: boolean
  /** 削除可能（× ボタン表示） */
  removable?: boolean
  /** 削除時のコールバック */
  onRemove?: () => void
  /**
   * × で消した Chip にフォーカスがあったとき、消えた後にフォーカスを移す最後の候補（入力欄など）。
   * 要素を返す関数か ref（消えた後に評価する）。
   *
   * フォーカスは次の順で自動で移る: 同じ Chip が残るならその本体 → 次の Chip → 前の Chip（どれも本体。
   * 無効の Chip は飛ばす）→ この `removeFocusFallback`。同じ並びの Chip は親要素の中（親が `<li>` だけを
   * 包むときは 1 段上）から探すので、Chip を並べる親は他の Chip と分けておく。
   * `onRemove` の中で自分でフォーカスを移した場合や、× にフォーカスが無いときは何もしない。
   * 並びの Chip の `key` は index でなく安定した id にする（index だと消した後も要素が使い回され、
   * フォーカスは同じ位置の × に残る）。
   */
  removeFocusFallback?: ChipRemoveFocusFallback
  /** 件数バッジ（例: フィルタ件数） */
  count?: number
  children?: React.ReactNode
}

/**
 * Chip — クリック可能なキーワード・フィルタチップ。
 *
 * Tag（表示専用ラベル）との違い：
 * - Chip はインタラクティブ（クリック・選択・削除可）
 * - Chip は shape: pill / rounded / square と size: xs / sm / md / lg / tile を持つ
 * - Chip は count バッジ・売り切れ状態・removable を持てる
 *
 * ### AI 向け使用ルール
 * - キーワード: `<Chip>キーワード</Chip>`
 * - フィルタ選択: `<Chip selected>選択済み</Chip>`
 * - 削除可能タグ: `<Chip removable onRemove={fn}>タグ</Chip>`
 *   （× で消した後のフォーカスは次の Chip → 前の Chip → `removeFocusFallback`（入力欄の ref など）へ自動で移る）
 * - サイズタイル: `<Chip shape="square" size="tile" selected={isSelected}>M</Chip>`
 * - 売り切れタイル: `<Chip shape="square" size="tile" soldOut>L</Chip>`
 * - カウント付き: `<Chip selected count={156}>すべて</Chip>`
 * - リンク化: `<Chip href="/search?q=foo">foo</Chip>`
 */
function Chip({
  className,
  id,
  style,
  title,
  variant = "filled",
  size,
  shape,
  wrap = false,
  href,
  selected,
  selectedAppearance = "primary",
  soldOut = false,
  removable,
  onRemove,
  removeFocusFallback,
  count,
  children,
  disabled: disabledProp,
  ...props
}: ChipProps) {
  const isSoldOut = soldOut && !selected
  const disabled = isSoldOut || disabledProp
  // <a> には disabled が無い。無効（売り切れ・disabled）のときは href があっても
  // 押せない <button disabled> で描き、遷移も onClick も起こさない。
  const asLink = Boolean(href) && !disabled
  const actualSize = size ?? "md"
  const actualShape = shape ?? "pill"
  const defaultLabels = useKskLabels()
  const removeLabel =
    typeof children === "string" || typeof children === "number"
      ? formatKskLabel(defaultLabels.chipRemoveNamed, { name: children })
      : defaultLabels.chipRemove

  const countBadge = count !== undefined && (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full px-1.5 min-w-[1.25rem] typo-label-xs [@media(hover:hover)_and_(pointer:fine)]:transition-colors",
        selected
          ? "bg-[var(--Surface-Primary)] text-[var(--Text-Accent-Primary)]"
          : "bg-[var(--Surface-Tertiary)] text-[var(--Text-Medium-Emphasis)]"
      )}
    >
      {count}
    </span>
  )

  const removeIcon = (
    <span
      aria-hidden="true"
      className="inline-flex size-5 items-center justify-center rounded-full"
    >
      <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true">
        <path d="M4 4L10 10M10 4L4 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    </span>
  )

  const soldOutOverlay = isSoldOut && (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <span className="block h-[140%] w-px origin-center rotate-45 bg-[var(--Text-Disable)]" />
    </span>
  )

  const content = (
    <>
      {children}
      {countBadge}
      {soldOutOverlay}
    </>
  )

  // 選択時の見た目。primary は Brand-Primary の塗り (CTA / PillRow と一貫)。
  // subtle は Button の secondary-switch と同じ面・文字・枠（issue #858）。枠は影ではなく 1px の実 border。
  // 影は付けない（primary の塗りだけが持つ立体感）。
  const isSubtle = selectedAppearance === "subtle"
  // subtle で filled / accent（もともと枠なし）を使うと、選択すると枠 1px ぶん幅が 2px 動く。
  // 未選択のうちから透明の枠を持たせて動かさない（outline は元から枠があるので不要）。
  const reserveBorder = isSubtle && !selected && variant !== "outline"
  const selectedStyles = selected && (isSubtle
    ? "bg-[var(--Surface-Accent-Primary-Light)]! text-[var(--Text-Accent-Primary)]! hover:bg-[var(--Hover-Secondary-Button)]! border border-[var(--Border-Accent-Primary)]!"
    : "bg-[var(--Brand-Primary)]! text-[var(--Text-on-Inverse)]! hover:bg-[var(--Hover-Primary-Button)]! active:bg-[var(--Active-Primary-Button)]! border-[var(--Brand-Primary)]! shadow-sm hover:shadow focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--Surface-Primary)]")

  const soldOutStyles = isSoldOut &&
    "border border-[var(--Text-Disable)] bg-[var(--Surface-Secondary)]! text-[var(--Text-Disable)]! cursor-not-allowed"

  // × は独立した操作なので、タッチ環境は横44pxを維持する。
  // マウス専用環境では32pxへ詰める。タッチ併用PCは any-pointer:coarse の
  // min-widthで44pxを保ち、横へ当たり判定をはみ出させず隣の操作と分離する。
  // × も独立したタップ対象なので、縦は本体と同じく透明 before 擬似要素で 44px に拡張する。
  const removeTouchTarget =
    "ksk-tap-target-y"
  const removeButtonSize = {
    xs: `h-5 w-11 ${removeTouchTarget}`,
    sm: `h-7 w-11 ${removeTouchTarget}`,
    md: `h-8 w-11 ${removeTouchTarget}`,
    lg: `h-9 w-11 ${removeTouchTarget}`,
    tile: "h-12 w-11",
  }[actualSize]

  // wrap のときの ×: 本体の縦 margin（size の my-*）と同じ値で、高さは本体に合わせて伸ばす
  const removeWrapSize = {
    xs: "h-auto my-3",
    sm: "h-auto my-2",
    md: "h-auto my-1.5",
    lg: "h-auto my-1",
    tile: "",
  }[actualSize]

  const removeButtonShape =
    actualShape === "square" || actualSize === "tile"
      ? "rounded-r-sm"
      : actualShape === "rounded"
        ? "rounded-r-lg"
        : wrap
          ? "rounded-r-[min(var(--Chip-Radius),1.125rem)]"
          : "rounded-r-[var(--Chip-Radius)]"

  if (removable) {
    const actionClassName = cn(
      "relative",
      chipVariants({ variant, size, shape, wrap }),
      "rounded-r-none",
      // × を本体ラベル直後に寄せるため右パディングを詰める
      actualSize !== "tile" && "pr-1",
      selectedStyles,
      reserveBorder && "border border-transparent",
      // selectedStyles / reserveBorder（subtle の枠幅）より後ろに置く。tailwind-merge は後ろの枠幅クラスで
      // 前の右辺なしを消すため、先に書くと × との継ぎ目に枠が二重に出る
      (variant === "outline" || (isSubtle && (selected || reserveBorder))) && "border-r-0",
      soldOutStyles,
    )

    return (
      <span
        id={id}
        style={style}
        title={title}
        data-slot="chip"
        data-variant={variant}
        data-selected={selected || undefined}
        data-sold-out={isSoldOut || undefined}
        className={cn("inline-flex items-center [-webkit-tap-highlight-color:transparent] [&_*]:[-webkit-tap-highlight-color:transparent]", wrap && "max-w-full items-stretch", className)}
      >
        {asLink ? (
          <a href={href} className={actionClassName} {...toAnchorProps(props)}>
            {content}
          </a>
        ) : (
          <button
            type="button"
            disabled={disabled}
            className={actionClassName}
            {...props}
          >
            {content}
          </button>
        )}
        <button
          type="button"
          data-slot="chip-remove"
          aria-label={removeLabel}
          disabled={disabled}
          onClick={(e) => {
            e.stopPropagation()
            // 消えた後にフォーカスが失われたら、次の Chip → 前の Chip → removeFocusFallback へ移す
            // onRemove が無いと何も消えないので、フォーカスにも触らない
            const restoreFocus = onRemove ? prepareChipRemoveFocus(e.currentTarget, removeFocusFallback) : undefined
            onRemove?.()
            restoreFocus?.()
          }}
          className={cn(
            "relative inline-flex shrink-0 items-center justify-center touch-manipulation [-webkit-tap-highlight-color:transparent] [&_*]:[-webkit-tap-highlight-color:transparent] [@media(hover:hover)_and_(pointer:fine)]:transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--Focus-High-Emphasis)] disabled:pointer-events-none disabled:opacity-50",
            // 仕切り線なし・本体と同じ面色を継ぎ目なく延長。ホバー時のみ × 側を強調。
            !selected && variant === "filled" && "bg-[var(--Surface-Secondary)] text-[var(--Text-Medium-Emphasis)] hover:bg-[var(--Surface-Tertiary)] hover:text-[var(--Text-High-Emphasis)]",
            !selected && variant === "accent" && "bg-[var(--Surface-Accent-Primary-Light)] text-[var(--Text-Accent-Primary)] hover:bg-[var(--Hover-Secondary-Button)]",
            !selected && variant === "outline" && "border border-l-0 border-[var(--Border-Control,var(--Border-Medium-Emphasis))] bg-transparent text-[var(--Text-Medium-Emphasis)] hover:bg-[var(--Surface-Secondary)] hover:text-[var(--Text-High-Emphasis)]",
            selected && !isSubtle && "bg-[var(--Brand-Primary)] text-[var(--Text-on-Inverse)] hover:bg-[var(--Hover-Primary-Button)] hover:text-[var(--Text-on-Inverse)]",
            // subtle: 本体と同じ淡い面を継ぎ目なく延長し、枠は本体の右辺を省いた分だけ左辺なしで続ける
            selected && isSubtle && "border border-l-0 border-[var(--Border-Accent-Primary)] bg-[var(--Surface-Accent-Primary-Light)] text-[var(--Text-Accent-Primary)] hover:bg-[var(--Hover-Secondary-Button)]",
            reserveBorder && "border border-l-0 border-transparent",
            removeButtonSize,
            // wrap: 本体が伸びても × が同じ高さで続くよう、本体と同じ縦 margin を持たせて伸ばす（h-* は上で上書き）
            wrap && removeWrapSize,
            actualSize !== "tile" && "[@media(hover:hover)_and_(pointer:fine)]:w-[max(2rem,var(--Chip-Remove-Width))] [@media(any-pointer:coarse)]:min-w-11",
            removeButtonShape,
          )}
        >
          {removeIcon}
        </button>
      </span>
    )
  }

  if (asLink) {
    return (
      <a
        href={href}
        id={id}
        style={style}
        title={title}
        data-slot="chip"
        data-variant={variant}
        data-selected={selected || undefined}
        className={cn(
          "relative",
          chipVariants({ variant, size, shape, wrap }),
          selectedStyles,
          reserveBorder && "border border-transparent",
          className,
        )}
        {...toAnchorProps(props)}
      >
        {content}
      </a>
    )
  }

  return (
    <button
      type="button"
      id={id}
      style={style}
      title={title}
      data-slot="chip"
      data-variant={variant}
      data-selected={selected || undefined}
      data-sold-out={isSoldOut || undefined}
      // selected が制御されている場合はトグル状態を SR に通知
      aria-pressed={selected !== undefined ? selected : undefined}
      disabled={disabled}
      className={cn(
        "relative",
        chipVariants({ variant, size, shape, wrap }),
        selectedStyles,
        reserveBorder && "border border-transparent",
        soldOutStyles,
        className,
      )}
      {...props}
    >
      {content}
    </button>
  )
}

export { Chip, chipVariants }
export type { ChipProps, ChipSelectedAppearance, ChipRemoveFocusFallback }
