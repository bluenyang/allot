import { addYm } from '../calendar/dates.ts'
import { nominalDay, ymOfDate, type MonthCtx } from '../calendar/month-context.ts'
import { monthDay, shiftOf } from '../calendar/shifts.ts'
import type { Spending, SpendingRound } from '../data/types.ts'

/**
 * The last actual pay date — the pay day of a calendar month, moved by the pay rule — strictly before `date`, and the
 * calendar month whose pay it is (a pay moved off a weekend may be dated in the month before or after: pay day 1 moved
 * back is November's pay dated 10-30). A date that is itself a pay date gets the pay date before it.
 */
function payBefore(date: string, ctx: MonthCtx): { date: string; ym: string } {
  const pay = (ym: string) =>
    monthDay(ym, ctx.settings.payDay, shiftOf(ctx.settings, 'pay'), ctx.off).date
  // from the month after the date's, back until a pay date comes before the date. The count only keeps a malformed date from looping.
  let ym = addYm(date.slice(0, 7), 1)
  let p = pay(ym)
  for (let i = 0; i < 4 && !(p < date); i++) {
    ym = addYm(ym, -1)
    p = pay(ym)
  }
  return { date: p, ym }
}

/** A card bill: a round of a lump sum or an installment paid by card. A buffer use's rounds are refills, a split's the dates the user pays on. */
const isCardBill = (sp: Pick<Spending, 'how' | 'payBy'>) =>
  sp.payBy === 'card' && (sp.how === 'lump' || sp.how === 'installment')

/**
 * The month a round counts in (spec 018 S-5, A-14). A card bill is paid with the pay that came in last before it: it
 * counts in the month of the pay whose actual date is the last one strictly before the bill's date (a bill dated on a
 * pay date: the pay before). Pay day 25, calendar months: a bill of 12-14 or 12-25 counts in November, one of 12-26 in December.
 * Every other round — a buffer refill, a split, a round paid from the salary or the subscription account — counts in
 * the month whose period holds its date.
 */
export function roundYm(
  spending: Pick<Spending, 'how' | 'payBy'>,
  round: Pick<SpendingRound, 'date'>,
  ctx: MonthCtx,
): string {
  if (!isCardBill(spending)) return ymOfDate(round.date, ctx)
  const known = ctx.bills.get(round.date)
  if (known) return known
  // The month of that pay. On a pay basis a month starts on the actual pay date, so it is the month whose period that
  // date opens. Otherwise it is the month whose period holds the pay's date as set (the pay day in its calendar month,
  // before the pay rule moves it): a pay the rule moves across a month's edge still is its own month's pay. On the
  // calendar basis that is the calendar month the pay is named for (A-14: pay day 1 moved back is November's pay dated
  // 10-30); on a card basis the same holds at the edge of the card's period (review 3 F-2: first day 12, pay day 12
  // moved back to 04-10 is still the pay of the month that starts on 04-12).
  const pay = payBefore(round.date, ctx)
  const ym =
    ctx.basis === 'pay'
      ? ymOfDate(pay.date, ctx)
      : ymOfDate(nominalDay(pay.ym, ctx.settings.payDay), ctx)
  ctx.bills.set(round.date, ym)
  return ym
}
