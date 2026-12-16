import * as React from "react"
import { Tooltip as TooltipPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"
import { usePortalContainer } from "./portal-container"

// 配下に DS の TooltipProvider があるかを Tooltip へ伝える。
// Radix は Provider の context を公開していないため、DS 側で印を持つ。
const TooltipProviderPresenceContext = React.createContext(false)

function TooltipProvider({ delayDuration = 0, ...props }: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipProviderPresenceContext.Provider value={true}>
      <TooltipPrimitive.Provider data-slot="tooltip-provider" delayDuration={delayDuration} {...props} />
    </TooltipProviderPresenceContext.Provider>
  )
}

/**
 * Tooltip は TooltipProvider 無しでも単体で動く（その場合は遅延なしで出る）。
 * 外側に TooltipProvider があればそれを使い、自前の Provider は挟まない。
 * 挟むと内側の Provider が外側の delayDuration / skipDelayDuration を上書きしてしまう。
 * 判定するのは DS の TooltipProvider だけ。radix-ui の Tooltip.Provider を直接置いても
 * 外側の Provider とはみなされない（従来どおり自前の Provider を挟む）。
 */
function Tooltip({ ...props }: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  const hasProvider = React.useContext(TooltipProviderPresenceContext)
  const root = <TooltipPrimitive.Root data-slot="tooltip" {...props} />
  if (hasProvider) return root
  return <TooltipProvider>{root}</TooltipProvider>
}

function TooltipTrigger({ ...props }: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContent({ className, sideOffset = 4, children, ...props }: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  // PortalContainerProvider があればそのスコープ内へ、無ければ document.body（#360）
  const container = usePortalContainer()
  return (
    <TooltipPrimitive.Portal container={container}>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          "z-[var(--Z-Tooltip)] origin-(--radix-tooltip-content-transform-origin) overflow-hidden rounded-lg bg-[var(--Surface-Inverse)] px-3 py-1.5 typo-body-sm text-[var(--Text-on-Inverse)] shadow-[var(--shadow-tooltip)]",
          "animate-in fade-in-0 zoom-in-95",
          className
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
