import { afterEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { View } from "react-native"

/**
 * native で文字を大きくしたとき（iOS のアクセシビリティの大きい文字・Android のフォントサイズ）に、
 * ActionTile の説明が meta に潰されないこと・SettingsListRow の見出しが「…」で切れないことを
 * 実ブラウザで測る（issue #1019）。
 *
 * 文字の倍率（RN の fontScale）は、`resolveTypo` が返す fontSize と lineHeight だけを倍率倍にして
 * 再現する（iOS・Android の RN は Text の文字と行の高さだけを倍率倍にし、余白・枠・gap は変えない）。
 * 倍率は iOS の本文（17pt）の段階: 1.118 = xLarge / 1.235 = xxLarge / 1.353 = xxxLarge /
 * 1.647 = AX1 / 1.941 = AX2 / 2.353 = AX3。
 *
 * react-native は react-native-web に差し替えて描く（vitest.forced-colors.config.ts の alias）。
 * ブラウザと実機（Yoga）では文字の幅が数 px ずれうるので、ここで固定するのは「折り返す・重ならない・
 * 潰れない」という形と、1 行に収まるときの高さ。実機での確認は contracts/native-device-verification.json
 * の font-scale が担う。`resolveTypo` を通さない Text には倍率が掛からない点にも注意。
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

import { ActionTile } from "@/native/components/QuickActionGrid"
import { SettingsListRow, SettingsSection } from "@/native/components/SettingsSection"
import { Button } from "@/native/components/Button"
import { Switch } from "@/native/components/Switch"
import { ThemeProvider } from "@/native/theme/ThemeProvider"
import { resolveTypo } from "@/native/typography"
import { scales } from "@/tokens/native"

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

function byTestId(id: string) {
  const el = container!.querySelector<HTMLElement>(`[data-testid="${id}"]`)
  if (!el) throw new Error(`${id} not found`)
  return el
}

const box = (el: HTMLElement) => el.getBoundingClientRect()

/** ActionTile の中身の右端までの距離（横の余白 + 枠 1） */
const TILE_INSET = scales.spacing.scale[3] + 1

/** 全文が見えている: 省略の設定が無く、横にも縦にもはみ出していない */
function expectFullyVisible(el: HTMLElement) {
  const cs = getComputedStyle(el)
  expect(cs.textOverflow).not.toBe("ellipsis")
  expect(cs.whiteSpace).not.toBe("nowrap")
  expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth + 1)
  expect(el.scrollHeight).toBeLessThanOrEqual(el.clientHeight + 1)
}

const SCALES = [1, 1.118, 1.235, 1.353, 1.647, 1.941, 2.353]

// ---------------------------------------------------------------------------
// ActionTile: 説明と meta
// ---------------------------------------------------------------------------

/**
 * 資格アプリの「用語トレーニング」（exam-kit TrainingHubScreen）の 3 枚と同じ文言。
 * 画面の横の余白は 20 なので、iPhone SE（幅 375）でタイルの幅は 335。
 */
const TRAINING_TILES = [
  { id: "flash", label: "フラッシュカード", description: "めくって覚える", meta: "12回プレイ・覚えた 345語" },
  { id: "match", label: "用語マッチング", description: "用語と説明をペアで消す", meta: "8回プレイ・ベスト お手つき 3回" },
  { id: "swipe", label: "○×スワイプ", description: "この説明、正しい？", meta: "5回プレイ・ベスト 18問" },
  { id: "fresh", label: "用語マッチング", description: "用語と説明をペアで消す", meta: "0回プレイ・ベスト 未記録" },
] as const
const TILE_WIDTH = 335
const icon = <View style={{ width: 22, height: 22 }} />

function trainingTile(t: (typeof TRAINING_TILES)[number], withMeta = true) {
  return (
    <View>
      <ActionTile
        testID={t.id}
        icon={icon}
        label={t.label}
        description={t.description}
        meta={withMeta ? t.meta : undefined}
      />
    </View>
  )
}

