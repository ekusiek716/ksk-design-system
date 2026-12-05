import * as React from "react"
import { cn } from "@/lib/utils"
import { useKskLabels } from "../../ui/ksk-labels"
import {
  CarouselControls,
  useCarouselController,
  usePrefersReducedMotion,
} from "@/components/patterns/_internal/carousel-primitives"

// 画像カルーセルのプロパティ定義
interface ImageCarouselProps extends React.ComponentProps<"div"> {
  images: Array<{ src: string; alt: string; href?: string }>
  aspectRatio?: "square" | "video" | "banner"
  showDots?: boolean
  showArrows?: boolean
  /**
   * 自動送りの間隔（ms）。0 で無効。ContentCarousel と同じく、ホバー中・フォーカス中・
   * prefers-reduced-motion のときは送らない（離れたら再開）。
   */
  autoPlay?: number
  /** スクロール領域 (role="region") の aria-label。省略時は KskLabelsProvider の `imageCarouselRegion`（Provider 無しは "画像カルーセル"。locale="en" で "Image carousel"） */
  regionLabel?: string
  /** 「前へ」ボタンの aria-label。省略時は KskLabelsProvider の `carouselPrevious`（Provider 無しは "前へ"） */
  previousLabel?: string
  /** 「次へ」ボタンの aria-label。省略時は KskLabelsProvider の `carouselNext`（Provider 無しは "次へ"） */
  nextLabel?: string
}

// 汎用画像カルーセルコンポーネント（CSS scroll-snap使用）
function ImageCarousel({
  images,
  aspectRatio = "banner",
  showDots = true,
  showArrows = true,
  autoPlay = 0,
  regionLabel: regionLabelProp,
  previousLabel,
  nextLabel,
  className,
  onMouseEnter,
  onMouseLeave,
  onFocusCapture,
  onBlurCapture,
  ...props
}: ImageCarouselProps) {
  const defaultLabels = useKskLabels()
  const regionLabel = regionLabelProp ?? defaultLabels.imageCarouselRegion
  const total = images.length
  // 操作中（ホバー・フォーカス）と reduced motion では自動送りを止める（ContentCarousel と同じ）。
  // 止めないと、キーボードで移ったスライドの中のリンクが次のスライドへ送られて画面の外へ流れる。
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

  // アスペクト比のクラス
  const aspectClass =
    aspectRatio === "square"
      ? "aspect-square"
      : aspectRatio === "video"
        ? "aspect-video"
        : "aspect-[2/1]"

  if (!total) return null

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
      data-slot="image-carousel"
      className={cn("group/carousel relative", className)}
      {...props}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
    >
      {/* スライドコンテナ。矢印/ドットが無い構成でもキーボードで横スクロール
          できるようにする（axe: scrollable-region-focusable）。 */}
      <div
        ref={scrollRef}
        className="flex snap-x snap-mandatory overflow-x-auto scroll-smooth focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]"
        style={{ scrollbarWidth: "none" }}
        tabIndex={0}
        role="region"
        aria-label={regionLabel}
      >
        {images.map((img, i) => (
          <div
            key={i}
            data-slide
            data-index={i}
            className="w-full shrink-0 snap-start px-4 lg:px-0"
          >
            {img.href ? (
              <a href={img.href} className="block">
                <img
                  src={img.src}
                  alt={img.alt}
                  loading={i === 0 ? "eager" : "lazy"}
                  className={cn(
                    "w-full rounded-lg object-cover",
                    aspectClass
                  )}
                />
              </a>
            ) : (
              <img
                src={img.src}
                alt={img.alt}
                loading={i === 0 ? "eager" : "lazy"}
                className={cn(
                  "w-full rounded-lg object-cover",
                  aspectClass
                )}
              />
            )}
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

export { ImageCarousel }
