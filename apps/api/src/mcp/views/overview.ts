import {
  monthActuals,
  changesIn,
  monthMoney,
  splitRemainder,
  unallocated,
  type MonthCtx,
} from '@allot/core/calc'
import { moneyFlow } from '@allot/core/money-flow'

import { datesOf, paymentsIn, payoutsView, spendRoundsIn, changeView, adjustsIn } from './charges'
import { krw, basisOf, periodView, type Data } from './common'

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
