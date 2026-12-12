import { actualFor } from '../actuals/keys.ts'
import { addMonths, dayPlus, parseDate, ymd } from '../calendar/dates.ts'
import { periodOf, ymOfDate, type MonthCtx } from '../calendar/month-context.ts'
import { SHIFT_LIMIT } from '../calendar/shifts.ts'
import type { Account, Priced, Subscription } from '../data/types.ts'
import type { AccountState, MonthState, Move } from '../money/state.ts'
import { cardBillDate } from '../spending/billing.ts'
import { chargeKrw, priced } from './fx.ts'
import { paymentDates } from './payments.ts'
import { planOn } from './plans.ts'

/**
 * The subscription charges that leave account `acc` in month `ym` (spec 018 S-8, S-9): the charges of every
 * subscription that says how it is paid, each on the schedule's own date (`paymentDates`) and priced with the plan in
 * force on that date (`planOn`, S-7) in KRW at the exchange rate (`chargeKrw`: no transfer buffer %, which only the
 * transfer carries).
 * - paid from an account: out of that account on the charge date;
 * - paid with a card: out of the card's paying account on the card's bill date for the charge date (`cardBillDate`: the
 *   first billing date after the usage period that holds it, S-2); a card without a paying account moves nothing.
 * A movement belongs to the month whose period holds its date. An account that takes the left over pays them too.
 * Nothing comes in for them here: subscriptions are never off the left over, their money is the subscription transfer,
 * wherever its target sends it.
 */
export function subCharges(
  acc: Account,
  st: AccountState,
  ym: string,
  off: ReadonlySet<string>,
  ctx: MonthCtx,
): Move[] {
  const moves: Move[] = []
  let period: { start: string; end: string } | null = null
  let s: Priced | null = null
  for (const base of st.subscriptions) {
    const card = base.cardId ? (st.cards.find((c) => c.id === base.cardId) ?? null) : null
    if (base.cardId ? card?.accountId !== acc.id : base.accountId !== acc.id) continue
    period ??= periodOf(ym, ctx)
    s ??= priced(st.settings, st.currencies)
    const [first, last] = [parseDate(period.start), parseDate(period.end)]
    // A bill comes after its charge: up to a usage period and a billing cycle later, and the billing rule may move it
    // either way. The charges of four months back to a month ahead are looked at and the bill's own date decides.
    const dates = card
      ? paymentDates(base, st.planChanges, addMonths(first, -4), dayPlus(last, SHIFT_LIMIT))
      : paymentDates(base, st.planChanges, first, last)
    for (const d of dates) {
      const charged = ymd(d)
      const date = card ? cardBillDate(charged, card, st.settings, off) : charged
      if (date < period.start || date > period.end) continue
      // what was really charged for that month, when written down (spec 020 D-3): the transfer stays at the expected
      // amount, so the difference stays in (or comes out of) this account; the charge's share of the month's actual
      // (review 1 F-2, `subChargeActual`)
      const actual = subChargeActual(st, base, charged, ctx, s)
      const amount = actual ?? chargeKrw(planOn(base, st.planChanges, charged), s)
      if (amount) moves.push({ date, amount: -amount, ...(card ? { bill: card.id } : {}) })
    }
  }
  return moves
}

/**
 * What was really charged for one charge (`charged`) of subscription `sub` (spec 020 D-1, review 1 F-2). The actual is the
 * month's total for that subscription — the month whose period holds the charge, as the line (`monthActuals`) counts it:
 * expected = the sum of the month's charges. A month's period can hold two charges (a pay-basis month of 33 days), so the
 * actual is shared out over the month's charges by their expected amounts (scaled: each gets actual × its expected / the
 * month's expected sum, rounded; the last charge with an expected amount takes the rest), and the month's charges together
 * are the actual — the difference counts once. With an expected sum of 0 the last charge takes it all. undefined when
 * nothing was written down for that month.
 */
export function subChargeActual(
  state: Pick<MonthState, 'actuals' | 'planChanges' | 'settings' | 'currencies'>,
  sub: Subscription,
  charged: string,
  ctx: MonthCtx,
  s: Priced = priced(state.settings, state.currencies),
): number | undefined {
  const ym = ymOfDate(charged, ctx)
  const total = actualFor(state.actuals, { subject: 'sub', subId: sub.id, ym })?.amount
  if (total === undefined) return undefined
  const period = periodOf(ym, ctx)
  const dates = paymentDates(
    sub,
    state.planChanges,
    parseDate(period.start),
    parseDate(period.end),
  ).map((d) => ymd(d))
  const at = dates.indexOf(charged)
  if (dates.length < 2 || at < 0) return total
  const expected = dates.map((d) => chargeKrw(planOn(sub, state.planChanges, d), s))
  const sum = expected.reduce((x, y) => x + y, 0)
  let rest = expected.length - 1
  while (rest > 0 && !expected[rest]) rest--
  if (!sum) return at === rest ? total : 0
  const share = (i: number) => Math.round((total * expected[i]!) / sum)
  if (at !== rest) return share(at)
  return total - expected.reduce((x, _, i) => (i === rest ? x : x + share(i)), 0)
}
