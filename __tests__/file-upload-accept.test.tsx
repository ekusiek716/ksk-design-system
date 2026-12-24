/**
 * @vitest-environment jsdom
 *
 * FileUpload の `accept` の検査（issue #994）。「ファイルを選択」のダイアログはブラウザが `accept` で
 * 絞るが、ドロップされたファイルはブラウザが絞らない。部品側で `accept` に合わないファイルを弾く。
 */
import * as React from "react"
import { act } from "react"
import { describe, expect, it, vi } from "vitest"

import { FileUpload, type FileUploadProps } from "../src/components/patterns/file-upload"
import { KskLabelsProvider } from "../src/components/ui/ksk-labels"
import { mount as mountNode } from "./helpers"

// いま出している部品の入れ物（mount のたびに差し替える。後始末は helpers が行う）
let container: HTMLElement

const makeFile = (name: string, type = "", size = 10) => new File([new Uint8Array(size)], name, { type })

function mount(props: Partial<FileUploadProps> = {}, wrap?: (node: React.ReactNode) => React.ReactNode) {
  const node = <FileUpload {...props} />
  container = mountNode(wrap ? wrap(node) : node).host
  return container.querySelector<HTMLElement>('[data-slot="file-upload"] [role="button"]')!
}

function drop(zone: HTMLElement, files: File[]) {
  const ev = new Event("drop", { bubbles: true, cancelable: true })
  Object.defineProperty(ev, "dataTransfer", { value: { files } })
  act(() => {
    zone.dispatchEvent(ev)
  })
}

function pick(files: File[]) {
  const input = container.querySelector<HTMLInputElement>('input[type="file"]')!
  Object.defineProperty(input, "files", { value: files, configurable: true })
  act(() => {
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
}

const alertText = () => container.querySelector('[role="alert"]')?.textContent ?? null
const listed = () => Array.from(container.querySelectorAll("li p:first-child")).map((p) => p.textContent)

describe("FileUpload の accept（ドロップ）", () => {
  it("accept=image/* に PDF をドロップしても受け付けない", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: "image/*", onUpload })
    drop(zone, [makeFile("contract.pdf", "application/pdf")])
    expect(onUpload).not.toHaveBeenCalled()
    expect(listed()).toEqual([])
    expect(alertText()).toBe("この種類のファイルは選べません")
  })

  it("accept=.png,.jpg に .exe をドロップしても受け付けない（拡張子の指定）", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: ".png,.jpg", onUpload })
    drop(zone, [makeFile("setup.exe", "application/x-msdownload")])
    expect(onUpload).not.toHaveBeenCalled()
    expect(listed()).toEqual([])
  })

  it("合うファイルは受け付ける（種類のまとめ・種類そのもの・拡張子は大文字小文字を区別しない）", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: "image/*, application/pdf , .DOCX", multiple: true, onUpload })
    const files = [
      makeFile("a.png", "image/png"),
      makeFile("b.pdf", "application/pdf"),
      makeFile("c.docx", ""),
      makeFile("D.Docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
    ]
    drop(zone, files)
    expect(alertText()).toBeNull()
    expect(onUpload).toHaveBeenCalledWith(files)
  })

  it("種類が空のファイル（OS が判別できない）は拡張子の指定とだけ比べる", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: "image/*", onUpload })
    drop(zone, [makeFile("photo.heic", "")])
    expect(onUpload).not.toHaveBeenCalled()
  })

  it("MIME の大文字小文字は区別しない", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: "Image/PNG", onUpload })
    drop(zone, [makeFile("a.png", "image/png")])
    expect(onUpload).toHaveBeenCalledTimes(1)
  })

  it("複数選択で 1 つでも合わなければ全体を受け付けない", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: "image/*", multiple: true, onUpload })
    drop(zone, [makeFile("a.png", "image/png"), makeFile("b.pdf", "application/pdf")])
    expect(onUpload).not.toHaveBeenCalled()
    expect(listed()).toEqual([])
  })

  it("種類の付加情報（;charset=...）は外して比べる", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: "text/plain", onUpload })
    drop(zone, [makeFile("a.txt", "text/plain;charset=utf-8")])
    expect(onUpload).toHaveBeenCalledTimes(1)
  })

  it("*/* はすべて受け付ける", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: "*/*", onUpload })
    drop(zone, [makeFile("setup.exe", "application/x-msdownload")])
    expect(onUpload).toHaveBeenCalledTimes(1)
  })

  it("ドットが複数の拡張子（.tar.gz）も末尾で比べる", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: ".tar.gz", onUpload })
    drop(zone, [makeFile("backup.tar.gz", "application/gzip")])
    expect(onUpload).toHaveBeenCalledTimes(1)
    drop(zone, [makeFile("backup.gz", "application/gzip")])
    expect(onUpload).toHaveBeenCalledTimes(1)
  })

  it("\".\" だけ・空白だけの指定は拡張子として扱わない", () => {
    const onUpload = vi.fn()
    const zone = mount({ accept: ".", onUpload })
    drop(zone, [makeFile("weird.", "")])
    expect(onUpload).toHaveBeenCalledTimes(1) // 絞らない扱い

    const onUpload2 = vi.fn()
    const zone2 = mount({ accept: " , ", onUpload: onUpload2 })
    drop(zone2, [makeFile("setup.exe", "application/x-msdownload")])
    expect(onUpload2).toHaveBeenCalledTimes(1)
  })

  it("accept が無ければ従来どおり何でも受け付ける", () => {
    const onUpload = vi.fn()
    const zone = mount({ onUpload })
    drop(zone, [makeFile("setup.exe", "application/x-msdownload")])
    expect(onUpload).toHaveBeenCalledTimes(1)
  })

  it("文言は invalidTypeLabel と KskLabels（en）で差し替えられる", () => {
    const zone = mount({ accept: "image/*", invalidTypeLabel: "画像だけ選べます" })
    drop(zone, [makeFile("a.pdf", "application/pdf")])
    expect(alertText()).toBe("画像だけ選べます")

    const zoneEn = mount({ accept: "image/*" }, (n) => <KskLabelsProvider locale="en">{n}</KskLabelsProvider>)
    drop(zoneEn, [makeFile("a.pdf", "application/pdf")])
    expect(alertText()).toBe("This file type isn't allowed")
  })
})

