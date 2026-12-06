import { DAY, addYm, dayPlus, parseDate, ymd } from '../calendar/dates.ts'
import { ctxOf, dayIn } from '../calendar/month-context.ts'
import type {
  Card,
  ForeignCurrency,
  PlanChange,
  RemainderSplit,
  Settings,
  Spending,
  Subscription,
} from '../data/types.ts'
import { spendingIn } from '../spending/outgo.ts'
import { liveRounds } from '../spending/rounds.ts'
import { priced } from '../subscriptions/fx.ts'
import { upcomingPayments } from '../subscriptions/payments.ts'
import { transferAt } from '../subscriptions/plans.ts'
import type { Distribution } from './types.ts'

export interface Leftover {
  /** the subscription transfer of `ym` (after rounding up) */
  transfer: number
  /** this transfer's day, and the day before the next month's transfer day (YYYY-MM-DD, both counted) */
  from: string
  to: string
  /** what is charged in that window */
  paid: number
  count: number
  /** transfer − paid; negative = the transfer does not cover the window */
  left: number
}

/**
 * "이체 후 남는 금액" (spec 010 D-9): the subscription transfer of `ym` minus the payments from that
 * transfer day to the day before the next month's transfer day. This is not an account balance
 * (the app holds none). `off` holds the holidays for the day shift, as in `monthDates`. With a month basis (the
 * state's settings and `cards`), the transfer day is the one inside the month's period.
 */
export function leftoverAfterTransfer(
  state: {
    subscriptions: Subscription[]
    planChanges: PlanChange[]
    settings: Settings
    currencies?: ForeignCurrency[]
    cards?: readonly Card[]
    off?: ReadonlySet<string>
  },
  ym: string,
  off: ReadonlySet<string> = new Set(),
  spendings: Spending[] = [],
): Leftover {
  const { subscriptions, planChanges, settings } = state
  const s = priced(settings, state.currencies)
  // the month's transfer date and the next month's, each inside its own period (spec 018 S-3)
  const ctx = ctxOf(state, off)
  const from = dayIn(ym, settings.transferDay, 'transfer', ctx).date
  const nextStart = dayIn(addYm(ym, 1), settings.transferDay, 'transfer', ctx).date
  const startD = parseDate(from)
  const last = ymd(dayPlus(parseDate(nextStart), -1))
  const to = last < from ? from : last
  // Ask for a few days more than the window, then cut by date: no clock arithmetic decides the edge.
  const span = Math.round((parseDate(to).getTime() - startD.getTime()) / DAY) + 3
  const inWindow = upcomingPayments(subscriptions, planChanges, s, startD, span).filter(
    (p) => ymd(p.date) >= from && ymd(p.date) <= to,
  )
  // One-off rounds paid from the subscription account count as paid too (spec 011 S-5).
  const spent = liveRounds(spendings).filter(
    (x) => x.spending.payBy === 'subs' && x.round.date >= from && x.round.date <= to,
  )
  const paid =
    inWindow.reduce((a, p) => a + p.krw, 0) + spent.reduce((a, x) => a + x.round.amount, 0)
  const transfer = transferAt(
    subscriptions,
    planChanges,
    s,
    ym,
    spendingIn(spendings, ym, ctx).subs,
    ctx,
  ).transfer
  return { transfer, from, to, paid, count: inWindow.length + spent.length, left: transfer - paid }
}

/**
 * What is left of the pay that nothing places: the pay minus every target (negative = short). 0 when a remainder target
 * takes it or the user's 여유 나누기 split places it — the split is the user's setting and applies with or without a 여유
 * 전부 target (rc2-15c, review rc2-r10 F-1: migration 0064 deletes the targets with no account, the split stays).
 */
export function unallocated(
  dist: Pick<Distribution, 'remainder' | 'remainderTarget'>,
  split: readonly RemainderSplit[] = [],
): number {
  return dist.remainderTarget || split.length ? 0 : dist.remainder
}
