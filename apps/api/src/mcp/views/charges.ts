import {
  actualFor,
  actualLine,
  roundLine,
  subChargeActual,
  groupAt,
  monthDatesIn,
  monthOutgo,
  outgoOf,
  parseDate,
  periodOf,
  phaseAt,
  priced,
  shiftOf,
  transferAt,
  upcomingPayments,
  ymd,
  ymOfDate,
  type Distribution,
  type MonthCtx,
  type Outgo,
  type ShiftDate,
} from '@allot/core/calc'
import type { PlanChange } from '@allot/core/data/types'

import { krw, basisOf, dateOf, type Data } from './common'

/**
 * The three dates of a month, each with its own weekend and holiday rule (`shift`, spec 018 S-1) next to what the rule did
 * (`shifted`): the occurrence of the pay, transfer and billing day in the month's period (spec 018 S-3) — the rule is
 * applied after that, so a moved date can lie a day or two outside the period (concern 11).
 */
export function datesOf(d: Data, ym: string, ctx: MonthCtx) {
  const x = monthDatesIn(ym, d.settings, ctx)
  const one = (which: ShiftDate) => ({ ...dateOf(x[which]), shift: shiftOf(d.settings, which) })
  return { pay: one('pay'), transfer: one('transfer'), billing: one('billing') }
}

/**
 * Expected, actual and their difference (spec 020 R-6): `actualKrw` null and `confirmed` false while nothing was written
 * down (예상); once confirmed, the row written down (source, date, note) as `actual` — a paid round with none is confirmed
 * at its amount (D-4) and has no row.
 */
export const actualView = (line: ReturnType<typeof actualLine>) => ({
  expectedKrw: krw(line.expected),
  actualKrw: line.actual === null ? null : krw(line.actual),
  diffKrw: krw(line.diff),
  confirmed: line.confirmed,
  ...(line.record
    ? {
        actual: {
          id: line.record.id,
          source: line.record.source,
          date: line.record.date ?? null,
          ...(line.record.note ? { note: line.record.note } : {}),
        },
      }
    : {}),
})

/** Charges falling in month `ym`: the ones dated in its period, each with what was really charged for that month (spec 020). */
export function paymentsIn(d: Data, ym: string, ctx: MonthCtx) {
  const { start, end } = periodOf(ym, ctx)
  const days = Math.round((parseDate(end).getTime() - parseDate(start).getTime()) / 86_400_000)
  return upcomingPayments(
    d.subscriptions,
    d.planChanges,
    priced(d.settings, d.currencies),
    parseDate(start),
    days,
  )
    .filter((p) => ymOfDate(ymd(p.date), ctx) === ym)
    .map((p) => ({
      date: ymd(p.date),
      subscriptionId: p.sub.id,
      name: p.sub.name,
      plan: p.sub.plan,
      amountKrw: krw(p.krw),
      cycle: p.sub.cycle,
      ...actualView(chargeLine(d, p, ctx)),
    }))
}

/**
 * One charge's line: the month's actual is the subscription's total for the month, so a charge shows its share of it
 * (`subChargeActual`, review 1 F-2) — two charges in one month's period do not each count the whole actual.
 */
function chargeLine(d: Data, p: { date: Date; sub: { id: string }; krw: number }, ctx: MonthCtx) {
  const date = ymd(p.date)
  const line = actualLine(
    p.krw,
    actualFor(d.actuals, { subject: 'sub', subId: p.sub.id, ym: ymOfDate(date, ctx) }),
  )
  const base = d.subscriptions.find((x) => x.id === p.sub.id)
  const share = line.actual === null || !base ? undefined : subChargeActual(d, base, date, ctx)
  return share === undefined ? line : { ...line, actual: share, diff: share - p.krw }
}

/**
 * One-off spending rounds (spec 011 S-8), as items of their own kind and never part of the subscription charges: paid
 * ones too, cancelled and merged ones not. `of` is the round count of the plan; a round after it (an early payoff's)
 * has `payoff: true`.
 */
