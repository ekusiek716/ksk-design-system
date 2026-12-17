import * as React from "react"
import { cn } from "@/lib/utils"
import { useKskLabels } from "../ui/ksk-labels"
import { useHaptic } from "@/lib/haptics"
import { createVelocityTracker, decelerationRates, pickSnapPoint, rubberBandClamp, springPresets, type SpringConfig } from "@/lib/motion"
import { rubberBandClampInverse } from "@/lib/motion/rubber-band"
import { prefersReducedMotion, useSpringDriver } from "@/lib/use-spring-driver"

export interface SwipeAction {
  label: string
  icon?: React.ReactNode
  onClick: () => void
  variant?: "default" | "destructive"
}

interface SwipeRowProps {
  children: React.ReactNode
  actions?: SwipeAction[]
  /** スワイプで開く方向 */
  side?: "left" | "right"
  className?: string
  /**
   * アクション群をまとめる group のラベル（支援技術向け）。
   * 省略時は KskLabelsProvider の `swipeRowActions`（Provider 無しは "行の操作"。locale="en" で "Row actions"）。
   */
  actionsLabel?: string
}

const ACTION_WIDTH = 72 // px per action
/** この距離（px）を超えて横に動いたら初めてスワイプとみなす（issue #794） */
const DRAG_THRESHOLD = 8

/**
 * 動き（docs/motion-feel.md）:
 * - 掴んでいる間は指に 1:1。開く側・閉じる側の端を越えた分は rubberBandClamp で粘る
 *   （開く側へ引きすぎた分は、アクションの帯を伸ばして隙間を見せない）。
 * - 離したら、離した瞬間の速度から「勢いのまま止まる位置」を予測し（decelerationRates.fast）、
 *   近い方（開く・閉じる）へ、その速度を初速にしたばねで落ち着く。短く速く払っても開閉する。
 * - 動いている途中で掴むと、その瞬間に見えている位置から指に付いてくる（跳ばない）。
 *   掴んだだけで離した（タップ・縦スクロール）なら、元の行き先へ動きを続ける。
 * - 開閉が決まって状態が変わったとき、触覚（"light"）を出す（HapticsProvider / configureHaptics）。
 * - 動きを減らす設定のときは、離した後のばねを使わず行き先へ置く（指に付いてくる動きはそのまま）。
 * transform は要素へ直接書き、指の移動ごとに React を描き直さない。
 */
