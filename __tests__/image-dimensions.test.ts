/**
 * @vitest-environment jsdom
 *
 * 画像の寸法の検査（幅・高さの下限・縦横比と許容誤差）。読めない画像は専用の結果、
 * 中断できる、検査のために作った objectURL は必ず解放する。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
  checkImageDimensions,
  ImageReadError,
  isAbortError,
  readImageDimensions,
  validateImageDimensions,
} from "../src/lib/image-dimensions"
import * as PublicApi from "../src/index"
import {
  created,
  installFakeImage,
  registerImage,
  resetFakeImage,
  revoked,
  srcAssignments,
  tick,
  uninstallFakeImage,
} from "./helpers/fake-image"

beforeEach(() => {
  resetFakeImage()
  installFakeImage()
})
afterEach(() => {
  uninstallFakeImage()
})

const file = (name: string) => new File(["x"], name, { type: "image/png" })

describe("validateImageDimensions", () => {
  it("規則に合えば null", () => {
    expect(validateImageDimensions({ width: 1200, height: 800 }, { minWidth: 1000, minHeight: 600, aspectRatio: "3:2" })).toBeNull()
  })

  it("規則が空なら何も検査しない", () => {
    expect(validateImageDimensions({ width: 1, height: 1 }, {})).toBeNull()
  })

  it("幅の下限（境界は含む）", () => {
    expect(validateImageDimensions({ width: 999, height: 800 }, { minWidth: 1000 })).toEqual({ code: "min-width", min: 1000, actual: 999 })
    expect(validateImageDimensions({ width: 1000, height: 800 }, { minWidth: 1000 })).toBeNull()
  })

  it("高さの下限（境界は含む）", () => {
    expect(validateImageDimensions({ width: 1200, height: 599 }, { minHeight: 600 })).toEqual({ code: "min-height", min: 600, actual: 599 })
    expect(validateImageDimensions({ width: 1200, height: 600 }, { minHeight: 600 })).toBeNull()
  })

  it("幅と高さの両方が足りないときは、幅を先に返す", () => {
    expect(validateImageDimensions({ width: 10, height: 10 }, { minWidth: 100, minHeight: 100 })?.code).toBe("min-width")
  })

  it("縦横比: 数値と \"16:9\" のどちらでも渡せ、文言用の表記は渡した形", () => {
    const wide = validateImageDimensions({ width: 1000, height: 1000 }, { aspectRatio: "16:9" })
    expect(wide).toMatchObject({ code: "aspect-ratio", expectedLabel: "16:9", width: 1000, height: 1000 })
    const num = validateImageDimensions({ width: 1000, height: 1000 }, { aspectRatio: 1.5 })
    expect(num).toMatchObject({ code: "aspect-ratio", expectedLabel: "1.5", expected: 1.5 })
    expect(validateImageDimensions({ width: 1600, height: 900 }, { aspectRatio: "16:9" })).toBeNull()
    expect(validateImageDimensions({ width: 1600, height: 900 }, { aspectRatio: 16 / 9 })).toBeNull()
  })

  it("縦横比の許容誤差: 既定は ±2%。端末の丸めで 1px ずれる程度は通す", () => {
    // 1px ずれ（1599×900 / 1600×901）
    expect(validateImageDimensions({ width: 1599, height: 900 }, { aspectRatio: "16:9" })).toBeNull()
    expect(validateImageDimensions({ width: 1600, height: 901 }, { aspectRatio: "16:9" })).toBeNull()
    // 4:3（1.333）は 16:9（1.778）の -25% なので通さない
    expect(validateImageDimensions({ width: 1200, height: 900 }, { aspectRatio: "16:9" })?.code).toBe("aspect-ratio")
  })

  it("縦横比の許容誤差: 指定でき、境界は含む", () => {
    const rule = { aspectRatio: 1, aspectTolerance: 0.1 }
    expect(validateImageDimensions({ width: 1100, height: 1000 }, rule)).toBeNull() // ちょうど +10%
    expect(validateImageDimensions({ width: 1101, height: 1000 }, rule)?.code).toBe("aspect-ratio")
    expect(validateImageDimensions({ width: 1001, height: 1000 }, { aspectRatio: 1, aspectTolerance: 0 })?.code).toBe("aspect-ratio")
    expect(validateImageDimensions({ width: 1000, height: 1000 }, { aspectRatio: 1, aspectTolerance: 0 })).toBeNull()
  })

  it("縦長の比（9:16）も扱える", () => {
    expect(validateImageDimensions({ width: 900, height: 1600 }, { aspectRatio: "9:16" })).toBeNull()
    expect(validateImageDimensions({ width: 1600, height: 900 }, { aspectRatio: "9:16" })?.code).toBe("aspect-ratio")
  })

  it("読めない・0 以下の縦横比の指定は検査しない（規則側の誤りで画像を弾かない）", () => {
    for (const bad of ["abc", "0:9", "16:0", 0, -1, Number.NaN] as const) {
      expect(validateImageDimensions({ width: 10, height: 10 }, { aspectRatio: bad as never })).toBeNull()
    }
  })
})

describe("readImageDimensions", () => {
  it("寸法を返し、使った objectURL を解放する", async () => {
    registerImage("a.png", 1200, 800)
    await expect(readImageDimensions(file("a.png"))).resolves.toEqual({ width: 1200, height: 800 })
    expect(created).toHaveLength(1)
    expect(revoked).toEqual(created)
  })

  it("読めない画像は ImageReadError で reject し、URL は解放する", async () => {
    registerImage("broken.png", "error")
    const error = await readImageDimensions(file("broken.png")).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ImageReadError)
    expect(isAbortError(error)).toBe(false)
    expect(revoked).toEqual(created)
  })

  it("寸法が 0 の画像（SVG で寸法が無い等）は読めない扱い", async () => {
    registerImage("zero.svg", 0, 0)
    await expect(readImageDimensions(file("zero.svg"))).rejects.toBeInstanceOf(ImageReadError)
    expect(revoked).toEqual(created)
  })

  it("読み込み中に中断すると AbortError で reject し、取得を止めて URL を解放する", async () => {
    registerImage("slow.png", "hang")
    const controller = new AbortController()
    const pending = readImageDimensions(file("slow.png"), { signal: controller.signal })
    expect(created).toHaveLength(1)
    expect(revoked).toHaveLength(0)
    controller.abort()
    const error = await pending.catch((e: unknown) => e)
    expect(isAbortError(error)).toBe(true)
    expect(error).not.toBeInstanceOf(ImageReadError)
    expect(srcAssignments.at(-1)).toBe("")
    expect(revoked).toEqual(created)
  })

  it("理由つきの abort(reason) でも AbortError にそろえる（isAbortError で見分けられる）", async () => {
    registerImage("slow.png", "hang")
    const controller = new AbortController()
    const pending = readImageDimensions(file("slow.png"), { signal: controller.signal })
    controller.abort(new Error("custom"))
    const error = await pending.catch((e: unknown) => e)
    expect(isAbortError(error)).toBe(true)
    expect((error as Error).message).not.toBe("custom")
  })

  it("最初から中断済みなら、URL を作らずに AbortError", async () => {
    registerImage("a.png", 10, 10)
    const controller = new AbortController()
    controller.abort()
    const error = await readImageDimensions(file("a.png"), { signal: controller.signal }).catch((e: unknown) => e)
    expect(isAbortError(error)).toBe(true)
    expect(created).toHaveLength(0)
  })

  it("読み込みが済んだ後の中断は何も起こさない", async () => {
    registerImage("a.png", 10, 10)
    const controller = new AbortController()
    await readImageDimensions(file("a.png"), { signal: controller.signal })
    controller.abort()
    await tick()
    expect(revoked).toEqual(created)
  })
})

describe("checkImageDimensions", () => {
  it("合えば null、合わなければ理由", async () => {
    registerImage("ok.png", 1600, 900)
    registerImage("small.png", 100, 100)
    await expect(checkImageDimensions(file("ok.png"), { minWidth: 1000, aspectRatio: "16:9" })).resolves.toBeNull()
    await expect(checkImageDimensions(file("small.png"), { minWidth: 1000 })).resolves.toMatchObject({ code: "min-width", actual: 100 })
  })

  it("読めない画像は { code: \"unreadable\" }（例外にしない）", async () => {
    registerImage("broken.png", "error")
    await expect(checkImageDimensions(file("broken.png"), { minWidth: 1 })).resolves.toEqual({ code: "unreadable" })
  })

  it("規則が空でも、読めない画像は unreadable", async () => {
    registerImage("broken.png", "error")
    await expect(checkImageDimensions(file("broken.png"), {})).resolves.toEqual({ code: "unreadable" })
  })

  it("中断は AbortError のまま投げる（unreadable にしない）", async () => {
    registerImage("slow.png", "hang")
    const controller = new AbortController()
    const pending = checkImageDimensions(file("slow.png"), { minWidth: 1 }, { signal: controller.signal })
    controller.abort()
    await expect(pending).rejects.toSatisfy(isAbortError)
    expect(revoked).toEqual(created)
  })
})

describe("公開 API", () => {
  it("index から取れる（FileUpload 以外の部品からも使える）", () => {
    expect(typeof PublicApi.checkImageDimensions).toBe("function")
    expect(typeof PublicApi.readImageDimensions).toBe("function")
    expect(typeof PublicApi.validateImageDimensions).toBe("function")
    expect(typeof PublicApi.isAbortError).toBe("function")
  })
})
