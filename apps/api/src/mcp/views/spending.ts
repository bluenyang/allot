import {
  addYm,
  bufferBill,
  chargeKrw,
  monthActuals,
  monthlyKrw,
  nextPayment,
  planAt,
  planOn,
  priced,
  roundLine,
  roundYm,
  spendingIn,
  spendingKrw,
  spendState,
  ymd,
  ymOf,
  ymOfDate,
} from '@allot/core/calc'
import type { SubStatus } from '@allot/core/data/types'

import { actualView, changeView, monthlyDelta } from './charges'
import { krw, offDays, basisOf, periodView, type Data } from './common'

export type SpendFilter = { status?: 'active' | 'done' | 'cancelled' | 'all'; month?: string }

/** Every one-off spending with its rounds and derived state (spec 011 S-6); `state` is the general tab's, `progress` counts the rounds. */
export function spendingList(d: Data, now: Date, filter: SpendFilter = {}) {
  const all = d.spendings ?? []
  const today = ymd(now)
  const yms = all.map((x) => x.bought.slice(0, 7)).sort()
  const off = yms.length ? offDays(d, yms[0]!, addYm(yms[yms.length - 1]!, 1)) : new Set<string>()
  // the month each round counts in (spec 018 S-5), with the holidays around every round's date: the pay date before a card bill may be a moved one
  const dated = all
    .flatMap((x) => x.rounds.map((r) => r.date.slice(0, 7)))
    .filter((m) => /^\d{4}-\d{2}$/.test(m))
    .sort()
  const every = dated.length
    ? basisOf(d, dated[0]!, dated[dated.length - 1]!)
    : basisOf(d, ymOf(now))
  const rows = all.map((sp) => {
    const state = spendState(
      sp,
      today,
      d.settings,
      off,
      sp.cardId ? (d.cards ?? []).find((c) => c.id === sp.cardId) : null,
    )
    const live = sp.rounds.filter((r) => r.state !== 'merged')
    const next = sp.cancelled
      ? undefined
      : [...live].filter((r) => r.state === 'left').sort((a, b) => a.no - b.no)[0]
    return {
      id: sp.id,
      name: sp.name,
      category: sp.category,
      ...(sp.note ? { note: sp.note } : {}),
      bought: sp.bought,
      amount: sp.amount,
      currency: sp.currency,
      ...(sp.currency !== 'KRW' ? { fxRate: sp.fxRate, fxBuffer: sp.fxBuffer } : {}),
      principalKrw: krw(
        spendingKrw(sp.amount, sp.currency, {
          fxRate: sp.fxRate ?? d.settings.fxRate,
          fxBuffer: sp.fxBuffer ?? d.settings.fxBuffer,
        }),
      ),
      feeKrw: krw(sp.fee),
      how: sp.how,
      payBy: sp.payBy,
      count: sp.count,
      ...(sp.interval ? { interval: sp.interval } : {}),
      // spec 027 R-1: a buffer use is one card payment (its card's bill) and refills of the buffer (its rounds)
      ...(sp.how === 'buffer'
        ? (() => {
            const card = sp.cardId ? (d.cards ?? []).find((c) => c.id === sp.cardId) : null
            const bill = bufferBill(sp, card, d.settings, off)!
            return {
              cardId: sp.cardId ?? null,
              refillFrom: sp.refillFrom ?? null,
              cardPayment: { date: bill.date, amountKrw: krw(bill.amount) },
            }
          })()
        : {}),
      cancelled: sp.cancelled,
      state,
      progress: {
        paid: sp.rounds.filter((r) => r.state === 'paid').length,
        left: sp.rounds.filter((r) => r.state === 'left').length,
        merged: sp.rounds.filter((r) => r.state === 'merged').length,
        next: next ? { round: next.no, date: next.date, amountKrw: krw(next.amount) } : null,
      },
      // countsIn: the month whose remainder or transfer takes the round; null for a round that counts nowhere (merged, or left on a cancelled spending)
      rounds: [...sp.rounds]
        .sort((a, b) => a.no - b.no)
        .map((r) => ({
          round: r.no,
          date: r.date,
          amountKrw: krw(r.amount),
          state: r.state,
          edited: r.edited,
          countsIn:
            r.state === 'merged' || (sp.cancelled && r.state === 'left')
              ? null
              : roundYm(sp, r, every),
          // spec 020: expected = amountKrw; the actual written down for the round (a lump sum: for the spending)
          ...actualView(roundLine(d, sp, r)),
        })),
    }
  })
  const status = filter.status ?? 'all'
  const byStatus = rows.filter(
    (r) =>
      status === 'all' ||
      (status === 'cancelled'
        ? r.cancelled
        : status === 'done'
          ? r.state === 'paid'
          : !r.cancelled && r.state !== 'paid'),
  )
  const month = filter.month
  // a round is in the month that counts it (calc `roundYm`, spec 018 S-5): a card bill in the month of the last pay
  // date before it, any other round in the month whose period holds its date
  const ctx = month ? basisOf(d, month) : null
  const list = month
    ? byStatus.filter((r) => {
        const sp = all.find((x) => x.id === r.id)!
        return sp.rounds.some((x) => x.state !== 'merged' && roundYm(sp, x, ctx!) === month)
      })
    : byStatus
  // with the cards, targets and actuals, as get_overview's month (`monthMoney`): a round's actual is what it counts
  // (spec 020 D-3, review 1 F-3)
  const m = month ? spendingIn(all, month, ctx!, d) : null
  return {
    ...(month
      ? {
          month,
          period: periodView(month, ctx!),
          monthTotals: { subscriptionAccountKrw: krw(m!.subs), remainderKrw: krw(m!.remainder) },
        }
      : {}),
    spendings: list,
  }
}

