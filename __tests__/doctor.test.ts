import { describe, expect, it } from "vitest"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { spawnSync } from "node:child_process"
import { DOCS, diagnose, satisfies } from "../bin/doctor.js"

const pkgRoot = process.cwd()
const dsVersion = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8")).version as string

type Files = Record<string, string | object>

function project(files: Files) {
  const dir = mkdtempSync(join(tmpdir(), "ksk-ds-doctor-"))
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), typeof content === "string" ? content : JSON.stringify(content))
  }
  return dir
}

/** 版の要件を満たす web の利用側（node_modules に必要なものを置く） */
function healthyWeb(extra: Files = {}): Files {
  return {
    "package.json": {
      name: "app",
      dependencies: { "ksk-design-system": dsVersion, react: "19.2.0", "react-dom": "19.2.0" },
      devDependencies: { tailwindcss: "4.1.0" },
    },
    "node_modules/ksk-design-system/package.json": { name: "ksk-design-system", version: dsVersion },
    "node_modules/react/package.json": { version: "19.2.0" },
    "node_modules/react-dom/package.json": { version: "19.2.0" },
    "node_modules/tailwindcss/package.json": { version: "4.1.0" },
    "node_modules/radix-ui/package.json": { version: "1.8.1" },
    "CLAUDE.md": "DS のルールは node_modules/ksk-design-system/CLAUDE.md",
    "src/app.css": '@import "tailwindcss";\n@import "ksk-design-system/preset";\n@import "ksk-design-system/themes/default";\n@source "../node_modules/ksk-design-system/dist";\n',
    ...extra,
  }
}

function ids(files: Files) {
  return diagnose(project(files), { pkgRoot }).findings.map((finding) => finding.id)
}

describe("doctor: 根拠の文書の節", () => {
  it("DOCS が指す見出しは、配布物の文書に実在する（見出しを変えたらここで気付く）", () => {
    for (const [key, doc] of Object.entries(DOCS)) {
      const source = readFileSync(join(pkgRoot, doc.file), "utf8")
      expect(source.split(/\r?\n/), `${key}: ${doc.file} に「${doc.heading}」が無い`).toContain(doc.heading)
    }
  })
})

describe("doctor: semver", () => {
  it("^ / >= / || / 素の版を判定する", () => {
    expect(satisfies("19.2.3", "^19.0.0")).toBe(true)
    expect(satisfies("18.3.1", "^19.0.0")).toBe(false)
    expect(satisfies("3.4.17", "^3.4.17 || ^4.1.0")).toBe(true)
    expect(satisfies("4.0.9", "^3.4.17 || ^4.1.0")).toBe(false)
    expect(satisfies("0.78.0", ">=0.78.0")).toBe(true)
    expect(satisfies("0.77.3", ">=0.78.0")).toBe(false)
    expect(satisfies("2.6.4", "2.23.0")).toBe(false)
    expect(satisfies("1.0.0", "*")).toBe(true)
    // 範囲でない指定（tarball・ローカル・git・dist-tag）は判定しない
    expect(satisfies("2.23.1", "file:../ksk-design-system-2.23.1.tgz")).toBeNull()
    expect(satisfies("2.23.1", "github:ekusiek716/ksk-design-system#main")).toBeNull()
    expect(satisfies("2.23.1", "next")).toBeNull()
    expect(satisfies("2.23.1", "workspace:^2.0.0")).toBe(true)
    expect(satisfies("2.23.1", "npm:ksk-design-system@^3.0.0")).toBe(false)
  })
})

describe("doctor: 健全な構成", () => {
  it("手順どおりなら何も出さない", () => {
    expect(ids(healthyWeb())).toEqual([])
  })
})

