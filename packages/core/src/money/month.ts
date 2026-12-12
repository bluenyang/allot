import { ctxOf, type MonthCtx } from '../calendar/month-context.ts'
import type { Phase, Settings, Spending } from '../data/types.ts'
import { distributionAt } from '../distribution/distribution.ts'
import { outgoPlan } from '../distribution/outgo-plan.ts'
import { incomeAt } from '../income/income.ts'
import { cardBillDate, type BillCard } from '../spending/billing.ts'
import { bufferBill } from '../spending/buffer.ts'
import { spendingIn } from '../spending/outgo.ts'
import { priced } from '../subscriptions/fx.ts'
import { transferAt } from '../subscriptions/plans.ts'
import type { MonthState } from './state.ts'

/**
 * The month's real money in one call (spec 011 S-5): the subscription transfer with the month's
 * subscription-account spendings, the distribution with the same and with the salary/card spendings
 * off the remainder, and the spendings themselves. Every screen and tool that shows the user's month
 * goes through here so no half is forgotten. `pay` and `phases` are for what-if screens; a what-if
 * passes the same spendings to both of its sides.
 * `ym` is the name of a month of the state's basis (spec 018 S-3, `ctxOf`: its settings, cards and holidays): what has
 * a date counts in the month whose period holds it, what is saved by month name stays with that name (S-4). `ctx` is
 * for a caller that has worked the basis out already.
 */
export function monthMoney(
  state: MonthState,
  ym: string,
  opt: { pay?: number; phases?: Phase[]; ctx?: MonthCtx } = {},
) {
  const ctx = opt.ctx ?? ctxOf(state)
  const spend = spendingIn(state.spendings ?? [], ym, ctx, state)
  const s = priced(state.settings, state.currencies)
  const transfer = transferAt(state.subscriptions, state.planChanges, s, ym, spend.subs, ctx)
  const income = incomeAt(state, ym, ctx)
  const phases = opt.phases ?? state.phases
  // what each 나가는 만큼 target pays for (spec 019 S-26), with the phases the distribution uses (a living item's amount is by phase)
  const plan = outgoPlan(phases === state.phases ? state : { ...state, phases }, ym, ctx, spend)
  const dist = distributionAt(
    ym,
    opt.pay ?? income.total,
    phases,
    state.targets,
    state.livingItems ?? state.living,
    state.subscriptions,
    state.planChanges,
    s,
    spend.remainder,
    spend.subs,
    state.accounts ?? [],
    state.monthAdjusts ?? [],
    ctx,
    spend.byAccount,
    {},
    plan.byTarget,
    plan.payOut.total,
    plan.payOut.sent,
    plan.payOut.living,
  )
  return { transfer, dist, spend, income }
}

export type SpendStateName = 'cancelled' | 'paid' | 'billing' | 'planned'

/** The state shown in the general tab (S-6). `today` is YYYY-MM-DD; `card` is the spending's card, for one that has no round. */
export function spendState(
  sp: Spending,
  todayYmd: string,
  s: Settings,
  off: ReadonlySet<string>,
  card?: BillCard | null,
): SpendStateName {
  if (sp.cancelled) return 'cancelled'
  const live = sp.rounds.filter((r) => r.state !== 'merged')
  if (live.length && live.every((r) => r.state === 'paid')) return 'paid'
  if (sp.payBy === 'card') {
    // a buffer use is billed once, on its card's bill date (spec 027 D-1); its first round is its first refill
    const bill =
      bufferBill(sp, card, s, off)?.date ?? live[0]?.date ?? cardBillDate(sp.bought, card, s, off)
    if (todayYmd >= sp.bought && todayYmd < bill) return 'billing'
  }
  return 'planned'
}
