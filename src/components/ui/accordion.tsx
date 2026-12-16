import * as React from "react"
import { Accordion as AccordionPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"
import { useKskLabels } from "./ksk-labels"
import { SemanticIcon } from "./semantic-icon"

type AccordionSize = "default" | "lg"

/**
 * issue #600: Accordion の size は Root で指定し、Trigger / Content へ
 * context 経由で伝える（第一候補）。Trigger / Content の個別 size prop での
 * 上書きも許可する — LP の FAQ の中で一部の項目だけ強調したい、といった
 * 部分的な混在を禁止する理由が無く、他の DS コンポーネント（Button 等）も
 * 個別指定を妨げないため。既定値は "default" で、指定しなければ見た目は
 * 変わらない。
 */
const AccordionSizeContext = React.createContext<AccordionSize>("default")

function useAccordionSize(sizeProp: AccordionSize | undefined): AccordionSize {
  const contextSize = React.useContext(AccordionSizeContext)
  return sizeProp ?? contextSize
}

/**
 * AccordionItem の `invalid` を、中の AccordionTrigger へ伝える context。
 * Trigger 自身の `invalid` prop があればそちらが優先する。
 */
const AccordionInvalidContext = React.createContext<boolean>(false)

type AccordionProps = React.ComponentProps<typeof AccordionPrimitive.Root> & {
  size?: AccordionSize
}

function Accordion({ size = "default", ...props }: AccordionProps) {
  return (
    <AccordionSizeContext.Provider value={size}>
      <AccordionPrimitive.Root data-slot="accordion" {...props} />
    </AccordionSizeContext.Provider>
  )
}

type AccordionItemProps = React.ComponentProps<typeof AccordionPrimitive.Item> & {
  /**
   * この項目の中の入力にエラーがあるか。閉じたままでも、見出しに警告の印と読み上げ用の「エラーあり」が出る
   * （閉じた項目の中のエラーは、送信しても気付けないため）。フォームの仕組みには依存しないので、
   * react-hook-form の `errors` 等から呼び出し側が真偽を渡す。見た目だけでなく、読み上げの名前にも入る。
   * 項目を自動で開くことはしない（`value` / `defaultValue` を持つ呼び出し側が、送信失敗時に開くかを決める）。
   */
  invalid?: boolean
}

function AccordionItem({ className, invalid, ...props }: AccordionItemProps) {
  return (
    <AccordionInvalidContext.Provider value={invalid === true}>
      <AccordionPrimitive.Item
        data-slot="accordion-item"
        data-invalid={invalid ? "" : undefined}
        className={cn("border-b border-[var(--Border-Low-Emphasis)]", className)}
        {...props}
      />
    </AccordionInvalidContext.Provider>
  )
}

function AccordionTrigger({
  className,
  children,
  size,
  invalid: invalidProp,
  invalidLabel: invalidLabelProp,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Trigger> & {
  size?: AccordionSize
  /** 見出しにエラーの印を出すか。省略時は AccordionItem の `invalid` に従う */
  invalid?: boolean
  /** エラーの印の読み上げ専用の語。省略時は KskLabelsProvider の `accordionInvalid`（Provider 無しは「エラーあり」。locale="en" で "Has errors"） */
  invalidLabel?: string
}) {
  const resolvedSize = useAccordionSize(size)
  const itemInvalid = React.useContext(AccordionInvalidContext)
  const invalid = invalidProp ?? itemInvalid
  const defaultLabels = useKskLabels()
  const invalidLabel = invalidLabelProp ?? defaultLabels.accordionInvalid
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        data-size={resolvedSize}
        data-invalid={invalid ? "" : undefined}
        className={cn(
          "flex flex-1 items-center justify-between",
          resolvedSize === "lg" ? "py-6 typo-label-lg" : "py-4 typo-label-md",
          "text-[var(--Text-High-Emphasis)] transition-all cursor-pointer",
          // lg は LP の FAQ 等、長めの質問文が複数行に折り返される想定。<button> の
          // UA 既定 text-align:center のまま複数行になると行ごとに中央寄せされて
          // しまうため、lg のときだけ text-left を明示する（issue #600 レビュー指摘）。
          // default は既存の見た目を変えないためそのまま。
          resolvedSize === "lg" && "text-left",
          "hover:underline [&[data-state=open]>svg]:rotate-180",
          className
        )}
        {...props}
      >
        {children}
        {invalid && (
          // mr-auto で見出しのすぐ後ろへ寄せる（justify-between のままだと印が見出しと矢印の中央に浮く）。
          // 色は印の見た目、読み上げは sr-only の語（先頭の空白で見出しの語と区切る）
          <span data-slot="accordion-invalid" className="ml-2 mr-auto flex shrink-0 items-center">
            <SemanticIcon name="warning" size={16} className="text-[var(--Object-Caution)]" />
            <span className="sr-only">{" "}{invalidLabel}</span>
          </span>
        )}
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0 transition-transform duration-[var(--Motion-Duration-Base)]">
          <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  )
}

function AccordionContent({
  className,
  children,
  size,
  ...props
}: React.ComponentProps<typeof AccordionPrimitive.Content> & { size?: AccordionSize }) {
  const resolvedSize = useAccordionSize(size)
  return (
    <AccordionPrimitive.Content
      data-slot="accordion-content"
      data-size={resolvedSize}
      className={cn(
        "overflow-hidden",
        resolvedSize === "lg" ? "typo-body-lg" : "typo-body-md",
        "text-[var(--Text-High-Emphasis)] data-[state=open]:animate-accordion-down data-[state=closed]:animate-accordion-up"
      )}
      {...props}
    >
      <div className={cn("pb-4 pt-0", className)}>{children}</div>
    </AccordionPrimitive.Content>
  )
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
export type { AccordionSize, AccordionProps, AccordionItemProps }
