/**
 * jsdom に無いブラウザ API の偽物（matchMedia / ResizeObserver / IntersectionObserver /
 * scrollIntoView / pointer capture）を、テストが終わったら元に戻す形で入れる。
 *
 * 各ファイルが `vi.stubGlobal("matchMedia", ...)` の 9 行や `if (!Element.prototype.scrollIntoView)` を
 * 自分で書いていた型の置き換え。差し替えはテストが終わると自動で戻る（cleanup.ts）。
 *
 *   const { resize } = stubDomApis()          // 1 行で ResizeObserver / IntersectionObserver / scrollIntoView を入れる
 *   resize.trigger(target, { width: 320 })    // 観測中の要素へ「大きさが変わった」を送る
 *
 *   const mq = stubMatchMedia({ "(min-width: 768px)": true })
 *   mq.set({ "(min-width: 768px)": false })   // change を購読している側へ通知する
 *
 * 「視差効果を減らす」「ダーク」などの表示設定の切り替えは display-preferences.ts。
 */
import { act } from "react"
import { vi } from "vitest"
import { CLEANUP_ORDER, onCleanup } from "./cleanup"
import { matchesDisplayQuery } from "./display-query"

/** globalThis の値を差し替え、afterEach で元の状態（無かったなら無い状態）に戻す。 */
function replaceGlobal(name: string, value: unknown) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name)
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
  onCleanup(CLEANUP_ORDER.domStubs, () => {
    if (previous) Object.defineProperty(globalThis, name, previous)
    else delete (globalThis as Record<string, unknown>)[name]
  })
}

/** prototype の値を差し替え、afterEach で元に戻す。 */
function replaceMember(target: object, key: string, value: unknown) {
  const previous = Object.getOwnPropertyDescriptor(target, key)
  Object.defineProperty(target, key, { value, configurable: true, writable: true })
  onCleanup(CLEANUP_ORDER.domStubs, () => {
    if (previous) Object.defineProperty(target, key, previous)
    else delete (target as Record<string, unknown>)[key]
  })
}

/* ------------------------------------------------------------------ */
/*  matchMedia                                                          */
/* ------------------------------------------------------------------ */

/** クエリ文字列ごとの真偽。boolean は全クエリ共通、Record は載っていないクエリを false にする。 */
export type MatchSource = boolean | Record<string, boolean> | ((query: string) => boolean)

function resolveMatch(source: MatchSource, query: string): boolean {
  if (typeof source === "boolean") return source
  if (typeof source === "function") return source(query)
  return source[query] ?? false
}

export interface MatchMediaStub {
  /** 判定の元を差し替え、結果が変わった MediaQueryList の change 購読者へ通知する（act の中で）。 */
  set(source: MatchSource): void
  /** window.matchMedia に入っている関数（呼ばれたクエリの確認に使う）。 */
  mock: ReturnType<typeof vi.fn>
}

/**
 * `window.matchMedia` を差し替える。返す MediaQueryList は `matches` を読むたびに現在の判定を返し、
 * `set()` で結果が変わると `change` を購読している側（addEventListener / addListener / onchange）へ通知する。
 */
export function stubMatchMedia(source: MatchSource = false): MatchMediaStub {
  let current = source
  interface Entry {
    mql: MediaQueryList
    last: boolean
    listeners: Set<(event: MediaQueryListEvent) => void>
  }
  const entries: Entry[] = []

  const mock = vi.fn((query: string) => {
    const listeners = new Set<(event: MediaQueryListEvent) => void>()
    const entry = { last: resolveMatch(current, query), listeners } as Entry
    const mql = {
      get matches() {
        return resolveMatch(current, query)
      },
      media: query,
      onchange: null as ((event: MediaQueryListEvent) => void) | null,
      addEventListener: (type: string, listener: (event: MediaQueryListEvent) => void) => {
        if (type === "change") listeners.add(listener)
      },
      removeEventListener: (type: string, listener: (event: MediaQueryListEvent) => void) => {
        if (type === "change") listeners.delete(listener)
      },
      addListener: (listener: (event: MediaQueryListEvent) => void) => listeners.add(listener),
      removeListener: (listener: (event: MediaQueryListEvent) => void) => listeners.delete(listener),
      dispatchEvent: () => true,
    }
    entry.mql = mql as unknown as MediaQueryList
    entries.push(entry)
    return entry.mql
  })
  replaceGlobal("matchMedia", mock)

  return {
    mock,
    set(next) {
      current = next
      act(() => {
        for (const entry of entries) {
          const matches = resolveMatch(current, entry.mql.media)
          if (matches === entry.last) continue
          entry.last = matches
          const event = { matches, media: entry.mql.media } as MediaQueryListEvent
          entry.mql.onchange?.(event)
          for (const listener of [...entry.listeners]) listener(event)
        }
      })
    },
  }
}

/* ------------------------------------------------------------------ */
/*  ResizeObserver / IntersectionObserver                               */
/* ------------------------------------------------------------------ */

