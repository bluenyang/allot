import {
  addYm,
  billingDayOf,
  bufferGauge,
  ctxOf,
  goalMonth,
  groupOf,
  lastBalance,
  projectAccount,
  yearContribution,
  ymd,
  ymOf,
  ymOfDate,
} from '@allot/core/calc'
import type { Card } from '@allot/core/data/types'
import { accountKinds } from '@allot/core/money-flow'

import { maturityOf } from '../maturity'
import {
  krw,
  offDays,
  periodView,
  transferView,
  phaseList,
  accountState,
  type Data,
} from './common'

/**
 * list_accounts (S-10, S-13): every account with its balance records and, as the account sheet shows them, the
 * projection from this month, the goal month, this year's contribution against the yearly limit and the buffer gauge;
 * plus every card with its paying account, its billing day and the first day of its usage period (spec 018 S-2).
 */
export function accountList(d: Data, now: Date, months = 12) {
  const st = accountState(d)
  const today = ymd(now)
  // the yearly limit counts a calendar year on every month basis (the tax year)
  const year = now.getFullYear()
  // the holidays to load, by calendar months: from the earliest record (or this January, where the year's first
  // transfer may be moved across the new year) to a year ahead
  const cal = ymOf(now)
  const lo = [
    st.balances.map((b) => b.date.slice(0, 7)).sort()[0] ?? cal,
    cal,
    `${year}-01`,
  ].sort()[0]!
  const off = offDays(d, lo, addYm(cal, Math.max(months, 12) + 1))
  const ctx = ctxOf(st, off)
  // this month by the user's basis: the projection starts with it
  const ym = ymOfDate(today, ctx)
  const name = (id: string | null | undefined) =>
    id ? (d.accounts.find((a) => a.id === id)?.name ?? null) : null
  const kinds = accountKinds(d)
  const cardOut = (c: Card) => ({
    id: c.id,
    name: c.name,
    last4: c.last4,
    accountId: c.accountId,
    account: name(c.accountId),
    billingDay: c.billingDay,
    effectiveBillingDay: billingDayOf(c, d.settings),
    usageFrom: c.usageFrom ?? null,
    ...(c.note ? { note: c.note } : {}),
  })
  return {
    month: ym,
    period: periodView(ym, ctx),
    /** the months of every projection with the dates each stands for by the user's month basis */
    projectionMonths: Array.from({ length: months }, (_, i) => addYm(ym, i)).map((m) => ({
      month: m,
      ...periodView(m, ctx),
    })),
    accounts: d.accounts.map((a) => {
      const recs = st.balances
        .filter((b) => b.accountId === a.id)
        .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0))
      const last = lastBalance(st.balances, a.id)
      const rows = projectAccount(a, st, off, ym, months)
      const contribution = yearContribution(a, st, off, year)
      const limit = a.annualLimit ?? null
      const gauge = bufferGauge(a, st, today)
      return {
        id: a.id,
        name: a.name,
        /** what the account is for (spec 021 R-2): the label of the targets that send to it; 'pay' = the salary comes into it */
        use: kinds[a.id] ?? 'other',
        role: a.role,
        inflow: a.inflow,
        outflow: a.outflow,
        bank: a.bank ?? '',
        last4: a.last4 ?? '',
        kind: a.kind ?? '',
        rate: a.rate ?? '',
        term: a.term ?? '',
        /** the month the term matures (spec 013 S-15: N개월 / N months / YYYY-MM까지 with a from month), else null */
        maturityMonth: maturityOf(a)?.month ?? null,
        afterMaturity: a.afterMaturity ?? '',
        group: groupOf(a),
        amountKrw: krw(a.amount ?? 0),
        ratio: a.ratio ?? null,
        phaseAmounts: phaseList(a.amounts),
        from: a.from ?? null,
        stopFrom: a.stopFrom ?? null,
        bufferKrw: a.buffer ?? 0,
        goalKrw: a.goal ?? null,
        goalAck: a.goalAck ?? null,
        annualLimitKrw: limit,
        ...(a.note ? { note: a.note } : {}),
        icon: a.icon ?? null,
        color: a.color ?? null,
        balances: recs.map((b) => ({
          id: b.id,
          date: b.date,
          amountKrw: krw(b.amount),
          depositKrw: b.deposit ?? null,
          ...(b.note ? { note: b.note } : {}),
        })),
        lastBalance: last ? { date: last.date, amountKrw: krw(last.amount) } : null,
        /** null without a balance record */
        projection: rows
          ? rows.map((r) => ({
              month: r.ym,
              inflowKrw: krw(r.inflow),
              outflowKrw: krw(r.outflow),
              endKrw: krw(r.end),
            }))
          : null,
        goalMonth: goalMonth(a, st, off),
        year: {
          year,
          contributionKrw: krw(contribution),
          limitKrw: limit,
          leftKrw: limit === null ? null : krw(limit - contribution),
          /** near = at least 90% of the limit, over = above it (spec 013 S-7) */
          state:
            limit === null
              ? null
              : contribution > limit
                ? 'over'
                : contribution >= limit * 0.9
                  ? 'near'
                  : 'under',
        },
        buffer: {
          bufferKrw: krw(gauge.buffer),
          usedKrw: krw(gauge.used),
          leftKrw: krw(gauge.left),
        },
        targets: d.targets
          .filter((t) => t.accountId === a.id)
          .map((t) => ({ id: t.id, name: t.name, kind: t.kind })),
        cards: st.cards
          .filter((c) => c.accountId === a.id)
          .map((c) => ({
            id: c.id,
            name: c.name,
            last4: c.last4,
            effectiveBillingDay: billingDayOf(c, d.settings),
          })),
        /** the regular transfers it sends (out) and gets (in) (spec 019 S-8); the projection moves them */
        transfers: (d.transfers ?? [])
          .filter((x) => x.fromAccountId === a.id || x.toAccountId === a.id)
          .map((x) => ({
            direction: x.fromAccountId === a.id ? ('out' as const) : ('in' as const),
            ...transferView(d, x),
          })),
      }
    }),
    cards: st.cards.map(cardOut),
    /** every regular transfer between two accounts (spec 019 S-8) */
    transfers: (d.transfers ?? []).map((x) => transferView(d, x)),
  }
}
