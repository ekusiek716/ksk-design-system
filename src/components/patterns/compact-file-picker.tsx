import * as React from "react"
import { CloseCircle, DocumentUpload, Gallery } from "iconsax-reactjs"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { formatKskLabel, useKskLabels } from "../ui/ksk-labels"

interface CompactFilePickerProps
  extends Omit<React.ComponentProps<"input">, "children" | "onChange" | "type"> {
  /** 見出し。省略時は KskLabelsProvider の `compactFilePickerLabel`（Provider 無しは "ファイル"。locale="en" で "File"） */
  label?: React.ReactNode
  description?: React.ReactNode
  /** ボタンの文言。省略時は KskLabelsProvider の `compactFilePickerTrigger`（Provider 無しは "選択する"。locale="en" で "Choose"） */
  triggerLabel?: React.ReactNode
  /**
   * loading 時にボタンへ表示する文言。
   * 省略時は KskLabelsProvider の `compactFilePickerLoading`（Provider 無しは "処理中"。locale="en" で "Processing"）。
   */
  loadingLabel?: React.ReactNode
  icon?: React.ReactNode
  loading?: boolean
  onFilesChange?: (files: File[]) => void
  inputClassName?: string
}

interface ImageAttachment {
  id: string
  src: string
  alt?: string
  name?: string
}

interface ImageAttachmentPickerProps
  extends Omit<CompactFilePickerProps, "accept" | "icon"> {
  images?: ImageAttachment[]
  accept?: string
  onRemove?: (id: string) => void
  /** 削除ボタンの aria-label。省略時は KskLabelsProvider の `imageAttachmentRemove`（`{name}` を画像名に置換。Provider 無しは "名前を削除"） */
  removeLabel?: (image: ImageAttachment) => string
  previewVariant?: "grid" | "list"
}

function CompactFilePicker({
  className,
  inputClassName,
  label: labelProp,
  description,
  triggerLabel: triggerLabelProp,
  loadingLabel: loadingLabelProp,
  icon,
  loading = false,
  disabled,
  id,
  multiple,
  onFilesChange,
  ...inputProps
}: CompactFilePickerProps) {
  const defaultLabels = useKskLabels()
  // ReactNode なので null は「出さない」の意味を保つ（undefined のときだけ既定にする）
  const label = labelProp === undefined ? defaultLabels.compactFilePickerLabel : labelProp
  const triggerLabel = triggerLabelProp === undefined ? defaultLabels.compactFilePickerTrigger : triggerLabelProp
  const loadingLabel = loadingLabelProp === undefined ? defaultLabels.compactFilePickerLoading : loadingLabelProp
  const generatedId = React.useId()
  const inputId = id ?? generatedId
  const inputRef = React.useRef<HTMLInputElement>(null)
  const isDisabled = disabled || loading
  // 見出し・説明は見えない file input（tabIndex=-1）の label でもあるが、利用者が実際に押すのは
  // 下のボタン。ボタンの名前は見えている文言のまま（WCAG 2.5.3）、見出しと説明を説明として結ぶ。
  const hasLabel = label != null && label !== false && label !== ""
  const hasDescription = description != null && description !== false && description !== ""
  const labelId = `${generatedId}-label`
  const descriptionId = `${generatedId}-description`
  const triggerDescribedBy =
    [hasLabel ? labelId : null, hasDescription ? descriptionId : null].filter(Boolean).join(" ") || undefined

  return (
    <div data-slot="compact-file-picker" className={cn("flex items-center gap-3", className)}>
      <input
        tabIndex={-1}
        {...inputProps}
        ref={inputRef}
        id={inputId}
        type="file"
        multiple={multiple}
        disabled={isDisabled}
        className={cn("sr-only", inputClassName)}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? [])
          onFilesChange?.(files)
          event.currentTarget.value = ""
        }}
      />
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-[var(--Surface-Secondary)] text-[var(--Object-Medium-Emphasis)]">
          {icon ?? <DocumentUpload size={20} aria-hidden />}
        </span>
        <label htmlFor={inputId} className="min-w-0 flex-1">
          <span id={hasLabel ? labelId : undefined} className="typo-label-md block truncate text-[var(--Text-High-Emphasis)]">
            {label}
          </span>
          {hasDescription && (
            <span id={descriptionId} className="typo-body-sm mt-1 block text-[var(--Text-Medium-Emphasis)]">
              {description}
            </span>
          )}
        </label>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={isDisabled}
        aria-busy={loading || undefined}
        aria-describedby={triggerDescribedBy}
        onClick={() => inputRef.current?.click()}
      >
        {loading ? loadingLabel : triggerLabel}
      </Button>
    </div>
  )
}

