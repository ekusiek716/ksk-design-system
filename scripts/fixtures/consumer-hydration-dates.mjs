// 日付・時刻の部品が、サーバーとブラウザで時刻帯が違っても hydration で食い違わないかの検査用 fixture。
// scripts/test-packed-web-consumer.mjs が、境界の時刻（日本時間の 0:30 など）× サーバーの時刻帯（UTC / Asia/Tokyo）で
// Node の SSR → Chromium（Asia/Tokyo）の hydration を回す。
//
// 各 case:
//   name       ... 台帳（test/known-exceptions.json の hydration 区分）の target と同じ名前
//   make(iso)  ... 要素を作る。iso は「サーバーとブラウザが共有する、いまの時刻（UTC）」
//   exception  ... true: 既定の挙動が「いまの日付」「ブラウザの時刻帯」に依存し、渡し方で避ける部品。台帳に登録が要る
//   control    ... true: わざと食い違う対照。検査が時刻帯のずれを本当に拾えていることの確認用
import React from "react"
import { DatePicker, DateTimePicker, DateField, Calendar, CountdownTimer, CountdownHero, MonthCalendar, AgendaList } from "ksk-design-system"

const h = React.createElement

export const CLIENT_TIME_ZONE = "Asia/Tokyo"
export const SERVER_TIME_ZONES = ["UTC", "Asia/Tokyo"]
/** 描画の時刻（UTC）。日本時間では日付が変わった直後（UTC ではまだ前の日）。 */
export const BOUNDARIES = {
  "日本時間 1/2 0:30（UTC は 1/1 15:30）": "2027-01-01T15:30:00Z",
  "日本時間 年またぎ 1/1 0:30（UTC は 12/31 15:30）": "2026-12-31T15:30:00Z",
}
/** ブラウザが hydrate する時刻は、サーバーが描いた時刻より少し後（実際の SSR → hydration の時間差）。 */
export const HYDRATION_DELAY_MS = 2000

const pad = (n) => String(n).padStart(2, "0")
/** 日本時間の壁時計の値 [年, 月(0 始まり), 日, 時, 分]。時刻帯に依存しない計算。 */
function jstWall(iso) {
  const j = new Date(Date.parse(iso) + 9 * 3600_000)
  return [j.getUTCFullYear(), j.getUTCMonth(), j.getUTCDate(), j.getUTCHours(), j.getUTCMinutes()]
}
/** サーバーとブラウザで同じ「壁時計の値」になるローカル日時。`new Date(y, m, d, h, mi)` で作るので時刻帯がずれない。 */
const localWall = (iso) => new Date(...jstWall(iso))
const dayKey = (iso) => { const [y, m, d] = jstWall(iso); return `${y}-${pad(m + 1)}-${pad(d)}` }
const offset = (iso, ms) => new Date(Date.parse(iso) + ms)

export const CASES = [
  // ── 絶対時刻の Date を value に渡すと、部品はそれをその環境の時刻帯で描く（サーバー UTC とブラウザ JST で日付が割れる）。
  //    利用側で壁時計の値から作る（new Date(y, m, d, h, mi)）か、DateField の文字列を使えば避けられる。
  { name: "DatePicker（絶対時刻の value）", exception: true, make: (iso) => h(DatePicker, { value: new Date(iso) }) },
  { name: "DatePicker（ローカル日時の value）", make: (iso) => h(DatePicker, { value: localWall(iso) }) },
  { name: "DateTimePicker（絶対時刻の value）", exception: true, make: (iso) => h(DateTimePicker, { value: new Date(iso) }) },
  { name: "DateTimePicker（ローカル日時の value）", make: (iso) => h(DateTimePicker, { value: localWall(iso) }) },
  { name: "DateField（YYYY-MM-DD の文字列）", make: (iso) => h(DateField, { value: dayKey(iso), onChange: () => {} }) },
  // ── 既定の「今日」「表示月」はその環境の現在日で決まる。today / defaultMonth（month）を渡せば同じになる。
  { name: "Calendar（today なし）", exception: true, make: () => h(Calendar, { mode: "single" }) },
  { name: "Calendar（today・defaultMonth を渡す）", make: (iso) => h(Calendar, { mode: "single", today: localWall(iso), defaultMonth: localWall(iso) }) },
  { name: "MonthCalendar（today なし）", exception: true, make: (iso) => h(MonthCalendar, { month: dayKey(iso).slice(0, 7) }) },
  { name: "MonthCalendar（today を渡す）", make: (iso) => h(MonthCalendar, { month: dayKey(iso).slice(0, 7), today: dayKey(iso) }) },
  { name: "AgendaList（today なし）", exception: true, make: (iso) => h(AgendaList, { events: [{ id: "e1", date: dayKey(iso), label: "予定" }] }) },
  { name: "AgendaList（today を渡す）", make: (iso) => h(AgendaList, { today: dayKey(iso), events: [{ id: "e1", date: dayKey(iso), label: "予定" }] }) },
  // ── 残り時間・残り日数は部品が「マウント後」に決める（最初の描画は「--」）。利用側の対処は要らない。
  { name: "CountdownTimer（秒）", make: (iso) => h(CountdownTimer, { targetDate: offset(iso, 3 * 3600_000) }) },
  { name: "CountdownTimer（分）", make: (iso) => h(CountdownTimer, { granularity: "minute", targetDate: offset(iso, 3 * 3600_000) }) },
  { name: "CountdownTimer（時間）", make: (iso) => h(CountdownTimer, { granularity: "hour", targetDate: offset(iso, 3 * 3600_000) }) },
  { name: "CountdownTimer（日）", make: (iso) => h(CountdownTimer, { granularity: "day", targetDate: offset(iso, 3 * 86400_000) }) },
  { name: "CountdownHero（Date）", make: (iso) => h(CountdownHero, { targetDate: offset(iso, 3 * 86400_000) }) },
  { name: "CountdownHero（YYYY-MM-DD）", make: () => h(CountdownHero, { targetDate: "2027-01-05" }) },
  // ── 対照: 絶対時刻をそのまま日付にするだけの要素。サーバーとブラウザの時刻帯が違うときに必ず食い違う。
  { name: "対照（絶対時刻の日をそのまま描く）", control: true, make: (iso) => h("p", null, `${new Date(iso).getDate()}日`) },
]
