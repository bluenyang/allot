import { addYm, dayPlus, parseDate, ymd } from '../calendar/dates.ts'
import { nominalDay } from '../calendar/month-context.ts'
import { monthDay, shiftOf } from '../calendar/shifts.ts'
import type { Settings } from '../data/types.ts'

/** What a bill date reads from a card: its billing day and the first day of its usage period (both may be empty). */
export type BillCard = { billingDay?: number | null; usageFrom?: number | null }

/** The billing day of a card spending: the card's own, else the settings' (S-13). */
export const billingDayOf = (
  card: Pick<BillCard, 'billingDay'> | null | undefined,
  s: Pick<Settings, 'billingDay'>,
) => card?.billingDay ?? s.billingDay

/**
 * The usage period of a card that holds `date` (spec 018 S-2), both ends included: from day `usageFrom` of a month to
 * the day before day `usageFrom` of the next month. A month shorter than `usageFrom` starts on its last day, as a
 * billing day does. Without a first day the period is the calendar month, which is also what a first day of 1 gives.
 */
export function usagePeriod(
  date: string,
  usageFrom: number | null | undefined,
): { start: string; end: string } {
  const from = usageFrom ?? 1
  const ym = date.slice(0, 7)
  const here = nominalDay(ym, from)
  const startYm = date >= here ? ym : addYm(ym, -1)
  const next = nominalDay(addYm(startYm, 1), from)
  return {
    start: date >= here ? here : nominalDay(startYm, from),
    end: ymd(dayPlus(parseDate(next), -1)),
  }
}

/**
 * The month whose billing date pays for something bought on `bought` (spec 018 S-2): the first billing date after the
 * usage period that holds the purchase has ended. The month is found by the billing day as set (not moved for weekends
 * and holidays). A card without a usage period, or no card: the month after the purchase (spec 011 S-4).
 */
export function cardBillYm(
  bought: string,
  card: BillCard | null | undefined,
  s: Pick<Settings, 'billingDay'>,
): string {
  if (card?.usageFrom == null) return addYm(bought.slice(0, 7), 1)
  const end = usagePeriod(bought, card.usageFrom).end
  const ym = end.slice(0, 7)
  return nominalDay(ym, billingDayOf(card, s)) > end ? ym : addYm(ym, 1)
}

/**
 * The date a card bill for something bought on `bought` is paid (spec 011 S-4, S-13; spec 018 S-2): the billing day
 * (the card's own, else the settings') of `cardBillYm`, moved by the billing rule.
 */
export function cardBillDate(
  bought: string,
  card: BillCard | null | undefined,
  s: Settings,
  off: ReadonlySet<string>,
): string {
  return monthDay(cardBillYm(bought, card, s), billingDayOf(card, s), shiftOf(s, 'billing'), off)
    .date
}

/**
 * The first pay day on or after `date` (the default refill start of a buffer use, S-8). The pay dates themselves are
 * the same on every month basis (one in each calendar month), so this looks through calendar months.
 */
export function payDayFrom(date: string, s: Settings, off: ReadonlySet<string>): string {
  const ym = date.slice(0, 7)
  const here = monthDay(ym, s.payDay, shiftOf(s, 'pay'), off).date
  return here >= date ? here : monthDay(addYm(ym, 1), s.payDay, shiftOf(s, 'pay'), off).date
}