describe("doctor: 版の組み合わせ", () => {
  it("node_modules が無いときは D100（info）だけで、版の検査を飛ばす", () => {
    const files = healthyWeb()
    for (const key of Object.keys(files)) if (key.startsWith("node_modules/")) delete files[key]
    expect(ids(files)).toEqual(["D100"])
  })

  it("入っている DS が package.json の範囲外なら D101、基準の版と違えば D104", () => {
    const found = ids(healthyWeb({ "node_modules/ksk-design-system/package.json": { version: "2.6.4" } }))
    expect(found).toEqual(expect.arrayContaining(["D101", "D104"]))
  })

  it("React 18 は D102", () => {
    expect(ids(healthyWeb({ "node_modules/react/package.json": { version: "18.3.1" } }))).toContain("D102")
  })

  it("Radix が DS の下限未満なら D103（DS の入れ子の node_modules を先に見る）", () => {
    expect(ids(healthyWeb({ "node_modules/radix-ui/package.json": { version: "1.4.3" } }))).toContain("D103")
    expect(
      ids(
        healthyWeb({
          "node_modules/radix-ui/package.json": { version: "1.4.3" },
          "node_modules/ksk-design-system/node_modules/radix-ui/package.json": { version: "1.8.1" },
        }),
      ),
    ).not.toContain("D103")
  })
})

describe("doctor: CSS の読み込み", () => {
  it("同じパッケージで DS の入口を 2 回読むと D201", () => {
    expect(ids(healthyWeb({ "src/main.tsx": 'import "ksk-design-system/styles.css"\n' }))).toContain("D201")
  })

  it("@import \"tailwindcss\" が無い・後ろにあると D202", () => {
    expect(ids(healthyWeb({ "src/app.css": '@import "ksk-design-system/preset";\n@source "../node_modules/ksk-design-system/dist";\n' }))).toContain("D202")
    expect(ids(healthyWeb({ "src/app.css": '@import "ksk-design-system/preset";\n@import "tailwindcss";\n@source "../node_modules/ksk-design-system/dist";\n' }))).toContain("D202")
  })

  it("テーマを preset より前に読むと D203（自前のテーマ CSS も中身で判定）", () => {
    expect(
      ids(
        healthyWeb({
          "src/app.css": '@import "tailwindcss";\n@import "./brand.css";\n@import "ksk-design-system/preset";\n@source "../node_modules/ksk-design-system/dist";\n',
          "src/brand.css": ":root { --Primitive-Brand-500: #0EA5E9; }\n",
        }),
      ),
    ).toContain("D203")
  })

  it(":root で Brand の段を一部だけ上書きすると D204。.dark の中の部分的な持ち上げは対象外", () => {
    expect(ids(healthyWeb({ "src/brand.css": ":root { --Primitive-Brand-500: #0EA5E9; --Primitive-Brand-600: #0284C7; }\n" }))).toContain("D204")
    expect(ids(healthyWeb({ "src/brand.css": ".dark { --Primitive-Brand-500: #FF5577; }\n" }))).not.toContain("D204")
  })

  it("preset なのに @source が無いと D205（info）", () => {
    expect(ids(healthyWeb({ "src/app.css": '@import "tailwindcss";\n@import "ksk-design-system/preset";\n' }))).toEqual(["D205"])
  })

  it("html の font-size を 62.5% にすると D301（--Product-Type-Unit を rem にしていれば error）", () => {
    const warn = diagnose(project(healthyWeb({ "src/base.css": "html { font-size: 62.5%; }\n" })), { pkgRoot }).findings
    expect(warn.find((finding) => finding.id === "D301")?.severity).toBe("warning")
    const err = diagnose(
      project(healthyWeb({ "src/base.css": "html { font-size: 62.5%; }\n:root { --Product-Type-Unit: 0.0625rem; }\n" })),
      { pkgRoot },
    ).findings
    expect(err.find((finding) => finding.id === "D301")?.severity).toBe("error")
    expect(ids(healthyWeb({ "src/base.css": "html { font-size: 100%; }\n" }))).not.toContain("D301")
  })

  it("@layer の並びを入れ替えると D302、独自の層を作ると D303", () => {
    expect(ids(healthyWeb({ "src/layers.css": "@layer base, utilities, components;\n" }))).toContain("D302")
    expect(ids(healthyWeb({ "src/layers.css": "@layer theme, base, components, utilities;\n" }))).not.toContain("D302")
    expect(ids(healthyWeb({ "src/layers.css": "@layer app { .x { color: red } }\n" }))).toContain("D303")
  })

  it("Tailwind がビルドした CSS・自動生成ファイルは見ない", () => {
    expect(ids(healthyWeb({ "public/style.css": "/*! tailwindcss v4.3.3 | MIT License */\n@layer properties { .x { color: var(--nowhere) } }\n" }))).toEqual([])
  })
})

