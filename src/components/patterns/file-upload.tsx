import * as React from "react"
import { cn } from "@/lib/utils"
import { formatKskLabel, useKskLabels } from "../ui/ksk-labels"
import { useLatestRef } from "../../lib/use-latest-ref"
import {
  checkImageDimensions,
  isAbortError,
  type ImageDimensionIssue,
  type ImageDimensionRule,
} from "../../lib/image-dimensions"

export interface UploadedFile {
  file: File
  url: string
}

export interface FileUploadProps {
  /**
   * 受け付けるファイル形式。例: "image/*", ".pdf,.doc"
   * 「ファイルを選択」のダイアログはブラウザが絞る。ドロップされたファイルはブラウザが絞らないので、部品が同じ指定で
   * 検査し、合わないものが 1 つでもあれば受け付けずにエラーを出す（issue #994）。ダイアログで選んだファイルは
   * ブラウザの絞り込みに任せ、部品では検査しない（OS が種類を返さない HEIC などを弾かないため）。
   * ドロップの検査では、拡張子（`.png`）は大文字小文字を区別せずファイル名の末尾と、`image/*` は種類の前半と、
   * `image/png` は種類と比べる（すべての種類を表す `*` 同士の指定は全部受け付ける）。種類が空のファイルは拡張子の指定とだけ比べる。
   */
  accept?: string
  /** 最大ファイルサイズ（バイト）。例: 5 * 1024 * 1024 = 5MB */
  maxSize?: number
  /** 複数ファイルを許可するか @default false */
  multiple?: boolean
  /** 最大ファイル数（multiple=true 時）@default 10 */
  maxFiles?: number
  onUpload?: (files: File[]) => void
  /**
   * 選んだ画像の寸法の規則（幅・高さの下限、縦横比と許容誤差）。選んだ直後に検査し、合わない画像は
   * 受け付けずにエラーを出す（`accept` / `maxSize` の検査の後に行う）。画像として読めないファイルも
   * 専用の文言でエラーにするので、画像だけを選ばせる（`accept="image/*"`）ときに指定する。
   * 検査中は次の選択・アンマウントで中断し、検査のために作った画像の URL は必ず解放する。
   * 検査の部品だけ使いたいときは `checkImageDimensions`（`src/lib/image-dimensions.ts`）。
   */
  imageDimensions?: ImageDimensionRule
  /** 寸法の検査のエラーメッセージ生成関数。省略時は KskLabelsProvider の `fileUploadImageUnreadable` / `fileUploadImageMinWidth` / `fileUploadImageMinHeight` / `fileUploadImageAspectRatio` */
  imageDimensionsLabel?: (issue: ImageDimensionIssue) => string
  disabled?: boolean
  className?: string
  // i18n
  /** ドラッグエリアのメインラベル 省略時は KskLabelsProvider の `fileUploadDrag`（Provider 無しは "ここにファイルをドロップ"。locale="en" で "Drop files here"） */
  dragLabel?: string
  /** またはテキスト 省略時は KskLabelsProvider の `fileUploadOr`（Provider 無しは "または"。locale="en" で "or"） */
  orLabel?: string
  /** ブラウズボタンのラベル 省略時は KskLabelsProvider の `fileUploadBrowse`（Provider 無しは "ファイルを選択"。locale="en" で "Choose files"） */
  browseLabel?: string
  /** ファイルサイズ超過エラーメッセージ生成関数。省略時は KskLabelsProvider の `fileUploadMaxSize`（`{size}` を "5.0 MB" 等に置換。Provider 無しは "最大 5.0 MB まで"） */
  maxSizeLabel?: (maxBytes: number) => string
  /** `accept` に合わない種類のファイルがドロップされたときのエラーメッセージ。省略時は KskLabelsProvider の `fileUploadInvalidType`（Provider 無しは "この種類のファイルは選べません"。locale="en" で "This file type isn't allowed"） */
  invalidTypeLabel?: string
  /** 最大ファイル数超過エラーメッセージ生成関数。省略時は KskLabelsProvider の `fileUploadMaxFiles`（`{max}` を件数に置換。Provider 無しは "最大 N ファイルまで"） */
  maxFilesLabel?: (max: number) => string
  /** 削除ボタンの語（aria-label は「{name} を{removeLabel}」/ en は「{removeLabel} {name}」）。省略時は KskLabelsProvider の `fileUploadRemove`（Provider 無しは "削除"。locale="en" で "Remove"） */
  removeLabel?: string
}

