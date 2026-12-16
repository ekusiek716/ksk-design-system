/**
 * @vitest-environment jsdom
 *
 * Chip を × で消した後のフォーカス。消えた × にフォーカスがあると body へ落ちて現在地を失うので、
 * 次の Chip → 前の Chip → 親が指定した場所（入力欄など）へ移す。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Chip, type ChipProps } from "../src/components/patterns/chip"
import { ChipSelector } from "../src/components/patterns/chip-selector"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLElement
let root: Root

beforeEach(() => {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.useRealTimers()
})

type Item = { id: string; disabled?: boolean }

/** 消した Chip を state から外す、ごく普通の使い方 */
function Tags({
  initial,
  chipProps,
  wrap,
  onRemoveHook,
  removeDelay,
}: {
  initial: Item[]
  chipProps?: Partial<ChipProps>
  wrap?: "li"
  onRemoveHook?: (id: string) => void
  /** 指定すると、onRemove の後この ms 待ってから state から外す（非同期の削除） */
  removeDelay?: number
}) {
  const [items, setItems] = React.useState(initial)
  const input = React.useRef<HTMLInputElement>(null)
  const remove = (id: string) => {
    onRemoveHook?.(id)
    const apply = () => setItems((cur) => cur.filter((x) => x.id !== id))
    if (removeDelay == null) apply()
    else setTimeout(() => act(apply), removeDelay)
  }
  const chips = items.map((item) => {
    const chip = (
      <Chip
        key={item.id}
        removable
        disabled={item.disabled}
        onRemove={() => remove(item.id)}
        removeFocusFallback={input}
        {...chipProps}
      >
        {item.id}
      </Chip>
    )
    return wrap === "li" ? <li key={item.id}>{chip}</li> : chip
  })
  return (
    <div>
      {wrap === "li" ? <ul>{chips}</ul> : <div data-testid="list">{chips}</div>}
      <input ref={input} aria-label="タグを追加" />
    </div>
  )
}

const mount = (ui: React.ReactElement) => act(() => root.render(ui))
const flush = () => act(async () => { await Promise.resolve() })

const removeButton = (id: string) =>
  Array.from(container.querySelectorAll<HTMLElement>('[data-slot="chip-remove"]')).find(
    (b) => b.getAttribute("aria-label")?.includes(id),
  )!
const body = (id: string) =>
  Array.from(container.querySelectorAll<HTMLElement>('[data-slot="chip"] button, button[data-slot="chip"]')).find(
    (b) => b.getAttribute("data-slot") !== "chip-remove" && b.textContent === id,
  )!
const input = () => container.querySelector<HTMLInputElement>("input")!

/** キーボードで × にフォーカスを置いて押す（Enter / Space のクリック） */
async function pressRemoveViaKeyboard(id: string) {
  const button = removeButton(id)
  act(() => button.focus())
  expect(document.activeElement).toBe(button)
  act(() => button.click())
  await flush()
}

