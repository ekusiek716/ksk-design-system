/**
 * jsdom には画像のデコードが無い（Image の load が発火しない）ので、寸法の検査のテスト用に
 * Image と URL.createObjectURL を差し替える。ファイル名で結果を決める:
 *   - `registerImage("a.png", 1200, 800)` … 読み込み成功（naturalWidth / naturalHeight）
 *   - `registerImage("broken.png", "error")` … 読み込み失敗（onerror）
 *   - `registerImage("slow.png", "hang")` … 発火しない（中断のテスト用）
 */
type Behavior = { width: number; height: number } | "error" | "hang"

const behaviors = new Map<string, Behavior>()
const urlToName = new Map<string, string>()

export const created: string[] = []
export const revoked: string[] = []
/** src に代入された値の履歴（中断で "" が入るのを見る） */
export const srcAssignments: string[] = []

export function registerImage(name: string, widthOrMode: number | "error" | "hang", height?: number) {
  behaviors.set(name, typeof widthOrMode === "number" ? { width: widthOrMode, height: height ?? widthOrMode } : widthOrMode)
}

class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  naturalWidth = 0
  naturalHeight = 0
  private current = ""
  get src() {
    return this.current
  }
  set src(value: string) {
    this.current = value
    srcAssignments.push(value)
    if (!value) return
    const behavior = behaviors.get(urlToName.get(value) ?? "") ?? "error"
    if (behavior === "hang") return
    setTimeout(() => {
      if (this.current !== value) return
      if (behavior === "error") {
        this.onerror?.()
        return
      }
      this.naturalWidth = behavior.width
      this.naturalHeight = behavior.height
      this.onload?.()
    }, 0)
  }
}

let counter = 0
const originals: { Image?: unknown; create?: unknown; revoke?: unknown } = {}

export function installFakeImage() {
  originals.Image = (globalThis as { Image?: unknown }).Image
  originals.create = URL.createObjectURL
  originals.revoke = URL.revokeObjectURL
  ;(globalThis as { Image?: unknown }).Image = FakeImage
  URL.createObjectURL = ((file: Blob) => {
    const url = `blob:fake/${++counter}`
    urlToName.set(url, (file as File).name)
    created.push(url)
    return url
  }) as typeof URL.createObjectURL
  URL.revokeObjectURL = ((url: string) => {
    revoked.push(url)
  }) as typeof URL.revokeObjectURL
}

export function resetFakeImage() {
  behaviors.clear()
  urlToName.clear()
  created.length = 0
  revoked.length = 0
  srcAssignments.length = 0
}

export function uninstallFakeImage() {
  ;(globalThis as { Image?: unknown }).Image = originals.Image
  URL.createObjectURL = originals.create as typeof URL.createObjectURL
  URL.revokeObjectURL = originals.revoke as typeof URL.revokeObjectURL
}

/** タイマー 1 周ぶん待つ（Image の load は setTimeout 0 で発火する） */
export const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
