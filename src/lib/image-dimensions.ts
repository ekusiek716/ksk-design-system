/**
 * 画像の寸法の検査（幅・高さの下限と縦横比）。FileUpload のほか、画像を選ばせる他の部品からも使える。
 * React に依存しない。ブラウザの Image / URL.createObjectURL だけを使う。
 *
 * 流れ: `readImageDimensions`（画像を読んで寸法を得る）→ `validateImageDimensions`（寸法を規則と比べる）。
 * 両方を続けて行うのが `checkImageDimensions`。
 */

/** 寸法の規則。指定した項目だけ検査する。 */
interface ImageDimensionRule {
  /** 幅の下限（px） */
  minWidth?: number
  /** 高さの下限（px） */
  minHeight?: number
  /**
   * 求める縦横比（幅 ÷ 高さ）。数値（1.5）か、"16:9" の形の文字列。
   * 文言に出すときは渡した形のまま出すので、人が読む形（"16:9"）で渡すほうが伝わる。
   */
  aspectRatio?: number | `${number}:${number}`
  /**
   * 縦横比の許容誤差。求める比に対する割合（0.02 = ±2%）。@default 0.02
   * 端末のカメラ・書き出しの丸めで 1px ずれる程度は通すための余裕。
   */
  aspectTolerance?: number
}

interface ImageSize {
  width: number
  height: number
}

/** 規則に合わなかった理由。`unreadable` は画像として読めなかった（壊れている・画像ではない）。 */
type ImageDimensionIssue =
  | { code: "unreadable" }
  | { code: "min-width"; min: number; actual: number }
  | { code: "min-height"; min: number; actual: number }
  | {
      code: "aspect-ratio"
      /** 求める縦横比（幅 ÷ 高さ） */
      expected: number
      /** 求める縦横比を人が読む形にしたもの（"16:9"・"1.78"） */
      expectedLabel: string
      /** 選んだ画像の縦横比（幅 ÷ 高さ） */
      actual: number
      width: number
      height: number
    }

/** 画像として読み込めなかったときに `readImageDimensions` が投げるエラー。中断（AbortError）とは別。 */
class ImageReadError extends Error {
  constructor(message = "Failed to read the image") {
    super(message)
    this.name = "ImageReadError"
  }
}

/** 中断の理由は呼び出し側が `abort(reason)` で何を渡しても、常に AbortError にそろえる（`isAbortError` で見分けられるように） */
const abortError = (): DOMException => new DOMException("The operation was aborted.", "AbortError")

/** 中断（AbortSignal）によるエラーか */
function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { name?: string }).name === "AbortError"
}

/**
 * 画像ファイルを読み、寸法（px）を返す。
 *
 * - `signal` で中断できる。中断すると画像の読み込みを止め、`AbortError` で reject する
 * - 画像として読めない（壊れている・画像でない・寸法が 0）と `ImageReadError` で reject する
 * - 読むために作った objectURL は、成功・失敗・中断のどれでも必ず解放する
 */
function readImageDimensions(file: Blob, options: { signal?: AbortSignal } = {}): Promise<ImageSize> {
  const { signal } = options
  return new Promise<ImageSize>((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError())
      return
    }
    if (typeof Image === "undefined" || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      reject(new ImageReadError("Image decoding is not available in this environment"))
      return
    }
    const url = URL.createObjectURL(file)
    const img = new Image()
    let settled = false
    const finish = (run: () => void) => {
      if (settled) return
      settled = true
      img.onload = null
      img.onerror = null
      signal?.removeEventListener("abort", onAbort)
      URL.revokeObjectURL(url)
      run()
    }
    function onAbort() {
      // 読み込み中の取得も止める
      img.src = ""
      finish(() => reject(abortError()))
    }
    img.onload = () =>
      finish(() => {
        const width = img.naturalWidth
        const height = img.naturalHeight
        if (!(width > 0) || !(height > 0)) reject(new ImageReadError("The image has no size"))
        else resolve({ width, height })
      })
    img.onerror = () => finish(() => reject(new ImageReadError()))
    signal?.addEventListener("abort", onAbort, { once: true })
    img.src = url
  })
}

/** "16:9" や 1.5 を 幅÷高さの数値にする。読めない・0 以下は undefined。 */
function parseAspectRatio(value: ImageDimensionRule["aspectRatio"]): number | undefined {
  if (typeof value === "number") return value > 0 && Number.isFinite(value) ? value : undefined
  if (typeof value !== "string") return undefined
  const match = /^\s*(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(value)
  if (!match) return undefined
  const w = Number(match[1])
  const h = Number(match[2])
  return w > 0 && h > 0 ? w / h : undefined
}

const DEFAULT_ASPECT_TOLERANCE = 0.02

/** 幅の下限 → 高さの下限 → 縦横比の順に見て、最初に合わなかった理由を返す。すべて合えば null。 */
function validateImageDimensions(size: ImageSize, rule: ImageDimensionRule): ImageDimensionIssue | null {
  const { width, height } = size
  if (rule.minWidth !== undefined && width < rule.minWidth) {
    return { code: "min-width", min: rule.minWidth, actual: width }
  }
  if (rule.minHeight !== undefined && height < rule.minHeight) {
    return { code: "min-height", min: rule.minHeight, actual: height }
  }
  const expected = parseAspectRatio(rule.aspectRatio)
  if (expected !== undefined) {
    const tolerance = rule.aspectTolerance ?? DEFAULT_ASPECT_TOLERANCE
    const actual = width / height
    // 浮動小数の誤差で境界がぶれないよう、ごく小さな余裕を足して比べる
    if (Math.abs(actual - expected) / expected > tolerance + 1e-9) {
      const expectedLabel =
        typeof rule.aspectRatio === "string" ? rule.aspectRatio.replace(/\s+/g, "") : String(Number(expected.toFixed(2)))
      return { code: "aspect-ratio", expected, expectedLabel, actual, width, height }
    }
  }
  return null
}

/**
 * 画像を読んで規則と比べる。合えば null、合わなければ理由を返す。画像として読めないときは `{ code: "unreadable" }`。
 * `signal` で中断すると `AbortError` で reject する（`isAbortError` で見分ける）。
 */
async function checkImageDimensions(
  file: Blob,
  rule: ImageDimensionRule,
  options: { signal?: AbortSignal } = {},
): Promise<ImageDimensionIssue | null> {
  let size: ImageSize
  try {
    size = await readImageDimensions(file, options)
  } catch (error) {
    if (error instanceof ImageReadError) return { code: "unreadable" }
    throw error
  }
  return validateImageDimensions(size, rule)
}

export { readImageDimensions, validateImageDimensions, checkImageDimensions, isAbortError, ImageReadError }
export type { ImageDimensionRule, ImageDimensionIssue, ImageSize }
