import { ScrollRow } from "../../src/components/patterns/scroll-row"

// 読み上げ名は aria-label か aria-labelledby のどちらかが必須（issue #1076）
const byLabel = <ScrollRow aria-label="おすすめ" />
const byHeading = <ScrollRow aria-labelledby="heading" />
// @ts-expect-error 読み上げ名が無い列は作れない
const unnamed = <ScrollRow itemWidth="46%" />
// className / style はルート、contentClassName は ul。ref は ul の型
const placed = (
  <ScrollRow
    aria-label="おすすめ"
    className="mt-8"
    style={{ maxWidth: 320 }}
    contentClassName="px-8 scroll-px-8"
    previousLabel="前の場所"
    nextLabel="次の場所"
    ref={(node: HTMLUListElement | null) => void node}
  />
)

void [byLabel, byHeading, unnamed, placed]
