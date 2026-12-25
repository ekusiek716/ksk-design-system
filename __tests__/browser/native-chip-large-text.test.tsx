import { afterEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"

/**
 * native の Chip（wrap なし）で文字を大きくしたとき、文字がチップの面からはみ出さないことを
 * 実ブラウザで測る（issue #1039）。
 *
 * これまでは wrap を付けない Chip の高さが 28 / 32 / 36 に固定で、文字だけが大きくなって面から上下に
 * はみ出し、行を折り返して並べる ChipSelector では下の行のチップに文字の下側が隠れていた
 * （ChipSelector・CollapsibleChipField には wrap を渡す口が無く、使う側では直せなかった）。
 * 今の高さを下限（minHeight）にして、文字が今の高さを超えるときだけ面を伸ばす。
 * 文字が今の高さに収まる倍率では、見た目・寸法・行の間は変えない。
 *
 * 倍率の再現は native-font-scale-wrap.test.tsx と同じ（resolveTypo の fontSize・lineHeight だけを倍率倍にする）。
 * 倍率は iOS の本文の段階: 1.118 = xLarge / 1.235 = xxLarge / 1.353 = xxxLarge / 1.647 = AX1 /
 * 1.941 = AX2 / 2.353 = AX3 / 3.118 ≒ AX5。
 * react-native は react-native-web に差し替えて描く（vitest.forced-colors.config.ts の alias）。
 */

const fontScale = vi.hoisted(() => ({ value: 1 }))
vi.mock("@/native/typography", async (importOriginal) => {
  const orig = await importOriginal<typeof import("@/native/typography")>()
  return {
    ...orig,
    resolveTypo: (variant: Parameters<typeof orig.resolveTypo>[0]) => {
      const style = orig.resolveTypo(variant)
      const k = fontScale.value
      return {
        ...style,
        fontSize: typeof style.fontSize === "number" ? style.fontSize * k : style.fontSize,
        lineHeight: typeof style.lineHeight === "number" ? style.lineHeight * k : style.lineHeight,
      }
    },
  }
})

import { Chip } from "@/native/components/Chip"
import { ChipSelector } from "@/native/components/ChipSelector"
import { ThemeProvider } from "@/native/theme/ThemeProvider"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: Root | undefined
let container: HTMLDivElement | undefined

function cleanup() {
  if (root) act(() => root!.unmount())
  root = undefined
  container?.remove()
  container = undefined
}

afterEach(() => {
  cleanup()
  fontScale.value = 1
})

function mount(node: React.ReactNode, width: number) {
  cleanup()
  container = document.createElement("div")
  container.style.cssText = `width:${width}px`
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(<ThemeProvider>{node}</ThemeProvider>))
}

/** 文字だけを持つ要素（react-native-web の Text） */
function textEl(text: string) {
  const el = Array.from(container!.querySelectorAll<HTMLElement>("*")).find(
    (n) => n.children.length === 0 && n.textContent === text,
  )
  if (!el) throw new Error(`text "${text}" not found`)
  return el
}

/** 文字を含むチップの面（role の付いた Pressable） */
function faceOf(text: string) {
  const face = textEl(text).closest<HTMLElement>('[role="radio"],[role="button"]')
  if (!face) throw new Error(`face of "${text}" not found`)
  return face
}

const box = (el: HTMLElement) => el.getBoundingClientRect()

/** 資格アプリのオンボーディングの時間帯の選択（ラジオボタンに替えて回避していた 5 択）と同じ文言 */
const TIME_OPTIONS = [
  { value: "morning", label: "朝（7時）" },
  { value: "lunch", label: "昼休み（12時）" },
  { value: "night", label: "夜（20時）" },
  { value: "bed", label: "寝る前（23時）" },
  { value: "none", label: "決めていない" },
]

function timeSelector() {
  return (
    <ChipSelector
      selectionMode="single"
      accessibilityLabel="勉強する時間帯"
      options={TIME_OPTIONS}
      values={["lunch"]}
      onChange={() => {}}
    />
  )
}

