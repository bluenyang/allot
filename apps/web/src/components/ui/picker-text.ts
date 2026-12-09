// Text and arithmetic for the drawn month and date fields (spec 019 S-4). Pure: the language comes in.
import type { Lang } from '../../i18n'

const YM = /^(\d{4})-(\d{2})$/
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/
const p2 = (n: number) => String(n).padStart(2, '0')
const p4 = (n: number) => String(n).padStart(4, '0')
const tag = (l: Lang) => (l === 'en' ? 'en-US' : 'ko-KR')

/** `YYYY-MM` from a year and a 1-based month (the month may run past 12 or below 1: the year follows). */
export function ymFrom(y: number, m: number): string {
  const i = y * 12 + (m - 1)
  return `${p4(Math.floor(i / 12))}-${p2((((i % 12) + 12) % 12) + 1)}`
}
export function parseYm(s: string | null | undefined): { y: number; m: number } | null {
  const r = YM.exec(s ?? '')
  if (!r) return null
  const m = Number(r[2])
  return m >= 1 && m <= 12 ? { y: Number(r[1]), m } : null
}
export function addMonths(ym: string, n: number): string {
  const v = parseYm(ym)
  return v ? ymFrom(v.y, v.m + n) : ym
}
/** A real calendar day `YYYY-MM-DD`, or null. */
export function parseYmd(s: string | null | undefined): { y: number; m: number; d: number } | null {
  const r = YMD.exec(s ?? '')
  if (!r) return null
  const [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])]
  return m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m) ? { y, m, d } : null
}
export const ymdOf = (y: number, m: number, d: number) => `${p4(y)}-${p2(m)}-${p2(d)}`
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
/** 0 = Sunday. */
export const weekday = (y: number, m: number, d: number) =>
  new Date(Date.UTC(y, m - 1, d)).getUTCDay()
export function addDays(ymd: string, n: number): string {
  const v = parseYmd(ymd)
  if (!v) return ymd
  const t = new Date(Date.UTC(v.y, v.m - 1, v.d + n))
  return ymdOf(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

const utc = (y: number, m: number, d = 1) => {
  const t = new Date(Date.UTC(2000, m - 1, d))
  t.setUTCFullYear(y)
  return t
}
/** "2026년 11월" / "Nov 2026". */
export const monthText = (ym: string, l: Lang) => {
  const v = parseYm(ym)
  return v
    ? new Intl.DateTimeFormat(tag(l), {
        year: 'numeric',
        month: l === 'en' ? 'short' : 'long',
        timeZone: 'UTC',
      }).format(utc(v.y, v.m))
    : ''
}
/** "11월" / "Nov". */
export const monthName = (m: number, l: Lang) =>
  new Intl.DateTimeFormat(tag(l), { month: l === 'en' ? 'short' : 'long', timeZone: 'UTC' }).format(
    utc(2000, m),
  )
/** "2026년" / "2026". */
export const yearText = (y: number, l: Lang) =>
  new Intl.DateTimeFormat(tag(l), { year: 'numeric', timeZone: 'UTC' }).format(utc(y, 1))
/** "2026. 11. 18. (수)" / "Wed, Nov 18, 2026". */
export const dateText = (ymd: string, l: Lang) => {
  const v = parseYmd(ymd)
  return v
    ? new Intl.DateTimeFormat(tag(l), {
        year: 'numeric',
        month: l === 'en' ? 'short' : '2-digit',
        day: '2-digit',
        weekday: 'short',
        timeZone: 'UTC',
      }).format(utc(v.y, v.m, v.d))
    : ''
}
/** "2026년 11월 18일 수요일" / "Wednesday, November 18, 2026" (a day cell's name). */
export const dateLong = (ymd: string, l: Lang) => {
  const v = parseYmd(ymd)
  return v
    ? new Intl.DateTimeFormat(tag(l), { dateStyle: 'full', timeZone: 'UTC' }).format(
        utc(v.y, v.m, v.d),
      )
    : ''
}
/** Weekday initials from Sunday: 일 월 … / S M … */
export const weekdayNames = (l: Lang) =>
  Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(tag(l), {
      weekday: l === 'en' ? 'narrow' : 'short',
      timeZone: 'UTC',
    }).format(utc(2023, 1, 1 + i)),
  )

/** The 6×7 days shown for a month, from the Sunday on or before the 1st. */
export function monthGrid(y: number, m: number): { ymd: string; out: boolean }[] {
  const first = ymdOf(y, m, 1)
  const start = addDays(first, -weekday(y, m, 1))
  return Array.from({ length: 42 }, (_, i) => {
    const ymd = addDays(start, i)
    return { ymd, out: ymd.slice(0, 7) !== first.slice(0, 7) }
  })
}
