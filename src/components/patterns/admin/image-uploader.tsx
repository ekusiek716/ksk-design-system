import * as React from "react"
import { cn } from "@/lib/utils"
import { formatKskLabel, useKskLabels } from "../../ui/ksk-labels"

interface ImageUploaderImage {
  src: string
  alt: string
}

interface ImageUploaderProps extends React.ComponentProps<"div"> {
  images?: ImageUploaderImage[]
  onAdd?: () => void
  onRemove?: (index: number) => void
  maxImages?: number
  columns?: number
  /** 追加ボタンの aria-label。省略時は KskLabelsProvider の `imageUploaderAdd`（Provider 無しは "画像を追加"。locale="en" で "Add image"） */
  addLabel?: string
}

function ImageUploader({ images = [], onAdd, onRemove, maxImages = 10, columns = 4, className, addLabel: addLabelProp, ...props }: ImageUploaderProps) {
  const defaultLabels = useKskLabels()
  const addLabel = addLabelProp ?? defaultLabels.imageUploaderAdd
  return (
    <div data-slot="image-uploader" className={cn("grid gap-3", className)} style={{ gridTemplateColumns: `repeat(${Math.min(columns, 6)}, minmax(0, 1fr))` }} {...props}>
      {/* アップロード済み画像一覧 */}
      {images.map((img, i) => (
        <div key={i} className="relative aspect-square rounded-lg bg-[var(--Surface-Tertiary)] border border-[var(--Border-Low-Emphasis)] overflow-hidden group">
          <img src={img.src} alt={img.alt} className="absolute inset-0 size-full object-cover" />
          {/*
            削除オーバーレイ。
            マウス端末: ホバー / フォーカスで暗幕と削除ボタンを出す。
            hover できない端末（スマホ・タブレット）: 暗幕は出さず、削除ボタンを右上に常時表示し、
            押せる範囲を 44px にする。見た目の丸は 32px のまま（小さなサムネイルを覆いすぎない）。
          */}
          <div className="absolute inset-0 bg-[var(--Overlay-Medium)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity motion-reduce:transition-none flex items-center justify-center [@media(hover:none)]:bg-transparent [@media(hover:none)]:opacity-100 [@media(hover:none)]:items-start [@media(hover:none)]:justify-end [@media(hover:none)]:pointer-events-none">
            <button
              type="button"
              data-slot="image-uploader-remove"
              className="size-8 rounded-full flex items-center justify-center [@media(hover:none)]:size-11"
              // 暗幕は hover:none でタップを通すため pointer-events-none。ボタンだけ受ける（クラスでなく inline style: consumer の @source 漏れ対策）
              style={{ pointerEvents: "auto" }}
              aria-label={formatKskLabel(defaultLabels.imageUploaderRemove, { name: img.alt })}
              onClick={() => onRemove?.(i)}
            >
              <span className="size-8 rounded-full bg-[var(--Surface-Primary)]/80 [@media(hover:none)]:bg-[var(--Surface-Primary)] [@media(hover:none)]:border [@media(hover:none)]:border-[var(--Border-Low-Emphasis)] flex items-center justify-center">
                {/* ゴミ箱アイコン */}
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4h10M6 4V3a1 1 0 011-1h2a1 1 0 011 1v1M5 4v8a1 1 0 001 1h4a1 1 0 001-1V4" stroke="var(--Caution-Base)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </button>
          </div>
          {/* 画像番号 */}
          <div className="absolute top-1 left-1 size-5 rounded bg-[var(--Overlay-Dark)] text-[var(--Text-on-Inverse)] flex items-center justify-center typo-label-xs">{i + 1}</div>
        </div>
      ))}
      {/* 追加ボタン */}
      {images.length < maxImages && (
        <button type="button" className="aspect-square rounded-lg border-2 border-dashed border-[var(--Border-Control,var(--Border-Medium-Emphasis))] flex flex-col items-center justify-center gap-1 hover:border-[var(--Border-Accent-Primary)] hover:bg-[var(--Surface-Accent-Primary-Light)] transition-colors cursor-pointer" onClick={onAdd} aria-label={addLabel}>
          {/* プラスアイコン */}
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          <span className="typo-label-xs text-[var(--Text-Low-Emphasis)]">{defaultLabels.imageUploaderAddText}</span>
        </button>
      )}
    </div>
  )
}

export { ImageUploader }