describe("FileUpload の accept（ダイアログ）", () => {
  it("ダイアログで選んだファイルはブラウザの絞り込みに任せ、部品では弾かない（種類が空の HEIC など）", () => {
    const onUpload = vi.fn()
    mount({ accept: "image/*", onUpload })
    const heic = makeFile("photo.heic", "")
    pick([heic])
    expect(alertText()).toBeNull()
    expect(onUpload).toHaveBeenCalledWith([heic])
  })
})

describe("FileUpload の単一選択の検査対象", () => {
  it("単一選択では使われない 2 つ目が maxSize を超えていても、1 つ目は受け付ける", () => {
    const onUpload = vi.fn()
    const small = makeFile("small.png", "image/png", 10)
    const zone = mount({ maxSize: 100, onUpload })
    drop(zone, [small, makeFile("big.png", "image/png", 500)])
    expect(alertText()).toBeNull()
    expect(onUpload).toHaveBeenCalledWith([small])
  })

  it("単一選択では使われない 2 つ目が accept に合わなくても、1 つ目は受け付ける", () => {
    const onUpload = vi.fn()
    const png = makeFile("a.png", "image/png")
    const zone = mount({ accept: "image/*", onUpload })
    drop(zone, [png, makeFile("b.pdf", "application/pdf")])
    expect(onUpload).toHaveBeenCalledWith([png])
  })
})

// ファイルを含まないドロップ（選択した文字・リンク・アドレスバーの URL）は dataTransfer.files が空になる（issue #1000）
describe("FileUpload のファイルを含まないドロップ", () => {
  it("単一選択: 選んだファイルがある状態で、ファイル無しのドロップをしても一覧は消えず onUpload も呼ばない", () => {
    const onUpload = vi.fn()
    const zone = mount({ onUpload })
    drop(zone, [makeFile("a.png", "image/png")])
    expect(listed()).toEqual(["a.png"])
    onUpload.mockClear()
    drop(zone, [])
    expect(listed()).toEqual(["a.png"])
    expect(onUpload).not.toHaveBeenCalled()
  })

  it("単一選択 + imageDimensions でも、ファイル無しのドロップで onUpload を呼ばない", () => {
    const onUpload = vi.fn()
    const zone = mount({ onUpload, imageDimensions: { minWidth: 1 } })
    drop(zone, [])
    expect(onUpload).not.toHaveBeenCalled()
    expect(listed()).toEqual([])
  })

  it("複数選択: ファイル無しのドロップで、同じ一覧の onUpload を呼び直さない", () => {
    const onUpload = vi.fn()
    const zone = mount({ onUpload, multiple: true })
    drop(zone, [makeFile("a.png", "image/png")])
    onUpload.mockClear()
    drop(zone, [])
    expect(listed()).toEqual(["a.png"])
    expect(onUpload).not.toHaveBeenCalled()
  })

  it("出ているエラーを、ファイル無しのドロップで消さない", () => {
    const zone = mount({ accept: "image/*" })
    drop(zone, [makeFile("contract.pdf", "application/pdf")])
    expect(alertText()).toBe("この種類のファイルは選べません")
    drop(zone, [])
    expect(alertText()).toBe("この種類のファイルは選べません")
  })

  it("ダイアログから 0 件が届いても、選んであったファイルを消さない", () => {
    const onUpload = vi.fn()
    mount({ onUpload })
    pick([makeFile("a.png", "image/png")])
    onUpload.mockClear()
    pick([])
    expect(listed()).toEqual(["a.png"])
    expect(onUpload).not.toHaveBeenCalled()
  })
})
