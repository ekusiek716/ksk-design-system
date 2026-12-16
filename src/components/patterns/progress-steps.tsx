import * as React from "react"
import { cn } from "@/lib/utils"
import { formatKskLabel, useKskLabels } from "../ui/ksk-labels"

interface ProgressStepsProps extends React.ComponentProps<"div"> {
  steps: string[]
  currentStep: number
}

function ProgressSteps({
  className,
  steps,
  currentStep,
  ...props
}: ProgressStepsProps) {
  const defaultLabels = useKskLabels()
  return (
    <div
      data-slot="progress-steps"
      className={cn("flex items-start overflow-x-auto", className)}
      role="progressbar"
      aria-valuenow={currentStep + 1}
      aria-valuemin={1}
      aria-valuemax={steps.length}
      aria-label={formatKskLabel(defaultLabels.progressSteps, { current: currentStep + 1, total: steps.length, name: steps[currentStep] ?? "" })}
      {...props}
    >
      {steps.map((step, index) => {
        const isCompleted = index < currentStep
        const isCurrent = index === currentStep
        const isLast = index === steps.length - 1
        return (
          <React.Fragment key={index}>
            {/* ステップ（サークル + ラベル） */}
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <div
                className={cn(
                  "flex items-center justify-center size-8 rounded-full typo-label-sm transition-colors",
                  // forced-colors（Windows ハイコントラスト）は背景色を Canvas に置き換えるので、
                  // 完了は Highlight の塗り、現在は Highlight の太い枠、これからは GrayText の細い枠で見分ける
                  isCompleted
                    ? "bg-[var(--Brand-Primary)] text-[var(--Text-on-Inverse)] forced-colors:bg-[Highlight] forced-colors:text-[HighlightText]"
                    : isCurrent
                      ? "border-2 border-[var(--Brand-Primary)] text-[var(--Text-Accent-Primary)] forced-colors:border-[Highlight]"
                      : "border border-[var(--Border-Medium-Emphasis)] text-[var(--Text-Low-Emphasis)] forced-colors:border-[GrayText] forced-colors:text-[GrayText]"
                )}
              >
                {isCompleted ? (
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M11 4L5.5 9.5L3 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  index + 1
                )}
              </div>
              <span
                className={cn(
                  "typo-label-xs text-center whitespace-nowrap",
                  isCurrent
                    ? "text-[var(--Text-High-Emphasis)]"
                    : cn("text-[var(--Text-Low-Emphasis)]", !isCompleted && "forced-colors:text-[GrayText]")
                )}
              >
                {step}
              </span>
            </div>

            {/* コネクターライン（最後のステップには不要） */}
            {!isLast && (
              <div
                className={cn(
                  "flex-1 min-w-6 h-0.5 mt-4 mx-1",
                  // forced-colors では背景色の線が Canvas になって消えるので、システム色で描く
                  isCompleted
                    ? "bg-[var(--Brand-Primary)] forced-colors:bg-[Highlight]"
                    : "bg-[var(--Border-Low-Emphasis)] forced-colors:bg-[GrayText]"
                )}
              />
            )}
          </React.Fragment>
        )
      })}
    </div>
  )
}

export { ProgressSteps }
