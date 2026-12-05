import * as React from "react"
import { ArrowLeft2, ArrowRight2 } from "iconsax-reactjs"
import { cn } from "@/lib/utils"
import { formatKskLabel, useKskLabels } from "../../ui/ksk-labels"

/** prefers-reduced-motion: reduce の間 true。自動送りを止めるのに使う。 */
function usePrefersReducedMotion() {
  const [reduced, setReduced] = React.useState(false)

  React.useEffect(() => {
    if (typeof window.matchMedia !== "function") return
    const media = window.matchMedia("(prefers-reduced-motion: reduce)")
    const update = () => setReduced(media.matches)
    update()
    media.addEventListener?.("change", update)
    return () => media.removeEventListener?.("change", update)
  }, [])

  return reduced
}

interface UseCarouselControllerOptions {
  total: number
  autoPlay: number
  paused?: boolean
}

function useCarouselController({
  total,
  autoPlay,
  paused = false,
}: UseCarouselControllerOptions) {
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const [active, setActive] = React.useState(0)

  React.useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const obs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const index = Number((entry.target as HTMLElement).dataset.index)
            if (!Number.isNaN(index)) setActive(index)
          }
        }
      },
      { root: el, threshold: 0.6 },
    )
    el.querySelectorAll("[data-slide]").forEach((slide) => obs.observe(slide))
    return () => obs.disconnect()
  }, [total])

  const goTo = React.useCallback((index: number) => {
    const slide = scrollRef.current?.children[index] as HTMLElement | undefined
    if (!slide) return
    scrollRef.current?.scrollTo({
      left: slide.offsetLeft,
      behavior: "smooth",
    })
  }, [])

  React.useEffect(() => {
    if (autoPlay <= 0 || total <= 1 || paused) return
    const id = window.setInterval(() => goTo((active + 1) % total), autoPlay)
    return () => window.clearInterval(id)
  }, [active, autoPlay, goTo, paused, total])

  const previous = React.useCallback(
    () => goTo(active <= 0 ? total - 1 : active - 1),
    [active, goTo, total],
  )
  const next = React.useCallback(
    () => goTo(active >= total - 1 ? 0 : active + 1),
    [active, goTo, total],
  )

  return { active, goTo, next, previous, scrollRef }
}

interface CarouselControlsProps {
  active: number
  total: number
  showArrows: boolean
  showDots: boolean
  onPrevious: () => void
  onNext: () => void
  onGoTo: (index: number) => void
  /** 「前へ」ボタンの aria-label。省略時は KskLabelsProvider の `carouselPrevious`（Provider 無しは "前へ"。locale="en" で "Previous"） */
  previousLabel?: string
  /** 「次へ」ボタンの aria-label。省略時は KskLabelsProvider の `carouselNext`（Provider 無しは "次へ"。locale="en" で "Next"） */
  nextLabel?: string
}

function CarouselControls({
  active,
  total,
  showArrows,
  showDots,
  onPrevious,
  onNext,
  onGoTo,
  previousLabel: previousLabelProp,
  nextLabel: nextLabelProp,
}: CarouselControlsProps) {
  const defaultLabels = useKskLabels()
  const previousLabel = previousLabelProp ?? defaultLabels.carouselPrevious
  const nextLabel = nextLabelProp ?? defaultLabels.carouselNext
  return (
    <>
      {showArrows && total > 1 && (
        <>
          <button
            type="button"
            onClick={onPrevious}
            aria-label={previousLabel}
            className="absolute left-2 top-1/2 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--Border-Medium-Emphasis)] bg-[var(--Surface-Primary)] text-[var(--Text-High-Emphasis)] shadow-[var(--shadow-md)] transition-opacity lg:flex lg:opacity-0 lg:group-hover/carousel:opacity-100 lg:focus-visible:opacity-100"
          >
            <ArrowLeft2 size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label={nextLabel}
            className="absolute right-2 top-1/2 z-10 hidden size-10 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--Border-Medium-Emphasis)] bg-[var(--Surface-Primary)] text-[var(--Text-High-Emphasis)] shadow-[var(--shadow-md)] transition-opacity lg:flex lg:opacity-0 lg:group-hover/carousel:opacity-100 lg:focus-visible:opacity-100"
          >
            <ArrowRight2 size={20} aria-hidden="true" />
          </button>
        </>
      )}
      {showDots && total > 1 && (
        <div className="mt-2 flex flex-wrap items-center justify-center lg:hidden">
          {Array.from({ length: total }, (_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => onGoTo(index)}
              aria-label={formatKskLabel(defaultLabels.carouselSlide, { index: index + 1 })}
              aria-current={index === active ? "true" : undefined}
              className="flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "size-2 rounded-full transition-colors",
                  index === active
                    ? "bg-[var(--Text-High-Emphasis)]"
                    : "bg-[var(--Surface-Tertiary)]",
                )}
              />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

export { CarouselControls, useCarouselController, usePrefersReducedMotion }
