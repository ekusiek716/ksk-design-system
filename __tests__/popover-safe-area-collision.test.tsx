// @vitest-environment jsdom
import { describe, expect, it } from "vitest"
import * as React from "react"
import { mount } from "./helpers"
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover"
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { readSafeAreaInsets } from "@/lib/safe-area-insets"

/**
 * #1077: PopoverContent / DropdownMenuContent は Portal の直下に SafeAreaCollision を挟み、開くたびに
 * 安全域を測って Radix の collisionPadding に渡す。挟んだ後も consumer の ref が中身の要素を指すこと
 * （Portal の Slot が consumer の ref と Portal の ref を合成して渡す）と、
 * jsdom（env() を解釈しない）では安全域が 0 になることを固定する。
 * 位置・高さの実測は __tests__/browser/popover-viewport-fit.test.tsx。
 */
describe("SafeAreaCollision を挟んだ吹き出し", () => {
  it("PopoverContent の ref は中身の要素（data-slot=popover-content）を指す", () => {
    const ref = React.createRef<HTMLDivElement>()
    mount(
      <Popover open>
        <PopoverTrigger>開く</PopoverTrigger>
        <PopoverContent ref={ref}>中身</PopoverContent>
      </Popover>
    )
    expect(ref.current).not.toBeNull()
    expect(ref.current!.getAttribute("data-slot")).toBe("popover-content")
  })

  it("PopoverContent のコールバック ref も付け外しされる", () => {
    const calls: Array<HTMLElement | null> = []
    const view = mount(
      <Popover open>
        <PopoverTrigger>開く</PopoverTrigger>
        <PopoverContent ref={(node) => { calls.push(node) }}>中身</PopoverContent>
      </Popover>
    )
    expect(calls.at(-1)?.getAttribute("data-slot")).toBe("popover-content")
    view.unmount()
    expect(calls.at(-1)).toBeNull()
  })

  it("DropdownMenuContent の ref は中身の要素（data-slot=dropdown-menu-content）を指す", () => {
    const ref = React.createRef<HTMLDivElement>()
    mount(
      <DropdownMenu open>
        <DropdownMenuTrigger>メニュー</DropdownMenuTrigger>
        <DropdownMenuContent ref={ref}>
          <DropdownMenuItem>項目</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
    expect(ref.current).not.toBeNull()
    expect(ref.current!.getAttribute("data-slot")).toBe("dropdown-menu-content")
  })

  it("env() を解釈しない環境では安全域は 0（従来の collisionPadding 既定と同じ）", () => {
    expect(readSafeAreaInsets()).toEqual({ top: 0, right: 0, bottom: 0, left: 0 })
  })

  it("測るための見えない要素は残さない", () => {
    const before = document.body.childElementCount
    readSafeAreaInsets()
    expect(document.body.childElementCount).toBe(before)
  })
})
