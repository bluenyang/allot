import {
  monthMoney,
  upcomingPayments,
  upcomingSpendRounds,
  ymRange,
  type MonthState,
} from '@allot/core/calc'
// 현황 (0.1.10 UI rebuild of spec 019 S-13, S-14): the lists the screen shows that the old page worked out inline — the
// payments due from today (subscription charges and spending rounds, by date), the six months of the subscription
// monthly sum, what a scheduled plan change does to that sum, and which to-dos the info box lists. Pure: the store,
// the clock and the month basis come in as arguments; the money is monthMoney's and upcomingPayments'.
import type {
  PlanChange,
  Priced,
  Spending,
  SpendingRound,
  Subscription,
} from '@allot/core/data/types'

/** One payment due: a subscription's charge or a spending's round. */
export type DuePay =
  | { kind: 'sub'; key: string; date: Date; sub: Subscription; krw: number; dday: number }
  | {
      kind: 'round'
      key: string
      date: Date
      spending: Spending
      round: SpendingRound
      krw: number
      dday: number
    }
  /** spec 027 R-1: a buffer use's one card payment (its rounds are the refills) */
  | { kind: 'bufferPay'; key: string; date: Date; spending: Spending; krw: number; dday: number }

/** What is due from `from` over `days` days: the charges and the rounds still to pay, the soonest first (spec 011 S-8). */
export function duePays(
  subs: Subscription[],
  changes: PlanChange[],
  s: Priced,
  spendings: Spending[],
  from: Date,
  days: number,
  bufferPays: readonly { spending: Spending; date: string; amount: number }[] = [],
): DuePay[] {
  const a: DuePay[] = upcomingPayments(subs, changes, s, from, days).map((p) => ({
    kind: 'sub',
    key: p.sub.id + p.date.getTime(),
    date: p.date,
    sub: p.sub,
    krw: p.krw,
    dday: p.dday,
  }))
  const b: DuePay[] = upcomingSpendRounds(spendings, from, days).map((d) => ({
    kind: 'round',
    key: `${d.spending.id}-${d.round.no}`,
    date: d.date,
    spending: d.spending,
    round: d.round,
    krw: d.krw,
    dday: d.dday,
  }))
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  const c: DuePay[] = bufferPays.flatMap((x) => {
    const date = new Date(`${x.date}T00:00:00`)
    const dday = Math.round((date.getTime() - start.getTime()) / 86_400_000)
    return dday >= 0 && dday <= days && x.amount
      ? [
          {
            kind: 'bufferPay' as const,
            key: `${x.spending.id}-bill`,
            date,
            spending: x.spending,
            krw: x.amount,
            dday,
          },
        ]
      : []
  })
  // a stable sort keeps the charges before the rounds of the same day, as the old list did
  return [...a, ...b, ...c].sort((x, y) => x.date.getTime() - y.date.getTime())
}

/** The subscription monthly sum (monthly charges + yearly ones per month) of `n` months from `ym`, with the plan changes. */
export function subsTrend(st: MonthState, ym: string, n = 6): { ym: string; v: number }[] {
  return ymRange(ym, n).map((m) => {
    const x = monthMoney(st, m).transfer
    return { ym: m, v: x.monthlySum + x.yearlyMonthly }
  })
}

/**
 * What the plan change `id` does to the subscription monthly sum of the month `m` it takes effect in (that month with it,
 * less the same month without it). Only the monthly sums are compared; the spendings are the same on both sides.
 */
export function planChangeDelta(st: MonthState, id: string, m: string): number {
  const before = monthMoney(
    { ...st, planChanges: st.planChanges.filter((c) => c.id !== id) },
    m,
  ).transfer
  const after = monthMoney(st, m).transfer
  return after.monthlySum + after.yearlyMonthly - (before.monthlySum + before.yearlyMonthly)
}

export type TodoKey = 'salary' | 'ai' | 'checks' | 'short'
/**
 * The info box's to-dos, in order: the salary not written yet (a month up to this one), AI proposals waiting, open check
 * items, and a left over below zero.
 */
export function homeTodos(x: {
  salaryWaiting: boolean
  ym: string
  thisYm: string
  proposals: number
  openChecks: number
  short: boolean
}): TodoKey[] {
  const out: TodoKey[] = []
  if (x.salaryWaiting && x.ym <= x.thisYm) out.push('salary')
  if (x.proposals > 0) out.push('ai')
  if (x.openChecks > 0) out.push('checks')
  if (x.short) out.push('short')
  return out
}
