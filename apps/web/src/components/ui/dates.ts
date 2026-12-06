import type { Lang } from '../../i18n'
// Month and date words of the kit (board 숫자 쓰기: 달 "2026년 11월 · 지금 / 11월 / 2026. 11", 날짜 "2026. 11. 18 (수)").
import { addMonths, monthText, parseYm, parseYmd, weekday } from './picker-text'

const p2 = (n: number) => String(n).padStart(2, '0')
const WD = { ko: '일월화수목금토', en: 'SMTWTFS' }
/** "2026년 11월" / "Nov 2026". */
export const monthFull = (ym: string, l: Lang) => monthText(ym, l)
/** "2026. 11" (a small month field). */
export const monthShortNum = (ym: string) => {
  const v = parseYm(ym)
  return v ? `${v.y}. ${p2(v.m)}` : ''
}
/** "11월" / "Nov". */
export const monthCell = (m: number, l: Lang) =>
  l === 'en'
    ? new Date(Date.UTC(2000, m - 1, 1)).toLocaleString('en-US', {
        month: 'short',
        timeZone: 'UTC',
      })
    : `${m}월`
/** "2026. 11. 25 (수)" / "Wed, Nov 25, 2026". */
export function dayFull(ymd: string, l: Lang): string {
  const v = parseYmd(ymd)
  if (!v) return ''
  if (l === 'en')
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(v.y, v.m - 1, v.d)))
  return `${v.y}. ${p2(v.m)}. ${p2(v.d)} (${WD.ko[weekday(v.y, v.m, v.d)]})`
}
/** "11/25(수)" (a list). */
export function dayShort(ymd: string, l: Lang): string {
  const v = parseYmd(ymd)
  return v ? `${v.m}/${v.d}${l === 'ko' ? `(${WD.ko[weekday(v.y, v.m, v.d)]})` : ''}` : ''
}
/** The days of a month from the Sunday on or before the 1st, as many weeks as it needs (board _dp). */
export function monthDays(
  y: number,
  m: number,
): { ymd: string; d: number; out: boolean; wd: number }[] {
  const first = new Date(Date.UTC(y, m - 1, 1))
  const start = first.getUTCDay()
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const rows = Math.ceil((start + days) / 7)
  return Array.from({ length: rows * 7 }, (_, i) => {
    const t = new Date(Date.UTC(y, m - 1, 1 - start + i))
    return {
      ymd: `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}`,
      d: t.getUTCDate(),
      out: t.getUTCMonth() !== m - 1,
      wd: t.getUTCDay(),
    }
  })
}
export { addMonths, parseYm, parseYmd }
