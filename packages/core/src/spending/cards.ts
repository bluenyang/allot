import { addYm } from '../calendar/dates.ts'
import type { MonthCtx } from '../calendar/month-context.ts'
import { monthDay, shiftOf, type MonthDate, type Shifts } from '../calendar/shifts.ts'
import type { Settings } from '../data/types.ts'
import { billingDayOf, type BillCard } from './billing.ts'
import { roundYm } from './round-ym.ts'

/** A card bill: what the month a bill counts in reads (`roundYm`). */
export const CARD_BILL = { how: 'lump', payBy: 'card' } as const

/**
 * The date of card `card`'s bill that counts in month `ym` (spec 019 S-27, S-28): the card's billing day (its own, else
 * the settings') in a calendar month near `ym`, moved by the billing rule, that `roundYm` counts in `ym` — so a bill the
 * month's money pays may fall in the next month. Only the data decides it.
 */
export function cardBillIn(
  card: BillCard,
  ym: string,
  s: Pick<Settings, 'billingDay'> & Partial<Shifts>,
  ctx: MonthCtx,
): string {
  return cardBillDayIn(card, ym, s, ctx).date
}
/** `cardBillIn` with what the billing rule did (`MonthDate`: the set day, the moved one, which way). */
export function cardBillDayIn(
  card: BillCard,
  ym: string,
  s: Pick<Settings, 'billingDay'> & Partial<Shifts>,
  ctx: MonthCtx,
): MonthDate {
  const day = billingDayOf(card, s)
  const shift = shiftOf(s, 'billing')
  for (const k of [-1, 0, 1, 2]) {
    const at = monthDay(addYm(ym, k), day, shift, ctx.off)
    if (roundYm(CARD_BILL, { date: at.date }, ctx) === ym) return at
  }
  return monthDay(ym, day, shift, ctx.off)
}
/**
 * The bills of the user's cards that month `ym`'s money pays (rc2-10 A, the head of 현황): each card's own `cardBillDayIn`,
 * nearest first (then by the card list's order). Empty without a card — the settings' billing day alone is no card's bill.
 */
export function cardBillsIn<C extends BillCard>(
  cards: readonly C[],
  ym: string,
  s: Pick<Settings, 'billingDay'> & Partial<Shifts>,
  ctx: MonthCtx,
): { card: C; at: MonthDate }[] {
  return cards
    .map((card, i) => ({ card, at: cardBillDayIn(card, ym, s, ctx), i }))
    .sort((a, b) => (a.at.date < b.at.date ? -1 : a.at.date > b.at.date ? 1 : a.i - b.i))
    .map(({ card, at }) => ({ card, at }))
}
