import * as React from "react"
import { createPortal } from "react-dom"
import { CoachMark, type CoachMarkVariant } from "../ui/coach-mark"
import { cn } from "@/lib/utils"
import { DismissableLayer, FocusScope } from "radix-ui/internal"
import { PortalContainerProvider } from "../ui/portal-container"
import { useKskLabels } from "../ui/ksk-labels"

export interface CoachStep {
  /**
   * 照らす要素を CSS セレクタで指定する。当たる要素が複数あるときは、**見えている最初の要素**
   * を照らす（display: none・大きさ 0・visibility: hidden の要素は飛ばす。PC 用とスマホ用の
   * 同じボタンを CSS で出し分ける画面のため。issue #1040）。幅が変わって出し分けが入れ替われば
   * 照らし直す。見えている要素が無いときは最初に当たった要素を使い、何も当たらなければ
   * 画面中央にフォールバック表示する。
   */
  selector: string
  title: string
  desc: string
  /** ツールチップ位置。auto = 下に余白があれば下、なければ上 */
  placement?: "auto" | "top" | "bottom" | "left" | "right"
  /** spotlight outline の余白 (px、既定 8) */
  padding?: number
}

export interface CoachMarkOverlayProps {
  steps: CoachStep[]
  open: boolean
  onComplete: () => void
  onSkip?: () => void
  /** CoachMark の見た目（default / brand） */
  variant?: CoachMarkVariant
  /** spotlight ring 色（CSS variable も可、既定 var(--Brand-Primary)） */
  ringColor?: string
  /** content の最大幅 (px、既定 280) */
  maxWidth?: number
  /**
   * 表示文言。i18n はアプリ側で解決して string で渡す（issue #477）。
   * 未指定キーは KskLabelsProvider の `coachMarkNext` / `coachMarkSkip` / `coachMarkOverlayLabel`
   * （Provider 無しは日本語 + aria-label は英語の "Onboarding coach mark"）。
   */
  labels?: {
    /** 次へボタン（既定は `coachMarkNext`。Provider 無しは "次へ →"）。矢印は文言に含まれるため、渡すと矢印も置き換わる */
    next?: string
    /** 最終ステップの次へボタン（未指定なら next にフォールバック） */
    done?: string
    /** スキップボタン（既定は `coachMarkSkip`。Provider 無しは "スキップ"） */
    skip?: string
    /** overlay の aria-label（既定は `coachMarkOverlayLabel`。Provider 無しは "Onboarding coach mark"） */
    ariaLabel?: string
  }
  /**
   * 表示時に最初の操作子（スキップ/次へ）へフォーカスを移すか（既定 true。#504）。
   * false は「操作子を自動で選ばない」の意味で、フォーカスは面自体
   * （tabIndex=-1 のスコープ要素）へ移る。面の外へ置いたままにはしない —
   * トラップは一度でも面の中に入ったフォーカスを引き戻す実装なので、外に置くと
   * Tab で背面を巡回できてしまう。
   *
   * `Dialog` / `Sheet` の autoFocus と違って ref は受けない。この面の中身は
   * ツアー自身が描くバルーンだけで、消費側が中に置ける要素が無く、外の要素の
   * ref を渡してもトラップが即座に面の中へ引き戻すため。
   *
   * この面は `aria-modal="true"` を名乗るため、Tab / Shift+Tab は常に面の中に
   * 閉じ込める（背面のボタンへ抜けない）。
   */
  autoFocus?: boolean
  /** 閉じたあと、開く前のフォーカス位置へ戻すか（既定 true。#504）。 */
  restoreFocusOnClose?: boolean
  /**
   * Escape で終了できるようにするか（既定 true。#504）。
   * 押されたときは `onSkip`（未指定なら `onComplete`）を呼ぶ
   * ＝「ツアーを離脱する」扱いで、次のステップへは進めない。
   */
  closeOnEsc?: boolean
}

