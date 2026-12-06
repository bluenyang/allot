import {
  groupAt,
  groupValue,
  lastBalance,
  livingAt,
  monthMoney,
  phaseAt,
  unallocated,
  maturityAmount,
  modeOf,
} from '@allot/core/calc'
import type { BudgetGroup } from '@allot/core/data/types'

import { maturityOf } from '../maturity'
import { adjustsIn } from './charges'
import { krw, offDays, basisOf, periodView, phaseList, accountState, type Data } from './common'

/** The Savings or Investment menu in a month, as groupAt() works it out (S-3, S-4). */
function groupView(d: Data, group: BudgetGroup, ym: string) {
  const g = groupAt(group, d.accounts, d.phases, d.targets, d.settings, ym, d.monthAdjusts ?? [])
  const adjust = g.target
    ? (d.monthAdjusts ?? []).find((a) => a.ym === ym && a.targetId === g.target!.id)
    : undefined
  return {
    mode: g.mode,
    target: g.target
      ? { id: g.target.id, name: g.target.name, accountId: g.target.accountId ?? null }
      : null,
    /** ratio split: the phase amount of the target that month; amount split: the items added up */
    totalKrw: krw(g.total),
    items: g.rows.map(({ account: a, amount }) => ({
      accountId: a.id,
      name: a.name,
      kind: a.kind ?? '',
      bank: a.bank ?? '',
      last4: a.last4 ?? '',
      /** amount split: the monthly amount (a phase amount replaces it in that phase) */
      amountKrw: krw(a.amount ?? 0),
      phaseAmounts: phaseList(a.amounts),
      /** ratio split: the share of the total (0..1) */
      ratio: a.ratio ?? null,
      monthKrw: krw(amount),
      from: a.from ?? null,
      stopFrom: a.stopFrom ?? null,
      goalKrw: a.goal ?? null,
      annualLimitKrw: a.annualLimit ?? null,
    })),
    sumKrw: krw(g.sum),
    ratioSum: g.ratioSum,
    /** what the target gets that month: the items added up (an amount split's adjustment is spread over them; spec 013 S-14, review rc2-1 F-2) */
    targetKrw: krw(groupValue(g, adjust)),
    /** this month's adjustment of the target (amount split: spread over the items by amount; ratio split: the total the items share), or null */
    adjustment: adjust
      ? {
          id: adjust.id,
          amountKrw: krw(adjust.amount),
          ...(adjust.reason ? { reason: adjust.reason } : {}),
        }
      : null,
  }
}

/**
 * The savings maturity schedule (spec 013 S-15): every Savings item whose term reads N개월 / N months / YYYY-MM까지 and that has a
 * from month (maturity.ts). Expected (calc maturityAmount) = with a balance record, the projected balance at the end of the
 * month before the maturity month; else what the pay split sends the item from its from month up to that month (0 without a
 * Savings target; review rc2-1 F-10). `state` is relative to month `ym`: past, due (that month) or upcoming.
 */
export function maturitySchedule(d: Data, ym: string) {
  const st = accountState(d)
  return d.accounts
    .filter((a) => a.use === 'saving')
    .flatMap((a) => {
      const m = maturityOf(a)
      if (!m) return []
      // the screens' rule (calc maturityAmount): the projected balance before the maturity month, or what the plan sends
      const rec = lastBalance(st.balances, a.id)
      // only the range of the holidays to load: the record's calendar month is close enough (offDays adds two months)
      const recYm = rec?.date.slice(0, 7)
      const lo = recYm && recYm < m.month ? recYm : m.month
      const got = maturityAmount(a, st, offDays(d, lo, m.month), { ym: m.month, months: m.months })
      return [
        {
          accountId: a.id,
          name: a.name,
          bank: a.bank ?? '',
          term: a.term ?? '',
          from: a.from ?? null,
          stopFrom: a.stopFrom ?? null,
          maturityMonth: m.month,
          months: m.months,
          monthlyKrw: krw(a.amount ?? 0),
          expectedKrw: krw(got.amount),
          /** projection: the projected balance; amount: what the plan sends from `from` to the maturity month */
          basis: got.projected ? ('projection' as const) : ('amount' as const),
          afterMaturity: a.afterMaturity ?? '',
          state:
            m.month < ym
              ? ('past' as const)
              : m.month === ym
                ? ('due' as const)
                : ('upcoming' as const),
        },
      ]
    })
    .sort((x, y) =>
      x.maturityMonth < y.maturityMonth ? -1 : x.maturityMonth > y.maturityMonth ? 1 : 0,
    )
}

/**
 * get_budget (S-10): the living items, the Savings and Investment menus and what each allocation target gets
 * in month `ym`, with the same functions the Living, Savings and Investment pages use.
 */
export function budget(d: Data, ym: string) {
  const items = d.livingItems ?? []
  const living = livingAt(items, d.phases, ym)
  const phase = phaseAt(d.phases, ym)
  const ctx = basisOf(d, ym)
  const { dist } = monthMoney(d, ym, { ctx })
  const got = new Map(dist.rows.map((r) => [r.key, r.amount]))
  return {
    month: ym,
    /** the dates of the month by the user's month basis; the items, phases and adjustments go by the month's name */
    period: periodView(ym, ctx),
    phase: phase
      ? { id: phase.id, label: phase.label, name: phase.name, from: phase.from, to: phase.to }
      : null,
    living: {
      items: living.rows.map(({ item: x, amount }) => ({
        id: x.id,
        name: x.name,
        kind: x.kind,
        payMethod: x.payMethod,
        amountKrw: krw(x.amount),
        from: x.from,
        code: x.code,
        ...(x.note ? { note: x.note } : {}),
        phaseAmounts: phaseList(x.amounts),
        monthKrw: krw(amount),
      })),
      sumKrw: krw(living.sum),
    },
    saving: groupView(d, 'saving', ym),
    invest: groupView(d, 'invest', ym),
    /** every target with what it gets that month (the remainder target: the remainder; negative = short) */
    targets: d.targets.map((t) => ({
      targetId: t.id,
      name: t.name,
      kind: t.kind,
      accountId: t.accountId ?? null,
      amountMode: modeOf(t),
      amountKrw: krw(t.kind === 'remainder' ? dist.remainder : (got.get(t.id) ?? 0)),
    })),
    remainderKrw: krw(dist.remainder),
    unallocatedKrw: krw(unallocated(dist, d.remainderSplit)),
    /** the month's adjustments (spec 013 S-14) */
    monthAdjusts: adjustsIn(d, ym),
    /** the savings maturity schedule (spec 013 S-15) */
    maturity: maturitySchedule(d, ym),
  }
}