/**
 * `accept`（input[type=file] の accept と同じ書式）にファイルが当たるか。ドロップのときブラウザは絞らないので部品側で見る。
 * 空・空白だけの指定は「絞らない」扱い。
 */
function matchesAccept(file: File, accept: string | undefined): boolean {
  const tokens = (accept ?? "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    // "." だけ・"/" を含まない語は拡張子にも種類にもならないので捨てる
    .filter((t) => (t.startsWith(".") ? t.length > 1 : t.includes("/")))
  if (tokens.length === 0) return true
  const name = file.name.toLowerCase()
  // "text/plain;charset=utf-8" のような付加情報は外して比べる
  const type = file.type.split(";")[0].trim().toLowerCase()
  return tokens.some((token) => {
    if (token.startsWith(".")) return name.endsWith(token)
    if (token === "*/*") return true
    // 種類が空（OS が判別できない）のファイルは、種類の指定には当たらない
    if (!type) return false
    if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1))
    return type === token
  })
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function FileUpload({
  accept,
  maxSize,
  multiple = false,
  maxFiles = 10,
  onUpload,
  imageDimensions,
  imageDimensionsLabel,
  disabled = false,
  className,
  dragLabel: dragLabelProp,
  orLabel: orLabelProp,
  browseLabel: browseLabelProp,
  maxSizeLabel: maxSizeLabelProp,
  maxFilesLabel: maxFilesLabelProp,
  invalidTypeLabel: invalidTypeLabelProp,
  removeLabel: removeLabelProp,
}: FileUploadProps) {
  const defaultLabels = useKskLabels()
  const dragLabel = dragLabelProp ?? defaultLabels.fileUploadDrag
  const orLabel = orLabelProp ?? defaultLabels.fileUploadOr
  const browseLabel = browseLabelProp ?? defaultLabels.fileUploadBrowse
  const maxSizeLabel =
    maxSizeLabelProp ?? ((max: number) => formatKskLabel(defaultLabels.fileUploadMaxSize, { size: formatBytes(max) }))
  const maxFilesLabel =
    maxFilesLabelProp ?? ((max: number) => formatKskLabel(defaultLabels.fileUploadMaxFiles, { max }))
  const invalidTypeLabel = invalidTypeLabelProp ?? defaultLabels.fileUploadInvalidType
  const removeLabel = removeLabelProp ?? defaultLabels.fileUploadRemove
  const [dragging, setDragging] = React.useState(false)
  const [files, setFiles] = React.useState<File[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [checking, setChecking] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement>(null)
  // 寸法の検査は非同期なので、終わった時点の最新の一覧と規則で判定する
  const filesRef = useLatestRef(files)
  const dimensionsRef = useLatestRef({ imageDimensionsLabel, labels: defaultLabels })
  const checkAbort = React.useRef<AbortController | null>(null)
  const onUploadRef = useLatestRef(onUpload)
  // アンマウントで検査を中断する（読み込み中の画像と URL を残さない）
  React.useEffect(() => () => checkAbort.current?.abort(), [])
  // 検査している間に受け付ける条件（上限・複数選択・寸法の規則・無効）が変わったら、古い条件で検査した
  // 結果を反映しないよう検査を取り消す（選び直してもらう）
  const { minWidth, minHeight, aspectRatio, aspectTolerance } = imageDimensions ?? {}
  // 受け付ける条件の鍵。検査を始めた時点と終わった時点で比べ、変わっていたら反映しない
  // （上の effect が中断するまでの、描画と effect の間に終わった検査も取りこぼさないため）
  const constraintsKey = [accept, maxSize, maxFiles, multiple, disabled, minWidth, minHeight, aspectRatio, aspectTolerance].join("|")
  const constraintsKeyRef = useLatestRef(constraintsKey)
  // （検査の後始末は検査自身の finally が行うので、ここでは中断するだけ）
  React.useEffect(() => {
    checkAbort.current?.abort()
  }, [accept, maxSize, maxFiles, multiple, disabled, minWidth, minHeight, aspectRatio, aspectTolerance])

  // checkAccept: ドロップのときだけ true（ダイアログはブラウザが accept で絞っている）
  const validate = (incoming: File[], checkAccept: boolean): File[] | null => {
    setError(null)
    // 単一選択では先頭の 1 つしか使わないので、使わないファイルで全体を拒否しない
    const candidates = multiple ? incoming : incoming.slice(0, 1)
    if (checkAccept && candidates.some((f) => !matchesAccept(f, accept))) {
      setError(invalidTypeLabel)
      return null
    }
    if (maxSize) {
      const over = candidates.find((f) => f.size > maxSize)
      if (over) {
        setError(maxSizeLabel(maxSize))
        return null
      }
    }
    const next = multiple ? [...filesRef.current, ...candidates] : candidates
    if (multiple && next.length > maxFiles) {
      setError(maxFilesLabel(maxFiles))
      return null
    }
    return next
  }

  const commitFiles = (next: File[]) => {
    setFiles(next)
    filesRef.current = next
    onUploadRef.current?.(next)
  }

  const dimensionMessage = (issue: ImageDimensionIssue): string => {
    const { imageDimensionsLabel: custom, labels } = dimensionsRef.current
    if (custom) return custom(issue)
    switch (issue.code) {
      case "unreadable":
        return labels.fileUploadImageUnreadable
      case "min-width":
        return formatKskLabel(labels.fileUploadImageMinWidth, { min: issue.min, actual: issue.actual })
      case "min-height":
        return formatKskLabel(labels.fileUploadImageMinHeight, { min: issue.min, actual: issue.actual })
      case "aspect-ratio":
        return formatKskLabel(labels.fileUploadImageAspectRatio, {
          ratio: issue.expectedLabel,
          actual: `${issue.width}×${issue.height}`,
        })
    }
  }

  const addFiles = (incoming: File[], checkAccept: boolean) => {
    // ファイルを含まないドロップ（選択した文字・リンク・URL）は dataTransfer.files が空になる。
    // 一覧・エラー・検査中の状態・onUpload を何も変えない（単一選択で選んであったファイルが消え、
    // onUpload([]) が呼ばれていた。issue #1000）
    if (incoming.length === 0) return
    // 前の検査が残っていれば中断する（選び直した・続けてドロップした）
    checkAbort.current?.abort()
    checkAbort.current = null
    setChecking(false)
    const next = validate(incoming, checkAccept)
    if (!next) return
    const rule = imageDimensions
    // 規則を渡していなければ従来どおり同期で受け付ける
    const candidates = multiple ? incoming : incoming.slice(0, 1)
    if (!rule || candidates.length === 0) {
      commitFiles(next)
      return
    }
    const startedWith = constraintsKey
    const controller = new AbortController()
    checkAbort.current = controller
    setChecking(true)
    void (async () => {
      try {
        // 先頭から順に見て、最初に合わなかった画像で止める
        for (const file of candidates) {
          const issue = await checkImageDimensions(file, rule, { signal: controller.signal })
          if (issue) {
            const message = dimensionMessage(issue)
            const { labels } = dimensionsRef.current
            setError(
              candidates.length > 1 ? formatKskLabel(labels.fileUploadImageItemError, { name: file.name, message }) : message,
            )
            return
          }
        }
        // 前提に頼らず、中断済みなら何も反映しない
        if (controller.signal.aborted || constraintsKeyRef.current !== startedWith) return
        // 検査の間に一覧が変わっている（削除した）かもしれないので、最新の一覧で組み直す
        const latest = validate(incoming, checkAccept)
        if (latest) commitFiles(latest)
      } catch (e) {
        // 中断は新しい選択・アンマウントが引き継ぐ。それ以外の想定外は画像が読めなかった扱い
        if (isAbortError(e)) return
        setError(dimensionMessage({ code: "unreadable" }))
      } finally {
        if (checkAbort.current === controller) {
          checkAbort.current = null
          setChecking(false)
        }
      }
    })()
  }

  const removeFile = (index: number) => {
    const next = filesRef.current.filter((_, i) => i !== index)
    setFiles(next)
    filesRef.current = next
    onUpload?.(next)
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (disabled) return
    addFiles(Array.from(e.dataTransfer.files), true)
  }

  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) addFiles(Array.from(e.target.files), false)
    e.target.value = ""
  }

  return (
    <div data-slot="file-upload" className={cn("flex flex-col gap-3", className)}>
      {/* Drop zone */}
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={dragLabel}
        aria-disabled={disabled || undefined}
        aria-busy={checking || undefined}
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return
          // div の role="button" なので、Space の既定の動き（ページのスクロール）を止める
          e.preventDefault()
          if (!disabled) inputRef.current?.click()
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-[var(--Border-Control,var(--Border-Medium-Emphasis))] border-dashed p-8 cursor-pointer transition-colors",
          dragging
            ? "border-[var(--Brand-Primary)] bg-[var(--Surface-Accent-Primary-Light)]"
            : "border-[var(--Border-Control,var(--Border-Medium-Emphasis))] hover:border-[var(--Brand-Primary)] hover:bg-[var(--Surface-Secondary)]",
          disabled && "opacity-50 cursor-not-allowed pointer-events-none"
        )}
      >
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" className="text-[var(--Object-Low-Emphasis)]" aria-hidden>
          <path d="M16 22V10M10 16L16 10L22 16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6 26h20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <span className="typo-body-md text-[var(--Text-Medium-Emphasis)] text-center">{dragLabel}</span>
        <span className="typo-body-sm text-[var(--Text-Low-Emphasis)]">{orLabel}</span>
        <span className="typo-label-sm text-[var(--Text-Accent-Primary)] underline">{browseLabel}</span>
        {(maxSize || (multiple && maxFiles)) && (
          <span className="typo-body-xs text-[var(--Text-Low-Emphasis)]">
            {[
              maxSize && maxSizeLabel(maxSize),
              multiple && maxFilesLabel(maxFiles),
            ].filter(Boolean).join(" / ")}
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={onInputChange}
        disabled={disabled}
      />

      {/* 検査中の読み上げ（画面には出ない）。領域は規則があるあいだ常に置き、中身だけ変える（後から現れる領域は読み上げられない） */}
      {imageDimensions && (
        <span role="status" className="sr-only">
          {checking ? defaultLabels.fileUploadImageChecking : ""}
        </span>
      )}

      {/* Error */}
      {error && (
        <p className="typo-body-sm text-[var(--Text-Caution)]" role="alert">{error}</p>
      )}

      {/* File list */}
      {files.length > 0 && (
        <ul className="flex flex-col gap-2">
          {files.map((f, i) => (
            <li
              key={`${f.name}-${i}`}
              className="flex items-center gap-3 rounded-lg border border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Secondary)] px-3 py-2"
            >
              <svg width="18" height="18" viewBox="0 0 20 20" fill="none" className="text-[var(--Object-Medium-Emphasis)] shrink-0" aria-hidden>
                <path d="M4 2h8l5 5v11a1 1 0 01-1 1H4a1 1 0 01-1-1V3a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.5" />
                <path d="M12 2v5h5" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              <div className="flex-1 min-w-0">
                <p className="typo-label-sm text-[var(--Text-High-Emphasis)] truncate">{f.name}</p>
                <p className="typo-body-xs text-[var(--Text-Low-Emphasis)]">{formatBytes(f.size)}</p>
              </div>
              <button
                type="button"
                aria-label={formatKskLabel(defaultLabels.fileUploadRemoveItem, { name: f.name, label: removeLabel })}
                onClick={() => removeFile(i)}
                className="flex size-7 shrink-0 items-center justify-center rounded-full text-[var(--Object-Low-Emphasis)] hover:text-[var(--Object-High-Emphasis)] hover:bg-[var(--Surface-Tertiary)] transition-colors"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                  <path d="M2 2L12 12M12 2L2 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export { FileUpload }
