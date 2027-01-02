import * as React from "react"

/**
 * 画面の安全域（上: 時計・電池の表示 / 下: ホームバー / 左右: 横向きのノッチ）の px 値。
 *
 * 吹き出し（Popover / DropdownMenu / Select）を Radix の `collisionPadding` で安全域の内側に
 * 収めるために使う（issue #1077）。`collisionPadding` は数値しか受け取らないので、CSS の
 * `var(--Safe-Area-Inset-Top, env(safe-area-inset-top))` / `env(safe-area-inset-*)` を
 * 見えない要素の padding に当てて、解決済みの px を読む。
 *
 * 上端は Sheet / Dialog と同じ `--Safe-Area-Inset-Top`（ネイティブの殻が書く
 * `--Native-Safe-Area-Inset-Top` と env() の大きい方。product-theme.css）を読む。
 * Web・PC（安全域 0）ではすべて 0 になり、従来の `collisionPadding` 既定 0 と同じ位置になる。
 */
export type SafeAreaInsets = { top: number; right: number; bottom: number; left: number }

const ZERO: SafeAreaInsets = { top: 0, right: 0, bottom: 0, left: 0 }

// 文字列のまま書く（トップレベルで .join() を呼ぶと、吹き出しを使わない import にも残り、tree-shaking で消えない）。
const PROBE_STYLE =
  "position:fixed;" +
  "top:0;" +
  "left:0;" +
  "width:0;" +
  "height:0;" +
  "visibility:hidden;" +
  "pointer-events:none;" +
  "padding-top:var(--Safe-Area-Inset-Top,env(safe-area-inset-top,0px));" +
  "padding-right:env(safe-area-inset-right,0px);" +
  "padding-bottom:env(safe-area-inset-bottom,0px);" +
  "padding-left:env(safe-area-inset-left,0px)"

function toPx(value: string): number {
  const n = Number.parseFloat(value)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * いまの安全域を測る（SSR・body が無いときは 0）。
 * `container`（吹き出しの Portal 先。PortalContainerProvider）を渡すとその中で測る。
 * そのスコープで `--Safe-Area-Inset-Top` を上書きしていても、吹き出しと同じ値を読む。
 */
export function readSafeAreaInsets(container?: Element | DocumentFragment | null): SafeAreaInsets {
  if (typeof document === "undefined" || !document.body) return ZERO
  const parent = container && container.isConnected ? container : document.body
  const probe = document.createElement("div")
  probe.setAttribute("aria-hidden", "true")
  probe.style.cssText = PROBE_STYLE
  parent.appendChild(probe)
  const style = window.getComputedStyle(probe)
  const insets = {
    top: toPx(style.paddingTop),
    right: toPx(style.paddingRight),
    bottom: toPx(style.paddingBottom),
    left: toPx(style.paddingLeft),
  }
  probe.remove()
  return insets
}

function sameInsets(a: SafeAreaInsets, b: SafeAreaInsets) {
  return a.top === b.top && a.right === b.right && a.bottom === b.bottom && a.left === b.left
}

// 前回測った値。開くたびに測り直すが、測るまでの 1 回目の配置に使う（多くの場合そのまま正しい）。
let lastInsets: SafeAreaInsets = ZERO

/**
 * 安全域を返す。このフックを使うコンポーネントが付いた時点、または `active` が true になった時点
 * （吹き出しが開いた時点）で測り、`active` の間は画面の回転・大きさの変化（resize）で測り直す。
 *
 * 測るのは layout effect の中なので、描画（paint）より前に `collisionPadding` が差し替わり、
 * 吹き出しが一瞬だけ安全域の中に出ることはない。
 */
export function useSafeAreaInsets(active = true, container?: Element | DocumentFragment | null): SafeAreaInsets {
  const [insets, setInsets] = React.useState<SafeAreaInsets>(() => lastInsets)
  React.useLayoutEffect(() => {
    if (!active) return
    const update = () => {
      const next = readSafeAreaInsets(container)
      lastInsets = next
      setInsets((prev) => (sameInsets(prev, next) ? prev : next))
    }
    update()
    window.addEventListener("resize", update)
    window.addEventListener("orientationchange", update)
    return () => {
      window.removeEventListener("resize", update)
      window.removeEventListener("orientationchange", update)
    }
  }, [active, container])
  return insets
}

type CollisionPadding = number | Partial<Record<"top" | "right" | "bottom" | "left", number>>

/**
 * Radix の Portal の直下に置き、`as` で渡した Content（PopoverPrimitive.Content など）へ
 * 安全域の `collisionPadding` を足して描く。残りの props（ref を含む）はそのまま Content へ渡す。
 *
 * Portal（Presence）は開いている間だけ子を付けるので、このコンポーネントは開くたびに付き直し、
 * そのたびに安全域を測る。`collisionPadding` を渡されたときはそちらを優先する（従来どおり）。
 *
 * Portal が子に付ける ref（閉じる動きの検出に使う）は、Portal の Slot がこの要素の ref（consumer の ref）と
 * 合成して `ref` に入れてくるので、Content へそのまま渡る。
 */
export function SafeAreaCollision<C extends React.ElementType>({
  as,
  collisionPadding,
  measureIn,
  ...props
}: {
  as: C
  collisionPadding?: CollisionPadding
  /** 安全域を測る場所（Portal 先）。省略は document.body */
  measureIn?: Element | DocumentFragment | null
} & Omit<React.ComponentProps<C>, "as" | "collisionPadding" | "measureIn">) {
  const insets = useSafeAreaInsets(true, measureIn)
  const Content = as as React.ElementType
  return <Content {...props} collisionPadding={collisionPadding ?? insets} />
}
