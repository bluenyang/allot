import type {
  ActualAmount,
  Account,
  AccountTransfer,
  AllocationTarget,
  Balance,
  BudgetGroup,
  Card,
  CheckItem,
  Debt,
  ForeignCurrency,
  HolidaySet,
  IncomeExtra,
  IncomeItem,
  IncomeReceipt,
  Living,
  LivingItem,
  MonthAdjust,
  OutgoCard,
  OutgoItemRef,
  Phase,
  PlanChange,
  PlanEvent,
  RemainderSplit,
  ScheduleItem,
  Settings,
  Spending,
  SubStatus,
  Subscription,
} from '../../src/data/types'
// What the MCP tools say about a user's data (spec 008 S-6, S-7): pure functions over the rows that
// readState() returns, computed with the same code the screens use (src/lib/calc.ts, holidays.ts),
// so the AI and the screen see the same numbers. No database here: the unit tests run without one.
// Output is plain JSON: enum values as stored, ISO dates, amounts in KRW as whole numbers.
import {
  actualFor,
  actualLine,
  monthActuals,
  monthPlan,
  roundLine,
  subChargeActual,
  addYm,
  billingDayOf,
  bufferGauge,
  changesIn,
  chargeKrw,
  ctxOf,
  goalAlerts,
  goalMonth,
  groupAt,
  groupOf,
  groupValue,
  lastBalance,
  livingAt,
  monthDatesIn,
  monthlyKrw,
  monthMoney,
  monthOutgo,
  nextPayment,
  outgoOf,
  parseDate,
  periodOf,
  phaseAt,
  planAt,
  planOn,
  priced,
  projectAccount,
  roundYm,
  shiftOf,
  spendingIn,
  spendingKrw,
  spendState,
  splitRemainder,
  transferAt,
  transfersIn,
  unallocated,
  upcomingPayments,
  yearContribution,
  ymd,
  ymOf,
  ymOfDate,
  type AccountState,
  type Distribution,
  type MonthCtx,
  type MonthDate,
  type Outgo,
  type ShiftDate,
  maturityAlerts,
  maturityAmount,
  modeOf,
} from '../../src/lib/calc'
import { whenSpan } from '../../src/lib/event-when'
import { enabledSets, holidaysIn } from '../../src/lib/holidays'
import { accountKinds, moneyFlow } from '../../src/lib/money-flow'
import { buildNotices, type Notice } from '../../src/lib/notices'
import { scheduleItemsOf } from '../../src/lib/schedule-items'
import { search, type SearchKind } from '../../src/lib/search'
import { maturityOf } from './maturity'

/** The part of GET /api/state the tools read. */
export interface Data {
  settings: Settings
  living: Living
  targets: AllocationTarget[]
  subscriptions: Subscription[]
  planChanges: PlanChange[]
  phases: Phase[]
  events: PlanEvent[]
  checks: CheckItem[]
  accounts: Account[]
  debts: Debt[]
  remainderSplit: RemainderSplit[]
  holidaySets: HolidaySet[]
  /** one-off spendings with their rounds (spec 011); absent = none */
  spendings?: Spending[]
  /** living items (spec 013 S-2); when present they make the living total, else the old `living` row does */
  livingItems?: LivingItem[]
  /** balance records (spec 013 S-6); absent = none */
  balances?: Balance[]
  /** cards (spec 013 S-13); absent = none */
  cards?: Card[]
  /** one month's amounts of targets (spec 013 S-14); absent = none */
  monthAdjusts?: MonthAdjust[]
  /** foreign currencies other than USD (spec 013 S-23); absent = none */
  currencies?: ForeignCurrency[]
  /** the user's own monthly dates (spec 013 S-22); absent = none */
  schedules?: ScheduleItem[]
  /** the display settings: their time zone is the user's "today" (spec 013 S-22) */
  preferences?: { timezone?: string }
  /** regular incomes, the money received for them and money that came in once (spec 014 S-2–S-4); absent = none */
  incomes?: IncomeItem[]
  incomeReceipts?: IncomeReceipt[]
  incomeExtras?: IncomeExtra[]
  /** regular transfers between two accounts (spec 019 S-8); absent = none */
  transfers?: AccountTransfer[]
  /** the outgo cards of the money flow (spec 019 S-35); absent = none */
  outgoCards?: OutgoCard[]
  /** what was really paid (spec 020 D-1); absent = none */
  actuals?: ActualAmount[]
}