/** 大きさを持ち、visibility: hidden でもない（実際に見えている）要素か */
function isRenderedTarget(el: Element): boolean {
  const r = el.getBoundingClientRect()
  if (r.width <= 0 || r.height <= 0) return false
  // visibility: hidden（Tailwind の invisible）は大きさを持つが見えない。
  // checkVisibility が無い環境（古いブラウザ・jsdom）では大きさだけで判断する
  if (typeof el.checkVisibility === "function") {
    return el.checkVisibility({ visibilityProperty: true })
  }
  return true
}

/**
 * selector に当たる要素のうち、見えている最初の要素を返す（issue #1040）。
 * PC 用・スマホ用の同じボタンを CSS で出し分ける画面では、DOM で先にある隠れた方
 * （display: none で大きさ 0・左上）を選ぶと、画面の左上の角を照らしてしまうため。
 * 見えている要素が 1 つも無いときは、これまでどおり最初に当たった要素（無ければ null）を返す。
 */
function findCoachTarget(selector: string): Element | null {
  const matches = document.querySelectorAll(selector)
  for (let i = 0; i < matches.length; i++) {
    if (isRenderedTarget(matches[i])) return matches[i]
  }
  return matches[0] ?? null
}

const COACH_KEY_DEFAULT = "ksk-coach-done"
const COACH_VERSION_DEFAULT = "v1"

/**
 * CoachMarkOverlay — 初回ユーザー向けの多ステップ onboarding ツアー。
 *
 * DS の単発 `<CoachMark>` をベースに、selector で複数要素を順番に
 * spotlight + tooltip 表示するツアー orchestrator。
 *
 * 仕組み:
 * 1. 各 step の DOM 要素を selector で取得（見えている最初の要素）→ BoundingRect の位置に
 *    invisible target を fixed 配置し `<CoachMark>` をアタッチ
 * 2. spotlight 効果は `outline + box-shadow: 0 0 0 9999px rgba(0,0,0,0.55)`
 *    で対象だけを切り抜き表示
 * 3. ツールチップは auto placement（下に余白あれば下、なければ上）
 * 4. 要素が見つからない step は画面中央に dark overlay 付きで表示
 *
 * 完了状態の永続化は `isCoachCompleted` / `markCoachCompleted` を使う:
 * ```tsx
 * import { CoachMarkOverlay, isCoachCompleted, markCoachCompleted } from "ksk-design-system"
 *
 * const [open, setOpen] = useState(false)
 * useEffect(() => {
 *   if (!isCoachCompleted()) setOpen(true)
 * }, [])
 *
 * <CoachMarkOverlay
 *   open={open}
 *   steps={[
 *     { selector: 'header', title: 'ここに日付', desc: '...' },
 *     { selector: '.fab-fixed', title: 'クイック追加', desc: '...' },
 *   ]}
 *   onComplete={() => { markCoachCompleted(); setOpen(false) }}
 *   onSkip={() => { markCoachCompleted(); setOpen(false) }}
 * />
 * ```
 *
 * ボタン文言・aria-label は labels prop で上書きできる（i18n はアプリ側で解決して渡す）:
 * ```tsx
 * <CoachMarkOverlay
 *   labels={{
 *     next: t("coach.next"),      // "Next →"
 *     done: t("coach.done"),      // 最終ステップだけ "Done"
 *     skip: t("coach.skip"),      // "Skip"
 *     ariaLabel: t("coach.aria_label"),
 *   }}
 *   ...
 * />
 * ```
 *
 * Dialog / Sheet の上に重ねたとき: バルーンの「次へ」「スキップ」を押しても下のモーダルは
 * 閉じない（#829）。暗転部分はクリックを受けずに下へ通すので、モーダルの外側を押せば
 * 従来どおり下のモーダルが閉じる（ツアーは開いたまま残る）。ツアー中に下を閉じさせたくない
 * 画面は、ツアーを出している間だけ下の `onPointerDownOutside` で `preventDefault()` する。
 */
