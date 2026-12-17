import { describe, expect, it } from "vitest"
import { mergePresence, type PresenceEntry } from "../src/lib/use-presence-list"

/** Toast（Web・native）が、消えた通知を退場の動きが終わるまで同じ位置に残すための合わせ方 */
type Item = { id: string; label?: string }
const entries = (...xs: Array<[string, boolean]>): PresenceEntry<Item>[] => xs.map(([id, leaving]) => ({ item: { id }, leaving }))
const shape = (list: PresenceEntry<Item>[]) => list.map((e) => [e.item.id, e.leaving])

describe("mergePresence", () => {
  it("消えたものは同じ位置に leaving で残し、新しいものは末尾へ足す", () => {
    expect(shape(mergePresence(entries(["a", false], ["b", false], ["c", false]), [{ id: "a" }, { id: "c" }, { id: "d" }]))).toEqual([
      ["a", false],
      ["b", true],
      ["c", false],
      ["d", false],
    ])
  })

  it("退場中のものはそのまま残す（二重に退場させない）", () => {
    const prev = entries(["a", true], ["b", false])
    const next = mergePresence(prev, [{ id: "b" }])
    expect(next[0]).toBe(prev[0])
    expect(shape(next)).toEqual([["a", true], ["b", false]])
  })

  it("残っている項目は新しい中身に差し替える", () => {
    const next = mergePresence([{ item: { id: "a", label: "old" }, leaving: false }], [{ id: "a", label: "new" }])
    expect(next[0].item.label).toBe("new")
  })
})