describe("ActionTile: 文字を大きくしても、説明が meta に潰されない（#1019）", () => {
  for (const t of TRAINING_TILES) {
    it.each(SCALES)(`${t.id}（meta「${t.meta}」）倍率 %s: 説明は meta が無いときと同じ行数で、meta は全文がタイルの中に見える`, (scale) => {
      fontScale.value = scale
      // 基準: meta の無い同じタイルでの説明の高さ（= 行の幅いっぱいに使ったときの行数）
      mount(trainingTile(t, false), TILE_WIDTH)
      const alone = Math.round(box(textEl(t.description)).height)

      mount(trainingTile(t), TILE_WIDTH)
      const tile = box(byTestId(t.id))
      const desc = textEl(t.description)
      const meta = textEl(t.meta)
      expectFullyVisible(desc)
      expectFullyVisible(meta)
      // 以前は meta が行の幅を取り、説明が縦に細く潰れて行数が増えた（倍率 1.647 で 1 文字ずつ）
      expect(Math.round(box(desc).height)).toBe(alone)
      const d = box(desc)
      const m = box(meta)
      // meta は説明と重ならない（同じ行なら右、次の行なら下）
      expect(m.left >= d.right - 1 || m.top >= d.bottom - 1).toBe(true)
      // meta はタイルの枠の中（右端は横の余白 + 枠の内側）
      expect(m.right).toBeLessThanOrEqual(tile.right - TILE_INSET + 1)
      expect(m.bottom).toBeLessThanOrEqual(tile.bottom)
    })
  }

  it("標準の文字で 1 行に並ぶ説明と meta（フラッシュカード・○×スワイプ）は、同じ行のまま・高さ 96 のまま", () => {
    for (const t of [TRAINING_TILES[0], TRAINING_TILES[2]]) {
      mount(trainingTile(t), TILE_WIDTH)
      const d = box(textEl(t.description))
      const m = box(textEl(t.meta))
      expect(Math.round(d.height)).toBe(resolveTypo("body.sm").lineHeight)
      // 下端をそろえて同じ行に並ぶ（alignItems: flex-end）
      expect(Math.abs(d.bottom - m.bottom)).toBeLessThanOrEqual(1)
      expect(m.left).toBeGreaterThanOrEqual(d.right - 1)
      // meta は右端に寄る
      expect(Math.abs(m.right - (box(byTestId(t.id)).right - TILE_INSET))).toBeLessThanOrEqual(1)
      expect(Math.round(box(byTestId(t.id)).height)).toBe(96)
    }
  })

  it("標準の文字で 1 行に並ばない組み合わせ（用語マッチング）は、meta を次の行の右端へ送り、説明を 1 行で見せる", () => {
    const t = TRAINING_TILES[1]
    mount(trainingTile(t), TILE_WIDTH)
    const d = box(textEl(t.description))
    const m = box(textEl(t.meta))
    expect(Math.round(d.height)).toBe(resolveTypo("body.sm").lineHeight)
    expect(m.top).toBeGreaterThanOrEqual(d.bottom - 1)
    expect(Math.abs(m.right - (box(byTestId(t.id)).right - TILE_INSET))).toBeLessThanOrEqual(1)
  })

  it("説明だけ（meta なし）のタイルは、従来どおり説明が行の幅いっぱい・高さ 96", () => {
    mount(trainingTile(TRAINING_TILES[0], false), TILE_WIDTH)
    const tile = box(byTestId("flash"))
    expect(Math.round(box(textEl("めくって覚える")).height)).toBe(resolveTypo("body.sm").lineHeight)
    expect(Math.round(tile.height)).toBe(96)
  })

  it("ReactNode の説明も、meta と 1 行に並ばないときは meta を次の行へ送る（重ならない・はみ出さない）", () => {
    fontScale.value = 1.647
    const meta = "8回プレイ・ベスト お手つき 3回"
    mount(
      <View>
        <ActionTile
          testID="t"
          label="用語マッチング"
          description={<View testID="custom-desc" style={{ width: 160, height: 20 }} />}
          meta={meta}
        />
      </View>,
      TILE_WIDTH,
    )
    const d = box(byTestId("custom-desc"))
    const m = box(textEl(meta))
    expect(m.top).toBeGreaterThanOrEqual(d.bottom - 1)
    expect(m.right).toBeLessThanOrEqual(box(byTestId("t")).right - TILE_INSET + 1)
  })

  it("meta だけのタイルは、従来どおり右端に寄る", () => {
    mount(
      <View>
        <ActionTile testID="t" label="フラッシュカード" meta="12回プレイ" />
      </View>,
      TILE_WIDTH,
    )
    expect(Math.abs(box(textEl("12回プレイ")).right - (box(byTestId("t")).right - TILE_INSET))).toBeLessThanOrEqual(1)
    expect(Math.round(box(byTestId("t")).height)).toBe(96)
  })
})

