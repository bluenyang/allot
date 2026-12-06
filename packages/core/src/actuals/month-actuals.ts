import { parseDate, ymd } from '../calendar/dates.ts'
import { ctxOf, periodOf, type MonthCtx } from '../calendar/month-context.ts'
import type { Subscription } from '../data/types.ts'
import { outgoPlan } from '../distribution/outgo-plan.ts'
import { outgoSourceOf } from '../distribution/outgo-source.ts'
import { outgoCarriers } from '../distribution/targets.ts'
import type { OutgoPlan } from '../distribution/types.ts'
import { incomeAt } from '../income/income.ts'
import type { MonthState } from '../money/state.ts'
import { monthOutgo, spendingIn, type SpendingMonth } from '../spending/outgo.ts'
import { chargeKrw, priced } from '../subscriptions/fx.ts'
import { paymentDates } from '../subscriptions/payments.ts'
import { planOn } from '../subscriptions/plans.ts'
import { actualFor, roundActual } from './keys.ts'
import { actualLine, incomeActualLine, type RoundActual, type SubActual } from './lines.ts'

/**
 * Month `ym` line by line (spec 020 R-3, for the screens and the tools): every subscription charged in its period (by
 * the month basis; the expected amount is the charge in KRW at the rate, `chargeKrw`), every round the month counts
 * (`monthOutgo`: expected the round's amount) and every income line (`incomeAt`), each with its `ActualLine`. `leftOver`
 * is what the actuals move the left over by (the incomes' differences less the rounds' off it; negative = less left
 * over); `accounts` is actual − expected by the account it leaves (the subscription charges of the month's period —
 * a card's: its paying account — and the rounds paid from the subscription account), which the transfer does not
 * follow (D-3): that much less stays in the account. Accounts with no difference are left out.
 * A subscription charged from the account the salary comes into, which no transfer fills (`subOffPay`), moves the left
 * over instead, like a spending paid from that account (spec 020 Q-7). `leftOver` and `accounts` are read from the
 * month's plan (`outgoPlan`, `actualDiffs`), so they are what the distribution and the money flow count: a card's
 * charge by the month of its bill.
 */
export function monthActuals(state: MonthState, ym: string, ctx: MonthCtx = ctxOf(state)) {
  const s = priced(state.settings, state.currencies)
  const period = periodOf(ym, ctx)
  const subs: SubActual[] = []
  for (const sub of state.subscriptions) {
    const dates = paymentDates(
      sub,
      state.planChanges,
      parseDate(period.start),
      parseDate(period.end),
    ).map((d) => ymd(d))
    if (!dates.length) continue
    const expected = dates.reduce((a, d) => a + chargeKrw(planOn(sub, state.planChanges, d), s), 0)
    subs.push({
      ...actualLine(expected, actualFor(state.actuals, { subject: 'sub', subId: sub.id, ym })),
      sub,
      ym,
      dates,
      offPay: subOffPay(state, sub, ym),
    })
  }
  const rounds: RoundActual[] = monthOutgo(state, ym, ctx).map((o) => ({
    ...actualLine(
      o.round.amount,
      roundActual(state.actuals, o.spending, o.round),
      o.round.state === 'paid',
    ),
    spending: o.spending,
    round: o.round,
    ym: o.ym,
    from: o.from,
    accountId: o.accountId,
  }))
  const income = incomeAt(state, ym, ctx)
  const incomes = income.rows.map((r) => ({ ...incomeActualLine(r), key: r.key, name: r.name }))
  const spend = spendingIn(state.spendings ?? [], ym, ctx, state)
  const plan = outgoPlan(state, ym, ctx, spend)
  // Q-7: the subscriptions charged from the pay account count what was really charged (`payOut`)
  const offPay = plan.payOut.items.reduce(
    (a, i) => a + (i.kind === 'sub' && i.expected !== undefined ? i.amount - i.expected : 0),
    0,
  )
  const leftOver =
    incomes.reduce((a, l) => a + l.diff, 0) -
    rounds.filter((r) => r.from === 'remainder').reduce((a, r) => a + r.diff, 0) -
    offPay
  const accounts = actualDiffs(plan, spend)
  return { ym, subs, rounds, incomes, leftOver, accounts }
}

/**
 * Whether subscription `sub` is charged from the account the salary comes into while no transfer fills it (spec 019
 * S-31, the same rule as `outgoPlan`'s `payOut`): straight from it, with a card it pays, or — with no way of paying said —
 * in an outgo card of it or of an income card. Its actual difference is then the left over's (spec 020 Q-7); any other
 * subscription's stays in the account it leaves (D-3).
 */
export function subOffPay(
  state: MonthState,
  sub: Pick<Subscription, 'id' | 'cardId' | 'accountId'>,
  ym: string,
): boolean {
  const accounts = state.accounts ?? []
  const has = (id: string | null | undefined): id is string =>
    !!id && accounts.some((a) => a.id === id)
  const payAcc = has(state.settings.payAccountId) ? state.settings.payAccountId : null
  const payFree = payAcc !== null && !outgoCarriers(state.targets, accounts, ym).has(payAcc)
  if (sub.cardId) {
    const acc = (state.cards ?? []).find((c) => c.id === sub.cardId)?.accountId
    return payFree && has(acc) && acc === payAcc
  }
  if (has(sub.accountId)) return payFree && sub.accountId === payAcc
  const inCard = outgoSourceOf(state, 'subscription', sub.id)
  return inCard === '' || (inCard !== undefined && payFree && inCard === payAcc)
}

/**
 * What was really paid minus what was expected, by the account it leaves, for one month's plan (spec 020 D-3): the
 * subscription charges of the cards' bills and of the subscriptions paid straight from an account, and the rounds paid
 * from the subscription account. A round off the left over is not here: the left over counts its actual already.
 */
export function actualDiffs(
  plan: Pick<OutgoPlan, 'cards' | 'subs'>,
  spend: Pick<SpendingMonth, 'items'>,
): Record<string, number> {
  const out: Record<string, number> = {}
  const add = (acc: string | null | undefined, d: number) => {
    if (acc && d) out[acc] = (out[acc] ?? 0) + d
  }
  for (const b of plan.cards)
    for (const i of b.items)
      if (i.kind === 'sub' && i.actual !== undefined && !i.offPay)
        add(b.accountId, i.actual - i.amount)
  for (const x of plan.subs)
    for (const i of x.items)
      if (i.actual !== undefined && !i.offPay) add(x.accountId, i.actual - i.amount)
  for (const o of spend.items)
    if (o.from === 'subs' && o.actual !== undefined) add(o.accountId, o.actual - o.amount)
  return out
}