export interface ObserverStub<Entry> {
  /** observe() された要素（観測をやめたものは除く）。 */
  observed(): Element[]
  /**
   * 観測中の要素へ通知を送る（act の中で）。target を省くと観測中の全要素（0 件なら何もしない）。
   * target が observe() されていなければ throw する。
   * 実物と違い、observe() した直後の最初の通知は出さない。必要なら trigger で送る。
   */
  trigger(target?: Element, entry?: Entry): void
  /** 作られた observer の数。 */
  readonly instances: number
}

interface ObserverShape {
  callback: (entries: unknown[], observer: unknown) => void
  targets: Set<Element>
  /** callback の第 2 引数に渡す observer 本体（実物と同じく、観測を始めた instance 自身）。 */
  self: unknown
}

function stubObserver<Entry>(
  name: string,
  toEntry: (target: Element, partial: Entry | undefined) => unknown,
): ObserverStub<Entry> {
  const created: ObserverShape[] = []
  class FakeObserver {
    private shape: ObserverShape
    constructor(callback: (entries: unknown[], observer: unknown) => void) {
      this.shape = { callback, targets: new Set(), self: this }
      created.push(this.shape)
    }
    observe(target: Element) {
      this.shape.targets.add(target)
    }
    unobserve(target: Element) {
      this.shape.targets.delete(target)
    }
    disconnect() {
      this.shape.targets.clear()
    }
    takeRecords() {
      return []
    }
  }
  replaceGlobal(name, FakeObserver)

  return {
    get instances() {
      return created.length
    },
    observed() {
      return created.flatMap((shape) => [...shape.targets])
    },
    trigger(target, entry) {
      let delivered = 0
      act(() => {
        for (const shape of created) {
          const targets = target ? [target].filter((t) => shape.targets.has(t)) : [...shape.targets]
          if (targets.length === 0) continue
          delivered += 1
          shape.callback(
            targets.map((t) => toEntry(t, entry)),
            shape.self,
          )
        }
      })
      // 要素を間違えると「通知しても変わらない」テストが黙って通ってしまうので、届け先が無ければ失敗にする
      if (target && delivered === 0) throw new Error(`${name}: trigger の対象が observe() されていません（観測中: ${created.flatMap((s) => [...s.targets]).length} 件）`)
    },
  }
}

export interface ResizeEntryInit {
  width?: number
  height?: number
}

/** `ResizeObserver` の偽物。trigger で `{ contentRect, target }` を持つ entry を送る。 */
export function stubResizeObserver(): ObserverStub<ResizeEntryInit> {
  return stubObserver<ResizeEntryInit>("ResizeObserver", (target, init) => {
    const width = init?.width ?? 0
    const height = init?.height ?? 0
    const box = [{ inlineSize: width, blockSize: height }]
    return {
      target,
      contentRect: { width, height, top: 0, left: 0, right: width, bottom: height, x: 0, y: 0 },
      contentBoxSize: box,
      borderBoxSize: box,
      devicePixelContentBoxSize: box,
    }
  })
}

export interface IntersectionEntryInit {
  isIntersecting?: boolean
  intersectionRatio?: number
}

/** `IntersectionObserver` の偽物。trigger で `isIntersecting`（既定 true）を持つ entry を送る。 */
export function stubIntersectionObserver(): ObserverStub<IntersectionEntryInit> {
  return stubObserver<IntersectionEntryInit>("IntersectionObserver", (target, init) => {
    const isIntersecting = init?.isIntersecting ?? true
    return { target, isIntersecting, intersectionRatio: init?.intersectionRatio ?? (isIntersecting ? 1 : 0) }
  })
}

/* ------------------------------------------------------------------ */
/*  scrollIntoView / pointer capture                                    */
/* ------------------------------------------------------------------ */

/** jsdom に無い `Element.prototype.scrollIntoView` を vi.fn() にする。呼ばれ方を確かめられる。 */
export function stubScrollIntoView() {
  const mock = vi.fn()
  replaceMember(Element.prototype, "scrollIntoView", mock)
  return mock
}

/** jsdom に無い pointer capture（Radix・ドラッグ系が呼ぶ）を何もしない関数にする。 */
export function stubPointerCapture() {
  replaceMember(Element.prototype, "hasPointerCapture", () => false)
  replaceMember(Element.prototype, "setPointerCapture", () => {})
  replaceMember(Element.prototype, "releasePointerCapture", () => {})
}

/* ------------------------------------------------------------------ */
/*  一括                                                                */
/* ------------------------------------------------------------------ */

/**
 * jsdom に無い DOM API をまとめて入れる: ResizeObserver / IntersectionObserver / scrollIntoView /
 * pointer capture / matchMedia（既定の表示設定: light・動き可・強制カラーなし・マウス・幅 1024。
 * 切り替えたいときは `stubDisplayPreferences()` を別に呼ぶ）。部品を出す前に呼ぶ。
 */
export function stubDomApis() {
  stubPointerCapture()
  return {
    resize: stubResizeObserver(),
    intersection: stubIntersectionObserver(),
    scrollIntoView: stubScrollIntoView(),
    matchMedia: stubMatchMedia((query) => matchesDisplayQuery(query)),
  }
}
