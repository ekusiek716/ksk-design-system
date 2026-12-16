/**
 * @vitest-environment jsdom
 *
 * 行を追加・削除できるリストのフォーカス。削除すると × にフォーカスがあったまま行が DOM から外れて
 * body へ落ちるので、直前の行 → fallback（追加ボタン）→ 直後の行へ移し、「「○○」を削除しました」を読み上げる。
 */
import * as React from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { KskLabelsProvider } from "../src/components/ui/ksk-labels"
import { useDynamicListFocus, type UseDynamicListFocusOptions } from "../src/components/ui/use-dynamic-list-focus"
import * as PublicApi from "../src/index"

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

type Row = { id: string; name: string }
const ROWS: Row[] = [
  { id: "a", name: "りんご" },
  { id: "b", name: "みかん" },
  { id: "c", name: "ぶどう" },
]

function List({
  initial = ROWS,
  options,
  removeDelay,
  unnamed,
  rowFocusable,
}: {
  initial?: Row[]
  options?: Partial<UseDynamicListFocusOptions>
  removeDelay?: number
  unnamed?: boolean
  rowFocusable?: boolean
}) {
  const [rows, setRows] = React.useState(initial)
  const addRef = React.useRef<HTMLButtonElement>(null)
  const list = useDynamicListFocus({ keys: rows.map((r) => r.id), fallback: addRef, ...options })
  return (
    <div>
      <ul>
        {rows.map((r) => (
          <li key={r.id} ref={list.itemRef(r.id)} tabIndex={rowFocusable ? -1 : undefined} data-row={r.id}>
            {rowFocusable ? null : <input aria-label={r.name} defaultValue={r.name} />}
            <button
              type="button"
              data-remove={r.id}
              onClick={() => {
                list.focusAfterRemove(r.id, unnamed ? undefined : r.name)
                if (removeDelay) setTimeout(() => setRows((cur) => cur.filter((x) => x.id !== r.id)), removeDelay)
                else setRows((cur) => cur.filter((x) => x.id !== r.id))
              }}
            >
              削除
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        ref={addRef}
        data-add
        onClick={() => {
          const id = `n${rows.length}-${Math.random().toString(36).slice(2, 6)}`
          list.focusAfterAdd(id)
          setRows((cur) => [...cur, { id, name: "新しい項目" }])
        }}
      >
        追加
      </button>
      <div data-status {...list.statusProps} />
    </div>
  )
}

const remove = (id: string) => container.querySelector<HTMLButtonElement>(`[data-remove="${id}"]`)!
const status = () => container.querySelector("[data-status]") as HTMLElement
const clean = (s: string | null) => (s ?? "").replace(/\u200b/g, "")

/** 本物のクリックと同じ順: フォーカス → click */
function press(el: HTMLElement) {
  act(() => {
    el.focus()
    el.click()
  })
}

describe("useDynamicListFocus — 削除", () => {
  it("真ん中の行を × で消すと、直前の行の入力欄へフォーカスが移る", () => {
    act(() => root.render(<List />))
    press(remove("b"))
    expect(container.querySelector('[data-row="b"]')).toBeNull()
    expect(document.activeElement).toBe(container.querySelector('input[aria-label="りんご"]'))
  })

  it("最後の行を消しても直前の行へ移る", () => {
    act(() => root.render(<List />))
    press(remove("c"))
    expect(document.activeElement).toBe(container.querySelector('input[aria-label="みかん"]'))
  })

  it("先頭の行を消すと（直前が無い）fallback の追加ボタンへ移る", () => {
    act(() => root.render(<List />))
    press(remove("a"))
    expect(document.activeElement).toBe(container.querySelector("[data-add]"))
  })

  it("最後の 1 件を消しても fallback へ移る", () => {
    act(() => root.render(<List initial={[ROWS[0]]} />))
    press(remove("a"))
    expect(document.activeElement).toBe(container.querySelector("[data-add]"))
  })

  it("fallback が無く先頭を消したときは、直後の行へ移る", () => {
    act(() => root.render(<List options={{ fallback: undefined }} />))
    press(remove("a"))
    expect(document.activeElement).toBe(container.querySelector('input[aria-label="みかん"]'))
  })

  it("fallback に要素を返す関数も渡せる", () => {
    act(() => root.render(<List options={{ fallback: () => container.querySelector<HTMLElement>("[data-add]") }} />))
    press(remove("a"))
    expect(document.activeElement).toBe(container.querySelector("[data-add]"))
  })

  it("行の中の data-autofocus を最初のフォーカス先にする", () => {
    function Marked() {
      const [rows, setRows] = React.useState(["a", "b"])
      const list = useDynamicListFocus({ keys: rows })
      return (
        <ul>
          {rows.map((id) => (
            <li key={id} ref={list.itemRef(id)}>
              <button type="button" data-first={id}>先頭のボタン</button>
              <input data-autofocus data-input={id} aria-label={id} />
              <button
                type="button"
                data-remove={id}
                onClick={() => {
                  list.focusAfterRemove(id)
                  setRows((cur) => cur.filter((x) => x !== id))
                }}
              >
                削除
              </button>
            </li>
          ))}
        </ul>
      )
    }
    act(() => root.render(<Marked />))
    press(remove("b"))
    expect(document.activeElement).toBe(container.querySelector('[data-input="a"]'))
  })

  it("入力欄が無い行は、行そのもの（tabIndex 付き）へ移る", () => {
    act(() => root.render(<List rowFocusable options={{ fallback: undefined }} />))
    // 行には削除ボタンだけがある。直前の行の「最初のフォーカス先」は先頭のボタン（削除）になる
    press(remove("b"))
    expect(document.activeElement).toBe(remove("a"))
  })

  it("無効な入力欄は飛ばして、次の候補へ移す", () => {
    act(() =>
      root.render(
        <List initial={[ROWS[0], ROWS[1]]} />,
      ),
    )
    container.querySelector<HTMLInputElement>('input[aria-label="りんご"]')!.disabled = true
    press(remove("b"))
    // 入力欄は無効なので、同じ行の次の候補（削除ボタン）へ
    expect(document.activeElement).toBe(remove("a"))
  })

  it("フォーカスが消す行の外（別の入力欄）にあるときは、フォーカスを動かさない", () => {
    act(() => root.render(<List />))
    const other = container.querySelector<HTMLInputElement>('input[aria-label="ぶどう"]')!
    act(() => other.focus())
    // 外から消す（フォーカスは行 b の外のまま）
    act(() => remove("b").click())
    expect(document.activeElement).toBe(other)
  })

  it("Safari のようにクリックでフォーカスが乗らない（body のまま）ときも、フォーカスが失われているので移す", () => {
    act(() => root.render(<List />))
    ;(document.activeElement as HTMLElement | null)?.blur()
    act(() => remove("b").click())
    expect(document.activeElement).toBe(container.querySelector('input[aria-label="りんご"]'))
  })

  it("消費側が非同期で消すときは、行が消えてから移す", () => {
    vi.useFakeTimers()
    act(() => root.render(<List removeDelay={300} />))
    press(remove("b"))
    // まだ行が残っている間は動かさず、「削除しました」も言わない（消えなかったときに嘘にならないように）
    expect(document.activeElement).toBe(remove("b"))
    expect(status().textContent).toBe("")
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(container.querySelector('[data-row="b"]')).toBeNull()
    expect(document.activeElement).toBe(container.querySelector('input[aria-label="りんご"]'))
    expect(clean(status().textContent)).toBe("「みかん」を削除しました")
  })

  it("非同期で消す間に、利用者が別の欄へフォーカスを移したら、行が消えても奪い返さない", () => {
    vi.useFakeTimers()
    act(() => root.render(<List removeDelay={1500} />))
    press(remove("b"))
    const other = container.querySelector<HTMLInputElement>('input[aria-label="ぶどう"]')!
    act(() => other.focus())
    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(container.querySelector('[data-row="b"]')).toBeNull()
    expect(document.activeElement).toBe(other)
    // 読み上げは、行が消えた時点で出る
    expect(clean(status().textContent)).toBe("「みかん」を削除しました")
  })

  it("消費側が結局消さなかったときは、2 秒で諦めて何もしない", () => {
    vi.useFakeTimers()
    act(() => root.render(<List removeDelay={5000} />))
    press(remove("b"))
    act(() => {
      vi.advanceTimersByTime(2500)
    })
    expect(document.activeElement).toBe(remove("b"))
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    // 5 秒後に消えても、予約は切れているので移さず、読み上げもしない（フォーカスは失われたまま）
    expect(document.activeElement).toBe(document.body)
    expect(status().textContent).toBe("")
  })
})

describe("useDynamicListFocus — iframe の中に描いたリスト", () => {
  it("消えた行にあったフォーカスは、iframe の document の body に落ちるので、そこから直前の行へ移す", () => {
    const iframe = document.createElement("iframe")
    document.body.appendChild(iframe)
    const doc = iframe.contentDocument!
    const mountPoint = doc.createElement("div")
    doc.body.appendChild(mountPoint)
    const frameRoot = createRoot(mountPoint)
    try {
      act(() => frameRoot.render(<List />))
      const removeB = mountPoint.querySelector<HTMLButtonElement>('[data-remove="b"]')!
      act(() => {
        removeB.focus()
        removeB.click()
      })
      expect(mountPoint.querySelector('[data-row="b"]')).toBeNull()
      // 親の document の activeElement は iframe 自身。見るべきは iframe の document
      expect(document.activeElement).toBe(iframe)
      expect(doc.activeElement).toBe(mountPoint.querySelector('input[aria-label="りんご"]'))
    } finally {
      act(() => frameRoot.unmount())
      iframe.remove()
    }
  })
})

describe("useDynamicListFocus — 読み上げ", () => {
  it("消すと「「○○」を削除しました」を role=status の領域へ出す", () => {
    act(() => root.render(<List />))
    expect(status().getAttribute("role")).toBe("status")
    expect(status().getAttribute("aria-live")).toBe("polite")
    expect(status().className).toContain("sr-only")
    expect(status().textContent).toBe("")
    press(remove("b"))
    expect(clean(status().textContent)).toBe("「みかん」を削除しました")
  })

  it("名前を渡さないと「項目を削除しました」", () => {
    act(() => root.render(<List unnamed />))
    press(remove("b"))
    expect(clean(status().textContent)).toBe("項目を削除しました")
  })

  it("同じ名前を続けて消しても、文字列が変わるので読み上げ直される", () => {
    const same = [
      { id: "x", name: "同じ" },
      { id: "y", name: "同じ" },
      { id: "z", name: "同じ" },
    ]
    act(() => root.render(<List initial={same} />))
    press(remove("x"))
    const first = status().textContent
    press(remove("y"))
    expect(status().textContent).not.toBe(first)
    expect(clean(status().textContent)).toBe(clean(first))
  })

  it("KskLabelsProvider の文言（en）に従う", () => {
    act(() =>
      root.render(
        <KskLabelsProvider locale="en">
          <List />
        </KskLabelsProvider>,
      ),
    )
    press(remove("b"))
    expect(clean(status().textContent)).toBe('Removed "みかん"')
  })

  it("KskLabelsProvider の labels で差し替えられ、removedMessage が最優先", () => {
    act(() =>
      root.render(
        <KskLabelsProvider labels={{ listItemRemoved: "{name} を外しました" }}>
          <List />
        </KskLabelsProvider>,
      ),
    )
    press(remove("b"))
    expect(clean(status().textContent)).toBe("みかん を外しました")
    act(() =>
      root.render(
        <KskLabelsProvider labels={{ listItemRemoved: "{name} を外しました" }}>
          <List options={{ removedMessage: (name) => `deleted ${name}` }} />
        </KskLabelsProvider>,
      ),
    )
    press(remove("a"))
    expect(clean(status().textContent)).toBe("deleted りんご")
  })

  it("フォーカスが外にあって移さないときも、読み上げはする", () => {
    act(() => root.render(<List />))
    act(() => container.querySelector<HTMLInputElement>('input[aria-label="ぶどう"]')!.focus())
    act(() => remove("b").click())
    expect(clean(status().textContent)).toBe("「みかん」を削除しました")
  })
})

describe("useDynamicListFocus — 追加", () => {
  it("追加すると、新しい行の入力欄へフォーカスが移る", () => {
    act(() => root.render(<List />))
    const add = container.querySelector<HTMLButtonElement>("[data-add]")!
    press(add)
    const inputs = container.querySelectorAll("input")
    expect(inputs).toHaveLength(4)
    expect(document.activeElement).toBe(inputs[3])
  })

  it("非同期で足すとき（予約の後に別の描画が挟まる）も、行が現れたらそこへ移る。2 秒で諦める", () => {
    vi.useFakeTimers()
    function AsyncAdd({ delay }: { delay: number }) {
      const [rows, setRows] = React.useState<string[]>(["a"])
      const [busy, setBusy] = React.useState(false)
      const list = useDynamicListFocus({ keys: rows })
      return (
        <div>
          <ul>
            {rows.map((id) => (
              <li key={id} ref={list.itemRef(id)}>
                <input aria-label={id} />
              </li>
            ))}
          </ul>
          <span data-busy>{busy ? "保存中" : ""}</span>
          <button
            type="button"
            data-add
            onClick={() => {
              list.focusAfterAdd("new")
              setBusy(true) // 行が増える前に別の描画が挟まる
              setTimeout(() => setRows((cur) => [...cur, "new"]), delay)
            }}
          >
            追加
          </button>
        </div>
      )
    }
    act(() => root.render(<AsyncAdd delay={500} />))
    press(container.querySelector<HTMLButtonElement>("[data-add]")!)
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(document.activeElement).toBe(container.querySelector('input[aria-label="new"]'))

    act(() => root.unmount())
    root = createRoot(container)
    act(() => root.render(<AsyncAdd delay={3000} />))
    const add = container.querySelector<HTMLButtonElement>("[data-add]")!
    press(add)
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    // 2 秒を過ぎてから現れた行へは移さない
    expect(container.querySelector('input[aria-label="new"]')).not.toBeNull()
    expect(document.activeElement).toBe(add)
  })

  it("追加を続けても、そのつど最新の行へ移る", () => {
    act(() => root.render(<List initial={[]} />))
    const add = container.querySelector<HTMLButtonElement>("[data-add]")!
    press(add)
    press(add)
    const inputs = container.querySelectorAll("input")
    expect(inputs).toHaveLength(2)
    expect(document.activeElement).toBe(inputs[1])
  })

  it("追加→削除の順でも、直前の行へ戻れる", () => {
    act(() => root.render(<List initial={[ROWS[0]]} />))
    press(container.querySelector<HTMLButtonElement>("[data-add]")!)
    const newRow = container.querySelectorAll("li")[1]
    press(newRow.querySelector<HTMLButtonElement>("[data-remove]")!)
    expect(container.querySelectorAll("li")).toHaveLength(1)
    expect(document.activeElement).toBe(container.querySelector('input[aria-label="りんご"]'))
  })
})

describe("useDynamicListFocus — 公開 API", () => {
  it("index から取れる", () => {
    expect(typeof PublicApi.useDynamicListFocus).toBe("function")
  })

  it("itemRef はキーごとに同じ関数を返す（毎 render の付け外しを起こさない）", () => {
    const seen: Array<(el: HTMLElement | null) => void> = []
    function Probe() {
      const list = useDynamicListFocus({ keys: ["a"] })
      seen.push(list.itemRef("a"))
      return <div />
    }
    act(() => root.render(<Probe />))
    act(() => root.render(<Probe />))
    expect(seen.length).toBeGreaterThanOrEqual(2)
    expect(new Set(seen).size).toBe(1)
  })
})
