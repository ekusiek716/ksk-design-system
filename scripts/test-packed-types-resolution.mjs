#!/usr/bin/env node
/**
 * 配布する型宣言が、利用者の moduleResolution によらず解決されることを、実際に pack した tarball で検査する（issue #860）。
 *
 * package.json が "type": "module" なので、利用者が node16 / nodenext のとき .d.ts は ES モジュール扱いになり、
 * 拡張子なしの相対 import は解決されない。解決できないと名前付き export が any に落ち、
 * `variant="nonexistent"` が素通りして callback の引数が TS7006 になる。
 * 既存の consumer テストは moduleResolution: Bundler しか見ていなかったので、ここで 4 つの公開エントリ
 * （. / ./class-names / ./native / ./native/ui）を、nodenext・node16・bundler の 3 通りで検査する。
 *
 * 見るもの:
 *   1. 型が any でないこと（IsAny で型レベルに断言）と、正しい使い方が通ること
 *   2. 不正な variant が TS2322 で落ちること（any なら素通りするので、解決できている証拠になる）
 *   3. skipLibCheck: false でも、ksk-design-system 自身の型宣言からはエラーが出ないこと（TS2834 の再発防止）
 * 型検査には、リポジトリの lock の TypeScript と、5.9.3（issue の報告バージョン）の両方を使う。
 *
 * 先に `npm run build:lib` が必要（`npm run test:consumer:types` はまとめて実行する）。
 */
import { execFileSync, spawnSync } from "node:child_process"
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import assert from "node:assert/strict"

const root = dirname(fileURLToPath(new URL("../package.json", import.meta.url)))
const lock = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"))
const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
const temp = realpathSync(mkdtempSync(join(tmpdir(), "ksk-types-consumer-")))

const versionOf = (name) => {
  const version = lock.packages[`node_modules/${name}`]?.version
  if (version) return version
  const range = manifest.peerDependencies?.[name]
  if (manifest.peerDependenciesMeta?.[name]?.optional && range) return range
  throw new Error(`Missing locked consumer dependency: ${name}`)
}

const run = (command, args, cwd = temp) =>
  execFileSync(command, args, {
    cwd,
    env: { ...process.env, npm_config_audit: "false", npm_config_fund: "false" },
    stdio: "pipe",
    encoding: "utf8",
  })

/** tsc を実行して { status, output } を返す（失敗しても例外にしない） */
function tsc(tscBin, project) {
  const result = spawnSync(process.execPath, [tscBin, "--project", project], { cwd: temp, encoding: "utf8" })
  return { status: result.status, output: `${result.stdout}${result.stderr}` }
}

// 型検査に使う TypeScript。lock の版と、issue で報告された 5.9.3。
const TYPESCRIPTS = [
  { label: `typescript@${versionOf("typescript")}（lock）`, bin: "node_modules/typescript/bin/tsc" },
  { label: "typescript@5.9.3", bin: "node_modules/typescript-5-9/bin/tsc" },
]

const MODES = {
  nodenext: { module: "nodenext", moduleResolution: "nodenext" },
  node16: { module: "node16", moduleResolution: "node16" },
  bundler: { module: "esnext", moduleResolution: "bundler" },
}

const IS_ANY = [
  "type IsAny<T> = 0 extends 1 & T ? true : false",
  "type NotAny<T> = IsAny<T> extends false ? true : false",
  "type Expect<T extends true> = T",
].join("\n")

const FILES = {
  // . と ./class-names（DOM 向け）
  "web.tsx": [
    'import { Button, Tabs, type AlertVariant } from "ksk-design-system"',
    'import { buttonVariants } from "ksk-design-system/class-names"',
    IS_ANY,
    "export type Checks = [",
    "  Expect<NotAny<typeof Button>>,",
    "  Expect<NotAny<typeof Tabs>>,",
    "  Expect<NotAny<AlertVariant>>,",
    "  Expect<NotAny<typeof buttonVariants>>,",
    "]",
    "export function App() {",
    "  return (",
    "    <Tabs onValueChange={(value: string) => console.log(value)}>",
    '      <Button variant="default">Save</Button>',
    "    </Tabs>",
    "  )",
    "}",
    'export const className: string = buttonVariants({ variant: "default" })',
    "",
  ].join("\n"),
  "web-negative.tsx": [
    'import { Button } from "ksk-design-system"',
    'export const App = () => <Button variant="nonexistent">Save</Button>',
    "",
  ].join("\n"),
  // ./native と ./native/ui（React Native 向け）
  "native.tsx": [
    'import { getTheme, themes } from "ksk-design-system/native"',
    'import { Button, ThemeProvider } from "ksk-design-system/native/ui"',
    IS_ANY,
    "export type Checks = [",
    "  Expect<NotAny<typeof getTheme>>,",
    "  Expect<NotAny<typeof themes>>,",
    "  Expect<NotAny<typeof Button>>,",
    "  Expect<NotAny<typeof ThemeProvider>>,",
    "]",
    "export function App() {",
    '  const surface = getTheme("default", "light").surface.primary',
    "  void surface",
    '  return <ThemeProvider initialName="default"><Button>確認する</Button></ThemeProvider>',
    "}",
    "",
  ].join("\n"),
  "native-negative.tsx": [
    'import { Button } from "ksk-design-system/native/ui"',
    'export const App = () => <Button variant="nonexistent">確認する</Button>',
    "",
  ].join("\n"),
}