describe("× で消した Chip の後のフォーカス", () => {
  it("真ん中の Chip を消すと、次の Chip の本体へ移る", async () => {
    mount(<Tags initial={[{ id: "a" }, { id: "b" }, { id: "c" }]} />)
    await pressRemoveViaKeyboard("b")
    expect(container.textContent).not.toContain("b")
    expect(document.activeElement).toBe(body("c"))
  })

  it("先頭の Chip を消すと、次（2 番目）へ移る", async () => {
    mount(<Tags initial={[{ id: "a" }, { id: "b" }]} />)
    await pressRemoveViaKeyboard("a")
    expect(document.activeElement).toBe(body("b"))
  })

  it("最後の Chip を消すと、前の Chip へ移る", async () => {
    mount(<Tags initial={[{ id: "a" }, { id: "b" }, { id: "c" }]} />)
    await pressRemoveViaKeyboard("c")
    expect(document.activeElement).toBe(body("b"))
  })

  it("最後の 1 個を消すと、親が指定した場所（ref の入力欄）へ移る", async () => {
    mount(<Tags initial={[{ id: "a" }]} />)
    await pressRemoveViaKeyboard("a")
    expect(container.querySelector('[data-slot="chip"]')).toBeNull()
    expect(document.activeElement).toBe(input())
  })

  it("fallback は要素を返す関数でもよい（消えた後に評価する）", async () => {
    const target = vi.fn(() => container.querySelector<HTMLElement>("input"))
    mount(<Tags initial={[{ id: "a" }]} chipProps={{ removeFocusFallback: target }} />)
    expect(target).not.toHaveBeenCalled()
    await pressRemoveViaKeyboard("a")
    expect(target).toHaveBeenCalled()
    expect(document.activeElement).toBe(input())
  })

  it("fallback が無く、移す先も無いときは何もしない（例外にならない）", async () => {
    mount(<Tags initial={[{ id: "a" }]} chipProps={{ removeFocusFallback: undefined }} />)
    await pressRemoveViaKeyboard("a")
    expect(document.activeElement).toBe(document.body)
  })

  it("無効（disabled・売り切れ）の Chip は飛ばして、その先の Chip へ移る", async () => {
    mount(<Tags initial={[{ id: "a" }, { id: "b", disabled: true }, { id: "c" }]} />)
    await pressRemoveViaKeyboard("a")
    expect(document.activeElement).toBe(body("c"))
  })

  it("次が無効で前も無いときは、無効の Chip へ移さず fallback へ移る", async () => {
    mount(<Tags initial={[{ id: "a" }, { id: "b", disabled: true }]} />)
    await pressRemoveViaKeyboard("a")
    expect(document.activeElement).toBe(input())
  })

  it("href の Chip（<a>）へも移れる", async () => {
    function Links() {
      const [ids, setIds] = React.useState(["a", "b"])
      return (
        <div>
          {ids.map((id) => (
            <Chip key={id} removable href={`/${id}`} onRemove={() => setIds((cur) => cur.filter((x) => x !== id))}>
              {id}
            </Chip>
          ))}
        </div>
      )
    }
    mount(<Links />)
    await pressRemoveViaKeyboard("a")
    expect(document.activeElement?.tagName).toBe("A")
    expect(document.activeElement?.textContent).toBe("b")
  })

  it("<ul><li> で 1 個ずつ包んだ並びでも、次・前の Chip を探せる", async () => {
    mount(<Tags wrap="li" initial={[{ id: "a" }, { id: "b" }, { id: "c" }]} />)
    await pressRemoveViaKeyboard("b")
    expect(document.activeElement).toBe(body("c"))
    await pressRemoveViaKeyboard("c")
    expect(document.activeElement).toBe(body("a"))
  })

  it("関係のない遠くの Chip へは移さない（親の外は探さない）", async () => {
    mount(
      <div>
        <section><Chip>別のグループ</Chip></section>
        <section><Tags initial={[{ id: "a" }]} /></section>
      </div>,
    )
    await pressRemoveViaKeyboard("a")
    expect(document.activeElement).toBe(input())
  })
})

describe("フォーカスできない候補（hidden・display:none の Chip）", () => {
  it("次の Chip が表示されていなければ、フォーカスが実際に乗る次の候補（その先の Chip）へ移す", async () => {
    mount(<Tags initial={[{ id: "a" }, { id: "b" }, { id: "c" }]} />)
    // b は表示されていない想定（フォーカスしても移らない）。jsdom は描画を持たないので focus を無効化して再現する
    body("b").focus = () => {}
    await pressRemoveViaKeyboard("a")
    expect(document.activeElement).toBe(body("c"))
  })

  it("すべての Chip がフォーカスできないときは、親が指定した場所へ移す", async () => {
    mount(<Tags initial={[{ id: "a" }, { id: "b" }]} />)
    body("b").focus = () => {}
    await pressRemoveViaKeyboard("a")
    expect(document.activeElement).toBe(input())
  })
})