function ImageAttachmentPicker({
  className,
  images = [],
  accept = "image/*",
  previewVariant = "grid",
  triggerLabel: triggerLabelProp,
  label: labelProp,
  description = "JPG / PNG / WebP",
  onRemove,
  removeLabel: removeLabelProp,
  ...props
}: ImageAttachmentPickerProps) {
  const defaultLabels = useKskLabels()
  const triggerLabel = triggerLabelProp === undefined ? defaultLabels.imageAttachmentTrigger : triggerLabelProp
  const label = labelProp === undefined ? defaultLabels.imageAttachmentLabel : labelProp
  const removeLabel =
    removeLabelProp ??
    ((image: ImageAttachment) =>
      formatKskLabel(defaultLabels.imageAttachmentRemove, { name: image.name ?? defaultLabels.imageAttachmentLabel }))

  // 削除ボタンを押すとそのボタンごと画像が消え、フォーカスが body へ落ちる。押したボタンに
  // フォーカスがあったときだけ位置を覚え、画像が減った後にフォーカスが落ちていたら、
  // 同じ位置（無ければ最後）の削除ボタン、画像が無くなったら「画像を追加」ボタンへ移す。
  // 位置を id にする使い方では同じボタンが次の画像に引き継がれてフォーカスが残るので、動かさない。
  const rootRef = React.useRef<HTMLDivElement>(null)
  const pendingFocusIndexRef = React.useRef<number | null>(null)
  React.useEffect(() => {
    const index = pendingFocusIndexRef.current
    if (index === null) return
    pendingFocusIndexRef.current = null
    const rootEl = rootRef.current
    const active = rootEl?.ownerDocument.activeElement
    if (!rootEl || (active && active !== rootEl.ownerDocument.body)) return
    const removeButtons = rootEl.querySelectorAll<HTMLButtonElement>('[data-image-attachment-remove=""]')
    const target =
      removeButtons[Math.min(index, removeButtons.length - 1)] ??
      rootEl.querySelector<HTMLButtonElement>('[data-slot="compact-file-picker"] [data-slot="button"]')
    target?.focus()
  }, [images])

  return (
    <div ref={rootRef} data-slot="image-attachment-picker" className={cn("flex flex-col gap-3", className)}>
      <CompactFilePicker
        {...props}
        accept={accept}
        label={label}
        description={description}
        triggerLabel={triggerLabel}
        icon={<Gallery size={20} aria-hidden />}
      />
      {images.length > 0 && (
        <ul
          data-slot="image-attachment-preview-list"
          className={cn(
            previewVariant === "grid"
              ? "grid grid-cols-3 gap-2"
              : "flex flex-col gap-2"
          )}
        >
          {images.map((image, index) => (
            <li
              key={image.id}
              className={cn(
                "relative overflow-hidden rounded-xl border border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)]",
                previewVariant === "list" && "flex items-center gap-3 p-2"
              )}
            >
              <img
                src={image.src}
                alt={image.alt ?? image.name ?? ""}
                className={cn(
                  "block object-cover",
                  previewVariant === "grid" ? "aspect-square w-full" : "size-14 shrink-0 rounded-lg"
                )}
              />
              {previewVariant === "list" && (
                <span className="typo-label-sm min-w-0 flex-1 truncate text-[var(--Text-High-Emphasis)]">
                  {image.name ?? image.alt ?? defaultLabels.imageAttachmentLabel}
                </span>
              )}
              {onRemove && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={removeLabel(image)}
                  data-image-attachment-remove=""
                  className={cn(
                    previewVariant === "grid" && "absolute right-1 top-1 bg-[var(--Surface-Primary)]"
                  )}
                  onClick={(event) => {
                    const button = event.currentTarget
                    pendingFocusIndexRef.current = button.ownerDocument.activeElement === button ? index : null
                    onRemove(image.id)
                  }}
                >
                  <CloseCircle size={16} aria-hidden />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export { CompactFilePicker, ImageAttachmentPicker }
export type { CompactFilePickerProps, ImageAttachment, ImageAttachmentPickerProps }