const krw = (n: number) => Math.round(n)
const firstOf = (ym: string) => `${ym}-01`

/** Holiday dates around a span of months: a monthly date moves up to 31 days, so two months before and after (as the dashboard does). */
function offDays(d: Data, firstYm: string, lastYm: string): Set<string> {
  return new Set(
    holidaysIn(
      enabledSets(d.holidaySets),
      firstOf(addYm(firstYm, -2)),
      firstOf(addYm(lastYm, 3)),
    ).map((h) => h.date),
  )
}

// ---------- what a month is (spec 018 S-3) ----------
/**
 * The user's month basis with the holidays around months `firstYm` .. `lastYm` (names or calendar months: the two months
 * before and the three after that `offDays` adds cover a period that starts in the month before its name).
 */
const basisOf = (d: Data, firstYm: string, lastYm: string = firstYm): MonthCtx =>
  ctxOf(d, offDays(d, firstYm, lastYm))
/** The dates of a month, both included: what `month` stands for in an answer. */
const periodView = (ym: string, ctx: MonthCtx) => {
  const p = periodOf(ym, ctx)
  return { from: p.start, to: p.end }
}
/** The month that holds `date` (YYYY-MM-DD) by the user's basis. */
export function monthOfDate(d: Data, date: string): string {
  const own = date.slice(0, 7)
  return ymOfDate(date, basisOf(d, own))
}
/** This month: the month of the user's basis that holds `now` — the default month of every tool. */
export const thisMonth = (d: Data, now: Date): string => monthOfDate(d, ymd(now))
/** The month's money (calc monthMoney) by the user's basis, with the holidays the month needs. */
export const moneyOf = (d: Data, ym: string) => monthMoney(d, ym, { ctx: basisOf(d, ym) })

/**
 * The months whose left over counts subscription `subId`'s charges of month `ym` (spec 020 Q-7, review 1 F-1): the ones
 * where the month's plan takes them off the left over (`payOut`: charged straight from the account the salary comes
 * into, or with a card it pays, while no transfer fills it — a card's charge in the month of its bill). Empty for any
 * other subscription: its difference stays in the account it leaves (D-3). The months `ym` .. `ym` + 3 are looked at,
 * as a bill comes at most a usage period and a billing cycle after its charge.
 */
export function subLeftOverMonths(d: Data, subId: string, ym: string): string[] {
  const out: string[] = []
  for (let m = ym; m <= addYm(ym, 3); m = addYm(m, 1)) {
    const ctx = basisOf(d, addYm(m, -1), addYm(m, 1))
    const items = monthPlan(d, m, ctx).payOut.items
    if (items.some((i) => i.kind === 'sub' && i.id === subId && ymOfDate(i.date, ctx) === ym))
      out.push(m)
  }
  return out
}

/**
 * The month that counts round `no` of spending `spendingId` (calc `roundYm`; spec 018 S-5), by the user's month basis;
 * null when the spending or the round is not there.
 */
export function roundMonth(d: Data, spendingId: string, no: number): string | null {
  const sp = (d.spendings ?? []).find((x) => x.id === spendingId)
  const r = sp?.rounds.find((x) => x.no === no)
  if (!sp || !r) return null
  const m = r.date.slice(0, 7)
  return roundYm(sp, r, basisOf(d, addYm(m, -1), addYm(m, 1)))
}

