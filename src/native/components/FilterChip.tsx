import React from "react"
import { Chip, type ChipProps, type ChipSelectedAppearance } from "./Chip"

export interface FilterChipProps extends Omit<ChipProps, "shape" | "variant"> {
  /** 件数バッジ */
  count?: number
  /**
   * 選択中（`selected`）の見た目（issue #858・Web の同名 prop と同じ）。既定 `"primary"` は Brand 色の塗り、
   * `"subtle"` は淡いブランド面 + 枠。primary ボタンと同じ画面に並べるときは `"subtle"`。
   * @default "primary"
   */
  selectedAppearance?: ChipSelectedAppearance
}

/** Chip のフィルタ用プリセット（pill + filled）。 */
export function FilterChip(props: FilterChipProps) {
  return <Chip {...props} shape="pill" variant="filled" />
}
