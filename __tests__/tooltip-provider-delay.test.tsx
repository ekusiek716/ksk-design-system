/**
 * @vitest-environment jsdom
 *
 * Tooltip が外側の TooltipProvider の設定（delayDuration 等）を無視しない
 *
 * Tooltip は単体でも動くよう、自前で TooltipProvider（delayDuration=0）を
 * 挟んでいる。以前は外側に TooltipProvider があっても常に挟んでいたため、
 * 内側の Provider が外側を上書きし、消費側が
 * `<TooltipProvider delayDuration={200}>` で指定した表示の遅延が効かず、
 * ホバーした瞬間に出ていた（pawly の filter-bar が該当）。
 * Provider 間で共有される「続けてホバーしたら遅延なしで出す」挙動
 * （skipDelayDuration）も、Tooltip ごとに別の Provider になるため効かなかった
 * （jsdom では pointerleave の判定が矩形 0 で落ちるため、こちらはテストしない）。
 *
 * ここで固定すること:
 *   1. 外側の TooltipProvider の delayDuration が効く
 *   2. Provider が無い単体の Tooltip は、従来どおり遅延なしで出る
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent } from "@testing-library/dom"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../src/components/ui/tooltip"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.useFakeTimers()
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
})

function SampleTooltip({ label }: { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger>{`trigger-${label}`}</TooltipTrigger>
      <TooltipContent>{`content-${label}`}</TooltipContent>
    </Tooltip>
  )
}

function hover(trigger: HTMLElement) {
  act(() => {
    fireEvent.pointerMove(trigger, { pointerType: "mouse" })
  })
}

function trigger(label: string) {
  const el = Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === `trigger-${label}`,
  )
  if (!el) throw new Error(`trigger-${label} not found`)
  return el as HTMLElement
}

function isOpen(label: string) {
  return trigger(label).getAttribute("data-state")?.includes("open") === true
}

describe("Tooltip と外側の TooltipProvider", () => {
  it("外側の TooltipProvider の delayDuration が効く（遅延の前は出ない）", () => {
    act(() => {
      root.render(
        <TooltipProvider delayDuration={200}>
          <SampleTooltip label="a" />
        </TooltipProvider>,
      )
    })
    hover(trigger("a"))
    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(isOpen("a")).toBe(false)
    act(() => {
      vi.advanceTimersByTime(150)
    })
    expect(isOpen("a")).toBe(true)
  })

  it("外側に Provider があっても、Tooltip の delayDuration の指定が優先される", () => {
    act(() => {
      root.render(
        <TooltipProvider delayDuration={200}>
          <Tooltip delayDuration={50}>
            <TooltipTrigger>trigger-p</TooltipTrigger>
            <TooltipContent>content-p</TooltipContent>
          </Tooltip>
        </TooltipProvider>,
      )
    })
    hover(trigger("p"))
    act(() => {
      vi.advanceTimersByTime(20)
    })
    expect(isOpen("p")).toBe(false)
    act(() => {
      vi.advanceTimersByTime(40)
    })
    expect(isOpen("p")).toBe(true)
  })

  it("Provider が無い単体の Tooltip は、従来どおり遅延なしで出る", () => {
    act(() => {
      root.render(<SampleTooltip label="solo" />)
    })
    hover(trigger("solo"))
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(isOpen("solo")).toBe(true)
  })
})
