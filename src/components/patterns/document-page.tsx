import * as React from "react"
import { cn } from "@/lib/utils"
import { formatKskLabel, useKskLabels } from "../ui/ksk-labels"
import type { ScreenLandmark } from "./screen"

/** 外枠のランドマーク。Screen の `landmark` と同じ値 */
export type DocumentPageLandmark = ScreenLandmark

export interface DocumentPageProps extends React.ComponentProps<"main"> {
  /** 画面タイトル（例: "プライバシーポリシー"）。typo-heading-2xl で描画する。 */
  title: string
  /** 最終更新日（例: "2026年7月7日"）。指定時のみ表示する。前置きの文言は KskLabelsProvider の `documentPageLastUpdated`（Provider 無しは "最終更新日：…"） */
  lastUpdated?: string
  /** 本文（通常は `<Prose sections={...} />`）。末尾の同意文等も含めて自由に渡せる。 */
  children: React.ReactNode
  /**
   * 外枠のランドマーク（Screen の `landmark` と同じ名前・同じ値）。
   * - "main"（既定）: 外枠を `<main>` にする（従来どおり。シェルの外で単体ページとして使うとき）
   * - "none": 外枠を `<div>` にし、本文の目印（landmark）を作らない。
   *   MarketingShell / AppShell / AdminShell / MobileAppShell など、**他の `<main>` の中に置く**とき
   *   （main が二重になると「本文へ移動」などランドマークの移動が壊れる）。
   *   div には役割が無いので、"none" で `aria-label` を渡しても読み上げの名前にはならない
   *   （名前付きの区画にしたいときは `role="region"` と併せて渡す）
   * @default "main"
   */
  landmark?: DocumentPageLandmark
}

/**
 * DocumentPage — プライバシーポリシー・利用規約などの静的文書ページ。
 *
 * ネイティブ版 `DocumentScreen`（`src/native/components/DocumentScreen.tsx`）に対応する
 * web 版。native はアプリ画面（Screen + AppHeader）としてスキャフォールドするが、
 * web では単体の文書ページなので命名を `DocumentPage` とした。
 * 戻るナビは native の `onBack` 相当を持たず、呼び出し側のレイアウトシェル
 * （ヘッダー・パンくず等）に委ねる。シェル（自前の `<main>` を持つ）の中に置くときは
 * `landmark="none"` を渡し、main の入れ子を避ける。
 *
 * 見出し（typo-heading-2xl）・最終更新日・本文のスペーシングを DS トークンで一元化する。
 * 本文は `Prose` に `sections` を渡すだけで描画できる。読みやすい行長として
 * `max-w-2xl`（既存 DS の文書系コンポーネントの慣習に合わせた幅）に本文を収める。
 *
 * @example
 * <DocumentPage title="プライバシーポリシー" lastUpdated="2026年7月7日">
 *   <Prose sections={POLICY_SECTIONS} />
 * </DocumentPage>
 *
 * @example シェルの中に置く
 * <AppShell header={...}>
 *   <DocumentPage title="利用規約" landmark="none">
 *     <Prose sections={TERMS_SECTIONS} />
 *   </DocumentPage>
 * </AppShell>
 */
function DocumentPage({ title, lastUpdated, children, className, landmark = "main", ...props }: DocumentPageProps) {
  const defaultLabels = useKskLabels()
  // React.ComponentProps<"main"> の ref は HTMLElement 向け。div も HTMLElement なので同じ型で渡す
  const Root = (landmark === "main" ? "main" : "div") as "main"
  return (
    <Root
      data-slot="document-page"
      className={cn("mx-auto flex w-full max-w-2xl flex-col px-4 py-10", className)}
      {...props}
    >
      <div className="flex flex-col gap-1">
        <h1 className="typo-heading-2xl text-[var(--Text-High-Emphasis)]">{title}</h1>
        {lastUpdated && (
          <p className="typo-label-sm text-[var(--Text-Low-Emphasis)]">{formatKskLabel(defaultLabels.documentPageLastUpdated, { date: lastUpdated })}</p>
        )}
      </div>
      <div className="mt-6">{children}</div>
    </Root>
  )
}

export { DocumentPage }
