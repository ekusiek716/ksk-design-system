#!/usr/bin/env node
/**
 * プラットフォーム横断トークン生成スクリプト（Web 以外＝RN/Expo・将来の native 向け）
 *
 * 目的:
 *   tokens.json（機械可読の単一の真実）＋ CSS テーマ（per-theme Brand ランプの正本）から、
 *   CSS var() / color-mix() に依存しない「完全解決済み」のトークンを生成する。
 *   Web は CSS（preset.css / themes/*.css）を消費し続け、RN/Expo はこの生成物を消費する
 *   ＝ 値の出どころを 1 つ（tokens.json + CSS テーマ）に保ったままマルチプラットフォーム化する。
 *
 * 設計メモ:
 * - per-theme の Brand ランプは tokens.json に無く CSS が正本（例: orange-600=#C2410C は
 *   primitive orange-700 で、単純な orange ランプではない）。よって Brand は
 *   default → src/styles/primitive.css、その他 → src/themes/<name>.css を正規表現で読む。
 * - semantic / semanticDark の値は `var(--Primitive-...)` 参照と
 *   `color-mix(in srgb, <inner> N%, transparent)`（＝ inner を不透明度 N% にするだけ）と
 *   生の rgba/#hex の 3 種。前 2 つを解決し、テーマ×モードごとに resolved な値にする。
 * - categorical / brandExternal はテーマ・モード非依存の固定値なので scales 側に 1 度だけ出す。
 * - typography は RN 仕様に変換（lineHeight は絶対px、letterSpacing は em→px、weight は文字列）。
 * - motion（動きの時間・イージング）と zIndex（重なり順）は CSS が正本（src/styles/motion.css /
 *   z-index.css の :root）。tokens.json に二重定義せず、正規表現で読んで scales.motion / scales.zIndex に出す。
 *   Web と native で値がずれないよう、読めない・必須の名前が無いときは throw する（fail-loud）。
 * - 黙って壊れた出力を出さない: 解決できない var を踏んだら throw（fail-loud）。
 *
 * Usage:
 *   node scripts/generate-platform-tokens.mjs           # 生成
 *   node scripts/generate-platform-tokens.mjs --check    # 生成せず既存と比較。差分があれば exit 1（CI 用）
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OUT_DIR = join(ROOT, 'src', 'tokens', 'native');
const CHECK = process.argv.includes('--check');

const tokens = JSON.parse(readFileSync(join(ROOT, 'tokens.json'), 'utf8'));
const THEMES = Object.keys(tokens.themes); // default, blue, orange, green, violet

/**
 * 生成物の provenance（issue #414）。
 * tokens.json の meta.lastUpdated は手書きで更新漏れが起きるため信用しない。
 * 当初は git log の日付を使ったが、CI の shallow clone やブランチ状態で
 * 日付がぶれて --check が環境依存で落ちた（PR #435 で発覚）。
 * 内容ハッシュなら「tokens.json のどの内容から生成されたか」を
 * どの環境でも決定的に示せる。
 */
const TOKENS_CONTENT_HASH = createHash('sha256')
  .update(readFileSync(join(ROOT, 'tokens.json')))
  .digest('hex')
  .slice(0, 12);
const TOKENS_LAST_UPDATED = `sha256:${TOKENS_CONTENT_HASH}`;

/* ---------- color utils ---------- */

function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** 色（#hex / rgba / rgb）に不透明度を掛けて rgba 文字列にする（color-mix(..., transparent) の解決用） */
function applyAlpha(color, alpha) {
  if (color.startsWith('#')) {
    const { r, g, b } = hexToRgb(color);
    return `rgba(${r}, ${g}, ${b}, ${round2(alpha)})`;
  }
  const m = color.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const parts = m[1].split(',').map((s) => s.trim());
    const [r, g, b] = parts;
    const a = parts[3] != null ? parseFloat(parts[3]) : 1;
    return `rgba(${r}, ${g}, ${b}, ${round2(a * alpha)})`;
  }
  return color;
}

/* ---------- primitive 辞書（テーマ非依存） ---------- */

function pascalDash(key) {
  return key
    .split('-')
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join('-');
}

// 'Gray-500' -> '#6B7280', 'White' -> '#FFFFFF', 'Gray-Alpha-800' -> 'rgba(...)'
const primitiveDict = {};
for (const [fam, val] of Object.entries(tokens.colors.primitive)) {
  const Fam = pascalDash(fam);
  if (typeof val === 'string') {
    primitiveDict[Fam] = val;
  } else {
    for (const [shade, v] of Object.entries(val)) primitiveDict[`${Fam}-${shade}`] = v;
  }
}

