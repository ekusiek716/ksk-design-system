import { afterEach, describe, expect, it } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { Button } from "@/components/ui/button"
import { Chip } from "@/components/patterns/chip"
import { KebabMenu } from "@/components/patterns/admin/kebab-menu"
import { PillToggle } from "@/components/ui/pill-toggle"
import "@/index.css"

/**
 * 押せる範囲の共通クラス `ksk-tap-target` / `ksk-tap-target-y`（src/styles/tap-target.css）を実ブラウザで固定する。
 *
 * 見た目は小さいまま、透明な ::before で押せる範囲だけを 44px に広げる書き方は、以前は各部品が
 * `before:absolute before:top-1/2 … before:min-h-11 before:content-['']` を個別に書いていた。
 * 共通クラスへ寄せても「見た目も押せる範囲も変わらない」ことを、旧書き方（LEGACY_*）との前後比較で確かめる。
 *
 * 1. 前後比較: 旧書き方の ::before と、共通クラスの ::before の computed style が全部一致する。
 * 2. 押せる範囲: 見た目の端から 21px 外は host を押したことになり、23px 外は押したことにならない（縦横 / 縦のみ）。
 * 3. 利用側の className（`before:*` / `absolute`）は、詳細度や出現順に関係なく必ず共通クラスに勝つ
 *    （共通クラスを @layer components に置いている理由）。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

/** 共通クラスへ寄せる前の書き方（縦横とも 44px）。比較の基準としてだけ残す */
const LEGACY_BOTH =
  "relative before:absolute before:top-1/2 before:left-1/2 before:-translate-x-1/2 before:-translate-y-1/2 before:size-full before:min-h-11 before:min-w-11 before:content-['']"
/** 共通クラスへ寄せる前の書き方（縦だけ 44px） */
const LEGACY_Y =
  "relative before:absolute before:inset-x-0 before:top-1/2 before:-translate-y-1/2 before:min-h-11 before:content-['']"

/** ::before の見た目と位置を決める computed style の全部 */
const PSEUDO_PROPS = [
  "content",
  "position",
  "display",
  "top",
  "right",
  "bottom",
  "left",
  "width",
  "height",
  "minWidth",
  "minHeight",
  "translate",
  "boxSizing",
] as const

let root: Root | undefined
let container: HTMLDivElement | undefined

afterEach(() => {
  if (root) act(() => root!.unmount())
  container?.remove()
  root = undefined
  container = undefined
})

function mount(node: React.ReactNode) {
  container = document.createElement("div")
  // 他の要素に押せる範囲を遮られないよう離して置く（browser mode の既定 viewport は 414px 幅なので、画面内に収める）
  container.style.cssText = "position:fixed;left:40px;top:100px;display:flex;align-items:flex-start;gap:80px"
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(node))
  return container
}

function pseudo(el: Element) {
  const cs = getComputedStyle(el, "::before")
  return Object.fromEntries(PSEUDO_PROPS.map((p) => [p, cs[p]]))
}

/** 見た目の矩形の外側 `offset`px の点を押したとき、host を押したことになるか */
function hits(host: HTMLElement, side: "right" | "bottom", offset: number): boolean {
  const r = host.getBoundingClientRect()
  const x = side === "right" ? r.right + offset : r.left + r.width / 2
  const y = side === "bottom" ? r.bottom + offset : r.top + r.height / 2
  return document.elementFromPoint(x, y) === host
}

describe("前後比較: 旧書き方と共通クラスの ::before が一致する", () => {
  it("縦横とも 44px（ksk-tap-target）", () => {
    const c = mount(
      <>
        <button type="button" data-case="legacy" className={`block size-8 ${LEGACY_BOTH}`} />
        <button type="button" data-case="shared" className="block size-8 ksk-tap-target" />
      </>,
    )
    const legacy = c.querySelector<HTMLElement>("[data-case=legacy]")!
    const shared = c.querySelector<HTMLElement>("[data-case=shared]")!
    expect(pseudo(shared)).toEqual(pseudo(legacy))
    expect(getComputedStyle(shared).position).toBe(getComputedStyle(legacy).position)
    // 32px の見た目に対して、::before は 44×44px
    expect(pseudo(shared).minWidth).toBe("44px")
    expect(pseudo(shared).minHeight).toBe("44px")
    expect(shared.getBoundingClientRect().width).toBe(32)
  })

  it("縦だけ 44px（ksk-tap-target-y）", () => {
    const c = mount(
      <>
        <button type="button" data-case="legacy" className={`block h-7 w-20 ${LEGACY_Y}`} />
        <button type="button" data-case="shared" className="block h-7 w-20 ksk-tap-target-y" />
      </>,
    )
    const legacy = c.querySelector<HTMLElement>("[data-case=legacy]")!
    const shared = c.querySelector<HTMLElement>("[data-case=shared]")!
    expect(pseudo(shared)).toEqual(pseudo(legacy))
    expect(getComputedStyle(shared).position).toBe(getComputedStyle(legacy).position)
    expect(pseudo(shared).minHeight).toBe("44px")
    expect(pseudo(shared).left).toBe(pseudo(legacy).left)
    expect(shared.getBoundingClientRect().height).toBe(28)
  })
})

