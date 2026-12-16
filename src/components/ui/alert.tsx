import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Warning2, TickCircle, CloseCircle } from "iconsax-reactjs"
// iconsax には "i" のグリフが無く、InfoCircle / Information / Danger / Warning2 は
// すべて感嘆符「!」を器だけ変えて描いたもの。info に InfoCircle を使うと warning と
// 同じ「!」になり、色と器の形しか差が無くなるので DS 自前の "i" を使う。
import { InfoCircleIcon } from "@/components/icons/info-circle"
import { cn } from "@/lib/utils"

/**
 * Alert
 *
 * - bordered (success / info / error / warning): 白背景 + カラー枠線 + 外側リング
 * - inline (inline-info / inline-caution / inline-warning): 色付き背景、コンパクト
 *
 * ### 2 つの使い方
 *
 * 1. **prop ベース**（推奨）— bordered はアイコンを variant から自動選択。inline 系
 *    （inline-info / inline-caution / inline-warning）も title / description / icon / action を
 *    描画する（issue #695。inline の既定アイコンは無し）
 *    ```tsx
 *    <Alert variant="success" title="送信しました" description="内容を確認してください。" />
 *    ```
 *
 * 2. **composable**（旧来 / 自由度高い）
 *    ```tsx
 *    <Alert variant="success">
 *      <AlertTitle>送信しました</AlertTitle>
 *      <AlertDescription>内容を確認してください。</AlertDescription>
 *    </Alert>
 *    ```
 */

const alertVariants = cva("relative w-full", {
  variants: {
    variant: {
      success: [
        "flex flex-col items-start overflow-clip rounded-lg",
        "bg-[var(--Surface-Primary)]",
        "shadow-[0_0_0_5px_rgba(31,204,132,0.2)]",
      ].join(" "),
      info: [
        "flex flex-col items-start overflow-clip rounded-lg",
        "bg-[var(--Surface-Primary)]",
        "shadow-[0_0_0_5px_rgba(216,216,219,0.3)]",
      ].join(" "),
      error: [
        "flex flex-col items-start overflow-clip rounded-lg",
        "bg-[var(--Surface-Primary)]",
        "shadow-[0_0_0_5px_rgba(236,0,0,0.15)]",
      ].join(" "),
      warning: [
        "flex flex-col items-start overflow-clip rounded-lg",
        "bg-[var(--Surface-Primary)]",
        "shadow-[0_0_0_5px_rgba(193,104,0,0.2)]",
      ].join(" "),
      "inline-info": [
        "flex gap-1 items-start rounded-sm",
        "bg-[var(--Surface-Tertiary)]",
        "px-3 py-2",
      ].join(" "),
      "inline-caution": [
        "flex gap-1 items-start rounded-sm",
        "bg-[var(--Surface-Caution)]",
        "px-3 py-2",
      ].join(" "),
      "inline-warning": [
        "flex gap-1 items-start rounded-sm",
        "bg-[var(--Surface-Warning)]",
        "px-3 py-2",
      ].join(" "),
    },
  },
  defaultVariants: { variant: "info" },
})

const alertInnerVariants = cva(
  "flex w-full gap-2 items-start p-4 rounded-lg border border-[var(--Border-Medium-Emphasis)]",
  {
    variants: {
      variant: {
        success: "border-[var(--Border-Success)]",
        info: "border-[var(--Border-Medium-Emphasis)]",
        error: "border-[var(--Border-Caution)]",
        warning: "border-[var(--Border-Warning)]",
        "inline-info": "border-0",
        "inline-caution": "border-0",
        "inline-warning": "border-0",
      },
    },
    defaultVariants: { variant: "info" },
  }
)

type AlertVariant = VariantProps<typeof alertVariants>["variant"]

/** 開発ビルド判定（Card / ChipSelector と同じ形）。process が無い環境では本番扱い。 */
const isDev = () => {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  return Boolean(proc) && proc!.env?.NODE_ENV !== "production"
}
let warnedIgnoredProps = false

const AlertVariantContext = React.createContext<AlertVariant>("info")

const isBorderedVariant = (
  v: AlertVariant,
): v is "success" | "info" | "error" | "warning" =>
  v === "success" || v === "info" || v === "error" || v === "warning"

