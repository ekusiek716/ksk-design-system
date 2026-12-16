import { afterEach, describe, expect, it } from "vitest"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import "@/index.css"

/**
 * 開くときの拡大（zoom-in-95）の起点が、中心ではなく「押した所（トリガー）」側になる。
 *
 * Radix は開く向きに応じた起点を `--radix-*-content-transform-origin` で渡す。部品が
 * `origin-(--radix-*-content-transform-origin)` を付けていないと、拡大はいつも中身の中心から始まり、
 * 押したボタンから出ているように見えない。
 *
 * side="bottom" で開くと、起点はトリガーに近い上辺（y ≈ 0）、side="top" では下辺（y ≈ 高さ）になる。
 * 中心のままなら y は高さの半分前後になるので、それと区別できる。
 */

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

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
  container.style.cssText = "position:absolute;left:100px;top:200px;width:200px"
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => root!.render(node))
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** transform-origin の y（px）を、中身の高さに対する割合で返す。0 = 上辺、1 = 下辺、0.5 = 中心 */
async function originY(selector: string) {
  await wait(150)
  const el = document.querySelector<HTMLElement>(selector)
  expect(el, `${selector} が開いていない`).not.toBeNull()
  const h = el!.getBoundingClientRect().height
  const y = parseFloat(getComputedStyle(el!).transformOrigin.split(" ")[1])
  expect(h).toBeGreaterThan(20)
  return y / h
}

describe("開く起点がトリガー側（Radix の transform-origin 変数）", () => {
  it("Popover: 下に開くと上辺から", async () => {
    mount(
      <Popover open>
        <PopoverTrigger>開く</PopoverTrigger>
        <PopoverContent side="bottom" align="start">本文</PopoverContent>
      </Popover>,
    )
    expect(await originY('[data-slot="popover-content"]')).toBeLessThan(0.15)
  })

  it("Popover: 上に開くと下辺から", async () => {
    mount(
      <Popover open>
        <PopoverTrigger>開く</PopoverTrigger>
        <PopoverContent side="top" align="start">本文</PopoverContent>
      </Popover>,
    )
    expect(await originY('[data-slot="popover-content"]')).toBeGreaterThan(0.85)
  })

  it("Select: 下に開くと上辺から", async () => {
    mount(
      <Select open>
        <SelectTrigger>
          <SelectValue placeholder="選ぶ" />
        </SelectTrigger>
        <SelectContent side="bottom">
          <SelectItem value="a">A</SelectItem>
          <SelectItem value="b">B</SelectItem>
          <SelectItem value="c">C</SelectItem>
        </SelectContent>
      </Select>,
    )
    expect(await originY('[data-slot="select-content"]')).toBeLessThan(0.15)
  })

  it("DropdownMenu: 下に開くと上辺から", async () => {
    mount(
      <DropdownMenu open>
        <DropdownMenuTrigger>メニュー</DropdownMenuTrigger>
        <DropdownMenuContent side="bottom">
          <DropdownMenuItem>A</DropdownMenuItem>
          <DropdownMenuItem>B</DropdownMenuItem>
          <DropdownMenuItem>C</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    )
    expect(await originY('[data-slot="dropdown-menu-content"]')).toBeLessThan(0.15)
  })

  it("Tooltip: 下に開くと上辺から", async () => {
    mount(
      <Tooltip open>
        <TooltipTrigger>ヒント</TooltipTrigger>
        <TooltipContent side="bottom">説明の文章がここに入ります。二行になるくらい長い説明の文章がここに入ります。</TooltipContent>
      </Tooltip>,
    )
    expect(await originY('[data-slot="tooltip-content"]')).toBeLessThan(0.2)
  })

  it("HoverCard: 下に開くと上辺から", async () => {
    mount(
      <HoverCard open>
        <HoverCardTrigger>カード</HoverCardTrigger>
        <HoverCardContent side="bottom">本文</HoverCardContent>
      </HoverCard>,
    )
    expect(await originY('[data-slot="hover-card-content"]')).toBeLessThan(0.15)
  })
})