// ---------------------------------------------------------------------------
// SettingsListRow: 文字列の見出し
// ---------------------------------------------------------------------------

/** 留守わん PawCam の見守り端末の一覧（family-devices）と同じ形。幅 343 = 画面 375 − 余白 16 × 2 */
const ROW_WIDTH = 343
function familyRow(title: string) {
  return (
    <View>
      <SettingsSection title="連携中の見守り端末" variant="card">
        <SettingsListRow
          title={title}
          description="2026/12/1 に追加・最後の接続 2026/12/24"
          rightSlot={<Button variant="tertiary">解除</Button>}
        />
      </SettingsSection>
    </View>
  )
}

describe("SettingsListRow: 文字を大きくしても、文字列の見出しを「…」で省略しない（#1019）", () => {
  it.each(SCALES)("見守り端末の行 倍率 %s: 見出しの全文が見え、説明は見出しの下・「解除」は行の中", (scale) => {
    fontScale.value = scale
    const title = "見守り端末 1（アプリ）"
    mount(familyRow(title), ROW_WIDTH)
    const t = textEl(title)
    expectFullyVisible(t)
    expect(box(textEl("2026/12/1 に追加・最後の接続 2026/12/24")).top).toBeGreaterThanOrEqual(box(t).bottom - 1)
    expect(box(textEl("解除")).right).toBeLessThanOrEqual(ROW_WIDTH)
  })

  it("標準の文字でも行に入りきらない見出しは、省略せず折り返す", () => {
    const title = "見守り端末 12（Android タブレット・リビング）"
    mount(familyRow(title), ROW_WIDTH)
    const t = textEl(title)
    expectFullyVisible(t)
    expect(Math.round(box(t).height)).toBeGreaterThanOrEqual((resolveTypo("label.md").lineHeight as number) * 2)
  })

  describe("1 行に収まる見出しは、見え方と高さを変えない（修正前の main で測った値）", () => {
    it("見出しだけ: 高さ 56（下限）", () => {
      mount(<View><SettingsListRow title="電源" /></View>, ROW_WIDTH)
      expect(Math.round(box(textEl("電源")).height)).toBe(resolveTypo("label.md").lineHeight)
      expect(Math.round(box(container!.firstElementChild!.firstElementChild as HTMLElement).height)).toBe(56)
    })

    it("見出し + 説明: 高さ 69", () => {
      mount(<View><SettingsListRow title="最終入力" description="12:34:56" /></View>, ROW_WIDTH)
      expect(Math.round(box(textEl("最終入力")).height)).toBe(resolveTypo("label.md").lineHeight)
      expect(Math.round(box(container!.firstElementChild!.firstElementChild as HTMLElement).height)).toBe(69)
    })

    it("見出し + Switch: 高さ 56", () => {
      mount(
        <View>
          <SettingsListRow title="音検知" rightSlot={<Switch value onValueChange={() => {}} />} />
        </View>,
        ROW_WIDTH,
      )
      expect(Math.round(box(textEl("音検知")).height)).toBe(resolveTypo("label.md").lineHeight)
      expect(Math.round(box(container!.firstElementChild!.firstElementChild as HTMLElement).height)).toBe(56)
    })

    it("見守り端末の行（カードの中）: 高さ 125", () => {
      mount(familyRow("見守り端末 2（ブラウザ）"), ROW_WIDTH)
      expect(Math.round(box(textEl("見守り端末 2（ブラウザ）")).height)).toBe(resolveTypo("label.md").lineHeight)
      expect(Math.round(box(container!.firstElementChild!.firstElementChild as HTMLElement).height)).toBe(125)
    })
  })
})