export function subscriptionList(d: Data, now: Date, status?: SubStatus) {
  // this month by the user's basis: the plan in force is the one of the changes that came in by this month
  const ctx = basisOf(d, ymOf(now))
  const ym = ymOfDate(ymd(now), ctx)
  const s = priced(d.settings, d.currencies)
  const charged = monthActuals(d, ym, ctx).subs
  const rows = d.subscriptions.map((base) => {
    const p = planAt(base, d.planChanges, ym, ctx)
    const month = charged.find((x) => x.sub.id === base.id)
    // A charge goes by the plan in force on its own date (spec 018 S-7), the row by the month's plan. The next payment
    // is the next charge that will really be made, whatever the row's status is (review 4 finding 2, A-36): a
    // cancellation dated later this month leaves the charges before its date, and a cancelled plan that comes back
    // is charged again from the date it comes back — the same answer before and after the cancellation's date. A
    // plan that never charges again has none.
    const next = nextPayment(base, d.planChanges, now)
    const at = next ? planOn(base, d.planChanges, ymd(next)) : null
    const charge = krw(chargeKrw(p, s))
    const nextKrw = at ? krw(chargeKrw(at, s)) : null
    // said only when the next charge is not what the row shows: another plan, another amount, or a row that is not active
    const differs =
      at !== null && (at.plan !== p.plan || nextKrw !== charge || p.status !== 'active')
    return {
      id: base.id,
      name: base.name,
      category: base.category,
      plan: p.plan,
      amount: p.amount,
      currency: p.currency,
      vat: p.vat,
      cycle: p.cycle,
      status: p.status,
      chargeKrw: charge,
      monthlyKrw: krw(monthlyKrw(p, s)),
      nextPayment: next ? ymd(next) : null,
      ...(differs ? { nextCharge: { date: ymd(next!), plan: at!.plan, krw: nextKrw! } } : {}),
      payPath: base.path,
      // how it is paid (spec 018 S-8): one of the user's cards or accounts with its name, or neither (all null)
      cardId: base.cardId ?? null,
      card: base.cardId ? ((d.cards ?? []).find((c) => c.id === base.cardId)?.name ?? null) : null,
      accountId: base.accountId ?? null,
      account: base.accountId
        ? (d.accounts.find((a) => a.id === base.accountId)?.name ?? null)
        : null,
      receiptVerified: base.verified,
      // spec 020 R-6: this month's charge — expected (the charges dated in the period, in KRW at the rate) and what was
      // really charged, written down for this month; null when it is not charged this month
      thisMonth: month ? { dates: month.dates, ...actualView(month) } : null,
      ...(base.note ? { note: base.note } : {}),
    }
  })
  return {
    month: ym,
    period: periodView(ym, ctx),
    subscriptions: status ? rows.filter((r) => r.status === status) : rows,
  }
}

export function planChangeList(d: Data) {
  return {
    planChanges: [...d.planChanges]
      .sort((a, b) =>
        a.effective === b.effective
          ? 0
          : a.effective === null
            ? 1
            : b.effective === null
              ? -1
              : a.effective < b.effective
                ? -1
                : 1,
      )
      .map((c) => ({ ...changeView(c, d), monthlyDeltaKrw: monthlyDelta(d, c) })),
  }
}