describe("native Chip: 文字を大きくしても面からはみ出さない（#1039）", () => {
  it.each([1.941, 2.353, 3.118])("倍率 %s: ChipSelector の各チップの文字が面の中に収まり、下の行のチップに隠れない", (k) => {
    fontScale.value = k
    mount(timeSelector(), 343)
    const faces = TIME_OPTIONS.map((o) => ({ label: o.label, face: box(faceOf(o.label)), text: box(textEl(o.label)) }))
    for (const { face, text } of faces) {
      expect(text.top).toBeGreaterThanOrEqual(face.top - 0.5)
      expect(text.bottom).toBeLessThanOrEqual(face.bottom + 0.5)
    }
    // 折り返した後の行は、前の行の文字の下端より下から始まる（文字の下側が下の行の面に隠れない）
    const rows = [...new Set(faces.map((f) => Math.round(f.face.top)))].sort((a, b) => a - b)
    expect(rows.length).toBeGreaterThan(1)
    for (let i = 1; i < rows.length; i++) {
      const prevTextBottom = Math.max(...faces.filter((f) => Math.round(f.face.top) === rows[i - 1]).map((f) => f.text.bottom))
      expect(rows[i]).toBeGreaterThanOrEqual(prevTextBottom - 0.5)
    }
  })

  it.each([1.941, 3.118])("倍率 %s: removable の × も本体と同じ高さに伸びる", (k) => {
    fontScale.value = k
    mount(<Chip removable onRemove={() => {}}>タグ</Chip>, 343)
    const body = box(faceOf("タグ"))
    const remove = box(container!.querySelector<HTMLElement>('[aria-label="削除: タグ"]')!)
    expect(box(textEl("タグ")).bottom).toBeLessThanOrEqual(body.bottom + 0.5)
    expect(remove.height).toBeCloseTo(body.height, 0)
  })
})

describe("native Chip: 文字が今の高さに収まる倍率では寸法を変えない（#1039 の回帰ガード）", () => {
  const HEIGHTS = { sm: 28, md: 32, lg: 36 } as const

  it.each([1, 1.118, 1.235, 1.353])("倍率 %s: 高さは sm 28 / md 32 / lg 36（塗り・枠・選択中・removable・件数）", (k) => {
    fontScale.value = k
    for (const size of ["sm", "md", "lg"] as const) {
      mount(
        <>
          <Chip size={size}>塗り</Chip>
          <Chip size={size} variant="outline">枠</Chip>
          <Chip size={size} selected>選択中</Chip>
          <Chip size={size} removable onRemove={() => {}}>削除できる</Chip>
          <Chip size={size} selected count={12}>件数</Chip>
        </>,
        343,
      )
      for (const label of ["塗り", "枠", "選択中", "削除できる", "件数"]) {
        expect(box(faceOf(label)).height).toBeCloseTo(HEIGHTS[size], 1)
      }
      expect(box(container!.querySelector<HTMLElement>('[aria-label="削除: 削除できる"]')!).height).toBeCloseTo(HEIGHTS[size], 1)
    }
  })

  it("倍率 1.647（AX1）: md 32 / lg 36 は変わらない（文字が収まるため）", () => {
    fontScale.value = 1.647
    for (const size of ["md", "lg"] as const) {
      mount(<Chip size={size} variant="outline">枠</Chip>, 343)
      expect(box(faceOf("枠")).height).toBeCloseTo(HEIGHTS[size], 1)
    }
  })

  it("倍率 1: ChipSelector の行の間・並び方は変わらない（チップ 32・行の間 8）", () => {
    mount(timeSelector(), 343)
    const tops = TIME_OPTIONS.map((o) => Math.round(box(faceOf(o.label)).top))
    const rows = [...new Set(tops)].sort((a, b) => a - b)
    for (const o of TIME_OPTIONS) expect(box(faceOf(o.label)).height).toBeCloseTo(32, 1)
    for (let i = 1; i < rows.length; i++) expect(rows[i] - rows[i - 1]).toBe(40)
  })
})
