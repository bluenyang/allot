import type { DayShift, Settings } from '../data/types.ts'
import { parseDate, ymd } from './dates.ts'

export interface MonthDate {
  nominal: string // YYYY-MM-DD: the set day, or the month's last day when the month is shorter
  date: string // after the weekend/holiday shift
  shifted: Exclude<DayShift, 'none'> | null
  /** No business day within SHIFT_LIMIT days: `date` is the set day, unshifted. */
  unresolved?: true
}

/**
 * One monthly day of `ym`, moved off weekends and holidays as `shift` says: 'before' = the
 * business day before, 'after' = the one after, 'none' = as set. `off` holds the holiday dates
 * (src/lib/holidays.ts makes them; this module stays free of that dependency).
 */
/** How far a monthly date may move (review 2, F1/F3): callers supply the holidays of the month before and after. */
export const SHIFT_LIMIT = 31
export function monthDay(
  ym: string,
  day: number,
  shift: DayShift,
  off: ReadonlySet<string>,
): MonthDate {
  const first = parseDate(ym + '-01')
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const nominal = new Date(first.getFullYear(), first.getMonth(), Math.min(day, last))
  const closed = (d: Date) => d.getDay() === 0 || d.getDay() === 6 || off.has(ymd(d))
  let d = nominal
  if (shift !== 'none') {
    const step = shift === 'before' ? -1 : 1
    for (let i = 0; closed(d) && i < SHIFT_LIMIT; i++)
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step)
    // Never hand back a closed day as the result (review 1, R5).
    if (closed(d))
      return { nominal: ymd(nominal), date: ymd(nominal), shifted: null, unresolved: true }
  }
  const moved = ymd(d) !== ymd(nominal)
  return { nominal: ymd(nominal), date: ymd(d), shifted: moved && shift !== 'none' ? shift : null }
}

/** The three monthly dates of the settings; each has its own weekend and holiday rule (spec 018 S-1). */
export type ShiftDate = 'pay' | 'transfer' | 'billing'
export type Shifts = Pick<Settings, 'payShift' | 'transferShift' | 'billingShift'>

/** The rule of one of the three dates ('none' when it is not set). A card's own billing day uses the billing rule. */
export function shiftOf(s: Partial<Shifts>, which: ShiftDate): DayShift {
  return (
    (which === 'pay' ? s.payShift : which === 'transfer' ? s.transferShift : s.billingShift) ??
    'none'
  )
}

/**
 * Does any rule move a date off weekends and holidays — one of the three dates', or a schedule item's own? When none
 * does, no holiday list is needed: every caller that skips loading one asks this (spec 018 S-1).
 */
export function needsHolidays(
  s: Partial<Shifts>,
  schedules: readonly { shift?: DayShift }[] = [],
): boolean {
  return (
    shiftOf(s, 'pay') !== 'none' ||
    shiftOf(s, 'transfer') !== 'none' ||
    shiftOf(s, 'billing') !== 'none' ||
    schedules.some((x) => (x.shift ?? 'none') !== 'none')
  )
}

/** Pay day, transfer day and card billing day of `ym`, each moved by its own rule (spec 007 S-10, spec 018 S-1). */
export function monthDates(ym: string, s: Settings, off: ReadonlySet<string>) {
  return {
    pay: monthDay(ym, s.payDay, shiftOf(s, 'pay'), off),
    transfer: monthDay(ym, s.transferDay, shiftOf(s, 'transfer'), off),
    billing: monthDay(ym, s.billingDay, shiftOf(s, 'billing'), off),
  }
}