describe("押せる範囲", () => {
  it("ksk-tap-target: 32px の見た目から縦横とも 6px ずつ広がり、その外は押せない", () => {
    const c = mount(<button type="button" className="block size-8 ksk-tap-target" />)
    const host = c.querySelector<HTMLElement>("button")!
    expect(hits(host, "right", 5)).toBe(true) // 44px の範囲の内側（32 + 6px の外 1px 手前）
    expect(hits(host, "bottom", 5)).toBe(true)
    expect(hits(host, "right", 8)).toBe(false) // 範囲の外
    expect(hits(host, "bottom", 8)).toBe(false)
  })

  it("ksk-tap-target-y: 28px の見た目から縦だけ 8px ずつ広がり、横には広がらない", () => {
    const c = mount(<button type="button" className="block h-7 w-20 ksk-tap-target-y" />)
    const host = c.querySelector<HTMLElement>("button")!
    expect(hits(host, "bottom", 7)).toBe(true)
    expect(hits(host, "bottom", 10)).toBe(false)
    // 横は本体の幅のまま（擬似要素で広げると隣の押せる範囲と重なる）
    expect(hits(host, "right", 1)).toBe(false)
  })

  it("Button（xs / sm / icon-sm）は縦横 44px、見た目の寸法は変わらない", () => {
    const c = mount(
      <>
        <Button size="xs">小</Button>
        <Button size="sm">小</Button>
        <Button size="icon-sm" aria-label="閉じる" />
      </>,
    )
    for (const host of c.querySelectorAll<HTMLElement>("button")) {
      const r = host.getBoundingClientRect()
      const hit = pseudo(host)
      expect(hit.minWidth, host.outerHTML).toBe("44px")
      expect(hit.minHeight).toBe("44px")
      expect(Math.max(r.height, r.width)).toBeLessThan(44)
      // 見た目の端から 22px 外までのうち、44px 範囲の内側（高さの余り / 2 の手前）は host を押したことになる
      expect(hits(host, "bottom", (44 - r.height) / 2 - 1)).toBe(true)
      expect(hits(host, "bottom", (44 - r.height) / 2 + 3)).toBe(false)
    }
  })

  it("KebabMenu は 32px の見た目のまま、縦横 44px まで押せる", () => {
    const c = mount(<KebabMenu items={[{ label: "編集" }]} />)
    const host = c.querySelector<HTMLElement>('[data-slot="kebab-menu"]')!
    expect(host.getBoundingClientRect().width).toBe(32)
    expect(pseudo(host).minWidth).toBe("44px")
    expect(hits(host, "right", 5)).toBe(true)
    expect(hits(host, "right", 8)).toBe(false)
  })

  it("PillToggle の項目は縦 44px（トラック全高）まで押せ、見た目の高さは変えない", () => {
    const c = mount(
      <PillToggle
        aria-label="表示"
        value="a"
        onValueChange={() => {}}
        options={[
          { value: "a", label: "A" },
          { value: "b", label: "B" },
        ]}
      />,
    )
    const item = c.querySelector<HTMLElement>('[role="radio"], [role="tab"], button')!
    expect(pseudo(item).minHeight).toBe("44px")
    expect(item.getBoundingClientRect().height).toBeLessThan(44)
  })

  it("Chip は縦 44px（my- で場所も予約）、横は本体の min-w-11", () => {
    const c = mount(<Chip size="md">ラベル</Chip>)
    const host = c.querySelector<HTMLElement>("button, a, [role]")!
    expect(pseudo(host).minHeight).toBe("44px")
    expect(host.getBoundingClientRect().height).toBe(32)
    expect(hits(host, "bottom", 5)).toBe(true)
    expect(hits(host, "bottom", 8)).toBe(false)
  })
})

describe("利用側の className は共通クラスに必ず勝つ", () => {
  it("before:min-h-14 / before:min-w-14 で押せる範囲を広げられる", () => {
    const c = mount(<button type="button" className="block size-8 ksk-tap-target before:min-h-14 before:min-w-14" />)
    const hit = pseudo(c.querySelector("button")!)
    expect(hit.minHeight).toBe("56px")
    expect(hit.minWidth).toBe("56px")
  })

  it("before:hidden で押せる範囲の拡張を外せる", () => {
    const c = mount(<button type="button" className="block size-8 ksk-tap-target before:hidden" />)
    const host = c.querySelector<HTMLElement>("button")!
    expect(pseudo(host).display).toBe("none")
    expect(hits(host, "right", 5)).toBe(false)
  })

  it("absolute を渡すと host の position は absolute になり、拡張の基準としても保たれる", () => {
    const c = mount(<button type="button" className="size-8 absolute ksk-tap-target" />)
    const host = c.querySelector<HTMLElement>("button")!
    expect(getComputedStyle(host).position).toBe("absolute")
    expect(pseudo(host).minHeight).toBe("44px")
    expect(hits(host, "right", 5)).toBe(true)
  })
})
