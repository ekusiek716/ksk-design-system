import * as React from "react"
import {
  CarouselControls,
  useCarouselController,
  usePrefersReducedMotion,
} from "@/components/patterns/_internal/carousel-primitives"
import { cn } from "@/lib/utils"
import { useKskLabels } from "../ui/ksk-labels"

interface ContentCarouselProps extends React.ComponentProps<"div"> {
  /** 任意の React コンテンツを 1 枚ずつ表示する。 */
  slides: React.ReactNode[]
  showDots?: boolean
  showArrows?: boolean
  /** 前へ矢印の aria-label。省略時は KskLabelsProvider の `carouselPrevious`（Provider 無しは "前へ"。issue #428） */
  previousLabel?: string
  /** 次へ矢印の aria-label。省略時は KskLabelsProvider の `carouselNext`（Provider 無しは "次へ"。issue #428） */
  nextLabel?: string
  /** 自動送りの間隔（ms）。0 で無効。 */
  autoPlay?: number
}

/**
 * ReactNode をスライドとして扱える汎用カルーセル。
 *
 * 矢印とドットは ImageCarousel と同じ内部プリミティブを使い、意匠と挙動を
 * 同期する。画像だけなら ImageCarousel、商品一覧なら ProductCarousel を使う。
 */
function ContentCarousel({
  slides,
  showDots = true,
  previousLabel,
  nextLabel,
  showArrows = true,
  autoPlay = 0,
  className,
  "aria-label": ariaLabelProp,
  onKeyDown,
  onMouseEnter,
  onMouseLeave,
  onFocusCapture,
  onBlurCapture,
  tabIndex = 0,
  ...props
}: ContentCarouselProps) {
  const defaultLabels = useKskLabels()
  const ariaLabel = ariaLabelProp ?? defaultLabels.contentCarouselRegion
  const normalizedSlides = React.Children.toArray(slides)
  const total = normalizedSlides.length
  // ホバーとフォーカスは別々に持つ。1 つの旗で兼ねると、フォーカスが中に残ったまま
  // マウスが離れたとき（矢印をクリックしてから外へ動かす等）に自動送りが再開する。
  const [hovered, setHovered] = React.useState(false)
  const [focusWithin, setFocusWithin] = React.useState(false)
  const prefersReducedMotion = usePrefersReducedMotion()
  const { active, goTo, next, previous, scrollRef } = useCarouselController({
    total,
    autoPlay,
    paused: hovered || focusWithin || prefersReducedMotion,
  })

  if (!total) return null

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    const target = event.target as HTMLElement
    const navigationTarget =
      target === event.currentTarget || target.hasAttribute("data-slide")
    if (event.defaultPrevented || !navigationTarget) return
    if (event.key === "ArrowLeft") {
      event.preventDefault()
      previous()
    } else if (event.key === "ArrowRight") {
      event.preventDefault()
      next()
    }
  }

  const handleMouseEnter = (event: React.MouseEvent<HTMLDivElement>) => {
    setHovered(true)
    onMouseEnter?.(event)
  }

  const handleMouseLeave = (event: React.MouseEvent<HTMLDivElement>) => {
    setHovered(false)
    onMouseLeave?.(event)
  }

  const handleFocusCapture = (event: React.FocusEvent<HTMLDivElement>) => {
    setFocusWithin(true)
    onFocusCapture?.(event)
  }

  const handleBlurCapture = (event: React.FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setFocusWithin(false)
    }
    onBlurCapture?.(event)
  }

  return (
    <div
      {...props}
      data-slot="content-carousel"
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      tabIndex={tabIndex}
      onKeyDown={handleKeyDown}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
      className={cn("group/carousel relative", className)}
    >
      <div
        ref={scrollRef}
        className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth"
        style={{ scrollbarWidth: "none" }}
      >
        {normalizedSlides.map((slide, index) => (
          <div
            key={index}
            data-slide
            data-index={index}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} / ${total}`}
            tabIndex={0}
            className="w-full shrink-0 snap-start"
          >
            {slide}
          </div>
        ))}
      </div>
      <CarouselControls
        active={active}
        total={total}
        showArrows={showArrows}
        showDots={showDots}
        onPrevious={previous}
        onNext={next}
        onGoTo={goTo}
        previousLabel={previousLabel}
        nextLabel={nextLabel}
      />
    </div>
  )
}

export { ContentCarousel }
export type { ContentCarouselProps }