export function CoachMarkOverlay({
  steps,
  open,
  onComplete,
  onSkip,
  variant = "default",
  ringColor = "var(--Brand-Primary)",
  maxWidth = 280,
  labels,
  autoFocus = true,
  restoreFocusOnClose = true,
  closeOnEsc = true,
}: CoachMarkOverlayProps) {
  const defaultLabels = useKskLabels()
  const resolvedLabels = {
    next: labels?.next ?? defaultLabels.coachMarkNext,
    done: labels?.done,
    skip: labels?.skip ?? defaultLabels.coachMarkSkip,
    ariaLabel: labels?.ariaLabel ?? defaultLabels.coachMarkOverlayLabel,
  }
  const [idx, setIdx] = React.useState(0)
  const [rect, setRect] = React.useState<DOMRect | null>(null)
  // #504: aria-modal="true" を名乗る以上、Tab は面の中に閉じ込める。
  // トラップは自前で書かず Radix の FocusScope に載せる。理由は入れ子:
  // この面は Dialog / Sheet の上に重ねられる（z も専用段を持っている）が、
  // 下の Radix モーダルの FocusScope は生きたままなので、独立した自前トラップ
  // だとフォーカスの取り合いになり、下のモーダルへ引き戻されて「次へ / スキップ」
  // が操作できない。FocusScope は Radix のスコープ・スタックに参加し、上に載った
  // 側が下を pause するため、この取り合いが起きない。
  const [scopeNode, setScopeNode] = React.useState<HTMLDivElement | null>(null)
  const handleEscape = React.useCallback(() => {
    // ツアーの離脱。onSkip が無いアプリでは完了扱いにする（開いたままにしない）。
    if (onSkip) onSkip()
    else onComplete()
  }, [onSkip, onComplete])
  React.useEffect(() => {
    if (!open || !closeOnEsc) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      event.preventDefault()
      handleEscape()
    }
    // capture: 背面のコンポーネントが keydown を止めていても離脱できるようにする。
    document.addEventListener("keydown", onKeyDown, true)
    return () => document.removeEventListener("keydown", onKeyDown, true)
  }, [open, closeOnEsc, handleEscape])

  // バルーン（CoachMark の Content）は Portal で描画されるので、スコープの外に
  // 出ると FocusScope に閉じ込められない。描画先をスコープ要素へ向ける。
  // scopeNode が付くのは 2 レンダー目なので、初期フォーカスはそのあと当てる。
  const autoFocusRef = React.useRef(autoFocus)
  React.useEffect(() => {
    autoFocusRef.current = autoFocus
  })
  React.useEffect(() => {
    if (!open || !scopeNode || !autoFocusRef.current) return
    let raf = 0
    let attempts = 0
    const focusInitial = () => {
      // FocusScope のマウント時オートフォーカスはスコープ要素自体に当たる
      // （バルーンがまだ Portal されていないため）。操作子が生えたら移す。
      // tabIndex < 0 は Tab 順に居ないので初期フォーカスの対象にもしない
      // （`button:not([disabled])` 等のセレクタだけでは tabindex="-1" を弾けない）。
      const first = Array.from(
        scopeNode.querySelectorAll<HTMLElement>(
          "button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]"
        )
      ).find((el) => el.tabIndex >= 0)
      if (first) {
        // step の scrollIntoView で決めた位置を維持する。Radix の Popper は
        // 初回の位置計算前に画面外へ置かれるため、focus に再スクロールさせない。
        first.focus({ preventScroll: true })
        return
      }
      if (attempts++ < 5) raf = requestAnimationFrame(focusInitial)
    }
    raf = requestAnimationFrame(focusInitial)
    return () => cancelAnimationFrame(raf)
  }, [open, scopeNode])

  const mounted = React.useSyncExternalStore(
    React.useCallback(() => () => {}, []),
    React.useCallback(() => true, []),
    React.useCallback(() => false, []),
  )

  React.useEffect(() => {
    if (!open) return
    const step = steps[idx]
    if (!step) return
    // 測り直しのたびに選び直す（幅が変わって PC 用・スマホ用が入れ替わる場合のため）
    const update = () => {
      const el = findCoachTarget(step.selector)
      setRect(el ? el.getBoundingClientRect() : null)
    }
    // 対象要素が画面外にあると spotlight が見えず進行不能になるため、
    // step 切替時に画面中央へスクロールしてから測定する。
    // behavior: "smooth" は scroll listener との競合で発火しないケースが
    // あったため、確実に位置決めできる "instant" を使用。
    const el = findCoachTarget(step.selector)
    if (el) {
      el.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior })
    }
    update()
    // 要素が遅延描画される場合に備えて 1 回追従
    const t1 = setTimeout(update, 100)
    window.addEventListener("resize", update)
    window.addEventListener("scroll", update, true)
    return () => {
      clearTimeout(t1)
      window.removeEventListener("resize", update)
      window.removeEventListener("scroll", update, true)
    }
  }, [idx, open, steps])

  if (!open || !steps[idx] || !mounted) return null
  if (typeof document === "undefined") return null

  const step = steps[idx]
  const isLast = idx === steps.length - 1
  const padding = step.padding ?? 8

  // auto placement: 下に余白があれば下、なければ上
  const resolvedPlacement: "top" | "bottom" | "left" | "right" = (() => {
    if (step.placement && step.placement !== "auto") return step.placement
    if (rect && typeof window !== "undefined") {
      const spaceBottom = window.innerHeight - rect.bottom
      return spaceBottom > 200 ? "bottom" : "top"
    }
    return "bottom"
  })()

  const handleNext = () => {
    if (isLast) onComplete()
    else setIdx(idx + 1)
  }

  const hasSpotlight = !!rect
  const targetStyle: React.CSSProperties = hasSpotlight && rect
    ? {
        position: "fixed",
        top: Math.max(0, rect.top - padding),
        left: Math.max(0, rect.left - padding),
        width: rect.width + padding * 2,
        height: rect.height + padding * 2,
        pointerEvents: "none",
        outline: `2px solid ${ringColor}`,
        outlineOffset: 0,
        borderRadius: 16,
        boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)",
        // boxShadow で周囲を暗くするスポットライトが scrim を兼ねる。
        // Dialog / Sheet の上にオンボーディングを重ねることがあるため、
        // Modal より上の専用段に置く（下だとモーダルが暗転しない）。
        zIndex: "var(--Z-Coachmark-Overlay)",
      }
    : {
        position: "fixed",
        top: "50%",
        left: "50%",
        width: 1,
        height: 1,
        pointerEvents: "none",
        zIndex: "var(--Z-Coachmark-Overlay)",
      }

  return createPortal(
    // #829: ルートを Radix の DismissableLayer の branch にする。ツアーは下の
    // Dialog / Sheet の React ツリーの外（兄弟）に置かれるので、そのままだと
    // バルーンの「次へ」「スキップ」の押下が下のモーダルから見て「外側クリック」
    // になり、onOpenChange(false) で下まで閉じていた。branch の中（バルーンは
    // scopeNode = このルートの子孫へ Portal される）の押下・フォーカス移動は
    // 下の層の onPointerDownOutside / onFocusOutside の対象外になる。
    // 方針: ツアーの操作子を押しても下のモーダルは閉じない。暗転部分（spotlight の
    // boxShadow とフォールバック scrim）は pointer-events を受けないので、そこを
    // 押したときの扱いは従来どおり（その下にある要素がクリックを受ける）。
    <DismissableLayer.Branch
      data-slot="coach-mark-overlay"
      data-step={idx + 1}
      data-total={steps.length}
      role="dialog"
      aria-modal="true"
      aria-label={resolvedLabels.ariaLabel}
    >
      {/*
        #504: trapped + loop で Tab / Shift+Tab をこの中に閉じ込め、
        unmount で開く前の要素へフォーカスを戻す（restoreFocusOnClose）。
        マウント時のオートフォーカスは、バルーンがまだ Portal されていない
        タイミングなので上の effect 側で当て直す。
      */}
      <FocusScope.FocusScope
        ref={setScopeNode}
        trapped
        loop
        onMountAutoFocus={(event) => {
          // autoFocus 既定（true）は上の effect が操作子へ移すので、ここでは
          // Radix の先頭候補選択に任せてよい。
          if (autoFocus) return
          event.preventDefault()
          // false は「操作子を自動で選ばない」であって「面の外に置いたまま」
          // ではない。Radix のトラップは *一度でも面の中に入った* フォーカスを
          // 引き戻す実装なので、外に置いたままだと Tab で背面を巡回できてしまう
          // （面自体は tabIndex=-1 なので、ここへ置いても操作子は選ばれない）。
          if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
        }}
        onUnmountAutoFocus={(event) => {
          if (!restoreFocusOnClose) event.preventDefault()
        }}
      >
        {/* spotlight が無いとき (対象要素未発見) のフォールバック overlay */}
        {!hasSpotlight && (
          <div
            className="fixed inset-0 bg-black/55 z-[var(--Z-Coachmark-Overlay)] pointer-events-none"
            aria-hidden="true"
          />
        )}
        <div style={targetStyle} />
        {/* バルーンをスコープの中へ描画させる（外に出るとトラップの対象外になる） */}
        <PortalContainerProvider container={scopeNode}>
        <CoachMark
          content={
            <div className={cn("max-w-xs")} style={{ maxWidth }}>
              <p className="typo-label-md text-[var(--Text-on-Inverse)] mb-1">{step.title}</p>
              <p className="typo-body-sm text-[var(--Text-on-Inverse)] whitespace-pre-line">
                {step.desc}
              </p>
            </div>
          }
          placement={resolvedPlacement}
          variant={variant}
          open
          step={idx + 1}
          totalSteps={steps.length}
          onNext={handleNext}
          nextLabel={isLast ? (resolvedLabels.done ?? resolvedLabels.next) : resolvedLabels.next}
          skipLabel={resolvedLabels.skip}
          ariaLabel={resolvedLabels.ariaLabel}
          showClose={!!onSkip}
          onClose={onSkip}
          className="py-4! px-4!"
        >
          <span
            className="fixed pointer-events-none"
            // #531: 点ではなく対象矩形を渡し、Radix が各 placement の外縁と
            // 中央を基準に配置できるようにする。padding は spotlight 専用。
            style={
              hasSpotlight && rect
                ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
                : { top: "50%", left: "50%" }
            }
            aria-hidden="true"
          />
        </CoachMark>
        </PortalContainerProvider>
      </FocusScope.FocusScope>
    </DismissableLayer.Branch>,
    document.body,
  )
}

/**
 * Onboarding 完了状態を localStorage で管理するヘルパー。
 * 複数アプリで使う際は keys を別にできるよう引数化可能。
 */

export function isCoachCompleted(key: string = COACH_KEY_DEFAULT, version: string = COACH_VERSION_DEFAULT): boolean {
  if (typeof window === "undefined") return true
  try {
    return localStorage.getItem(key) === version
  } catch {
    return true
  }
}

export function markCoachCompleted(key: string = COACH_KEY_DEFAULT, version: string = COACH_VERSION_DEFAULT): void {
  if (typeof window === "undefined") return
  try {
    localStorage.setItem(key, version)
  } catch {
    /* ignore */
  }
}

export function resetCoach(key: string = COACH_KEY_DEFAULT): void {
  if (typeof window === "undefined") return
  try {
    localStorage.removeItem(key)
  } catch {
    /* ignore */
  }
}