/** The settings' pay account (spec 019 S-10) by id and name; null when none is named (or it is gone). */
const payAccountView = (d: Data) => {
  const a = d.settings.payAccountId
    ? d.accounts.find((x) => x.id === d.settings.payAccountId)
    : undefined
  return a ? { id: a.id, name: a.name } : null
}
/** A regular transfer as the tools show it (spec 019 S-8): both accounts by id and name. */
const transferView = (d: Data, x: AccountTransfer) => ({
  id: x.id,
  name: x.name,
  fromAccountId: x.fromAccountId,
  fromAccount: d.accounts.find((a) => a.id === x.fromAccountId)?.name ?? null,
  toAccountId: x.toAccountId,
  toAccount: d.accounts.find((a) => a.id === x.toAccountId)?.name ?? null,
  amountKrw: krw(x.amount),
  day: x.day,
  fromYm: x.fromYm,
  stopYm: x.stopYm,
  shift: x.shift ?? 'none',
  ...(x.note ? { note: x.note } : {}),
  ...(x.icon ? { icon: x.icon } : {}),
})
const dateOf = (m: MonthDate) => ({
  date: m.date,
  nominal: m.nominal,
  shifted: m.shifted,
  ...(m.unresolved ? { unresolved: true } : {}),
})
/**
 * The three dates of a month, each with its own weekend and holiday rule (`shift`, spec 018 S-1) next to what the rule did
 * (`shifted`): the occurrence of the pay, transfer and billing day in the month's period (spec 018 S-3) — the rule is
 * applied after that, so a moved date can lie a day or two outside the period (concern 11).
 */
function datesOf(d: Data, ym: string, ctx: MonthCtx) {
  const x = monthDatesIn(ym, d.settings, ctx)
  const one = (which: ShiftDate) => ({ ...dateOf(x[which]), shift: shiftOf(d.settings, which) })
  return { pay: one('pay'), transfer: one('transfer'), billing: one('billing') }
}

/**
 * Expected, actual and their difference (spec 020 R-6): `actualKrw` null and `confirmed` false while nothing was written
 * down (예상); once confirmed, the row written down (source, date, note) as `actual` — a paid round with none is confirmed
 * at its amount (D-4) and has no row.
 */
