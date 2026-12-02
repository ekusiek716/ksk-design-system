// issue #866: ThemeProvider の brandRamp / brandRampDark / customTheme と createBrandTheme の型契約。
// `npm run check:native`（tsc -p tsconfig.native.json）で検証される。
import { ThemeProvider, createBrandTheme, type BrandRamp, type BrandTheme } from "../../src/native"

const ramp: BrandRamp = {
  50: "#F2F7F5", 100: "#DCEBE5", 200: "#B5D3C8", 300: "#86B5A5", 400: "#5E9581",
  500: "#2F7A60", 600: "#1E5F4B", 700: "#194E3E", 800: "#143F33", 900: "#0E2B23",
}

const viaRamp = <ThemeProvider brandRamp={ramp} brandRampDark={ramp} initialMode="dark">{null}</ThemeProvider>
const built: BrandTheme = createBrandTheme(ramp, { base: "green", brandDark: ramp })
const viaTheme = <ThemeProvider customTheme={built}>{null}</ThemeProvider>
// 既存の呼び出しはそのまま
const legacy = <ThemeProvider initialName="orange" initialMode="light">{null}</ThemeProvider>

// @ts-expect-error 10 段のどれかが欠けた ramp は渡せない
const missingStep: BrandRamp = { 50: "#fff" }
// @ts-expect-error base は既存のテーマ名だけ
createBrandTheme(ramp, { base: "pita" })

void [viaRamp, viaTheme, legacy, missingStep]
