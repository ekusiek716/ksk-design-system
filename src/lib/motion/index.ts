/**
 * さわり心地の土台（ばね・速度・着地の予測・端の抵抗）。Web と native の共通の純粋な関数。
 * 原則と部品ごとの対応は docs/motion-feel.md。
 */
export {
  createSpringAnimator,
  isSpringAtRest,
  springPresets,
  springToPhysics,
  stepSpring,
} from "./spring"
export type {
  SpringAnimator,
  SpringAnimatorOptions,
  SpringConfig,
  SpringFrame,
  SpringPhysics,
  SpringPresetName,
  SpringRestOptions,
  SpringState,
} from "./spring"
export { createVelocityTracker } from "./velocity"
export type { VelocityTracker, VelocityTrackerOptions } from "./velocity"
export { decelerationRates, pickSnapPoint, projectMomentum, projectPosition, SNAP_FLICK_VELOCITY } from "./projection"
export type { PickSnapPointOptions } from "./projection"
export type { SnapChoice } from "./projection"
export { RUBBER_BAND_CONSTANT, rubberBand, rubberBandClamp } from "./rubber-band"