function roundsView(d: Data, items: readonly Outgo[]) {
  return [...items]
    .sort((a, b) =>
      a.round.date < b.round.date
        ? -1
        : a.round.date > b.round.date
          ? 1
          : a.spending.name.localeCompare(b.spending.name) || a.round.no - b.round.no,
    )
    .map(({ spending: sp, round, ym }) => ({
      date: round.date,
      spendingId: sp.id,
      name: sp.name,
      how: sp.how,
      payBy: sp.payBy,
      round: round.no,
      of: sp.count,
      ...(round.no > sp.count ? { payoff: true } : {}),
      amountKrw: krw(round.amount),
      state: round.state,
      /** the month whose remainder or transfer takes the round (spec 018 S-5) */
      countsIn: ym,
      // spec 020: expected = the round's amount; the actual counts in the left over (a round paid from the subscription account: in that account only)
      ...actualView(roundLine(d, sp, round)),
    }))
}
/**
 * What goes to each paying account in a month (spec 018 S-6, the allocation table's 대금 계좌 이체): per account that a
 * card or the subscriptions are paid from, the subscription transfer, the card rounds the month counts and the buffer
 * refills, and their sum.
 */
export const payoutsView = (d: Data, dist: Distribution) =>
  dist.payouts.map((p) => ({
    accountId: p.accountId,
    account: d.accounts.find((a) => a.id === p.accountId)?.name ?? null,
    subscriptionsKrw: krw(p.subscriptions),
    cardKrw: krw(p.card),
    refillKrw: krw(p.refill),
    totalKrw: krw(p.total),
  }))
/**
 * The rounds month `ym` counts: the ones its transfer and remainder take (calc `monthOutgo`). A card bill counts in the
 * month of the pay before it (spec 018 S-5, A-14, A-32), so its date may lie after the month's period.
 */
export const spendRoundsIn = (d: Data, ym: string, ctx: MonthCtx) =>
  roundsView(d, monthOutgo(d, ym, ctx))
/** The rounds dated in the period of month `ym`, whichever month counts them: what a schedule lists next to the charges of those dates. */
export const spendRoundsDated = (d: Data, ym: string, ctx: MonthCtx) =>
  roundsView(
    d,
    outgoOf(d, ctx).filter((o) => ymOfDate(o.round.date, ctx) === ym),
  )

export const changeView = (c: PlanChange, d: Data) => ({
  id: c.id,
  subscriptionId: c.subId,
  subscription: d.subscriptions.find((s) => s.id === c.subId)?.name ?? null,
  effective: c.effective,
  to: c.to,
  note: c.note,
})

/** How much the monthly subscription total moves in the month a change takes effect: the month whose period holds its date. */
export function monthlyDelta(d: Data, c: PlanChange): number | null {
  if (!c.effective) return null
  const ctx = basisOf(d, c.effective.slice(0, 7))
  const ym = ymOfDate(c.effective, ctx)
  const sum = (changes: PlanChange[]) => {
    const t = transferAt(d.subscriptions, changes, priced(d.settings, d.currencies), ym, 0, ctx)
    return t.monthlySum + t.yearlyMonthly
  }
  return krw(sum(d.planChanges) - sum(d.planChanges.filter((x) => x.id !== c.id)))
}

/**
 * The month adjustments of month `ym` (spec 013 S-14), each with the amount it replaces: a fixed target's phase amount, or a
 * Savings / Investment target's split (amount split: the items added up, which the adjustment is spread over in proportion;
 * ratio split: the phase amount the items share, which the adjustment replaces as that month's total).
 */
export function adjustsIn(d: Data, ym: string) {
  const phase = phaseAt(d.phases, ym)
  return (d.monthAdjusts ?? [])
    .filter((a) => a.ym === ym)
    .map((a) => {
      const t = d.targets.find((x) => x.id === a.targetId)
      const group = t?.kind === 'saving' || t?.kind === 'invest' ? t.kind : null
      const g = group ? groupAt(group, d.accounts, d.phases, d.targets, d.settings, ym) : null
      const planned = g
        ? g.mode === 'amount'
          ? g.sum
          : g.total
        : (phase?.amounts[a.targetId] ?? 0)
      return {
        id: a.id,
        month: a.ym,
        targetId: a.targetId,
        target: t?.name ?? null,
        kind: t?.kind ?? null,
        amountKrw: krw(a.amount),
        plannedKrw: krw(planned),
        ...(a.reason ? { reason: a.reason } : {}),
      }
    })
}