/* ---------- per-theme Brand ランプ（CSS が正本） ---------- */

function parseBrandRamp(cssPath) {
  const css = readFileSync(cssPath, 'utf8');
  const ramp = {};
  const re = /--Primitive-Brand-(\d+):\s*(#[0-9A-Fa-f]+)/g;
  let m;
  while ((m = re.exec(css))) ramp[`Brand-${m[1]}`] = m[2].toUpperCase();
  return ramp;
}

function brandDictFor(theme) {
  const cssPath =
    theme === 'default'
      ? join(ROOT, 'src', 'styles', 'primitive.css')
      : join(ROOT, 'src', 'themes', `${theme}.css`);
  const ramp = parseBrandRamp(cssPath);
  if (Object.keys(ramp).length === 0) {
    throw new Error(`Brand ramp not found for theme "${theme}" in ${cssPath}`);
  }
  return ramp;
}

/* ---------- 値の解決 ---------- */

function resolveColor(value, brandDict, ctx) {
  if (typeof value !== 'string') return value;
  const v = value.trim();

  const varMatch = v.match(/^var\(--Primitive-(.+?)\)$/);
  if (varMatch) {
    const key = varMatch[1]; // 'Brand-500' / 'Gray-900' / 'White-Alpha-1000' / 'White'
    const resolved = brandDict[key] ?? primitiveDict[key];
    if (resolved == null) throw new Error(`Unresolved primitive var: ${value} (at ${ctx})`);
    return resolved;
  }

  const mixMatch = v.match(/^color-mix\(in srgb,\s*(.+?)\s+(\d+(?:\.\d+)?)%,\s*transparent\)$/);
  if (mixMatch) {
    const inner = resolveColor(mixMatch[1].trim(), brandDict, ctx);
    const pct = parseFloat(mixMatch[2]) / 100;
    return applyAlpha(inner, pct);
  }

  // 生の #hex / rgba / その他はそのまま
  return v;
}

/** semantic グループ（surface/text/... のネスト）を resolved な値に変換 */
function resolveGroups(source, brandDict, modeLabel) {
  const out = {};
  for (const [group, entries] of Object.entries(source)) {
    if (group === '_doc') continue;
    if (group === 'categorical' || group === 'brandExternal') continue; // テーマ非依存 → scales へ
    out[group] = {};
    for (const [role, value] of Object.entries(entries)) {
      if (role === '_doc') continue;
      out[group][role] = resolveColor(value, brandDict, `${modeLabel}.${group}.${role}`);
    }
  }
  return out;
}

const themes = {};
for (const theme of THEMES) {
  const brandDict = brandDictFor(theme);
  themes[theme] = {
    light: resolveGroups(tokens.colors.semantic, brandDict, `${theme}.light`),
    dark: resolveGroups(tokens.colors.semanticDark, brandDict, `${theme}.dark`),
  };
}

/* ---------- scales（テーマ・モード非依存） ---------- */

function pxNum(v) {
  return typeof v === 'string' ? parseFloat(v) : v;
}

function convertTypeStyle(style) {
  const size = pxNum(style.size);
  const out = { fontSize: size, fontWeight: String(style.weight) };
  if (style.lineHeight != null) out.lineHeight = Math.round(size * style.lineHeight);
  if (style.letterSpacing != null) out.letterSpacing = round2(parseFloat(style.letterSpacing) * size);
  return out;
}

function convertTypography(node) {
  // 'size' を持てば葉スタイル、なければネスト
  if (node && typeof node === 'object' && 'size' in node) return convertTypeStyle(node);
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === '_doc' || k === 'restriction') continue;
    out[k] = convertTypography(v);
  }
  return out;
}

const SHADOW_ELEVATION = { sm: 1, md: 3, lg: 8, dialog: 12, tooltip: 6 };
function convertShadows(src) {
  const out = {};
  for (const [k, v] of Object.entries(src)) {
    if (k === '_doc') continue;
    // boxShadow 文字列は RN 0.76+（New Arch）と Web で利用可。elevation は Android フォールバック。
    out[k] = { boxShadow: v, elevation: SHADOW_ELEVATION[k] ?? 2 };
  }
  return out;
}

function convertTouchTargets(src) {
  const out = {};
  for (const [k, v] of Object.entries(src)) {
    if (k === '_doc') continue;
    const t = {};
    if (v.min != null) t.min = pxNum(v.min);
    if (v.recommended != null) t.recommended = pxNum(v.recommended);
    if (v.hitSlop != null) t.hitSlop = v.hitSlop; // 注記文字列（実効44px確保のヒント）
    out[k] = t;
  }
  return out;
}