// bordered variant 用の自動アイコン・色マップ
// (prop-based API で title / description を渡したときに使う)
const borderedIconMap = {
  success: { Icon: TickCircle, color: "text-[var(--Text-Success)]" },
  info: { Icon: InfoCircleIcon, color: "text-[var(--Text-Medium-Emphasis)]" },
  error: { Icon: CloseCircle, color: "text-[var(--Text-Caution)]" },
  warning: { Icon: Warning2, color: "text-[var(--Text-Warning)]" },
} as const

/**
 * アイコンの入れ物。高さは 1 行目の行の高さ（タイトルも説明も 14px・行間 1.5 の同じ寸法なので
 * `typo-body-sm` で寸法を借りて `1lh` にする）。製品ごとの文字スケール（--Product-Type-Scale）にも追従する。
 * 固定の h-6 などにすると、1 行目の文字の中心とアイコンの中心が 1.5px 以上ずれる。
 */
const ICON_BOX_CLASS = "typo-body-sm flex h-[1lh] shrink-0 items-center"

/**
 * 読み上げの強さ（Banner の `live` と同じ語彙）。
 * - "assertive": `role="alert"`。今の読み上げを止めて割り込む（エラー・注意）
 * - "polite": `role="status"`。今の読み上げが終わってから伝える（成功・お知らせ）
 * - "off": role を付けない（画面を開いたときから出ている静的な説明）
 */
type AlertLive = "assertive" | "polite" | "off"

const LIVE_ROLE = { assertive: "alert", polite: "status", off: undefined } as const

/** variant から既定の live を決める。エラー・注意・警告だけ割り込み、成功・情報は割り込まない */
function defaultAlertLive(variant: AlertVariant): AlertLive {
  return variant === "error" ||
    variant === "warning" ||
    variant === "inline-caution" ||
    variant === "inline-warning"
    ? "assertive"
    : "polite"
}

type AlertProps = React.ComponentProps<"div"> &
  VariantProps<typeof alertVariants> & {
    /**
     * prop-based API のタイトル。children と排他（children 優先。併用すると開発ビルドで警告）。
     * bordered / inline どちらの variant でも描画する（inline は issue #695 から）。
     */
    title?: React.ReactNode
    /** prop-based API の説明テキスト */
    description?: React.ReactNode
    /** カスタムアイコン（未指定時は variant に応じて自動選択） */
    icon?: React.ReactNode
    /** 右側アクション（Button など） */
    action?: React.ReactNode
    /**
     * 読み上げの割り込み方。prop ベース・composable・inline のどの書き方でも同じように効く。
     * 既定は variant から決める: `error` / `warning` / `inline-caution` / `inline-warning` は
     * "assertive"（`role="alert"`）、`success` / `info` / `inline-info` は "polite"（`role="status"`）。
     * `role` を明示した場合はそちらが優先（live は無視）。
     */
    live?: AlertLive
  }