function SwipeRow({ children, actions = [], side = "right", className, actionsLabel: actionsLabelProp }: SwipeRowProps) {
  const defaultLabels = useKskLabels()
  const actionsLabel = actionsLabelProp ?? defaultLabels.swipeRowActions
  const haptic = useHaptic()
  const driver = useSpringDriver()
  const [tracker] = React.useState(() => createVelocityTracker())
  const startX = React.useRef(0)
  const startOffset = React.useRef(0)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const actionsRef = React.useRef<HTMLDivElement>(null)
  /** 今見えている位置（px）。side="right" は負、side="left" は正の向きに開く */
  const positionRef = React.useRef(0)
  /** 開いている（開く向きへ動いている）か。開閉の行き先 */
  const openRef = React.useRef(false)
  /** 掴んだ時点で開いていたか（離したときに状態が変わったら触覚を出す） */
  const openAtGrab = React.useRef(false)
  /** 動いている途中で掴んで止めたか（ドラッグにならずに離したら、動きを続ける） */
  const caughtMidFlight = React.useRef(false)

  const maxOffset = actions.length * ACTION_WIDTH
  const sign = side === "right" ? -1 : 1

  const write = (x: number) => {
    positionRef.current = x
    const content = containerRef.current
    if (content) content.style.transform = x === 0 ? "" : `translateX(${x}px)`
    // 開く側へ引きすぎた分は、アクションの帯を伸ばして行との隙間を埋める
    const group = actionsRef.current
    if (group) group.style.width = `${Math.max(maxOffset, sign * x)}px`
  }

  const snapTo = (open: boolean, velocity = 0, config: SpringConfig = springPresets.standard) => {
    openRef.current = open
    const target = open ? sign * maxOffset : 0
    if (prefersReducedMotion()) {
      driver.stop()
      write(target)
      return
    }
    driver.start({ from: positionRef.current, to: target, velocity, config, onFrame: write })
  }

  // 開く幅・向きが変わったら、動きを止めて今の開閉の位置へ置き直す（最初の描画では 0 のまま）
  const geometryKey = `${maxOffset}:${side}`
  const prevGeometryKey = React.useRef(geometryKey)
  React.useEffect(() => {
    if (prevGeometryKey.current === geometryKey) return
    prevGeometryKey.current = geometryKey
    driver.stop()
    write(openRef.current ? sign * maxOffset : 0)
  })

  // issue #794: pointerdown の時点ではポインタを握らない。握ると children の
  // ボタン・リンクへの click が行本体に横取りされる（pointerup の付け替え先が行本体になり、
  // click は共通祖先＝行本体へ投げられる）。pointerdown では開始位置を記録するだけにし、
  // 横移動が DRAG_THRESHOLD を超えて横方向が優勢になった時点で初めてドラッグを確定し、
  // setPointerCapture する（Sheet のマウス経路と同じ方式）。縦方向が優勢なら記録を
  // 破棄して縦スクロール（touch-pan-y）に譲る。
  const pendingPointerId = React.useRef<number | null>(null)
  const startY = React.useRef(0)
  const draggingRef = React.useRef(false)
  // ドラッグ確定後に飛んでくる click を 1 回だけ握りつぶす（スワイプ直後の子の誤発火防止）
  const suppressClick = React.useRef(false)

  /** ドラッグにならずに記録を捨てたとき、掴んで止めた動きを元の行き先へ続ける */
  const abandonPending = () => {
    pendingPointerId.current = null
    if (caughtMidFlight.current) {
      caughtMidFlight.current = false
      snapTo(openRef.current)
    }
  }

  const updateOffset = (clientX: number) => {
    const raw = startOffset.current + (clientX - startX.current)
    // side="right": 左方向(負)に開く → [-maxOffset, 0]、side="left": 右方向(正)に開く → [0, maxOffset]。
    // 範囲の外は止めずに粘らせる
    const min = side === "right" ? -maxOffset : 0
    const max = side === "right" ? 0 : maxOffset
    write(rubberBandClamp(raw, min, max, maxOffset))
  }

  const handlePointerDown = (e: React.PointerEvent) => {
    // マウスの右クリック・中クリックではドラッグ状態に入らない
    if (e.pointerType === "mouse" && e.button !== 0) return
    // 2 本目以降の指（isPrimary=false）・ドラッグ中の別ポインタは無視する。上書きすると
    // 1 本目の pointerup が id 不一致で捨てられ、行がスナップせず止まる。
    if (e.isPrimary === false || draggingRef.current) return
    // 動いている途中なら、その場で止める（見えている位置から掴む。目標の位置へ跳ばない）
    caughtMidFlight.current = driver.stop() !== null
    pendingPointerId.current = e.pointerId
    draggingRef.current = false
    startX.current = e.clientX
    startY.current = e.clientY
    // 端を越えた位置（ばねの行き過ぎ・粘っている途中）で掴んだら、抵抗を掛ける前の位置を起点にする
    // （見えている位置のままだと、もう一度抵抗が掛かって指と逆向きに跳ぶ）
    startOffset.current = rubberBandClampInverse(
      positionRef.current,
      side === "right" ? -maxOffset : 0,
      side === "right" ? 0 : maxOffset,
      Math.max(maxOffset, 1),
    )
    openAtGrab.current = openRef.current
    tracker.reset()
    tracker.add(e.clientX, e.timeStamp)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pendingPointerId.current !== e.pointerId) return
    if (!draggingRef.current) {
      // ドラッグ確定前はポインタを握っていないため、行の外で離した pointerup は届かない。
      // ボタンが押されていないマウスの move は「既に離した」とみなし記録を破棄する
      // （残すと、後でボタンを押さずに行へ戻ったときに行がカーソルに付いて動く）。
      if (e.pointerType === "mouse" && (e.buttons & 1) === 0) {
        abandonPending()
        return
      }
      tracker.add(e.clientX, e.timeStamp)
      const dx = e.clientX - startX.current
      const dy = e.clientY - startY.current
      if (Math.abs(dx) <= DRAG_THRESHOLD && Math.abs(dy) <= DRAG_THRESHOLD) return
      if (Math.abs(dx) <= Math.abs(dy)) {
        // 縦方向が優勢: スワイプではなくスクロール。以後このポインタは追わない
        abandonPending()
        return
      }
      draggingRef.current = true
      caughtMidFlight.current = false
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // setPointerCapture は未対応環境・既に解放済みのポインタで例外を投げるため無視
      }
    } else {
      tracker.add(e.clientX, e.timeStamp)
    }
    updateOffset(e.clientX)
  }

  const handlePointerUp = (e: React.PointerEvent) => {
    if (pendingPointerId.current !== e.pointerId) return
    if (!draggingRef.current) {
      abandonPending()
      return
    }
    pendingPointerId.current = null
    draggingRef.current = false
    const cancelled = e.type !== "pointerup"
    if (!cancelled) {
      suppressClick.current = true
      // click は pointerup と同じ入力処理の中で続けて届く。届かなかった場合に
      // 次のクリックまで握りつぶさないよう、次の tick で解除する。
      window.setTimeout(() => {
        suppressClick.current = false
      }, 0)
    }
    // 離した瞬間の速度で、勢いのまま止まる位置に近い方（閉じる 0 / 開く ±maxOffset）を選ぶ
    const velocity = cancelled ? 0 : tracker.velocity(e.timeStamp)
    const { index } = pickSnapPoint(positionRef.current, velocity, [0, sign * maxOffset], decelerationRates.fast)
    const open = index === 1
    if (open !== openAtGrab.current) haptic("light")
    // 勢いを持って離したときだけ、少し行き過ぎる momentum のばねで着地する
    snapTo(open, velocity, velocity !== 0 ? springPresets.momentum : springPresets.standard)
  }

  // ドラッグ確定前（ポインタを握る前）に行の外へ出たら、外で離した pointerup は届かない。
  // 掴んで止めた動きが途中で止まったままにならないよう、ここで記録を捨てて動きを続ける
  const handlePointerLeave = (e: React.PointerEvent) => {
    if (pendingPointerId.current !== e.pointerId || draggingRef.current) return
    abandonPending()
  }

  const handleClickCapture = (e: React.MouseEvent) => {
    if (!suppressClick.current) return
    suppressClick.current = false
    e.preventDefault()
    e.stopPropagation()
  }

  const close = () => snapTo(false)
  const open = () => snapTo(true)

  // キーボード / スクリーンリーダー用の到達経路（issue #342 web 側）。
  // スワイプはポインタ操作でしか開けないため、actions グループに
  // フォーカスが入った瞬間に開き、グループの外へ抜けたら閉じる。
  // inert で常時隠すと Tab / VoiceOver からアクションへ到達できなくなるため、
  // フォーカス時だけ視覚的にも開いて到達可能にする（レイアウト自体は不変）。
  const handleActionsFocus = () => open()
  const handleActionsBlur = (e: React.FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) close()
  }

  if (actions.length === 0) {
    return <div className={className}>{children}</div>
  }

  return (
    <div className={cn("relative overflow-hidden", className)}>
      {/* Action buttons — 常にフォーカス・読み上げ可能。閉じている間は主コンテンツの
          背後に視覚的に隠れるが、フォーカスが入ると自動で開く（inert は使わない）。 */}
      <div
        ref={actionsRef}
        role="group"
        aria-label={actionsLabel}
        className={cn(
          "absolute inset-y-0 flex",
          side === "right" ? "right-0" : "left-0"
        )}
        style={{ width: maxOffset }}
        onFocus={handleActionsFocus}
        onBlur={handleActionsBlur}
      >
        {actions.map((action, i) => (
          <button
            key={i}
            type="button"
            onClick={() => { action.onClick(); close() }}
            className={cn(
              "flex flex-1 min-w-[72px] flex-col items-center justify-center gap-1 typo-label-xs font-medium transition-colors",
              "focus-visible:outline-hidden focus-visible:ring-[3px] focus-visible:ring-[var(--Focus-High-Emphasis)]",
              action.variant === "destructive"
                ? "bg-[var(--Caution-Base)] text-[var(--Text-on-Inverse)] hover:bg-[var(--Hover-Destructive-Button)]"
                : "bg-[var(--Surface-Secondary)] text-[var(--Text-High-Emphasis)] hover:bg-[var(--Border-Medium-Emphasis)]"
            )}
          >
            {action.icon && <span className="text-current">{action.icon}</span>}
            {action.label}
          </button>
        ))}
      </div>

      {/* Main content */}
      <div
        ref={containerRef}
        className="relative bg-[var(--Surface-Primary)] touch-pan-y select-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onClickCapture={handleClickCapture}
      >
        {children}
      </div>
    </div>
  )
}

export { SwipeRow }
export type { SwipeRowProps }