function convertBreakpoints(src) {
  const out = {};
  for (const [group, entries] of Object.entries(src ?? {})) {
    if (group === '_doc') continue;
    out[group] = {};
    for (const [name, breakpoint] of Object.entries(entries)) {
      if (name === '_doc') continue;
      out[group][name] = {
        ...breakpoint,
        value: pxNum(breakpoint.value),
      };
    }
  }
  return out;
}

function convertCategorical(src) {
  const out = {};
  for (const [k, v] of Object.entries(src)) {
    if (k === '_doc') continue;
    out[k] = { hue: v.hue, base: v.base, subtle: v.subtle, bold: v.bold };
  }
  return out;
}

/* ---------- motion / zIndex（CSS が正本） ---------- */

/** CSS のコメントを落とす（コメント内の説明文にある `--Z-Modal` 等を宣言と誤認しない） */
function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** `Sheet-Enter` / `SkipLink` → `sheetEnter` / `skipLink` */
function camelFromCssName(name) {
  return name
    .split('-')
    .map((part, i) => (i === 0 ? part[0].toLowerCase() : part[0].toUpperCase()) + part.slice(1))
    .join('');
}

/** 宣言（パターンの一致数）と、読み取れた件数が違えば throw する */
function assertAllDeclarationsRead(group, css, declarationPattern, readCount) {
  const declared = [...css.matchAll(declarationPattern)].length;
  if (declared !== readCount) {
    throw new Error(`${group}: CSS に ${declared} 件の宣言がありますが、${readCount} 件しか読めませんでした（書き方を確認）`);
  }
}

function assertRequiredKeys(group, actual, required) {
  const missing = required.filter((key) => !(key in actual));
  if (missing.length > 0) {
    throw new Error(`${group}: CSS から読めない必須トークンがあります: ${missing.join(', ')}`);
  }
}

const REQUIRED_MOTION_DURATIONS = ['fast', 'base', 'slow', 'slower', 'sheetEnter', 'sheetSettle', 'ring', 'crossfade', 'press'];
const REQUIRED_MOTION_EASINGS = ['standard', 'emphasized', 'accelerate', 'decelerate', 'bounce', 'press'];
const REQUIRED_MOTION_PRESS_SCALES = ['strong', 'medium', 'weak'];
const REQUIRED_MOTION_SPRINGS = ['standard', 'momentum'];

/** 小数を 4 桁に丸める（換算した stiffness / damping の浮動小数の端数で生成物が揺れないように） */
function round4(n) {
  return Math.round(n * 10000) / 10000;
}

/**
 * --Motion-Spring-{Name}-Damping-Ratio / --Motion-Spring-{Name}-Response（ms）を読み、
 * Apple 式の 2 値と、native の Animated.spring に渡す物理の 3 値（質量 1）を並べて返す。
 *   stiffness = (2π / 応答秒)²、damping = 4π × 減衰比 / 応答秒
 */
function convertSprings(root) {
  const parts = {};
  for (const m of root.matchAll(/--Motion-Spring-([A-Za-z]+)-(Damping-Ratio|Response):\s*([^;]+);/g)) {
    const name = camelFromCssName(m[1]);
    const raw = m[3].trim();
    parts[name] ??= {};
    if (m[2] === 'Response') {
      const ms = raw.match(/^(\d+(?:\.\d+)?)ms$/);
      if (!ms) throw new Error(`motion.spring: --Motion-Spring-${m[1]}-Response は ms で書いてください: ${raw}`);
      parts[name].response = Number(ms[1]) / 1000;
    } else {
      const ratio = Number(raw);
      if (!Number.isFinite(ratio) || ratio <= 0) {
        throw new Error(`motion.spring: --Motion-Spring-${m[1]}-Damping-Ratio を読めません: ${raw}`);
      }
      parts[name].dampingRatio = ratio;
    }
  }
  assertAllDeclarationsRead(
    'motion.spring',
    root,
    /--Motion-Spring-[A-Za-z-]+\s*:/g,
    Object.values(parts).reduce((n, p) => n + Object.keys(p).length, 0)
  );
  const spring = {};
  for (const [name, p] of Object.entries(parts)) {
    if (p.dampingRatio === undefined || p.response === undefined || !(p.response > 0)) {
      throw new Error(`motion.spring: ${name} は Damping-Ratio と Response（0 より大きい）の両方が要ります`);
    }
    spring[name] = {
      dampingRatio: p.dampingRatio,
      response: p.response,
      stiffness: round4(((2 * Math.PI) / p.response) ** 2),
      damping: round4((4 * Math.PI * p.dampingRatio) / p.response),
      mass: 1,
    };
  }
  assertRequiredKeys('motion.spring', spring, REQUIRED_MOTION_SPRINGS);
  return spring;
}

