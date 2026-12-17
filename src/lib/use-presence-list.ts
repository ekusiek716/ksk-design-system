import * as React from "react"

/**
 * 一覧から消えた項目を、退場の動きが終わるまで同じ位置・同じ key で描き続けるための内部フック
 * （Toast の Web・native）。Web と React Native の両方から使う。
 */

export interface PresenceEntry<T> {
  item: T
  /** 一覧から消え、退場の動きの途中 */
  leaving: boolean
}

/**
 * 前回の表示と新しい一覧を合わせる。消えたものは同じ位置に leaving で残し、新しいものは末尾へ足す
 * （呼び出し側の一覧は末尾に足すだけで、並べ替えない前提）。
 */
export function mergePresence<T extends { id: string }>(
  prev: readonly PresenceEntry<T>[],
  next: readonly T[],
): PresenceEntry<T>[] {
  const byId = new Map(next.map((item) => [item.id, item]))
  const merged = prev.map((entry): PresenceEntry<T> => {
    const current = byId.get(entry.item.id)
    if (current) return { item: current, leaving: false }
    return entry.leaving ? entry : { item: entry.item, leaving: true }
  })
  const known = new Set(prev.map((entry) => entry.item.id))
  for (const item of next) if (!known.has(item.id)) merged.push({ item, leaving: false })
  return merged
}

/**
 * 表示する項目（一覧の中身 + 退場の動きの途中のもの）と、退場が終わったときに外す関数を返す。
 * instant のときは退場を待たずに一覧の中身だけにする。
 */
export function usePresenceList<T extends { id: string }>(
  items: readonly T[],
  instant = false,
): [readonly PresenceEntry<T>[], (id: string) => void] {
  const [state, setState] = React.useState(() => ({
    source: items,
    instant,
    entries: items.map((item): PresenceEntry<T> => ({ item, leaving: false })),
  }))
  let current = state
  if (state.source !== items || state.instant !== instant) {
    // 前回の描画からの変化を描画中に取り込む（effect で後から足すと、1 フレーム消えてから戻る）
    current = {
      source: items,
      instant,
      entries: instant
        ? items.map((item): PresenceEntry<T> => ({ item, leaving: false }))
        : mergePresence(state.entries, items),
    }
    setState(current)
  }
  const remove = React.useCallback((id: string) => {
    setState((s) => {
      const entries = s.entries.filter((entry) => !(entry.leaving && entry.item.id === id))
      return entries.length === s.entries.length ? s : { ...s, entries }
    })
  }, [])
  return [current.entries, remove]
}
