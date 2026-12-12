import { addYm } from '../calendar/dates.ts'
import { ctxOf, periodOf, ymOfDate } from '../calendar/month-context.ts'
import { monthDay, shiftOf } from '../calendar/shifts.ts'
import type { Account } from '../data/types.ts'
import type { AccountState } from '../money/state.ts'
import { billingDayOf } from '../spending/billing.ts'
import { movesIn } from './moves.ts'

/** The next card bill an account pays: its date, what the cards' bills take that day, and what the account holds just before. */
export interface NextBill {
  date: string
  need: number
  have: number
}

/**
 * The next bill of the cards an account pays (spec 027 R-2, D-2), or null when it pays no card.
 * - date: the earliest bill date of its cards on `today` or after (each card's billing day, moved by the billing rule);
 * - need: what leaves the account that day as card bills (`Move.bill` of its cards: card rounds, subscriptions charged
 *   to the card, a buffer use's payment);
 * - have: the balance just before those bills — from the last balance record written before that day, counting every
 *   movement after it up to that day (that day's money in included, its bills not); with no such record, from 0 at
 *   the start of the bill's month (spec 026's rule).
 */
export function nextBill(
  acc: Account,
  st: AccountState,
  off: ReadonlySet<string>,
  today: string,
): NextBill | null {
  const cards = st.cards.filter((c) => c.accountId === acc.id)
  if (!cards.length) return null
  const shift = shiftOf(st.settings, 'billing')
  const ym0 = today.slice(0, 7)
  let date: string | null = null
  for (const c of cards)
    for (const ym of [addYm(ym0, -1), ym0, addYm(ym0, 1), addYm(ym0, 2)]) {
      const d = monthDay(ym, billingDayOf(c, st.settings), shift, off).date
      if (d >= today) {
        if (!date || d < date) date = d
        break
      }
    }
  if (!date) return null
  const ids = new Set(cards.map((c) => c.id))
  const ctx = ctxOf(st, off)
  const billYm = ymOfDate(date, ctx)
  const isBill = (m: { date: string; bill?: string }) =>
    m.date === date && !!m.bill && ids.has(m.bill)
  const billMoves = movesIn(acc, st, billYm, off, ctx).filter(isBill)
  const need = billMoves.reduce((s, m) => s - m.amount, 0)
  let rec: { date: string; amount: number } | null = null
  for (const b of st.balances)
    if (b.accountId === acc.id && b.date < date && (!rec || b.date >= rec.date)) rec = b
  const start = rec ? ymOfDate(rec.date, ctx) : billYm
  const from = rec ? rec.date : null
  const periodStart = periodOf(billYm, ctx).start
  let have = rec ? rec.amount : 0
  for (let ym = start; ym <= billYm; ym = addYm(ym, 1))
    for (const m of movesIn(acc, st, ym, off, ctx)) {
      if (m.date > date || isBill(m)) continue
      if (from ? m.date <= from : m.date < periodStart) continue
      have += m.amount
    }
  return { date, need, have }
}
