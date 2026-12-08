// DocumentPage の landmark（Screen と同じ名前・同じ値）の型。
// tsconfig.type-tests.json → npm run check で検査する。
import * as React from "react"
import { DocumentPage } from "../../src/components/patterns/document-page"
import type { DocumentPageLandmark, ScreenLandmark } from "../../src/index"

// Screen の値とずれていないこと（どちら向きにも代入できる）
const fromScreen: DocumentPageLandmark = "none" as ScreenLandmark
const toScreen: ScreenLandmark = "main" as DocumentPageLandmark

const ref = React.createRef<HTMLElement>()

export const pages = (
  <>
    <DocumentPage title="a">本文</DocumentPage>
    <DocumentPage title="b" landmark="main" ref={ref}>本文</DocumentPage>
    <DocumentPage title="c" landmark="none" ref={ref}>本文</DocumentPage>
    {/* @ts-expect-error Screen に無い値は受け付けない */}
    <DocumentPage title="d" landmark="region">本文</DocumentPage>
  </>
)

export { fromScreen, toScreen }