/**
 * src/styles/motion.css の :root（prefers-reduced-motion の再定義より前）から
 * duration（ms の数値）と easing（cubic-bezier の 4 つ組）を読む。
 * 旧名の alias（--Motion-Easing-Snappy 等。`var(...)` で別名を指す）は実カーブではないので出さない。
 */
function convertMotion(cssPath) {
  const css = stripCssComments(readFileSync(cssPath, 'utf8'));
  const mediaAt = css.indexOf('@media');
  const root = mediaAt === -1 ? css : css.slice(0, mediaAt);
  const duration = {};
  for (const m of root.matchAll(/--Motion-Duration-([A-Za-z-]+):\s*(\d+(?:\.\d+)?)ms;/g)) {
    duration[camelFromCssName(m[1])] = Number(m[2]);
  }
  const easing = {};
  for (const m of root.matchAll(/--Motion-Easing-([A-Za-z-]+):\s*cubic-bezier\(([^)]+)\);/g)) {
    const curve = m[2].split(',').map((n) => Number(n.trim()));
    if (curve.length !== 4 || curve.some((n) => !Number.isFinite(n))) {
      throw new Error(`motion: --Motion-Easing-${m[1]} の cubic-bezier を読めません: ${m[2]}`);
    }
    easing[camelFromCssName(m[1])] = curve;
  }
  // 押下の縮み率（--Motion-Press-Scale-*。0〜1 の小数）。動きを減らす設定の 1 は @media の中なので読まない
  const pressScale = {};
  for (const m of root.matchAll(/--Motion-Press-Scale-([A-Za-z-]+):\s*(\d+(?:\.\d+)?);/g)) {
    pressScale[camelFromCssName(m[1])] = Number(m[2]);
  }
  // 書き方の違い（末尾の ; 省略・秒単位・var() で別名を指す等）で新しいトークンを黙って落とさない
  assertAllDeclarationsRead('motion.duration', root, /--Motion-Duration-[A-Za-z-]+\s*:/g, Object.keys(duration).length);
  assertAllDeclarationsRead('motion.easing', root, /--Motion-Easing-[A-Za-z-]+\s*:\s*cubic-bezier/g, Object.keys(easing).length);
  assertRequiredKeys('motion.duration', duration, REQUIRED_MOTION_DURATIONS);
  assertAllDeclarationsRead('motion.pressScale', root, /--Motion-Press-Scale-[A-Za-z-]+\s*:/g, Object.keys(pressScale).length);
  assertRequiredKeys('motion.easing', easing, REQUIRED_MOTION_EASINGS);
  assertRequiredKeys('motion.pressScale', pressScale, REQUIRED_MOTION_PRESS_SCALES);
  const spring = convertSprings(root);
  return { duration, easing, pressScale, spring };
}

const REQUIRED_Z_INDEX = [
  'base',
  'raised',
  'sticky',
  'nav',
  'floating',
  'overlay',
  'modal',
  'alertOverlay',
  'alert',
  'coachmarkOverlay',
  'coachmark',
  'popover',
  'toast',
  'tooltip',
  'skipLink',
];

/** src/styles/z-index.css の `--Z-*` を読む（Web の重なり順の唯一の定義元） */
function convertZIndex(cssPath) {
  const css = stripCssComments(readFileSync(cssPath, 'utf8'));
  const out = {};
  for (const m of css.matchAll(/--Z-([A-Za-z-]+):\s*(-?\d+);/g)) {
    out[camelFromCssName(m[1])] = Number(m[2]);
  }
  assertAllDeclarationsRead('zIndex', css, /--Z-[A-Za-z0-9-]+\s*:/g, Object.keys(out).length);
  assertRequiredKeys('zIndex', out, REQUIRED_Z_INDEX);
  return out;
}

const REQUIRED_SECTION_SPACING = ['xs', 'sm', 'md', 'lg', 'xl', '2xl'];
function convertSectionSpacing(src) {
  if (!src || typeof src !== 'object' || Array.isArray(src)) {
    throw new Error('tokens.spacing.section must be an object');
  }

  const out = {};
  for (const key of REQUIRED_SECTION_SPACING) {
    if (!(key in src)) {
      throw new Error(`tokens.spacing.section.${key} is required`);
    }
    const value = pxNum(src[key]);
    if (!Number.isFinite(value)) {
      throw new Error(`tokens.spacing.section.${key} must be a numeric px value`);
    }
    out[key] = value;
  }
  return out;
}