const actualView = (line: ReturnType<typeof actualLine>) => ({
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
function paymentsIn(d: Data, ym: string, ctx: MonthCtx) {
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
const payoutsView = (d: Data, dist: Distribution) =>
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
const spendRoundsIn = (d: Data, ym: string, ctx: MonthCtx) => roundsView(d, monthOutgo(d, ym, ctx))
/** The rounds dated in the period of month `ym`, whichever month counts them: what a schedule lists next to the charges of those dates. */
const spendRoundsDated = (d: Data, ym: string, ctx: MonthCtx) =>
  roundsView(
    d,
    outgoOf(d, ctx).filter((o) => ymOfDate(o.round.date, ctx) === ym),
  )

const changeView = (c: PlanChange, d: Data) => ({
  id: c.id,
  subscriptionId: c.subId,
  subscription: d.subscriptions.find((s) => s.id === c.subId)?.name ?? null,
  effective: c.effective,
  to: c.to,
  note: c.note,
})

/** How much the monthly subscription total moves in the month a change takes effect: the month whose period holds its date. */
function monthlyDelta(d: Data, c: PlanChange): number | null {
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
function adjustsIn(d: Data, ym: string) {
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

/**
 * The foreign currencies (spec 013 S-23, A-39): USD from the settings, then the currency list; each with its rate (KRW per
 * unit), buffer %, whether the server refreshes it daily, and that refresh's last time and failure.
 */
export function currencyList(d: Data) {
  const s = d.settings
  return [
    {
      code: 'USD',
      rate: s.fxRate,
      buffer: s.fxBuffer,
      auto: !!s.fxAuto,
      autoAt: s.fxAutoAt ?? null,
      autoError: s.fxAutoError ?? null,
    },
    ...(d.currencies ?? []).map((c) => ({
      id: c.id,
      code: c.code,
      rate: c.rate,
      buffer: c.buffer,
      auto: c.auto,
      autoAt: c.autoAt ?? null,
      autoError: c.autoError ?? null,
    })),
  ]
}

export function overview(d: Data, ym: string) {
  const ctx = basisOf(d, ym)
  // One-off spendings are in the month's transfer and remainder (spec 011 S-5).
  const { dist, transfer: xfer, spend, income } = monthMoney(d, ym, { ctx })
  // the split is the user's setting: it applies with or without a 여유 전부 target (rc2-15c, review rc2-r10 F-1)
  const split = splitRemainder(dist.remainder, d.remainderSplit)
  return {
    month: ym,
    /** the dates the month stands for by the user's month basis (spec 018 S-3): the calendar month, a card's usage period or pay date to pay date */
    period: periodView(ym, ctx),
    settings: d.settings,
    /** KRW is the base; these are the foreign currencies with their rates (spec 013 S-23) */
    currencies: currencyList(d),
    dates: datesOf(d, ym, ctx),
    subscriptionTransfer: {
      monthlyKrw: krw(xfer.monthlySum),
      yearlyAsMonthlyKrw: krw(xfer.yearlyMonthly),
      usdAsMonthlyKrw: krw(xfer.usdMonthly),
      /** every foreign-currency item, USD included (spec 013 S-23) */
      foreignAsMonthlyKrw: krw(xfer.foreignMonthly),
      fxBufferKrw: krw(xfer.buffer),
      neededKrw: xfer.needed,
      transferKrw: xfer.transfer,
      /** one-off spendings paid from the subscription account that month, included in neededKrw */
      spendingKrw: krw(spend.subs),
      items: xfer.items.map((i) => ({
        subscriptionId: i.sub.id,
        name: i.sub.name,
        monthlyKrw: krw(i.monthly),
      })),
    },
    distribution: {
      phase: dist.phase
        ? {
            id: dist.phase.id,
            label: dist.phase.label,
            name: dist.phase.name,
            from: dist.phase.from,
            to: dist.phase.to,
          }
        : null,
      // a 나가는 만큼 target that sends its account's card money (spec 019 S-26): its amount in parts
      rows: dist.rows.map((r) => ({
        targetId: r.key,
        name: r.name,
        kind: r.kind,
        amountKrw: krw(r.amount),
        ...(r.along ? { ownKrw: krw(r.along.base), cardKrw: krw(r.along.card) } : {}),
      })),
      remainderKrw: krw(dist.remainder),
      /** one-off spendings (salary, card) taken off the remainder that month, included in remainderKrw */
      spendingKrw: krw(spend.remainder),
      /** of spendingKrw, the card bills and refills that 나가는 만큼 targets send to their accounts (spec 019 S-26: in those rows' amountKrw, not off the remainder twice) */
      ...(dist.alongCard ? { carriedCardKrw: krw(dist.alongCard) } : {}),
      /** what leaves the pay account and no target sends — its regular transfers out, the subscriptions paid from it or with a card it pays (spec 019 S-31), and the living items of outgo cards on it or on an income card (S-35): taken off remainderKrw */
      ...(dist.payOut ? { payAccountOutKrw: krw(dist.payOut) } : {}),
      /** What stays in the pay account that nothing places: 0 when a remainder target takes the remainder or the remainder split places it; negative = short. */
      unallocatedKrw: krw(unallocated(dist, d.remainderSplit)),
      livingKrw: dist.living,
      subscriptionsKrw: dist.subscriptions,
      /** what goes to each paying account that month, in parts (spec 018 S-6); cardKrw and refillKrw are part of spendingKrw, subscriptionsKrw repeats the subscriptions row */
      payouts: payoutsView(d, dist),
    },
    /** what comes in that month (spec 014 S-10): expected, what counts (received, else expected; plus money that came in once) and the difference; get_income has the lines */
    income: {
      expectedKrw: krw(income.expected),
      totalKrw: krw(income.total),
      diffKrw: krw(income.diff),
    },
    /** the month's left over (여유): what is left after the distribution, the same as distribution.remainderKrw; negative = short */
    leftOverKrw: krw(dist.remainder),
    remainderSplit: split.map((s) => ({
      id: s.id,
      name: s.name,
      code: s.code,
      ratio: s.ratio,
      amountKrw: s.amount,
    })),
    /** the month's adjustments (spec 013 S-14): they replace the target's phase amount that month (already in distribution) */
    monthAdjusts: adjustsIn(d, ym),
    payments: paymentsIn(d, ym, ctx),
    spendingRounds: spendRoundsIn(d, ym, ctx),
    /**
     * What the actual amounts written down move this month (spec 020 R-2): leftOverKrw = the left over's change (the
     * incomes' received minus expected, less the rounds' actual minus expected and those of the subscriptions charged
     * from the pay account, which no transfer fills (Q-7); already in leftOverKrw above);
     * accounts = actual minus expected by the account it leaves (subscription charges, rounds paid from the
     * subscription account) — the transfer sends the expected amount, so that much less stays in the account.
     */
    actuals: actualsSummary(d, ym, ctx),
    planChanges: changesIn(d.planChanges, ym, ctx).map((c) => changeView(c, d)),
    /** 자금 흐름 (spec 021): the same month as income, account and outgo cards, as the screen shows it (`moneyFlow`) */
    moneyFlow: flowView(d, ym, ctx),
  }
}

/**
 * The month's money flow (spec 021, `moneyFlow`): what each account gets and sends (its kind from the targets that
 * send to it; the pay account's leftKrw is the left over), the outgo cards — every outgo item in exactly one, a credit
 * card's items in that card's bill on its paying account, an item put in another card listed there as `moved` with
 * the card it is counted in — and each 나가는 만큼 target's lines (outgo cards, transfers, currency margin, round-up).
 * Display only: every amount is the distribution's.
 */
function flowView(d: Data, ym: string, ctx: MonthCtx) {
  const f = moneyFlow(d, ym, { ctx })
  const name = (id: string | null | undefined) =>
    id ? (d.accounts.find((a) => a.id === id)?.name ?? null) : null
  const line = (l: {
    kind: string
    amount: number
    peer?: string
    targetId?: string
    transferId?: string
    incomeKey?: string
    kept?: true
    apart?: true
  }) => ({
    kind: l.kind,
    amountKrw: krw(l.amount),
    ...(l.peer ? { peer: l.peer } : {}),
    ...(l.targetId ? { targetId: l.targetId } : {}),
    ...(l.transferId ? { transferId: l.transferId } : {}),
    ...(l.incomeKey ? { incomeKey: l.incomeKey } : {}),
    ...(l.kept ? { kept: true } : {}),
    ...(l.apart ? { notIncome: true } : {}),
  })
  return {
    incomes: f.incomes.map((i) => ({
      id: i.id,
      name: i.name ?? 'salary',
      amountKrw: krw(i.amount),
      received: i.received !== null,
      date: i.date,
      to: i.to,
    })),
    accounts: f.accounts.map((a) => ({
      id: a.id,
      accountId: a.accountId,
      account: name(a.accountId),
      pay: a.pay,
      kind: a.kind,
      inKrw: krw(a.inSum),
      outKrw: krw(a.outSum),
      leftKrw: krw(a.left),
      in: a.in.map(line),
      out: a.out.map(line),
    })),
    outgoCards: f.outgo.map((o) => ({
      id: o.id,
      kind: o.kind,
      ...(o.outgoId ? { outgoCardId: o.outgoId } : {}),
      ...(o.cardId ? { cardId: o.cardId } : {}),
      name: o.name || null,
      account: o.account,
      date: o.date,
      amountKrw: krw(o.amount),
      items: o.items.map((i) => ({
        type: i.type,
        id: i.id,
        name: i.name,
        amountKrw: krw(i.amount),
        date: i.date,
        ...(i.actual !== undefined ? { actualKrw: krw(i.actual) } : {}),
      })),
      moved: o.moved.map((m) => ({
        type: m.type,
        id: m.id,
        countedIn: m.where,
        amountKrw: krw(m.amount),
      })),
    })),
    outgoNeeded: f.needed.map((n) => ({
      targetId: n.targetId,
      account: n.account,
      totalKrw: krw(n.total),
      lines: n.lines.map((l) => ({
        kind: l.kind,
        amountKrw: krw(l.amount),
        ...(l.outgo ? { outgoCard: l.outgo } : {}),
        ...(l.transferId ? { transferId: l.transferId } : {}),
      })),
    })),
    leftOver: { amountKrw: krw(f.rest.amount), to: f.rest.to },
  }
}

function actualsSummary(d: Data, ym: string, ctx: MonthCtx) {
  const m = monthActuals(d, ym, ctx)
  return {
    leftOverKrw: krw(m.leftOver),
    accounts: Object.entries(m.accounts).map(([accountId, diff]) => ({
      accountId,
      account: d.accounts.find((a) => a.id === accountId)?.name ?? null,
      diffKrw: krw(diff),
    })),
    confirmed:
      m.subs.filter((x) => x.confirmed).length +
      m.rounds.filter((x) => x.confirmed).length +
      m.incomes.filter((x) => x.confirmed).length,
    expected:
      m.subs.filter((x) => !x.confirmed).length +
      m.rounds.filter((x) => !x.confirmed).length +
      m.incomes.filter((x) => !x.confirmed).length,
  }
}

/**
 * get_income (spec 014 S-10): what comes in in month `ym`, as incomeAt() works it out — the salary (settings.netPay on
 * payDay; it has no income row, so its id is null and it is named "salary") and every regular income of the month, each
 * with what is expected, what was received (the receipts of that month added up; null = nothing written down yet), what
 * counts (received, else expected) and the difference; the money that came in once; the totals; the month's left over
 * (monthMoney().dist.remainder, the remainder the screens call 여유); and the yearly incomes of other months with the
 * month each comes next.
 */
export function incomeView(d: Data, ym: string) {
  const ctx = basisOf(d, ym)
  const { income, dist } = monthMoney(d, ym, { ctx })
  const items = d.incomes ?? []
  const receipts = (d.incomeReceipts ?? []).filter((r) => r.ym === ym)
  return {
    month: ym,
    /** the dates of the month by the user's month basis: money that came in once counts by its date, a receipt by its saved month name */
    period: periodView(ym, ctx),
    incomes: income.rows.map((r) => {
      const item = r.key === 'salary' ? null : (items.find((i) => i.id === r.key) ?? null)
      const itemId = item ? item.id : null
      return {
        incomeId: itemId,
        name: item ? item.name : 'salary',
        salary: !item,
        cycle: item ? item.cycle : ('monthly' as const),
        ...(item?.cycle === 'yearly' ? { yearlyMonth: item.month ?? null } : {}),
        day: r.day,
        /** a yearly income counted in this month: its calendar date (yearlyMonth and day), which lies in the month's period */
        ...(r.date ? { date: r.date } : {}),
        accountId: item ? (item.accountId ?? null) : null,
        expectedKrw: krw(r.expected),
        /** null = nothing received is written down for it this month */
        receivedKrw: r.received === null ? null : krw(r.received),
        /** what the month counts: received, else expected */
        countedKrw: krw(r.used),
        diffKrw: krw(r.diff),
        /** spec 020: something received is written down (확인됨); else the month counts the expected amount (예상) */
        confirmed: r.received !== null,
        receipts: receipts
          .filter((x) => x.itemId === itemId)
          .map((x) => ({
            id: x.id,
            amountKrw: krw(x.amount),
            date: x.date ?? null,
            source: x.source ?? 'manual',
            ...(x.note ? { note: x.note } : {}),
          })),
        ...(item?.note ? { note: item.note } : {}),
      }
    }),
    extras: income.extras.map((x) => ({
      id: x.id,
      date: x.date,
      name: x.name,
      amountKrw: krw(x.amount),
      ...(x.note ? { note: x.note } : {}),
    })),
    extrasKrw: krw(income.extraSum),
    expectedKrw: krw(income.expected),
    totalKrw: krw(income.total),
    diffKrw: krw(income.diff),
    /** every income of the month has something received written down */
    allReceived: income.allReceived,
    /** the month's left over (여유): what is left after the distribution of totalKrw; negative = short */
    leftOverKrw: krw(dist.remainder),
    /** the yearly incomes of other months, soonest first, with the month each comes next */
    later: income.later.map((l) => ({
      incomeId: l.id,
      name: l.name,
      amountKrw: krw(l.amount),
      month: l.ym,
    })),
  }
}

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

// ---------- budget and accounts (spec 013 S-10) ----------
const phaseList = (amounts: Record<string, number> | undefined) =>
  Object.entries(amounts ?? {}).map(([phaseId, amount]) => ({ phaseId, amountKrw: krw(amount) }))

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

/** What list_accounts computes with: the state with its balance records and cards. */
const accountState = (d: Data): AccountState => ({
  ...d,
  balances: d.balances ?? [],
  cards: d.cards ?? [],
})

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

// ---------- search and notifications (spec 013 S-19, S-20) ----------
/** search: the same matching as the header search (src/lib/search.ts), with each row's page in the app. */
export function searchView(d: Data, query: string, kinds?: readonly SearchKind[]) {
  const results = search(
    { ...d, spendings: d.spendings ?? [], livingItems: d.livingItems ?? [], cards: d.cards ?? [] },
    query,
    kinds,
  ).map((h) => ({
    kind: h.kind,
    id: h.id,
    name: h.name,
    ...(h.note ? { note: h.note } : {}),
    matched: h.field,
    page: h.path,
  }))
  return { query, count: results.length, results }
}

const won = (n: number) => `${Math.round(n).toLocaleString('en-US')} KRW`
const when = (dday: number) => (dday <= 0 ? 'today' : dday === 1 ? 'tomorrow' : `in ${dday} days`)
/** One sentence in English for a notification (the bell writes its own in the screen language). */
export function noticeText(n: Notice): string {
  switch (n.kind) {
    case 'proposals':
      return `${n.count} AI proposal(s) wait for the user's confirmation under Pending changes.`
    case 'goals':
      return `${n.count} account(s) reached their goal; the user decides under Pending changes whether to stop sending.`
    case 'maturities':
      return `${n.count} savings item(s) reached maturity and still send; the user decides under Pending changes whether to stop sending.`
    case 'charge':
      return `${n.name} is charged ${won(n.amount)} on ${n.date} (${when(n.dday)}).`
    case 'round':
      return `Round ${n.round}/${n.of} of ${n.name}: ${won(n.amount)} on ${n.date} (${when(n.dday)}).`
    case 'remainderShort':
      return `Left over (the remainder) of ${n.month} is short by ${won(-n.remainder)}.`
    case 'yearLimit':
      return `${n.name} has ${won(n.contribution)} of its ${won(n.limit)} yearly limit for ${n.year}${n.over ? ' (over the limit)' : ' (90% or more)'}.`
    case 'bufferShort':
      return `The buffer of ${n.name} (${won(n.buffer)}) is short: buffer uses took ${won(n.used)}, ${won(-n.left)} more than it holds.`
  }
}

/**
 * list_notifications: what the bell lists on `now` (src/lib/notices.ts) — pending proposals (`proposals`, counted by the
 * caller), goal cards and maturity cards (a Savings item due this month or past that still sends, less those the user
 * answered "keep sending" — `marks.maturityKept`, spec 016 S-4), the charges and rounds of the next three days, this
 * month's remainder short, a yearly limit used 90% or more, a buffer short — each with a sentence and `read` (the
 * account's read marks, as the app's bell shows them).
 */
export function notificationList(
  d: Data,
  now: Date,
  proposals: number,
  marks: { read: readonly string[]; maturityKept: readonly string[] } = {
    read: [],
    maturityKept: [],
  },
) {
  const read = new Set(marks.read)
  const kept = new Set(marks.maturityKept)
  const st = accountState(d)
  const today = ymd(now)
  // the holidays to load, by calendar months: from the earliest record or this January to the next January (the yearly
  // contribution of a card or pay basis counts by date, so both ends of the year need their holidays)
  const ym = ymOf(now)
  const firstRec = st.balances.map((b) => b.date.slice(0, 7)).sort()[0]
  const jan = `${ym.slice(0, 4)}-01`
  const nextJan = `${Number(ym.slice(0, 4)) + 1}-01`
  const off = offDays(
    d,
    firstRec && firstRec < jan ? firstRec : jan,
    addYm(ym, 3) > nextJan ? addYm(ym, 3) : nextJan,
  )
  const goals = goalAlerts(st, today, off)
  const due = maturityAlerts(st, today, off, (id, month) => kept.has(`${id}@${month}`))
  const list = buildNotices(st, today, off, {
    proposals,
    goalAccounts: goals.map((g) => g.account.id),
    maturities: due.map((m) => `${m.account.id}@${m.month}`),
  })
  return {
    date: today,
    notifications: list.map((n) => ({
      ...n,
      ...(n.kind === 'goals'
        ? {
            accounts: goals.map((g) => ({
              accountId: g.account.id,
              name: g.account.name,
              goalMonth: g.month,
              stopFrom: g.stopFrom,
            })),
          }
        : {}),
      ...(n.kind === 'maturities'
        ? {
            accounts: due.map((m) => ({
              accountId: m.account.id,
              name: m.account.name,
              maturityMonth: m.month,
              stopFrom: m.stopFrom,
            })),
          }
        : {}),
      message: noticeText(n),
      read: read.has(n.id),
    })),
  }
}
