/**
 * native Sheet が頼っている React Native の responder の仕組みの中身（公開の約束ではない）を、RN の版を上げたときに
 * 気付けるよう固定する。ここが落ちたら、src/native/components/Sheet.tsx の本文の onStartShouldSetPanResponder
 * （触れた時点の問い合わせを Modal の手前で止める）が効くかを確かめ直す。
 *
 * - Modal.js: RCTModalHostView は触れた時点の問い合わせに必ず true を返す（中身の誰も取らない指は Modal が持つ）
 * - ReactFabric（prod・dev）: 触れた時点・move の問い合わせの部品を回すループは、isPropagationStopped なら次の部品に
 *   聞かず、誰も responder にしない（本文が stopPropagation すると Modal は聞かれない）
 */
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"

const require = createRequire(import.meta.url)
const rnRoot = dirname(require.resolve("react-native/package.json"))
const read = (path: string) => readFileSync(join(rnRoot, path), "utf8")

describe("native Sheet が頼る RN の responder の仕組み", () => {
  it("Modal は触れた時点の問い合わせに必ず true を返す", () => {
    const modal = read("Libraries/Modal/Modal.js")
    expect(modal).toMatch(/onStartShouldSetResponder=\{this\._shouldSetResponder\}/)
    expect(modal).toMatch(/_shouldSetResponder\(\)[^{]*\{\s*return true;\s*\}/)
  })

  it.each(["Libraries/Renderer/implementations/ReactFabric-prod.js", "Libraries/Renderer/implementations/ReactFabric-dev.js"])(
    "%s: 問い合わせのループは isPropagationStopped で止まる",
    (path) => {
      const source = read(path)
      // ResponderEventPlugin が shouldSet の問い合わせ（startShouldSetResponder / moveShouldSetResponder）の部品を回し、
      // 最初に true を返した部品を responder にするループ（prod は 817〜842 行、dev は 16396〜16425 行あたり）。
      // 部品を呼ぶ前に毎回 isPropagationStopped を見る形。変数名が変わって落ちたら、形が残っているかを読んで直す
      expect(source).toMatch(/moveShouldSetResponder/)
      expect(source).toMatch(/!\s*\w+\.isPropagationStopped\(\);\s*depthA\+\+\s*\)\s*\{\s*if\s*\(\s*\w+\[depthA\]\(/)
    },
  )
})