const GROUPS = {
  web: { include: ["web.tsx"], negative: "web-negative.tsx", compilerOptions: {} },
  native: {
    include: ["native.tsx"],
    negative: "native-negative.tsx",
    compilerOptions: { lib: ["ES2022"], types: ["react", "react-native"] },
  },
}

function writeTsconfig(name, include, mode, extra) {
  writeFileSync(
    join(temp, name),
    `${JSON.stringify(
      {
        compilerOptions: {
          ...MODES[mode],
          target: "ES2022",
          jsx: "react-jsx",
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          ...extra,
        },
        include,
      },
      null,
      2,
    )}\n`,
  )
}

try {
  const [{ filename }] = JSON.parse(run("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", temp], root))
  writeFileSync(join(temp, "package.json"), JSON.stringify({ name: "ksk-types-consumer", private: true, type: "module" }))
  run("npm", [
    "install",
    "--ignore-scripts",
    join(temp, filename),
    `react@${versionOf("react")}`,
    `react-dom@${versionOf("react-dom")}`,
    `react-native@${versionOf("react-native")}`,
    `react-native-svg@${versionOf("react-native-svg")}`,
    `@react-navigation/bottom-tabs@${versionOf("@react-navigation/bottom-tabs")}`,
    `@types/react@${versionOf("@types/react")}`,
    `@types/react-dom@${versionOf("@types/react-dom")}`,
    `typescript@${versionOf("typescript")}`,
    "typescript-5-9@npm:typescript@5.9.3",
  ])
  mkdirSync(join(temp, "src"), { recursive: true })
  for (const [name, content] of Object.entries(FILES)) writeFileSync(join(temp, name), content)

  for (const ts of TYPESCRIPTS) {
    const tscBin = join(temp, ts.bin)
    for (const mode of Object.keys(MODES)) {
      for (const [group, spec] of Object.entries(GROUPS)) {
        const label = `${ts.label} / ${mode} / ${group}`

        // 1. 正しい使い方が通り、型が any でない
        writeTsconfig("tsconfig.positive.json", spec.include, mode, spec.compilerOptions)
        const positive = tsc(tscBin, "tsconfig.positive.json")
        assert.equal(positive.status, 0, `${label}: 型が解決されていません（any に落ちている可能性）\n${positive.output}`)

        // 2. 不正な variant は TS2322 で落ちる（any に落ちていれば素通りする）
        writeTsconfig("tsconfig.negative.json", [spec.negative], mode, spec.compilerOptions)
        const negative = tsc(tscBin, "tsconfig.negative.json")
        assert.notEqual(negative.status, 0, `${label}: 不正な variant が素通りしました（型が any の疑い）`)
        assert.match(negative.output, /TS2322/, `${label}: 想定外の理由で失敗しました\n${negative.output}`)

        // 3. skipLibCheck: false でも、ksk-design-system 自身の型宣言からはエラーを出さない
        writeTsconfig("tsconfig.libcheck.json", spec.include, mode, { ...spec.compilerOptions, skipLibCheck: false })
        const libcheck = tsc(tscBin, "tsconfig.libcheck.json")
        const own = libcheck.output.split("\n").filter((line) => line.includes("node_modules/ksk-design-system/"))
        assert.deepEqual(own.slice(0, 5), [], `${label}: skipLibCheck:false で ksk-design-system の型宣言にエラー ${own.length} 件\n${own.slice(0, 5).join("\n")}`)

        console.log(`✓ ${label}`)
      }
    }
  }
  console.log("✓ 4 つの公開エントリの型が、nodenext / node16 / bundler のどれでも解決されます")
} finally {
  rmSync(temp, { recursive: true, force: true })
}
