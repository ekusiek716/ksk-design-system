/**
 * @vitest-environment jsdom
 *
 * FileUpload の画像の寸法の検査（`imageDimensions`）。選んだ直後に最小の幅・高さ・縦横比（許容誤差つき）を
 * 検査し、合わない画像・読めない画像は受け付けずにエラーを出す。検査は中断でき、objectURL は必ず解放する。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { FileUpload, type FileUploadProps } from "../src/components/patterns/file-upload"
import { KskLabelsProvider } from "../src/components/ui/ksk-labels"
import {
  created,
  finishHung,
  installFakeImage,
  registerImage,
  resetFakeImage,
  revoked,
  tick,
  uninstallFakeImage,
} from "./helpers/fake-image"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  resetFakeImage()
  installFakeImage()
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  uninstallFakeImage()
})

const file = (name: string, size = 10) => new File([new Uint8Array(size)], name, { type: "image/png" })

function mount(props: Partial<FileUploadProps> = {}, wrap?: (node: React.ReactNode) => React.ReactNode) {
  const node = <FileUpload accept="image/*" {...props} />
  act(() => root.render(wrap ? wrap(node) : node))
  return {
    input: container.querySelector<HTMLInputElement>('input[type="file"]')!,
    zone: container.querySelector<HTMLElement>('[data-slot="file-upload"] [role="button"]')!,
  }
}

function pick(input: HTMLInputElement, files: File[]) {
  Object.defineProperty(input, "files", { value: files, configurable: true })
  act(() => {
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
}
/** 検査（非同期）が終わるまで待つ */
const settle = () => act(async () => { await tick(); await tick() })

const alertText = () => container.querySelector('[role="alert"]')?.textContent ?? null
const listed = () => Array.from(container.querySelectorAll("li p.truncate")).map((p) => p.textContent)

