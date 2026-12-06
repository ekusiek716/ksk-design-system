import * as React from "react"
import { ScrollArea as ScrollAreaPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

/**
 * ScrollArea — 独自のスクロールバーを持つスクロール領域（Radix ScrollArea）。
 *
 * スクロールする要素（viewport）は Tab で止まり、矢印キーでスクロールできる。
 * キーボードでフォーカスしたときのリングは Root の `::after` に描くので、
 * className に `after:` のクラス（下端のぼかし等）を渡さないこと（リングと同じ疑似要素を取り合う）。
 *
 * 高さは `h-*`（固定）か `max-h-*`（上限・中身が短ければ縮む）で渡す。Root は縦の flex なので、
 * className で `block` / `grid` / `flex-row` を渡すと、`max-h-*` だけのときにスクロールしなくなる。
 */
function ScrollArea({ className, children, ...props }: React.ComponentProps<typeof ScrollAreaPrimitive.Root>) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn(
        // 縦の flex にしているのは、高さの上限（max-h-*）だけを渡したときのため。viewport の size-full の
        // 100% は Root の高さが決まっていないと効かず、viewport が中身の高さまで伸びて Root に切り取られ、
        // スクロールできなかった。flex の子（スクロールする要素は min-height の既定が 0）なら、
        // Root の内側（枠線・余白を除く）に収まるまで縮んでスクロールする
        "relative flex flex-col overflow-hidden",
        // フォーカスリングは Root の内側に重ねた疑似要素（::after）に描く。viewport は Root と
        // 同じ大きさで、viewport 自身の外側のリング・forced-colors の outline は Root の
        // overflow-hidden に全部切り取られて見えていなかった。viewport の内側（ring-inset）に
        // 描くと、背景のある子（表・sticky の見出し等）に覆われる。疑似要素は子より前面に出て、
        // pointer-events-none なのでスクロール・クリックを妨げない
        "after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:content-['']",
        "has-[>[data-radix-scroll-area-viewport]:focus-visible]:after:ring-[3px] has-[>[data-radix-scroll-area-viewport]:focus-visible]:after:ring-inset has-[>[data-radix-scroll-area-viewport]:focus-visible]:after:ring-[var(--Focus-High-Emphasis)]",
        // forced-colors では box-shadow（ring）が描かれないので、内側に向けた outline を出す（OS がシステム色に置き換える）
        "forced-colors:has-[>[data-radix-scroll-area-viewport]:focus-visible]:after:outline-2 forced-colors:has-[>[data-radix-scroll-area-viewport]:focus-visible]:after:outline-solid forced-colors:has-[>[data-radix-scroll-area-viewport]:focus-visible]:after:-outline-offset-2",
        className
      )}
      {...props}
    >
      {/* 実際にスクロールする要素はここ。キーボードでフォーカス・矢印キー操作
          できるようにする（axe: scrollable-region-focusable）。フォーカスの表示は上の Root の ::after */}
      <ScrollAreaPrimitive.Viewport
        className="size-full rounded-[inherit] focus-visible:outline-hidden"
        tabIndex={0}
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>) {
  return (
    <ScrollAreaPrimitive.ScrollAreaScrollbar
      data-slot="scroll-bar"
      orientation={orientation}
      className={cn(
        "flex touch-none select-none transition-colors",
        orientation === "vertical" && "h-full w-2.5 border-l border-l-transparent p-px",
        orientation === "horizontal" && "h-2.5 flex-col border-t border-t-transparent p-px",
        className
      )}
      {...props}
    >
      <ScrollAreaPrimitive.ScrollAreaThumb className="relative flex-1 rounded-full bg-[var(--Border-Medium-Emphasis)]" />
    </ScrollAreaPrimitive.ScrollAreaScrollbar>
  )
}

export { ScrollArea, ScrollBar }