const scales = {
  spacing: {
    unit: pxNum(tokens.spacing.unit),
    scale: tokens.spacing.scale.slice(),
    section: convertSectionSpacing(tokens.spacing.section),
  },
  breakpoints: convertBreakpoints(tokens.breakpoints),
  // native は Tailwind クラスの px ミラー制約が無いため、borderRadiusNative が
  // あればそちらを優先する（web の borderRadius は Tailwind 実描画 px の正本）。
  borderRadius: Object.fromEntries(
    Object.entries(tokens.borderRadiusNative ?? tokens.borderRadius)
      .filter(([k]) => k !== '_doc')
      .map(([k, v]) => [k, pxNum(v)])
  ),
  typography: convertTypography(tokens.typography),
  shadows: convertShadows(tokens.shadows),
  touchTargets: convertTouchTargets(tokens.touchTargets),
  // 動き・重なり順は Web の CSS が正本（tokens.json には置かない）。native が値を直書きしないための写し
  motion: convertMotion(join(ROOT, 'src', 'styles', 'motion.css')),
  zIndex: convertZIndex(join(ROOT, 'src', 'styles', 'z-index.css')),
  // elevation: Button などに触感を持たせる立体感トークン（offset / bottomBorderWidth）
  elevation: tokens.elevation
    ? Object.fromEntries(
        Object.entries(tokens.elevation)
          .filter(([k]) => k !== '_doc')
          .map(([k, v]) => [
            k,
            {
              offset: pxNum(v.offset),
              bottomBorderWidth: pxNum(v.bottomBorderWidth),
            },
          ])
      )
    : {},
  categorical: convertCategorical(tokens.colors.semantic.categorical),
  brandExternal: { ...tokens.colors.semantic.brandExternal },
};

/* ---------- 出力ファイル生成 ---------- */

const BANNER = `// =============================================================
// このファイルは scripts/generate-platform-tokens.mjs により自動生成されています。
// 直接編集しないでください。tokens.json / src/themes/*.css を変更し、
// \`npm run generate:tokens\` を実行してください。
// source: tokens.json v${tokens.meta.version} (${TOKENS_LAST_UPDATED})
// =============================================================
`;

function tsConst(name, value) {
  return `${BANNER}\nexport const ${name} = ${JSON.stringify(value, null, 2)} as const;\n`;
}

const filePrimitives = tsConst('primitives', primitiveDict);
const fileThemes = tsConst('themes', themes);
const fileScales = tsConst('scales', scales);

const fileIndex = `${BANNER}
import { themes } from './themes';
import { scales } from './scales';
import { primitives } from './primitives';

export { themes } from './themes';
export { scales } from './scales';
export { primitives } from './primitives';

export type ThemeName = keyof typeof themes;
export type ColorMode = 'light' | 'dark';
export type ResolvedTheme = (typeof themes)[ThemeName][ColorMode];

/**
 * 指定テーマ×モードの解決済みカラートークンを返す。
 * 例: getTheme('orange', 'dark').surface.primary
 */
export function getTheme(name: ThemeName, mode: ColorMode = 'light'): ResolvedTheme {
  return themes[name][mode];
}

export const themeNames = Object.keys(themes) as ThemeName[];

// scales / primitives は再エクスポート済み。利用側の参照保持のため明示。
void scales;
void primitives;
`;

const fileJson = JSON.stringify(
  { meta: tokens.meta, themeNames: THEMES, primitives: primitiveDict, themes, scales },
  null,
  2
) + '\n';

const outputs = {
  'primitives.ts': filePrimitives,
  'themes.ts': fileThemes,
  'scales.ts': fileScales,
  'index.ts': fileIndex,
  'tokens.native.json': fileJson,
};

/* ---------- write / check ---------- */

if (CHECK) {
  const stale = [];
  for (const [name, content] of Object.entries(outputs)) {
    const p = join(OUT_DIR, name);
    if (!existsSync(p) || readFileSync(p, 'utf8') !== content) stale.push(name);
  }
  if (stale.length > 0) {
    console.error(
      `✗ platform tokens が古いです（${stale.join(', ')}）。\n  \`npm run generate:tokens\` を実行してください。`
    );
    process.exit(1);
  }
  console.log('✓ platform tokens は最新です');
} else {
  mkdirSync(OUT_DIR, { recursive: true });
  for (const [name, content] of Object.entries(outputs)) {
    writeFileSync(join(OUT_DIR, name), content);
  }
  console.log(
    `✓ platform tokens を生成しました → src/tokens/native/ (${THEMES.length} themes × light/dark, ${Object.keys(scales).length} scale groups)`
  );
}