describe("iframe の中に描いた Chip", () => {
  it("iframe の document の body へ落ちたフォーカスも「失われた」と判定して次の Chip へ移す", async () => {
    const frame = document.createElement("iframe")
    document.body.appendChild(frame)
    const frameDoc = frame.contentDocument!
    const host = frameDoc.createElement("div")
    frameDoc.body.appendChild(host)
    const frameRoot = createRoot(host)
    function Tags2() {
      const [ids, setIds] = React.useState(["a", "b"])
      return (
        <div>
          {ids.map((id) => (
            <Chip key={id} removable onRemove={() => setIds((cur) => cur.filter((x) => x !== id))}>
              {id}
            </Chip>
          ))}
        </div>
      )
    }
    act(() => frameRoot.render(<Tags2 />))
    const button = host.querySelector<HTMLElement>('[data-slot="chip-remove"]')!
    act(() => button.focus())
    expect(frameDoc.activeElement).toBe(button)
    act(() => button.click())
    await flush()
    const next = Array.from(host.querySelectorAll<HTMLElement>('[data-slot="chip"] button')).find(
      (b) => b.getAttribute("data-slot") !== "chip-remove" && b.textContent === "b",
    )!
    expect(frameDoc.activeElement).toBe(next)
    act(() => frameRoot.unmount())
    frame.remove()
  })
})

describe("触らない場合", () => {
  it("消費側が onRemove の中で自分でフォーカスを移したら、そのまま", async () => {
    mount(
      <Tags
        initial={[{ id: "a" }, { id: "b" }]}
        onRemoveHook={() => input().focus()}
      />,
    )
    await pressRemoveViaKeyboard("a")
    expect(document.activeElement).toBe(input())
  })

  it("× にフォーカスが無いとき（マウスで押したが × に乗らなかった等）は移さない", async () => {
    mount(<Tags initial={[{ id: "a" }, { id: "b" }]} />)
    act(() => removeButton("a").click())
    await flush()
    expect(container.textContent).not.toContain("a")
    expect(document.activeElement).toBe(document.body)
  })

  it("消費側が消さなかったら、フォーカスは × に残る", async () => {
    mount(
      <div>
        <Chip removable onRemove={() => {}}>a</Chip>
        <Chip>b</Chip>
      </div>,
    )
    const button = removeButton("a")
    act(() => button.focus())
    act(() => button.click())
    await flush()
    expect(document.activeElement).toBe(button)
  })
})

describe("非同期で消すとき", () => {
  it("消える（DOM から外れる）まで待ってから、次の Chip へ移す", async () => {
    vi.useFakeTimers()
    mount(<Tags initial={[{ id: "a" }, { id: "b" }]} removeDelay={50} />)
    const button = removeButton("a")
    act(() => button.focus())
    act(() => button.click())
    await act(async () => { await Promise.resolve() })
    // まだ消えていない: フォーカスは × のまま
    expect(document.activeElement).toBe(button)
    await act(async () => { await vi.advanceTimersByTimeAsync(60) })
    await act(async () => { await Promise.resolve() })
    expect(container.textContent).not.toContain("a")
    expect(document.activeElement).toBe(body("b"))
  })

  it("待っている間に利用者が別の所へ移したら、その後は触らない", async () => {
    vi.useFakeTimers()
    mount(<Tags initial={[{ id: "a" }, { id: "b" }]} removeDelay={50} />)
    const button = removeButton("a")
    act(() => button.focus())
    act(() => button.click())
    await act(async () => { await Promise.resolve() })
    act(() => input().focus())
    await act(async () => { await vi.advanceTimersByTimeAsync(60) })
    expect(document.activeElement).toBe(input())
  })
})

describe("Chip が残って × だけ消えるとき（ChipSelector の複数選択）", () => {
  it("同じ Chip の本体にフォーカスが残る（ChipSelector 自身の復帰と競合しない）", async () => {
    function Selector() {
      const [value, setValue] = React.useState<string[]>(["work", "family"])
      return (
        <ChipSelector
          aria-label="タグ"
          options={[
            { label: "仕事", value: "work" },
            { label: "家族", value: "family" },
            { label: "健康", value: "health" },
          ]}
          value={value}
          onChange={setValue}
        />
      )
    }
    mount(<Selector />)
    // ラベルが要素の並び（children が配列）なので、× の名前は「削除」。仕事の Chip の × を DOM から探す
    const work = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="chip"]')).find((c) =>
      c.textContent?.includes("仕事"),
    )!
    const button = work.querySelector<HTMLElement>('[data-slot="chip-remove"]')!
    act(() => button.focus())
    act(() => button.click())
    await flush()
    const chipBody = Array.from(container.querySelectorAll<HTMLElement>('button[data-slot="chip"]')).find(
      (b) => b.textContent?.includes("仕事"),
    )!
    expect(button.isConnected).toBe(false)
    expect(document.activeElement).toBe(chipBody)
  })
})
