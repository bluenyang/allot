import {
  addYm,
  changesIn,
  groupOf,
  monthMoney,
  periodOf,
  transfersIn,
  modeOf,
} from '@allot/core/calc'
import type { OutgoCard, OutgoItemRef } from '@allot/core/data/types'
import { whenSpan } from '@allot/core/event-when'
import { enabledSets, holidaysIn } from '@allot/core/holidays'
import { scheduleItemsOf } from '@allot/core/schedule-items'

import { datesOf, paymentsIn, payoutsView, spendRoundsDated, changeView } from './charges'
import {
  krw,
  basisOf,
  periodView,
  thisMonth,
  payAccountView,
  transferView,
  dateOf,
  type Data,
} from './common'

/**
 * get_allocation: how the salary is split. With `now`, also this month's transfers to the paying accounts (`payouts`,
 * spec 018 S-6): the tool takes no month, so they are the ones of the month that holds today; get_overview has them for
 * any month.
 */
export function allocation(d: Data, now?: Date) {
  const month = now ? thisMonth(d, now) : null
  const ctx = month ? basisOf(d, month) : null
  return {
    ...(month && ctx
      ? {
          payouts: {
            month,
            period: periodView(month, ctx),
            accounts: payoutsView(d, monthMoney(d, month, { ctx }).dist),
          },
        }
      : {}),
    /** the account the salary comes into (spec 019 S-10); null = the unnamed pay account */
    payAccount: payAccountView(d),
    living: d.living,
    targets: d.targets.map((t) => ({
      id: t.id,
      name: t.name,
      kind: t.kind,
      ...(t.note ? { note: t.note } : {}),
      accountId: t.accountId ?? null,
      amountMode: modeOf(t),
      icon: t.icon ?? null,
      fromYm: t.fromYm ?? null,
      stopYm: t.stopYm ?? null,
    })),
    phases: d.phases.map((p) => ({
      id: p.id,
      label: p.label,
      name: p.name,
      from: p.from,
      to: p.to,
      ...(p.note ? { note: p.note } : {}),
      amounts: Object.entries(p.amounts).map(([targetId, amount]) => ({
        targetId,
        amountKrw: krw(amount),
      })),
    })),
    remainderSplit: d.remainderSplit.map((s) => ({
      id: s.id,
      name: s.name,
      code: s.code,
      ratio: s.ratio,
    })),
    accounts: d.accounts.map((a) => ({
      id: a.id,
      name: a.name,
      role: a.role,
      inflow: a.inflow,
      outflow: a.outflow,
      use: a.id === d.settings.payAccountId ? 'pay' : (a.use ?? 'other'),
      group: groupOf(a),
    })),
    debts: d.debts.map((x) => ({
      id: x.id,
      name: x.name,
      principalKrw: krw(x.principal),
      rate: x.rate,
      method: x.method,
      plan: x.plan,
    })),
    /** the outgo cards of the money flow (spec 019 S-35), each with what it hangs off and its items, named */
    outgoCards: (d.outgoCards ?? []).map((c) => outgoCardView(d, c)),
  }
}

/** An outgo card (spec 019 S-35) for an AI client: its kind, name, source, deposit account and items, each with its name. */
function outgoCardView(d: Data, c: OutgoCard) {
  const accName = (id: string | null | undefined) =>
    id ? (d.accounts.find((a) => a.id === id)?.name ?? null) : null
  const itemName = (i: OutgoItemRef) =>
    (i.type === 'subscription'
      ? d.subscriptions.find((x) => x.id === i.id)?.name
      : i.type === 'living'
        ? d.livingItems?.find((x) => x.id === i.id)?.name
        : i.type === 'spending'
          ? d.spendings?.find((x) => x.id === i.id)?.name
          : d.cards?.find((x) => x.id === i.id)?.name) ?? null
  const income = c.sourceIncome
    ? c.sourceIncome === 'salary'
      ? 'salary'
      : (d.incomes?.find((x) => x.id === c.sourceIncome)?.name ?? null)
    : null
  return {
    id: c.id,
    kind: c.kind,
    name: c.name,
    icon: c.icon ?? null,
    color: c.color ?? null,
    source: c.sourceAccountId
      ? { accountId: c.sourceAccountId, account: accName(c.sourceAccountId) }
      : { income: c.sourceIncome ?? null, name: income },
    ...(c.kind === 'deposit'
      ? {
          depositAccountId: c.depositAccountId ?? null,
          depositAccount: accName(c.depositAccountId),
        }
      : {}),
    items: c.items.map((i) => ({ type: i.type, id: i.id, name: itemName(i) })),
  }
}

/**
 * The months of a plan event's `when`: YYYY-MM, YYYY-MM~MM (to a later month of the same year) or YYYY-MM~YYYY-MM (into a
 * later year, spec 013 S-18). A range whose end is before its start counts as its start month only, as the screens show it.
 */
// The span of an event's `when`: the screens' rule (src/lib/event-when.ts `whenSpan`); an unreadable value is its first month.
export function eventMonths(when: string): { from: string; to: string } {
  return whenSpan(when) ?? { from: when.slice(0, 7), to: when.slice(0, 7) }
}

export function schedule(d: Data, from: string, months: number) {
  const list: string[] = Array.from({ length: months }, (_, i) => addYm(from, i))
  const last = list[list.length - 1]!
  const ctx = basisOf(d, from, last)
  return {
    from,
    months: list.map((ym) => ({
      month: ym,
      /** the dates the month stands for by the user's month basis (spec 018 S-3); everything below is what falls in them */
      period: periodView(ym, ctx),
      dates: datesOf(d, ym, ctx),
      // the user's own monthly dates (spec 013 S-22, A-36), each moved off weekends and holidays by its own rule (spec 018 S-1); no amount
      ownDates: scheduleItemsOf(d.schedules ?? [], ym, ctx).map(({ item, at }) => ({
        id: item.id,
        name: item.name,
        day: item.day,
        ...dateOf(at),
        shift: item.shift ?? 'none',
        accountId: item.accountId,
        direction: item.direction,
        ...(item.note ? { note: item.note } : {}),
      })),
      payments: paymentsIn(d, ym, ctx),
      // the regular transfers between two accounts that month (spec 019 S-8), each on its date (its own weekend and holiday rule)
      transfers: transfersIn(d.transfers ?? [], d.accounts, ym, ctx).map(({ transfer, at }) => ({
        ...transferView(d, transfer),
        ...dateOf(at),
      })),
      // a schedule is dates: the rounds dated in the period, like the charges (the month that counts a card bill is the overview's)
      spendingRounds: spendRoundsDated(d, ym, ctx),
      planChanges: changesIn(d.planChanges, ym, ctx).map((c) => changeView(c, d)),
      // plan events are saved by month name and stay with that name (spec 018 S-4)
      planEvents: d.events
        .filter((e) => {
          const r = eventMonths(e.when)
          return r.from <= ym && ym <= r.to
        })
        .map((e) => {
          const r = eventMonths(e.when)
          return {
            id: e.id,
            when: e.when,
            from: r.from,
            to: r.to,
            kind: e.kind,
            title: e.title,
            state: e.state,
          }
        }),
    })),
    checkItems: d.checks.map((c) => ({ id: c.id, text: c.text, done: c.done })),
    // the holidays between the first date of the first month and the last date of the last one
    holidays: holidaysIn(
      enabledSets(d.holidaySets),
      periodOf(from, ctx).start,
      periodOf(last, ctx).end,
    ).map((h) => ({ date: h.date, name: h.name, substitute: h.substitute })),
  }
}