describe("doctor: Server Component と未定義の変数", () => {
  it("App Router の Server Component が本体から buttonVariants() を呼ぶと D401", () => {
    const base = healthyWeb()
    const pkg = base["package.json"] as { dependencies: Record<string, string> }
    pkg.dependencies.next = "15.0.0"
    const server = 'import { buttonVariants } from "ksk-design-system"\nexport default function Page() { return <a className={buttonVariants()} /> }\n'
    expect(ids({ ...base, "app/page.tsx": server })).toContain("D401")
    expect(ids({ ...base, "app/page.tsx": `"use client"\n${server}` })).not.toContain("D401")
    expect(ids({ ...base, "app/page.tsx": server.replace('"ksk-design-system"', '"ksk-design-system/class-names"') })).not.toContain("D401")
  })

  it("DS にも自分にも無い変数の参照は D501 に件数をまとめる", () => {
    const found = diagnose(project(healthyWeb({ "src/a.css": ".a { color: var(--Surfce-Primary, #fff) }\n" })), { pkgRoot }).findings
    const d501 = found.find((finding) => finding.id === "D501")
    expect(d501?.message).toContain("1 件（うち DS のトークン名に見えるもの 1 件）")
  })
})

describe("doctor: ワークスペースと CLI", () => {
  it("ワークスペースごとに見て、native だけのパッケージに web の検査を当てない", () => {
    const dir = project({
      ...healthyWeb(),
      "package.json": { name: "root", private: true, workspaces: ["apps/*"] },
      "src/app.css": "",
      "apps/web/package.json": { name: "web", dependencies: { "ksk-design-system": dsVersion, react: "19.2.0", "react-dom": "19.2.0" } },
      "apps/web/src/app.css": '@import "ksk-design-system/preset";\n',
      "apps/mobile/package.json": { name: "mobile", dependencies: { "ksk-design-system": dsVersion, react: "19.2.0", "react-native": "0.80.0" } },
      "apps/mobile/src/App.tsx": 'import { Button } from "ksk-design-system/native/ui"\n',
      "node_modules/react-native/package.json": { version: "0.80.0" },
    })
    const { packages, findings } = diagnose(dir, { pkgRoot })
    expect(packages.map((pkg) => `${pkg.dir}:${pkg.platforms.join("/")}`)).toEqual(["apps/mobile:native", "apps/web:web"])
    expect(findings.filter((finding) => finding.id === "D202").map((finding) => finding.package)).toEqual(["apps/web"])
  })

  it("error があれば exit 1、--format json で結果を返す。ファイルは書き換えない", () => {
    const dir = project(healthyWeb({ "src/layers.css": "@layer base, utilities, components;\n" }))
    const before = readFileSync(join(dir, "src/layers.css"), "utf8")
    const result = spawnSync("node", [join(pkgRoot, "bin/init.js"), "doctor", "--format", "json"], { cwd: dir, encoding: "utf8" })
    expect(result.status).toBe(1)
    const json = JSON.parse(result.stdout)
    expect(json.summary.errors).toBe(1)
    expect(json.findings[0]).toMatchObject({ id: "D302", file: "src/layers.css", line: 1 })
    expect(json.findings[0].doc).toContain("README.md")
    expect(readFileSync(join(dir, "src/layers.css"), "utf8")).toBe(before)
  })

  it("未知のオプションは exit 1", () => {
    const result = spawnSync("node", [join(pkgRoot, "bin/init.js"), "doctor", "--nope"], { cwd: project(healthyWeb()), encoding: "utf8" })
    expect(result.status).toBe(1)
  })
})