describe("FileUpload imageDimensions — 検査", () => {
  it("規則に合う画像は受け付け、onUpload を呼ぶ", async () => {
    registerImage("ok.png", 1600, 900)
    const onUpload = vi.fn()
    const { input } = mount({ imageDimensions: { minWidth: 1200, minHeight: 600, aspectRatio: "16:9" }, onUpload })
    pick(input, [file("ok.png")])
    await settle()
    expect(onUpload).toHaveBeenCalledTimes(1)
    expect(onUpload.mock.calls[0][0].map((f: File) => f.name)).toEqual(["ok.png"])
    expect(listed()).toEqual(["ok.png"])
    expect(alertText()).toBeNull()
  })

  it("幅が足りない画像は受け付けず、足りない値と選んだ値をエラーに出す", async () => {
    registerImage("small.png", 800, 900)
    const onUpload = vi.fn()
    const { input } = mount({ imageDimensions: { minWidth: 1200 }, onUpload })
    pick(input, [file("small.png")])
    await settle()
    expect(onUpload).not.toHaveBeenCalled()
    expect(listed()).toEqual([])
    expect(alertText()).toBe("幅 1200px 以上の画像を選んでください（この画像は 800px）")
  })

  it("高さが足りない画像", async () => {
    registerImage("flat.png", 2000, 300)
    const { input } = mount({ imageDimensions: { minHeight: 600 } })
    pick(input, [file("flat.png")])
    await settle()
    expect(alertText()).toBe("高さ 600px 以上の画像を選んでください（この画像は 300px）")
  })

  it("縦横比が合わない画像は、求める比と選んだ寸法をエラーに出す", async () => {
    registerImage("square.png", 1000, 1000)
    const { input } = mount({ imageDimensions: { aspectRatio: "16:9" } })
    pick(input, [file("square.png")])
    await settle()
    expect(alertText()).toBe("縦横比が合いません。16:9 に近い画像を選んでください（この画像は 1000×1000）")
  })

  it("縦横比は許容誤差の中なら通す（1px のずれ）。許容誤差も指定できる", async () => {
    registerImage("almost.png", 1599, 900)
    const onUpload = vi.fn()
    const { input } = mount({ imageDimensions: { aspectRatio: "16:9" }, onUpload })
    pick(input, [file("almost.png")])
    await settle()
    expect(onUpload).toHaveBeenCalledTimes(1)

    registerImage("off.png", 1500, 900) // 1.667 は 16:9 の -6.3%
    pick(input, [file("off.png")])
    await settle()
    expect(alertText()).toContain("縦横比が合いません")

    act(() => root.render(<FileUpload accept="image/*" imageDimensions={{ aspectRatio: "16:9", aspectTolerance: 0.1 }} onUpload={onUpload} />))
    pick(container.querySelector<HTMLInputElement>('input[type="file"]')!, [file("off.png")])
    await settle()
    expect(alertText()).toBeNull()
  })

  it("読めない画像は専用の文言", async () => {
    registerImage("broken.png", "error")
    const onUpload = vi.fn()
    const { input } = mount({ imageDimensions: { minWidth: 100 }, onUpload })
    pick(input, [file("broken.png")])
    await settle()
    expect(onUpload).not.toHaveBeenCalled()
    expect(alertText()).toBe("画像を読み込めませんでした")
  })

  it("imageDimensionsLabel で文言を差し替えられ、KskLabelsProvider（en・labels）にも従う", async () => {
    registerImage("small.png", 100, 100)
    const { input } = mount({ imageDimensions: { minWidth: 500 }, imageDimensionsLabel: (i) => `NG:${i.code}` })
    pick(input, [file("small.png")])
    await settle()
    expect(alertText()).toBe("NG:min-width")

    act(() => root.unmount())
    root = createRoot(container)
    const en = mount({ imageDimensions: { minWidth: 500 } }, (n) => <KskLabelsProvider locale="en">{n}</KskLabelsProvider>)
    pick(en.input, [file("small.png")])
    await settle()
    expect(alertText()).toBe("Choose an image at least 500px wide (this one is 100px)")

    act(() => root.unmount())
    root = createRoot(container)
    registerImage("broken.png", "error")
    const custom = mount({ imageDimensions: { minWidth: 1 } }, (n) => (
      <KskLabelsProvider labels={{ fileUploadImageUnreadable: "壊れた画像です" }}>{n}</KskLabelsProvider>
    ))
    pick(custom.input, [file("broken.png")])
    await settle()
    expect(alertText()).toBe("壊れた画像です")
  })

  it("複数選択では、最初に合わなかった画像の名前をつけて出し、1 枚も受け付けない", async () => {
    registerImage("a.png", 2000, 2000)
    registerImage("b.png", 100, 100)
    registerImage("c.png", 2000, 2000)
    const onUpload = vi.fn()
    const { input } = mount({ multiple: true, imageDimensions: { minWidth: 1000 }, onUpload })
    pick(input, [file("a.png"), file("b.png"), file("c.png")])
    await settle()
    expect(onUpload).not.toHaveBeenCalled()
    expect(alertText()).toBe("b.png：幅 1000px 以上の画像を選んでください（この画像は 100px）")
    expect(listed()).toEqual([])
  })

  it("複数選択で全部合えば、すべて受け付ける。既にある分に足される", async () => {
    registerImage("a.png", 2000, 2000)
    registerImage("b.png", 2000, 2000)
    registerImage("c.png", 2000, 2000)
    const onUpload = vi.fn()
    const { input } = mount({ multiple: true, imageDimensions: { minWidth: 1000 }, onUpload })
    pick(input, [file("a.png")])
    await settle()
    pick(input, [file("b.png"), file("c.png")])
    await settle()
    expect(listed()).toEqual(["a.png", "b.png", "c.png"])
    expect(onUpload).toHaveBeenLastCalledWith(expect.arrayContaining([expect.objectContaining({ name: "c.png" })]))
  })

  it("accept の検査（maxSize）が先。大きすぎるファイルは画像を読まずに弾く", async () => {
    registerImage("big.png", 2000, 2000)
    const { input } = mount({ maxSize: 5, imageDimensions: { minWidth: 1 } })
    pick(input, [file("big.png", 100)])
    await settle()
    expect(alertText()).toBe("最大 5 B まで")
    expect(created).toHaveLength(0)
  })

  it("規則を渡さなければ従来どおり同期で受け付け、画像は読まない", () => {
    const onUpload = vi.fn()
    const { input } = mount({ onUpload })
    pick(input, [file("any.png")])
    expect(onUpload).toHaveBeenCalledTimes(1)
    expect(created).toHaveLength(0)
  })
})

