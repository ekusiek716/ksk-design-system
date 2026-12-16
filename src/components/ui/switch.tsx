import * as React from "react"
import { Switch as SwitchPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent shadow-[var(--shadow-sm)] transition-colors cursor-pointer",
        "focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
        // オンの地が Brand-Primary で、リング（Brand-600）と同色になるため地から 2px 離す
        "focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--Surface-Primary)]",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "data-[state=checked]:bg-[var(--Brand-Primary)] data-[state=unchecked]:bg-[var(--Surface-Switch-Off,var(--Surface-Quaternary))]",
        // hover: off は溝を一段濃く、on は Brand を一段濃く（誤反応防止に
        // disabled は据え置き）。checkbox/radio の hover 方針に合わせる。
        "hover:data-[state=unchecked]:bg-[var(--Surface-Switch-Off-Hover,var(--Object-Disable))]",
        "hover:data-[state=checked]:bg-[var(--Hover-Primary-Button)]",
        "disabled:hover:data-[state=unchecked]:bg-[var(--Surface-Switch-Off,var(--Surface-Quaternary))] disabled:hover:data-[state=checked]:bg-[var(--Brand-Primary)]",
        // forced-colors（Windows ハイコントラスト）では背景色が Canvas に置き換わり、オンの Brand 面もつまみの
        // 白も消えて、オンとオフが同じ見た目になる。オンの溝だけ OS の選択色（Highlight）で塗り、
        // つまみの色（下）と組み合わせて見分ける。hover / disabled の背景指定にも負けないよう同じ組み合わせを重ねる。
        "forced-colors:data-[state=checked]:bg-[Highlight] forced-colors:hover:data-[state=checked]:bg-[Highlight] forced-colors:disabled:hover:data-[state=checked]:bg-[Highlight]",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block size-5 rounded-full bg-[var(--Surface-Primary)] shadow-[var(--shadow-lg)] ring-0 transition-transform",
          "data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0",
          // forced-colors: つまみは溝（Canvas / Highlight）と同化しない色にする。オフは文字色（枠と同じ）、オンは HighlightText
          "forced-colors:bg-[CanvasText] forced-colors:data-[state=checked]:bg-[HighlightText]"
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
