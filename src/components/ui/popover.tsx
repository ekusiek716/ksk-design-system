import * as React from "react"
import { Popover as PopoverPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"
import { usePortalContainer } from "./portal-container"
import { subscribeToAlertDialogOpening } from "@/lib/layer-coordination"
import { guardEscapeDuringIme } from "@/lib/ime"
import { SafeAreaCollision } from "@/lib/safe-area-insets"

function Popover({
  open,
  defaultOpen,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  const controlled = open !== undefined
  const [internalOpen, setInternalOpen] = React.useState(defaultOpen ?? false)
  const actualOpen = controlled ? open : internalOpen

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (!controlled) setInternalOpen(nextOpen)
      onOpenChange?.(nextOpen)
    },
    [controlled, onOpenChange]
  )

  React.useEffect(
    () =>
      subscribeToAlertDialogOpening(() => {
        if (actualOpen) handleOpenChange(false)
      }),
    [actualOpen, handleOpenChange]
  )

  return (
    <PopoverPrimitive.Root
      data-slot="popover"
      open={actualOpen}
      onOpenChange={handleOpenChange}
      {...props}
    />
  )
}

function PopoverTrigger({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

function PopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  onEscapeKeyDown,
  collisionPadding,
  ref,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  // PortalContainerProvider があればそのスコープ内へ、無ければ document.body（#360）
  const container = usePortalContainer()
  return (
    <PopoverPrimitive.Portal container={container}>
      {/* #1077: 開くたびに安全域（時計・電池の表示・ホームバー）を測り、その内側に収める。
          consumer の ref は Portal の Slot が Portal の ref と合成して Content へ渡す */}
      <SafeAreaCollision
        as={PopoverPrimitive.Content}
        collisionPadding={collisionPadding}
        measureIn={container}
        ref={ref}
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        onEscapeKeyDown={(event: KeyboardEvent) => {
          onEscapeKeyDown?.(event)
          // #809: IME 変換中の Esc（変換の取り消し）では閉じない。Combobox の検索欄も同じ。
          guardEscapeDuringIme(event)
        }}
        className={cn(
          // max-w は画面内に使える幅まで。className で w-[480px] などを渡しても、
          // 幅 390px の画面で右へはみ出さない（既定の w-72 = 288px には効かない）。
          // #1077: max-h も開いた側で使える高さ（安全域を除く）まで。入りきらないときは中で縦に送る。
          // 入りきる中身には効かない（既定の見た目は変わらない）。overflow-y-auto は CSS の決まりで
          // 横も auto になるので、吹き出しの枠の外へ出る子（負の margin・枠の外の飾り）は切れる。
          // 既定の p-4 の内側に収まるフォーカスリングは切れない。p-0 にするときは子の側で余白を持つ。
          "z-[var(--Z-Popover)] w-72 max-w-(--radix-popover-content-available-width) max-h-(--radix-popover-content-available-height) overflow-y-auto origin-(--radix-popover-content-transform-origin) rounded-[var(--Radius-Surface)] border border-[var(--Border-Low-Emphasis)] bg-[var(--Surface-Primary)] text-[var(--Text-High-Emphasis)] p-4 shadow-[var(--shadow-lg)] focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          "data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          className
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}

function PopoverAnchor({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />
}

export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor }
