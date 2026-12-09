import { addYm } from '../calendar/dates.ts'
import type { Account, BudgetGroup } from '../data/types.ts'
import { groupAt, livingAt } from '../distribution/groups.ts'
import { groupSent } from '../flow/group-sent.ts'
import { monthMoney } from '../money/month.ts'
import type { MonthState } from '../money/state.ts'

export interface MonthPlan {
  ym: string
  /** the planned amount: the target's value that month (`monthMoney`); without the target, the items' sum */
  planned: number
}
/**
 * The planned amounts of the Living or Investment menu for the last `back` months and month `now`, newest first (S-15).
 * The spent or sent amounts come with statements and transactions (0.1.9); there is nothing to compare them with yet.
 */
export function monthPlans(
  st: MonthState & { accounts?: Account[] },
  menu: 'living' | 'invest',
  now: string,
  back = 6,
): MonthPlan[] {
  const target = st.targets.find((t) => t.kind === menu)
  const out: MonthPlan[] = []
  for (let i = 0; i <= back; i++) {
    const ym = addYm(now, -i)
    const planned = target
      ? (monthMoney(st, ym).dist.rows.find((r) => r.key === target.id)?.amount ?? 0)
      : menu === 'living'
        ? livingAt(st.livingItems ?? [], st.phases, ym).sum
        : groupAt(
            'invest',
            st.accounts ?? [],
            st.phases,
            st.targets,
            st.settings,
            ym,
            st.monthAdjusts ?? [],
          ).sum
    out.push({ ym, planned })
  }
  return out
}

/**
 * What a menu planned to send its items from January of `ym`'s year up to and including `ym`: each month what reaches the
 * items' accounts (`groupSent`, the flow's figure — spec 021 R-5, review PR #81 F-2; with the month adjustments, S-14).
 */
export function yearSent(state: MonthState, group: BudgetGroup, ym: string): number {
  let total = 0
  for (let m = `${ym.slice(0, 4)}-01`; m <= ym; m = addYm(m, 1))
    total += groupSent(state, group, m).sum
  return total
}

/** How close a year's payments are to the annual limit (S-7): 'near' from 90%, 'over' above the limit. */
export type LimitTone = 'ok' | 'near' | 'over'
export function limitTone(paid: number, limit: number): LimitTone {
  return paid > limit ? 'over' : paid >= limit * 0.9 ? 'near' : 'ok'
}

/** A share of a whole in percent (0 when the whole is 0), for the bars. */
export const shareOf = (part: number, whole: number) =>
  whole > 0 ? Math.max(0, Math.min(100, (part / whole) * 100)) : 0

/**
 * What a month card is made of (spec 014 S-8): the first `n` rows that send money this month, in list order, and the
 * others added up as one line (null when there are none).
 */
export function monthParts<R extends { amount: number }>(
  rows: R[],
  n = 3,
): { shown: R[]; rest: { n: number; amount: number } | null } {
  const sending = rows.filter((r) => r.amount > 0)
  const others = sending.slice(n)
  return {
    shown: sending.slice(0, n),
    rest: others.length
      ? { n: others.length, amount: others.reduce((a, r) => a + r.amount, 0) }
      : null,
  }
}