function Alert({
  className,
  variant = "info",
  children,
  title,
  description,
  icon,
  action,
  live,
  ...props
}: AlertProps) {
  // consumer の role 明示は ...props で上書きされる（従来どおり）
  const liveRole = LIVE_ROLE[live ?? defaultAlertLive(variant)]
  const bordered = isBorderedVariant(variant)
  const hasPropContent = Boolean(title || description)
  const usePropBased = bordered && !children && hasPropContent
  // inline 系も prop だけで書けるようにする（issue #695）。以前は children だけを描画し、
  // bordered と同じ書き方（title / description）をすると空の枠になっていた。
  const useInlinePropBased = !bordered && !children && hasPropContent

  // children と prop を併用すると prop は描画されない（後方互換のため children 優先のまま）。
  // 黙って捨てると気付けないので、開発ビルドで 1 回警告する。
  const ignoredProps = Boolean(children) && (hasPropContent || icon != null || action != null)
  React.useEffect(() => {
    if (!ignoredProps || !isDev() || warnedIgnoredProps) return
    warnedIgnoredProps = true
    console.warn(
      "[ksk-ds] Alert: children を渡したため title / description / icon / action は描画されません。どちらか一方の書き方にしてください（prop だけで書くか、AlertTitle / AlertDescription を children に置く）。"
    )
  }, [ignoredProps])

  if (useInlinePropBased) {
    const titleColor = alertTitleVariants[variant ?? "info"] ?? ""
    const descriptionColor = alertDescriptionVariants[variant ?? ""] || "text-[var(--Text-Medium-Emphasis)]"
    return (
      <AlertVariantContext.Provider value={variant}>
        <div
          data-slot="alert"
          data-variant={variant}
          role={liveRole}
          className={cn(alertVariants({ variant }), "gap-2", className)}
          {...props}
        >
          {icon != null && (
            <span data-slot="alert-icon" aria-hidden="true" className={cn(ICON_BOX_CLASS, "[&_svg]:size-5", titleColor)}>
              {icon}
            </span>
          )}
          <div className="min-w-0 flex-1">
            {title && <div data-slot="alert-title" className={cn("typo-label-md", titleColor)}>{title}</div>}
            {description && (
              <div data-slot="alert-description" className={cn("typo-body-sm", descriptionColor, title && "mt-0.5")}>
                {description}
              </div>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      </AlertVariantContext.Provider>
    )
  }

  // bordered variant かつ children なし → prop-based レンダリング
  if (usePropBased) {
    const { Icon, color: iconColor } = borderedIconMap[variant]
    const titleColor = alertTitleVariants[variant] ?? ""
    const iconNode = icon ?? <Icon size={24} className={cn("shrink-0", iconColor)} />
    // アイコンは 1 行目の行の高さの箱に入れ、箱の中で縦中央に置く（1 行目の文字と高さがそろう）。
    // 24px のアイコンは箱（21px）からはみ出すが、中央そろえなので上下に 1.5px ずつ出るだけ。
    const iconBox = <span data-slot="alert-icon" className={ICON_BOX_CLASS}>{iconNode}</span>

    return (
      <AlertVariantContext.Provider value={variant}>
        <div
          data-slot="alert"
          data-variant={variant}
          role={liveRole}
          className={cn(alertVariants({ variant }), className)}
          {...props}
        >
          <div className={alertInnerVariants({ variant })}>
            {iconBox}
            <div className="flex-1 min-w-0">
              {title && <div className={cn("typo-label-md", titleColor)}>{title}</div>}
              {description && (
                <div className={cn("typo-body-sm text-[var(--Text-Medium-Emphasis)]", title && "mt-1")}>
                  {description}
                </div>
              )}
            </div>
            {action && <div className="shrink-0">{action}</div>}
          </div>
        </div>
      </AlertVariantContext.Provider>
    )
  }

  return (
    <AlertVariantContext.Provider value={variant}>
      <div
        data-slot="alert"
        data-variant={variant}
        role={liveRole}
        className={cn(alertVariants({ variant }), className)}
        {...props}
      >
        {bordered ? (
          <div className={alertInnerVariants({ variant })}>{children}</div>
        ) : (
          children
        )}
      </div>
    </AlertVariantContext.Provider>
  )
}

const alertTitleVariants: Record<string, string> = {
  success: "text-[var(--Text-Success)]",
  info: "text-[var(--Text-High-Emphasis)]",
  error: "text-[var(--Text-Caution)]",
  warning: "text-[var(--Text-Warning)]",
  "inline-info": "text-[var(--Text-High-Emphasis)]",
  "inline-caution": "text-[var(--Text-Caution)]",
  "inline-warning": "text-[var(--Text-Warning)]",
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  const variant = React.useContext(AlertVariantContext)
  const variantColor = alertTitleVariants[variant ?? "info"] ?? ""
  return (
    <div
      data-slot="alert-title"
      className={cn("typo-label-md", variantColor, className)}
      {...props}
    />
  )
}

const alertDescriptionVariants: Record<string, string> = {
  error: "text-[var(--Text-Caution)]",
  "inline-caution": "text-[var(--Text-Caution)]",
  "inline-warning": "text-[var(--Text-Warning)]",
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const variant = React.useContext(AlertVariantContext)
  const variantColor = alertDescriptionVariants[variant ?? ""] ?? ""
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "typo-body-sm",
        variantColor || "text-[var(--Text-Medium-Emphasis)]",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription }
export type { AlertVariant, AlertLive }