describe("FileUpload imageDimensions — 中断と URL の解放", () => {
  it("検査のために作った URL は、成功・不合格・読めない・のどれでも解放する", async () => {
    registerImage("ok.png", 2000, 2000)
    registerImage("small.png", 10, 10)
    registerImage("broken.png", "error")
    const { input } = mount({ imageDimensions: { minWidth: 1000 } })
    pick(input, [file("ok.png")])
    await settle()
    pick(input, [file("small.png")])
    await settle()
    pick(input, [file("broken.png")])
    await settle()
    expect(created).toHaveLength(3)
    expect(revoked).toEqual(created)
  })

  it("検査中は drop zone が aria-busy になり、終わると外れる", async () => {
    registerImage("ok.png", 2000, 2000)
    const { input, zone } = mount({ imageDimensions: { minWidth: 1000 } })
    expect(zone.hasAttribute("aria-busy")).toBe(false)
    pick(input, [file("ok.png")])
    expect(zone.getAttribute("aria-busy")).toBe("true")
    await settle()
    expect(zone.hasAttribute("aria-busy")).toBe(false)
  })

  it("検査中に選び直すと、前の検査を中断し、後の選択の結果だけを使う", async () => {
    registerImage("slow.png", "hang")
    registerImage("ok.png", 2000, 2000)
    const onUpload = vi.fn()
    const { input, zone } = mount({ imageDimensions: { minWidth: 1000 }, onUpload })
    pick(input, [file("slow.png")])
    expect(revoked).toHaveLength(0)
    pick(input, [file("ok.png")])
    // 中断した 1 つ目の URL は、2 つ目の結果を待たずに解放済み
    expect(revoked).toContain(created[0])
    await settle()
    expect(onUpload).toHaveBeenCalledTimes(1)
    expect(listed()).toEqual(["ok.png"])
    expect(revoked).toEqual(created)
    expect(zone.hasAttribute("aria-busy")).toBe(false)
  })

  it("中断された検査は、エラーも受け付けも出さない", async () => {
    registerImage("slow.png", "hang")
    const onUpload = vi.fn()
    const { input } = mount({ imageDimensions: { minWidth: 1000 }, onUpload })
    pick(input, [file("slow.png")])
    registerImage("small.png", 10, 10)
    pick(input, [file("small.png")])
    await settle()
    // 残るのは 2 つ目の不合格だけ
    expect(alertText()).toContain("幅 1000px")
    expect(onUpload).not.toHaveBeenCalled()
  })

  it("検査中にアンマウントすると中断し、URL を解放して、アンマウント後に何も更新しない", async () => {
    registerImage("slow.png", "hang")
    const onUpload = vi.fn()
    const errors = vi.spyOn(console, "error").mockImplementation(() => {})
    const { input } = mount({ imageDimensions: { minWidth: 1000 }, onUpload })
    pick(input, [file("slow.png")])
    expect(revoked).toHaveLength(0)
    act(() => root.unmount())
    await tick()
    expect(revoked).toEqual(created)
    expect(onUpload).not.toHaveBeenCalled()
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
    root = createRoot(container)
  })

  it("検査中にファイルを削除しても、終わった時点の最新の一覧に足される", async () => {
    registerImage("a.png", 2000, 2000)
    registerImage("b.png", 2000, 2000)
    registerImage("slow.png", "hang")
    const { input } = mount({ multiple: true, imageDimensions: { minWidth: 1000 } })
    pick(input, [file("a.png"), file("b.png")])
    await settle()
    expect(listed()).toEqual(["a.png", "b.png"])
    // 時間のかかる画像を選ぶ（検査中）
    pick(input, [file("slow.png")])
    // 検査中に a.png を削除する。一覧は b.png だけ
    act(() => container.querySelector<HTMLButtonElement>("li button")!.click())
    expect(listed()).toEqual(["b.png"])
    // 検査が終わると、削除した後の一覧（b.png）に足される。古い一覧（a.png, b.png）に足して a.png を復活させない
    await act(async () => {
      finishHung("slow.png", 2000, 2000)
      await tick()
    })
    expect(listed()).toEqual(["b.png", "slow.png"])
  })

  it("検査している間に受け付ける条件が変わったら、検査を取り消して古い条件の結果を反映しない（maxFiles・規則）", async () => {
    registerImage("slow.png", "hang")
    const onUpload = vi.fn()
    const render = (props: Partial<FileUploadProps>) =>
      act(() => root.render(<FileUpload accept="image/*" multiple onUpload={onUpload} {...props} />))
    render({ maxFiles: 3, imageDimensions: { minWidth: 1000 } })
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    pick(input, [file("slow.png")])
    // 検査中に上限を下げる → 取り消され、書き込まれない
    render({ maxFiles: 0, imageDimensions: { minWidth: 1000 } })
    await act(async () => {
      finishHung("slow.png", 2000, 2000)
      await tick()
    })
    expect(onUpload).not.toHaveBeenCalled()
    expect(listed()).toEqual([])
    expect(revoked).toEqual(created)
    expect(container.querySelector('[data-slot="file-upload"] [role="button"]')!.hasAttribute("aria-busy")).toBe(false)

    // 規則（縦横比）を変えたときも同じ。新しい規則で選び直せば反映される
    registerImage("slow2.png", "hang")
    render({ maxFiles: 3, imageDimensions: { aspectRatio: "16:9" } })
    pick(input, [file("slow2.png")])
    render({ maxFiles: 3, imageDimensions: { aspectRatio: "1:1" } })
    await act(async () => {
      finishHung("slow2.png", 1600, 900)
      await tick()
    })
    expect(onUpload).not.toHaveBeenCalled()
    registerImage("sq.png", 500, 500)
    pick(input, [file("sq.png")])
    await settle()
    expect(listed()).toEqual(["sq.png"])
  })

  it("規則の中身が同じなら（毎回新しい object でも）検査は取り消されない。最新の onUpload が呼ばれる", async () => {
    registerImage("slow.png", "hang")
    const first = vi.fn()
    const second = vi.fn()
    act(() => root.render(<FileUpload accept="image/*" imageDimensions={{ minWidth: 10 }} onUpload={first} />))
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
    pick(input, [file("slow.png")])
    act(() => root.render(<FileUpload accept="image/*" imageDimensions={{ minWidth: 10 }} onUpload={second} />))
    await act(async () => {
      finishHung("slow.png", 100, 100)
      await tick()
    })
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it("検査中だけ、読み上げ用の status に「画像を確認しています」が出る。規則が無ければ領域を足さない", async () => {
    registerImage("slow.png", "hang")
    const { input } = mount({ imageDimensions: { minWidth: 1 } })
    const region = () => container.querySelector('[role="status"]')!
    expect(region().textContent).toBe("")
    pick(input, [file("slow.png")])
    expect(region().textContent).toBe("画像を確認しています")
    await act(async () => {
      finishHung("slow.png", 100, 100)
      await tick()
    })
    expect(region().textContent).toBe("")

    act(() => root.unmount())
    root = createRoot(container)
    mount()
    expect(container.querySelector('[role="status"]')).toBeNull()
  })
})
